import { useEffect, useRef, useState } from "react";
import { matchingRecipeCount, parseDislikes } from "../lib/plan";
import { toggleProtein } from "../lib/protein";
import { cookWindowMinutes, explainTimeFit } from "../lib/schedule";
import { isValidTime } from "../lib/time";
import { CUISINES, MAX_SERVINGS, PROTEIN_GROUPS, WEEKDAYS, type Preferences, type ProteinGroup } from "../lib/types";
import { Chip, Sheet, SheetHeader, Stepper } from "./common";

const TITLES = [
  "This week or just today?",
  "What are you in the mood for?",
  "Which proteins this time?",
  "How many servings?",
  "Which days are you cooking?",
  "Anything to skip?",
  "When can you cook and shop?",
];
const LAST = TITLES.length - 1;

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function DayPicker({ label, selected, onChange }: { label: string; selected: number[]; onChange: (days: number[]) => void }) {
  return (
    <div className="chip-wrap days" role="group" aria-label={label}>
      {WEEKDAYS.map((day, i) => (
        <Chip key={day} on={selected.includes(i)} label={day} onClick={() => onChange(toggle(selected, i).sort((a, b) => a - b))}>{day.slice(0, 3)}</Chip>
      ))}
    </div>
  );
}

export function ProteinPicker({ selected, onToggle }: { selected: ProteinGroup[]; onToggle: (id: ProteinGroup) => void }) {
  return (
    <div className="protein-picker">
      <p className="lede">Vegetarian, tofu, and beef are the usual default. Chicken and seafood stay off unless you turn them on.</p>
      <div className="chip-wrap" role="group" aria-label="Proteins">
        {PROTEIN_GROUPS.map((group) => (
          <Chip key={group.id} on={selected.includes(group.id)} onClick={() => onToggle(group.id)}>{group.label}</Chip>
        ))}
      </div>
      <p className="hint">{PROTEIN_GROUPS.filter((group) => selected.includes(group.id)).map((group) => group.hint).join(" · ")}</p>
    </div>
  );
}

type TimeKey = "workHomeTime" | "offHomeTime" | "dinnerTime" | "shopTime";

export function PlanSheet({ initial, returning, hasWeek, onGenerate, onClose }: {
  initial: Preferences;
  returning: boolean;
  hasWeek: boolean;
  onGenerate: (prefs: Preferences) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [step, setStep] = useState(0);
  const [dislikeText, setDislikeText] = useState(initial.dislikes.join(", "));
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);

  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    heading.current?.closest(".sheet")?.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  const set = (patch: Partial<Preferences>) => setDraft((d) => ({ ...d, ...patch }));
  const dislikes = parseDislikes(dislikeText);
  const matches = matchingRecipeCount({ proteins: draft.proteins, dislikes });
  const noDays = draft.scope === "week" && draft.cookingDays.length === 0;
  const badTimes = (["workHomeTime", "offHomeTime", "dinnerTime", "shopTime"] as TimeKey[]).some((k) => !isValidTime(draft[k]));
  const blocker = matches === 0 ? 5 : noDays ? 4 : badTimes ? LAST : null;
  const blocked = blocker === step;

  const build = () => {
    if (blocker !== null) setStep(blocker);
    else onGenerate({ ...draft, dislikes });
  };

  const timeField = (key: TimeKey, label: string) => (
    <label className="field">{label}
      <input type="time" required value={draft[key]} aria-invalid={!isValidTime(draft[key])} onChange={(e) => set({ [key]: e.target.value })} />
    </label>
  );

  const fit = badTimes ? null : explainTimeFit(draft.workHomeTime, draft.dinnerTime);
  const offWindow = badTimes ? 0 : cookWindowMinutes(draft.offHomeTime, draft.dinnerTime);

  return (
    <Sheet titleId="plan-title" onClose={onClose} onSubmit={() => { if (step < LAST) { if (!blocked) setStep(step + 1); } else build(); }}>
      <SheetHeader eyebrow={`Planning · ${step + 1} of ${TITLES.length}`} onClose={onClose} />
      <div className="progress-track wizard-progress" aria-hidden="true"><i style={{ width: `${((step + 1) / TITLES.length) * 100}%` }} /></div>
      <h2 id="plan-title" ref={heading} tabIndex={-1}>{TITLES[step]}</h2>
      {step === 0 ? <p className="lede">{returning ? "Last answers are filled in. Change only what is different this time." : "A few quick questions. We remember your answers for next time."}</p> : null}

      <div className="wizard-body">
        {step === 0 && (
          <>
            <div className="choice-grid" role="group" aria-label="Plan length">
              <button type="button" className={draft.scope === "week" ? "choice on" : "choice"} aria-pressed={draft.scope === "week"} onClick={() => set({ scope: "week" })}>Whole week</button>
              <button type="button" className={draft.scope === "today" ? "choice on" : "choice"} aria-pressed={draft.scope === "today"} onClick={() => set({ scope: "today" })}>Just today</button>
            </div>
            {draft.scope === "today" && hasWeek ? <p className="hint">The rest of your week stays as it is.</p> : null}
          </>
        )}
        {step === 1 && (
          <>
            <div className="chip-wrap" role="group" aria-label="Cuisines">
              {CUISINES.map((c) => (
                <Chip key={c.id} on={draft.cuisines.includes(c.id)} onClick={() => set({ cuisines: toggle(draft.cuisines, c.id) })}>{c.label}</Chip>
              ))}
            </div>
            {draft.cuisines.length === 0 ? <p className="hint">Nothing picked, so every cuisine is in the mix.</p> : null}
          </>
        )}
        {step === 2 && <ProteinPicker selected={draft.proteins} onToggle={(id) => set({ proteins: toggleProtein(draft.proteins, id) })} />}
        {step === 3 && <Stepper value={draft.servings} max={MAX_SERVINGS} onChange={(servings) => set({ servings })} />}
        {step === 4 && (
          <>
            {draft.scope === "week" ? (
              <>
                <DayPicker label="Cooking days" selected={draft.cookingDays} onChange={(cookingDays) => set({ cookingDays })} />
                {noDays ? <p className="error" role="alert">Pick at least one cooking day.</p> : null}
              </>
            ) : <p className="lede">This plan covers today only.</p>}
            <h3 className="subhead">Long work days</h3>
            <DayPicker label="Long work days" selected={draft.workDays} onChange={(workDays) => set({ workDays })} />
          </>
        )}
        {step === 5 && (
          <>
            <label className="field">Dislikes, separated by commas
              <input value={dislikeText} onChange={(e) => setDislikeText(e.target.value)} placeholder="eggplant, mushroom" autoCapitalize="none" autoComplete="off" enterKeyHint="next" />
            </label>
            {matches === 0
              ? <p className="error" role="alert">No recipes match. Remove a dislike or add another protein.</p>
              : <p className="hint" aria-live="polite">{matches} {matches === 1 ? "recipe fits" : "recipes fit"} your proteins and dislikes.</p>}
          </>
        )}
        {step === 6 && (
          <div className="time-grid">
            {timeField("workHomeTime", "Home on work days")}
            {timeField("offHomeTime", "Home on other days")}
            {timeField("dinnerTime", "Dinner time")}
            <label className="field">Grocery day
              <select value={draft.shopDay} onChange={(e) => set({ shopDay: Number(e.target.value) })}>
                {WEEKDAYS.map((label, i) => <option key={label} value={i}>{label}</option>)}
              </select>
            </label>
            {timeField("shopTime", "Grocery time")}
            <div className="full">
              {fit ? (
                <>
                  <p className="timing">{fit.windowMin > 0 ? `${fit.windowMin} min to cook on work days, ${Math.max(0, offWindow)} min on other days.` : "No cooking time on work days."}</p>
                  <p className="hint">{fit.summary}</p>
                </>
              ) : <p className="error" role="alert">Fill in every time to continue.</p>}
            </div>
          </div>
        )}
      </div>

      <div className="wizard-nav">
        {step === 0
          ? (returning ? <button type="button" className="ghost" onClick={build}>Build now</button> : <button type="button" className="ghost" disabled>Back</button>)
          : <button type="button" className="ghost" onClick={() => setStep(step - 1)}>Back</button>}
        <button type="submit" className="solid" disabled={blocked}>{step < LAST ? "Continue" : "Build the plan"}</button>
      </div>
    </Sheet>
  );
}
