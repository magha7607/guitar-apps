import { CookbookApp } from "./Cookbook";
import { DaylineApp } from "./Dayline";
import { TonightApp } from "./Tonight";
import "./concepts.css";

type ConceptId = "a" | "b" | "c";
type Screen = "home" | "week" | "cook" | "groceries" | "add-store" | "plan";

function conceptId(): ConceptId | null {
  const q = new URLSearchParams(location.search).get("concept");
  if (q === "a" || q === "b" || q === "c") return q;
  const raw = location.hash.replace(/^#\/?/, "");
  if (raw.startsWith("concept/")) {
    const id = raw.split("/")[1];
    if (id === "a" || id === "b" || id === "c") return id;
  }
  if (raw === "concepts") return null;
  return null;
}

function screenId(): Screen {
  const raw = location.hash.replace(/^#\/?/, "");
  const parts = raw.split("/");
  const screen = raw.startsWith("concept/") ? parts[2] : parts[0];
  if (screen === "week" || screen === "cook" || screen === "groceries" || screen === "add-store" || screen === "plan") return screen;
  return "home";
}

export function conceptActive(): boolean {
  const q = new URLSearchParams(location.search).get("concept");
  return q === "a" || q === "b" || q === "c" || location.hash.startsWith("#/concept");
}

export default function ConceptApp() {
  const id = conceptId();
  const screen = screenId();
  const dev = new URLSearchParams(location.search).get("dev") === "1" || !id;

  if (!id || location.hash.startsWith("#/concepts")) {
    return (
      <div className="concept-gallery">
        <p>Cook by Eight · design concepts</p>
        <h1>Three experiences</h1>
        <a href="/?concept=a#/home"><strong>Tonight</strong><span>Countdown, week strip, immersive cook mode</span></a>
        <a href="/?concept=b#/week"><strong>The Table</strong><span>Editorial cookbook and one-question planning</span></a>
        <a href="/?concept=c#/home"><strong>Dayline</strong><span>A timeline of the evening, aisle map, pantry</span></a>
      </div>
    );
  }

  return (
    <>
      {id === "a" && <TonightApp screen={screen} />}
      {id === "b" && <CookbookApp screen={screen} />}
      {id === "c" && <DaylineApp screen={screen} />}
      {dev && (
        <div className="dev-switch">
          <a href="/?concept=a&dev=1#/home">Tonight</a>
          <a href="/?concept=b&dev=1#/week">The Table</a>
          <a href="/?concept=c&dev=1#/home">Dayline</a>
        </div>
      )}
    </>
  );
}
