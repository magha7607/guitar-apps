import { useState } from "react";
import { detectPlatform, icsPlatform } from "../lib/download";
import { toggleProtein } from "../lib/protein";
import { shareOrigin } from "../lib/share";
import type { AppStore, TextSize, ThemePref } from "../lib/types";
import { Chip, ShareButton } from "./common";
import { ProteinPicker } from "./PlanSheet";

const THEMES: [ThemePref, string][] = [["system", "System"], ["light", "Light"], ["dark", "Dark"]];
const SIZES: [TextSize, string][] = [["small", "Small"], ["medium", "Medium"], ["large", "Large"], ["xlarge", "Extra large"]];

export function SettingsView({ store, update, onClear }: { store: AppStore; update: (fn: (s: AppStore) => AppStore) => void; onClear: () => void }) {
  const [canInstall] = useState(() => icsPlatform(detectPlatform()) === "ios-safari");
  return (
    <section>
      <div className="panel first">
        <p className="lede lead-in">Everything stays on this device. There is no account.</p>
        <fieldset className="field">
          <legend>Default proteins</legend>
          <ProteinPicker
            selected={store.prefs?.proteins ?? store.lastPrefs.proteins}
            onToggle={(id) => update((s) => {
              const proteins = toggleProtein(s.prefs?.proteins ?? s.lastPrefs.proteins, id);
              return { ...s, lastPrefs: { ...s.lastPrefs, proteins }, prefs: s.prefs ? { ...s.prefs, proteins } : s.prefs };
            })}
          />
          <p className="hint">Beef stays mince or burgers. These defaults apply the next time you plan or swap, and “Swap to…” can still pick any protein for one meal.</p>
        </fieldset>
        <fieldset className="field">
          <legend>Theme</legend>
          <div className="chip-wrap">
            {THEMES.map(([theme, label]) => <Chip key={theme} on={store.theme === theme} onClick={() => update((s) => ({ ...s, theme }))}>{label}</Chip>)}
          </div>
        </fieldset>
        <fieldset className="field">
          <legend>Text size</legend>
          <div className="chip-wrap">
            {SIZES.map(([textSize, label]) => <Chip key={textSize} on={store.textSize === textSize} onClick={() => update((s) => ({ ...s, textSize }))}>{label}</Chip>)}
          </div>
        </fieldset>
      </div>
      <div className="panel">
        <h2 className="h3">Cook by Eight</h2>
        {canInstall ? <p className="lede">To install on iPhone, tap Share in Safari, then Add to Home Screen. The installed app keeps its own separate data.</p> : null}
        <p className="hint">Nutrition figures are rough estimates per serving.</p>
        <div className="row-actions">
          <ShareButton label="Share the app" payload={() => ({ title: "Cook by Eight", text: "Weeknight dinners planned around the time you actually have.", url: `${shareOrigin(location.origin)}/` })} />
        </div>
      </div>
      <div className="panel">
        <h2 className="h3">Your plan</h2>
        <p className="hint">Clearing removes this week’s meals and grocery checks. Your answers and pantry stay.</p>
        <button type="button" className="ghost" disabled={store.plan.length === 0} onClick={onClear}>Clear this week’s plan</button>
      </div>
    </section>
  );
}
