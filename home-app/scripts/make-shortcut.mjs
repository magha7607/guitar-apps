#!/usr/bin/env node
// Builds the iPhone Shortcuts that send Apple Health data to this app.
//
//   npm run shortcut                                   steps, distance, active energy
//   npm run shortcut -- --include sleep,weight         add readings your Health app really has
//   npm run shortcut -- --include all                  everything (needs a watch or similar)
//   npm run shortcut -- --workout                      also build a "Log Workout" shortcut
//
// iOS only imports signed shortcuts, and only a Mac can sign them. On a Mac this script signs
// with Apple's own `shortcuts` tool. The upload token is never written into the file: Shortcuts
// asks for it when you add the shortcut.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

// Internal names used by Find Health Samples. Most reliable first, because iOS stops the
// shortcut at the first type with no data. Each type is uploaded before the next is read.
export const METRICS = {
  steps: { label: "Steps", field: "steps_samples", group: true },
  distance: { label: "Walking + Running Distance", field: "distance_samples", group: true, unit: "km" },
  energy: { label: "Active Calories", field: "energy_samples", group: true, unit: "kcal" },
  exercise: { label: "Exercise Time", field: "exercise_samples", group: true, unit: "min" },
  sleep: { label: "Sleep", field: "sleep_samples", days: 7 },
  weight: { label: "Weight", field: "weight_samples", unit: "kg", limit: 10, days: 30 },
  resting: { label: "Resting Heart Rate", field: "resting_hr_samples", limit: 30 },
  // Grouping would add heart rates together, so these are read one by one.
  heart: { label: "Heart Rate", field: "hr_samples", limit: 150, days: 2 },
};
const DEFAULTS = ["steps", "distance", "energy"];
const WORKOUTS = ["Walk", "Run", "Cycle", "Strength", "Yoga", "Swim", "Sport", "Other"];
const STAMP = "yyyy-MM-dd'T'HH:mm:ssxxx";

const uid = () => randomUUID().toUpperCase();
const out = (id, name, extra = []) => ({ Type: "ActionOutput", OutputUUID: id, OutputName: name, ...(extra.length && { Aggrandizements: extra }) });
const prop = (name) => ({ Type: "WFPropertyVariableAggrandizement", PropertyName: name });
const fmt = (f = STAMP) => ({ Type: "WFDateFormatVariableAggrandizement", WFDateFormatStyle: "Custom", WFDateFormat: f });
const item = (...extra) => ({ Type: "Variable", VariableName: "Repeat Item", Aggrandizements: extra });
const today = { Type: "CurrentDate", Aggrandizements: [fmt("yyyy-MM-dd")] };
const attach = (v) => ({ Value: v, WFSerializationType: "WFTextTokenAttachment" });

function text(...parts) {
  let string = "";
  const attachmentsByRange = {};
  for (const p of parts) {
    if (typeof p === "string") string += p;
    else {
      attachmentsByRange[`{${string.length}, 1}`] = p;
      string += "\uFFFC";
    }
  }
  return { Value: { string, attachmentsByRange }, WFSerializationType: "WFTextTokenString" };
}
const dict = (entries) => ({
  Value: { WFDictionaryFieldValueItems: Object.entries(entries).map(([k, v]) => ({ WFItemType: 0, WFKey: text(k), WFValue: v?.WFSerializationType ? v : text(v) })) },
  WFSerializationType: "WFDictionaryFieldValue",
});

function builder(url, intro) {
  const actions = [];
  // `name` is the output name Shortcuts gives that action.
  const add = (id, name, params) => {
    const UUID = uid();
    actions.push({ WFWorkflowActionIdentifier: `is.workflow.actions.${id}`, WFWorkflowActionParameters: name ? { UUID, ...params } : params });
    return name ? out(UUID, name) : null;
  };
  add("comment", null, { WFCommentActionText: intro });
  const token = add("gettext", "Text", { WFTextActionText: "PASTE_TOKEN_HERE" });
  const post = (fields) =>
    add("downloadurl", "Contents of URL", {
      WFURL: url, WFHTTPMethod: "POST", WFHTTPBodyType: "JSON", Advanced: true, ShowHeaders: true,
      WFHTTPHeaders: dict({ "X-Health-Token": token }), WFJSONValues: dict(fields),
    });
  const loop = (input, parts) => {
    const GroupingIdentifier = uid();
    add("repeat.each", null, { GroupingIdentifier, WFControlFlowMode: 0, WFInput: attach(input) });
    add("gettext", "Text", { WFTextActionText: text(...parts) });
    const results = add("repeat.each", "Repeat Results", { GroupingIdentifier, WFControlFlowMode: 2 });
    return add("text.combine", "Combined Text", { text: attach(results), WFTextSeparator: "New Lines" });
  };
  const done = (message) => {
    add("notification", null, { WFNotificationActionTitle: "Home", WFNotificationActionBody: message, WFNotificationActionSound: false });
    return {
      WFWorkflowActions: actions,
      WFWorkflowClientVersion: "3100.0.4.2",
      WFWorkflowMinimumClientVersion: 900,
      WFWorkflowMinimumClientVersionString: "900",
      WFWorkflowIcon: { WFWorkflowIconStartColor: 4282601983, WFWorkflowIconGlyphNumber: 59754 },
      WFWorkflowImportQuestions: [{ ActionIndex: 1, Category: "Parameter", ParameterKey: "WFTextActionText", DefaultValue: "", Text: "Paste the upload token from the Health screen in your Home app." }],
      WFWorkflowInputContentItemClasses: [],
      WFWorkflowOutputContentItemClasses: [],
      WFWorkflowTypes: [],
      WFQuickActionSurfaces: [],
      WFWorkflowHasOutputFallback: false,
      WFWorkflowHasShortcutInputVariables: false,
    };
  };
  return { add, post, loop, done };
}

function find(b, m, days, source) {
  const rows = [
    { Property: "Type", Operator: 4, Bounded: true, Removable: false, Values: { Enumeration: { Value: m.label, WFSerializationType: "WFStringSubstitutableState" } } },
    { Property: "Start Date", Operator: 1001, Bounded: true, Removable: false, Values: { Number: String(days), Unit: 16 } },
  ];
  if (source && m.group) {
    rows.push({ Property: "Source", Operator: 4, Removable: true, Values: { Unit: 4, Enumeration: { Value: source, WFSerializationType: "WFStringSubstitutableState" } } });
  }
  return b.add("filter.health.quantity", "Health Samples", {
    WFContentItemFilter: { Value: { WFActionParameterFilterPrefix: 1, WFContentPredicateBoundedDate: false, WFActionParameterFilterTemplates: rows }, WFSerializationType: "WFContentPredicateTableTemplate" },
    ...(m.unit && { WFHKSampleFilteringUnit: m.unit }),
    ...(m.group && { WFHKSampleFilteringGroupBy: "Day", WFHKSampleFilteringFillMissing: false }),
    ...(m.limit && { WFContentItemSortProperty: "Start Date", WFContentItemSortOrder: "Latest First", WFContentItemLimitEnabled: true, WFContentItemLimitNumber: m.limit }),
  });
}

export function syncShortcut({ url, metrics, days, source }) {
  const b = builder(url, `Sends your Apple Health data to ${url} and nowhere else.\nEach reading is sent as soon as it is read. If one says "No Samples Found", delete its actions.`);
  for (const key of metrics) {
    const m = METRICS[key];
    const window = m.days ?? days;
    b.add("comment", null, { WFCommentActionText: `${m.label}: the next five actions.` });
    const found = find(b, m, window, source);
    const start = item(prop("Start Date"), fmt());
    const line = key === "sleep"
      ? [start, "|", item(prop("End Date"), fmt()), "|", item(prop("Value"))]
      : [start, "|", item(prop("Value")), "|", item(prop("Unit"))];
    b.post({ sent_at: today, window_days: String(window), [m.field]: b.loop(found, line) });
  }
  return b.done("Health data sent.");
}

export function workoutShortcut({ url }) {
  const b = builder(url, `Logs one workout in ${url}. Shortcuts can't read past workouts from Apple Health.`);
  const list = b.add("list", "List", { WFItems: WORKOUTS });
  const kind = b.add("choosefromlist", "Chosen Item", { WFInput: attach(list), WFChooseFromListActionPrompt: "What did you do?" });
  const minutes = b.add("ask", "Provided Input", { WFAskActionPrompt: "How many minutes?", WFInputType: "Number", WFAskActionDefaultAnswerNumber: "30" });
  b.post({ date: today, workouts: text(kind, "|", minutes, "|||", { Type: "CurrentDate", Aggrandizements: [fmt()] }) });
  return b.done("Workout saved.");
}

// ---- property list output ----
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function xml(v, pad = "") {
  const inner = `${pad}  `;
  if (typeof v === "string") return `${pad}<string>${esc(v)}</string>`;
  if (typeof v === "boolean") return `${pad}<${v}/>`;
  if (typeof v === "number") return `${pad}<integer>${v}</integer>`;
  if (Array.isArray(v)) return v.length ? `${pad}<array>\n${v.map((x) => xml(x, inner)).join("\n")}\n${pad}</array>` : `${pad}<array/>`;
  const keys = Object.keys(v);
  return keys.length ? `${pad}<dict>\n${keys.map((k) => `${inner}<key>${esc(k)}</key>\n${xml(v[k], inner)}`).join("\n")}\n${pad}</dict>` : `${pad}<dict/>`;
}
export const plist = (v) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${xml(v)}\n</plist>\n`;

function main() {
  const { values: o } = parseArgs({
    options: {
      include: { type: "string", default: "" },
      only: { type: "string" },
      days: { type: "string", default: "30" },
      url: { type: "string", default: "https://home.murtazaagha.com/ingest/health" },
      source: { type: "string" },
      out: { type: "string", default: "shortcuts" },
      workout: { type: "boolean", default: false },
      "no-sign": { type: "boolean", default: false },
    },
  });
  const fail = (msg) => {
    console.error(msg);
    process.exit(1);
  };
  const pick = (s) => (s === "all" ? Object.keys(METRICS) : s.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean));
  const chosen = o.only ? pick(o.only) : [...DEFAULTS, ...pick(o.include)];
  const unknown = chosen.filter((k) => !METRICS[k]);
  if (unknown.length) fail(`Unknown reading: ${unknown.join(", ")}. Choose from ${Object.keys(METRICS).join(", ")}.`);
  const days = Number(o.days);
  if (!Number.isInteger(days) || days < 2 || days > 60) fail("--days must be between 2 and 60.");
  if (!/^https:\/\/[^/]+\/ingest\/health$/.test(o.url)) fail("--url must look like https://your-domain/ingest/health");

  const metrics = Object.keys(METRICS).filter((k) => chosen.includes(k));
  const files = [["Sync Health", syncShortcut({ url: o.url, metrics, days, source: o.source })]];
  if (o.workout) files.push(["Log Workout", workoutShortcut({ url: o.url })]);

  mkdirSync(o.out, { recursive: true });
  const sign = process.platform === "darwin" && !o["no-sign"];
  for (const [name, flow] of files) {
    const unsigned = join(o.out, `${name} unsigned.shortcut`);
    const signed = join(o.out, `${name}.shortcut`);
    writeFileSync(unsigned, plist(flow));
    if (!sign) {
      console.log(`Wrote ${unsigned}`);
      continue;
    }
    try {
      execFileSync("shortcuts", ["sign", "--mode", "anyone", "--input", unsigned, "--output", signed], { stdio: "inherit" });
    } catch {
      fail(`macOS couldn't sign the shortcut. Check that you're signed in to iCloud and online. The unsigned file is at ${unsigned}.`);
    }
    rmSync(unsigned);
    console.log(`Wrote ${signed}`);
  }
  console.log(`Readings included: ${metrics.join(", ")}`);
  console.log(sign
    ? "Open the file on this Mac or AirDrop it to your iPhone, then paste your upload token when asked."
    : "This file is unsigned, so an iPhone won't import it yet. Run the same command on a Mac to sign it.");
}

if (process.argv[1]?.endsWith("make-shortcut.mjs")) main();
