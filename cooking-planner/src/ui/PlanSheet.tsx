import { useEffect, useRef, useState } from "react";
import { toggleProtein } from "../lib/protein";
import { cookWindowMinutes, explainTimeFit } from "../lib/schedule";
import { normalizeTime } from "../lib/time";
import { CUISINES, WEEKDAYS, type Cuisine, type Preferences } from "../lib/types";
import { Chip, ProteinPicker, Sheet, Stepper } from "./common";

const TITLES = [
  "This week or just today?",
  "What are you in the mood for?",
  "Which proteins this time?",
  "How many servings?",
  "Which days are you cooking?",
  "Anything to skip?",
  "When can you cook and shop?",
];

function toggleNum(list: number[], value: number): number[] {
  return list.includes(value) ? list.filter((n) => n !== value) : [...list, value].sort((a, b) => a - b);
}

function toggleCuisine(list: Cuisine[], value: Cuisine): Cuisine[] {
  return list.includes(value) ? list.filter((c) => c !== value) : [...list, value];
}

function DayPicker({ label, days, onChange }: { label: string; days: number[]; onChange: (days: number[]) => void }) {
  return (
    <div role="group" aria-label={label}>
      <p className="subhead" aria-hidden="true">{label}</p>
      <div className="chip-wrap days">
        {WEEKDAYS.map((day, i) => (
          <Chip key={day} on={days.includes(i)} onClick={() => onChange(toggleNum(days, i))}><span>{day.slice(0, 3)}<span className="sr-only">{day.slice(3)}</span></span></Chip>
        ))}
      </div>
    </div>
  );
}

export function PlanSheet({ initial, returning, onGenerate, onClose }: {
  initial: Preferences;
  returning: boolean;
  /** Returns an error message, or null when the plan was built. */
  onGenerate: (prefs: Preferences) => string | null;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [dislikeText, setDislikeText] = useState(initial.dislikes.join(", "));
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    heading.current?.focus();
  }, [step]);

  const set = (patch: Partial<Preferences>) => { setError(""); setDraft({ ...draft, ...patch }); };
  const noDays = draft.scope === "week" && draft.cookingDays.length === 0;
  const last = TITLES.length - 1;

  function generate() {
    if (noDays) { setStep(4); return; }
    const dislikes = dislikeText.split(",").map((s) => s.trim()).filter(Boolean);
    setError(onGenerate({ ...draft, dislikes }) ?? "");
  }

  const timeField = (label: string, key: "workHomeTime" | "offHomeTime" | "dinnerTime" | "shopTime") => (
    <label className="field">{label}
      <input type="time" defaultValue={draft[key]} onChange={(e) => { const v = normalizeTime(e.target.value); if (v) set({ [key]: v }); }} onBlur={(e) => { e.target.value = draft[key]; }} />
    </label>
  );

  const fit = explainTimeFit(draft.workHomeTime, draft.dinnerTime);
  const windowMin = cookWindowMinutes(draft.workHomeTime, draft.dinnerTime);

  return (
    <Sheet labelledBy="plan-title" onClose={onClose}>
      <div className="sheet">
        <div className="sheet-handle" />
        <div className="sheet-top">
          <p className="eyebrow">Planning · {step + 1} of {TITLES.length}</p>
          <button type="button" className="text-btn" onClick={onClose}>Close</button>
        </div>
        <h2 id="plan-title" ref={heading} tabIndex={-1} data-autofocus>{step === 4 && draft.scope === "today" ? "Which days are long work days?" : TITLES[step]}</h2>
        {step === 0 && (
          <p className="lede">{returning ? "Last answers are filled in. Change only what is different this time." : "A few quick questions. Your answers are remembered for next time."}</p>
        )}

        <div className="sheet-body">
          {step === 0 && (
            <div className="choice-grid">
              <Chip className="choice" on={draft.scope === "week"} onClick={() => set({ scope: "week" })}>Whole week</Chip>
              <Chip className="choice" on={draft.scope === "today"} onClick={() => set({ scope: "today" })}>Just today</Chip>
            </div>
          )}
          {step === 1 && (
            <>
              <div className="chip-wrap">
                {CUISINES.map((c) => (
                  <Chip key={c.id} on={draft.cuisines.includes(c.id)} onClick={() => set({ cuisines: toggleCuisine(draft.cuisines, c.id) })}>{c.label}</Chip>
                ))}
              </div>
              <p className="hint">{draft.cuisines.length === 0 ? "Nothing picked, so every cuisine is in play." : "Other cuisines fill in when nothing here fits the evening."}</p>
            </>
          )}
          {step === 2 && <ProteinPicker selected={draft.proteins} onToggle={(id) => set({ proteins: toggleProtein(draft.proteins, id) })} />}
          {step === 3 && <Stepper value={draft.servings} onChange={(servings) => set({ servings })} />}
          {step === 4 && (
            <>
              {draft.scope === "week" && <DayPicker label="Cooking days" days={draft.cookingDays} onChange={(cookingDays) => set({ cookingDays })} />}
              {noDays && <p className="warn" role="alert">Pick at least one cooking day.</p>}
              <DayPicker label="Long work days" days={draft.workDays} onChange={(workDays) => set({ workDays })} />
            </>
          )}
          {step === 5 && (
            <label className="field">Dislikes, separated by commas
              <input value={dislikeText} onChange={(e) => { setError(""); setDislikeText(e.target.value); }} placeholder="eggplant, mushroom" autoComplete="off" />
            </label>
          )}
          {step === 6 && (
            <div className="stack">
              {timeField("Home on work days", "workHomeTime")}
              {timeField("Home on other days", "offHomeTime")}
              {timeField("Dinner time", "dinnerTime")}
              <label className="field">Grocery day
                <select value={draft.shopDay} onChange={(e) => set({ shopDay: Number(e.target.value) })}>
                  {WEEKDAYS.map((label, i) => <option key={label} value={i}>{label}</option>)}
                </select>
              </label>
              {timeField("Grocery time", "shopTime")}
              <p className="timing" aria-live="polite">{fit.summary}{windowMin > 0 ? ` That leaves ${windowMin} min to cook.` : ""}</p>
            </div>
          )}
        </div>

        {error && <p className="warn" role="alert">{error}</p>}
        <div className="wizard-nav">
          {step > 0 && <button type="button" className="ghost" onClick={() => setStep(step - 1)}>Back</button>}
          {step < last
            ? <button type="button" className="solid" disabled={step === 4 && noDays} onClick={() => setStep(step + 1)}>Continue</button>
            : <button type="button" className="solid" onClick={generate}>Build the plan</button>}
        </div>
        {returning && step < last && (
          <button type="button" className="ghost wide" disabled={noDays} onClick={generate}>Build the plan now</button>
        )}
      </div>
    </Sheet>
  );
}
