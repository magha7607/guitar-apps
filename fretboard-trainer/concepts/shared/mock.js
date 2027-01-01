/* Lightweight interaction for Phase 1 concept mockups. */
(function () {
  const QUESTION = { s: 2, f: 5 }; // D string, fret 5 = G

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }
  function $all(sel, root) {
    return Array.from((root || document).querySelectorAll(sel));
  }

  function spelling() {
    return document.body.dataset.spelling || "sharps";
  }

  function theme() {
    return document.body.dataset.theme || "studio";
  }

  function isMobile() {
    return window.matchMedia("(max-width: 720px)").matches;
  }

  function mount(state) {
    const host = isMobile() ? $("#fretboard-mobile") : $("#fretboard-desktop");
    if (!host) return;
    const mode = state.mode;
    const mobile = isMobile();
    const frets = mobile && mode !== "explore" ? [3, 4, 5, 6, 7, 8] : FT.FRETS.slice();
    const marks = {};
    let showNotes = "none";
    let target = null;
    let questionMark = false;
    let selected = mode === "explore" ? state.selected : null;
    let dimStrings = null;
    let highlightPc = mode === "explore" ? state.highlightPc : null;

    if (mode === "explore") {
      showNotes = state.showNotes;
    } else if (mode === "quiz") {
      target = QUESTION;
      questionMark = !state.answer;
      if (state.answer) {
        marks[QUESTION.s + "-" + QUESTION.f] = {
          kind: state.answer.correct ? "correct" : "wrong",
          label: FT.noteLabel(FT.pcOf(QUESTION.s, QUESTION.f), spelling()),
        };
      }
    } else if (mode === "reverse") {
      dimStrings = [0, 1, 2, 3, 4, 5].map((s) => s === QUESTION.s);
      if (state.answer) {
        FT.FRETS.forEach((f) => {
          if (FT.pcOf(QUESTION.s, f) === FT.pcOf(QUESTION.s, QUESTION.f)) {
            marks[QUESTION.s + "-" + f] = { kind: "correct", label: FT.noteLabel(FT.pcOf(QUESTION.s, f), spelling()) };
          }
        });
        if (!state.answer.correct && state.answer.fret != null) {
          marks[QUESTION.s + "-" + state.answer.fret] = {
            kind: "wrong",
            label: FT.noteLabel(FT.pcOf(QUESTION.s, state.answer.fret), spelling()),
          };
        }
      }
    }

    FT.mountFretboard(host, {
      orientation: mobile ? "vertical" : "horizontal",
      theme: theme(),
      frets,
      showNotes,
      spelling: spelling(),
      selected,
      highlightPc,
      target,
      marks,
      dimStrings,
      range: mode === "explore" ? null : [0, 15],
      questionMark,
      onTap: (s, f) => {
        if (mode === "explore") {
          state.selected = { s, f };
          state.highlightPc = FT.pcOf(s, f);
          render(state);
        } else if (mode === "reverse") {
          if (s !== QUESTION.s || state.answer) return;
          const correct = FT.pcOf(s, f) === FT.pcOf(QUESTION.s, QUESTION.f);
          state.answer = { fret: f, correct };
          render(state);
        }
      },
    });
  }

  function render(state) {
    document.body.dataset.mode = state.mode;
    $all("[data-mode]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.mode === state.mode ? "true" : "false");
    });
    $all("[data-show]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.show === state.showNotes ? "true" : "false");
    });

    const prompt = $("#prompt");
    const hint = $("#hint");
    const feedback = $("#feedback");
    const readout = $("#readout");
    if (state.mode === "explore") {
      if (prompt) prompt.textContent = "Tap any fret to see and hear its note.";
      if (hint) hint.textContent = "Standard tuning · frets 0 to 15";
      if (readout) {
        readout.textContent = state.selected
          ? FT.STRING_NAMES[state.selected.s] + " string, " + (state.selected.f === 0 ? "open" : "fret " + state.selected.f) + " · " + FT.noteLabel(FT.pcOf(state.selected.s, state.selected.f), spelling())
          : "Every occurrence of a tapped note lights up across the neck.";
      }
    } else if (state.mode === "quiz") {
      if (prompt) prompt.textContent = "Which note is on the " + FT.STRING_NAMES[QUESTION.s] + " string, fret " + QUESTION.f + "?";
      if (hint) hint.textContent = "Name the note · all strings · frets 0 to 15";
      if (readout) readout.textContent = "Score 11/13 · Streak 4 · Best 9";
    } else {
      if (prompt) prompt.textContent = "Tap " + FT.noteLabel(FT.pcOf(QUESTION.s, QUESTION.f), spelling()) + " on the " + FT.STRING_NAMES[QUESTION.s] + " string.";
      if (hint) hint.textContent = "Find the fret · only the named string counts";
      if (readout) readout.textContent = "Score 11/13 · Streak 4 · Best 9";
    }

    if (feedback) {
      if (!state.answer) {
        feedback.textContent = state.mode === "quiz" ? "Choose the note. The marked fret stays in view." : state.mode === "reverse" ? "Tap a fret on the highlighted string." : "";
        feedback.dataset.tone = "";
      } else if (state.answer.correct) {
        feedback.textContent = "Correct. " + FT.STRING_NAMES[QUESTION.s] + " string, fret " + QUESTION.f + " is " + FT.noteLabel(FT.pcOf(QUESTION.s, QUESTION.f), spelling()) + ".";
        feedback.dataset.tone = "good";
      } else {
        feedback.textContent = "The answer is " + FT.noteLabel(FT.pcOf(QUESTION.s, QUESTION.f), spelling()) + ". " + FT.STRING_NAMES[QUESTION.s] + " string, fret " + QUESTION.f + ".";
        feedback.dataset.tone = "bad";
      }
    }

    $all("[data-pc]").forEach((btn) => {
      btn.classList.remove("is-correct", "is-wrong");
      if (state.mode === "quiz" && state.answer) {
        const pc = Number(btn.dataset.pc);
        if (pc === FT.pcOf(QUESTION.s, QUESTION.f)) btn.classList.add("is-correct");
        else if (pc === state.answer.pc) btn.classList.add("is-wrong");
      }
    });

    const answers = $("#answers");
    if (answers) answers.hidden = state.mode !== "quiz";
    const explore = $("#explore-controls");
    if (explore) explore.hidden = state.mode !== "explore";
    const train = $("#train-controls");
    if (train) train.hidden = state.mode === "explore";

    mount(state);
  }

  function boot() {
    const state = {
      mode: document.body.dataset.startMode || "quiz",
      showNotes: "all",
      selected: { s: 2, f: 5 },
      highlightPc: null,
      answer: null,
    };

    $all("[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.mode = btn.dataset.mode;
        state.answer = null;
        render(state);
      });
    });
    $all("[data-show]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.showNotes = btn.dataset.show;
        render(state);
      });
    });
    $all("[data-pc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.mode !== "quiz" || state.answer) return;
        const pc = Number(btn.dataset.pc);
        state.answer = { pc, correct: pc === FT.pcOf(QUESTION.s, QUESTION.f) };
        render(state);
      });
    });
    const next = $("#next");
    if (next) next.addEventListener("click", () => {
      state.answer = null;
      render(state);
    });
    const flats = $("#flats");
    if (flats) flats.addEventListener("click", () => {
      document.body.dataset.spelling = document.body.dataset.spelling === "both" ? "sharps" : "both";
      flats.setAttribute("aria-pressed", document.body.dataset.spelling === "both" ? "true" : "false");
      render(state);
    });
    const metro = $("#metro-toggle");
    if (metro) metro.addEventListener("click", () => {
      const on = metro.getAttribute("aria-pressed") !== "true";
      metro.setAttribute("aria-pressed", on ? "true" : "false");
      metro.textContent = on ? "Stop" : "Play";
      document.body.classList.toggle("metro-on", on);
    });
    const sheet = $("#sheet-toggle");
    if (sheet) sheet.addEventListener("click", () => {
      document.body.classList.toggle("sheet-open");
    });

    window.addEventListener("resize", () => render(state));
    render(state);
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
