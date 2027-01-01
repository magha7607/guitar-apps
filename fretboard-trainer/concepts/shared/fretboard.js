/* High-fidelity SVG fretboard used by the Phase 1 concept mockups. */
(function () {
  const NS = "http://www.w3.org/2000/svg";

  function el(name, attrs, parent) {
    const node = document.createElementNS(NS, name);
    if (attrs) {
      Object.keys(attrs).forEach((k) => {
        if (attrs[k] !== undefined && attrs[k] !== null) node.setAttribute(k, String(attrs[k]));
      });
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function uid(prefix) {
    return prefix + "-" + Math.random().toString(36).slice(2, 8);
  }

  function woodStops(theme) {
    if (theme === "modern") {
      return [
        ["0", "#c4a574"],
        ["0.18", "#d7bc8d"],
        ["0.5", "#e2c99a"],
        ["0.82", "#d2b484"],
        ["1", "#b89568"],
      ];
    }
    if (theme === "lab") {
      return [
        ["0", "#1a1410"],
        ["0.12", "#2a1c14"],
        ["0.5", "#3a2618"],
        ["0.88", "#241810"],
        ["1", "#120e0c"],
      ];
    }
    return [
      ["0", "#3a2114"],
      ["0.1", "#5a3320"],
      ["0.48", "#7a4528"],
      ["0.9", "#5c3420"],
      ["1", "#2e1a10"],
    ];
  }

  FT.mountFretboard = function (root, options) {
    const opts = Object.assign(
      {
        orientation: "horizontal",
        theme: "studio",
        frets: FT.FRETS.slice(),
        showNotes: "all",
        spelling: "sharps",
        selected: null,
        highlightPc: null,
        target: null,
        marks: {},
        dimStrings: null,
        range: null,
        questionMark: false,
        onTap: null,
      },
      options || {}
    );

    const id = uid("neck");
    const horizontal = opts.orientation === "horizontal";
    const frets = opts.frets;
    const n = frets.length;

    const W = horizontal ? 1280 : 360;
    const H = horizontal ? 340 : 28 + n * (n > 10 ? 46 : 50) + 10;
    const svg = el("svg", {
      viewBox: "0 0 " + W + " " + H,
      width: "100%",
      height: "100%",
      role: "img",
      "aria-label": "Guitar fretboard, frets " + frets[0] + " to " + frets[frets.length - 1],
    });
    svg.style.display = "block";
    svg.style.width = "100%";
    svg.style.height = "auto";
    svg.style.touchAction = "manipulation";
    svg.style.userSelect = "none";

    const defs = el("defs", null, svg);
    const wood = el("linearGradient", { id: id + "-wood", x1: "0", y1: "0", x2: horizontal ? "0" : "1", y2: horizontal ? "1" : "0" }, defs);
    woodStops(opts.theme).forEach(([o, c]) => el("stop", { offset: o, "stop-color": c }, wood));

    const metal = el("linearGradient", { id: id + "-metal", x1: "0", y1: "0", x2: horizontal ? "0" : "1", y2: horizontal ? "1" : "0" }, defs);
    [
      ["0", "#6d7276"],
      ["0.28", "#f4f1ea"],
      ["0.55", "#c5c8ca"],
      ["1", "#5c6164"],
    ].forEach(([o, c]) => el("stop", { offset: o, "stop-color": c }, metal));

    const pearl = el("radialGradient", { id: id + "-pearl", cx: "38%", cy: "32%", r: "70%" }, defs);
    [
      ["0", "#fffdf6"],
      ["0.55", "#f0e4c8"],
      ["1", "#cbb892"],
    ].forEach(([o, c]) => el("stop", { offset: o, "stop-color": c }, pearl));

    const nutg = el("linearGradient", { id: id + "-nut", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
    el("stop", { offset: "0", "stop-color": "#fff8e8" }, nutg);
    el("stop", { offset: "1", "stop-color": "#e4d3ae" }, nutg);

    const filter = el("filter", { id: id + "-grain", x: "0", y: "0", width: "100%", height: "100%" }, defs);
    el("feTurbulence", { type: "fractalNoise", baseFrequency: horizontal ? "0.9 0.04" : "0.04 0.9", numOctaves: "4", seed: "7", result: "n" }, filter);
    el("feColorMatrix", { type: "matrix", values: "0 0 0 0 0.18  0 0 0 0 0.09  0 0 0 0 0.04  0 0 0 0.28 0" }, filter);

    const glow = el("filter", { id: id + "-glow", x: "-40%", y: "-40%", width: "180%", height: "180%" }, defs);
    el("feGaussianBlur", { stdDeviation: "3.5", result: "b" }, glow);
    el("feMerge", null, glow).appendChild(el("feMergeNode", { in: "b" }));
    glow.lastChild.appendChild(el("feMergeNode", { in: "SourceGraphic" }));

    let board, nutRect, stringPos, fretPos, cellCenter, labelPos;

    if (horizontal) {
      const left = 78;
      const right = W - 18;
      const top = 36;
      const bottom = H - 36;
      const openW = 70;
      const nutX = left + openW;
      const playW = right - nutX;
      const fw = playW / (frets[frets.length - 1] === 0 ? 1 : frets.filter((f) => f > 0).length || 1);
      const gap = (bottom - top) / 6;
      const sy = (s) => top + gap * (5 - s + 0.5);
      const hasOpen = frets[0] === 0;
      const fx = (f) => {
        if (f === 0) return left + openW / 2;
        const idx = frets.filter((x) => x > 0).indexOf(f);
        return nutX + fw * (idx + 0.5);
      };
      const fretLine = (f) => {
        if (f === 0) return nutX;
        const idx = frets.filter((x) => x > 0).indexOf(f);
        return nutX + fw * (idx + 1);
      };

      board = { left, right, top, bottom, nutX, openW, fw, gap };
      el("rect", { x: left - 10, y: top - 10, width: right - left + 20, height: bottom - top + 20, rx: 10, fill: opts.theme === "modern" ? "#2a241c" : "#120e0c" }, svg);
      el("rect", { x: left, y: top, width: right - left, height: bottom - top, fill: "url(#" + id + "-wood)" }, svg);
      el("rect", { x: left, y: top, width: right - left, height: bottom - top, filter: "url(#" + id + "-grain)", opacity: opts.theme === "modern" ? 0.18 : 0.45 }, svg);

      if (hasOpen) {
        el("rect", { x: left, y: top, width: openW, height: bottom - top, fill: opts.theme === "modern" ? "#b08958" : "#2a1a12" }, svg);
      }

      frets.forEach((f) => {
        const single = FT.MARKERS.includes(f);
        if (!single && f !== 12) return;
        const x = fx(f);
        const ys = f === 12 ? [(sy(1) + sy(2)) / 2, (sy(3) + sy(4)) / 2] : [(sy(2) + sy(3)) / 2];
        ys.forEach((y) => {
          el("circle", { cx: x, cy: y + 1.2, r: 8.5, fill: "#1a100a", opacity: 0.35 }, svg);
          el("circle", { cx: x, cy: y, r: 8.2, fill: "url(#" + id + "-pearl)", stroke: "#d8c49a", "stroke-width": 0.8 }, svg);
        });
      });

      frets.filter((f) => f > 0).forEach((f) => {
        const x = fretLine(f) - (f === frets[frets.length - 1] ? fw : 0);
        const lineX = f === frets[frets.length - 1] && frets.indexOf(f) === frets.length - 1 ? nutX + fw * frets.filter((z) => z > 0).length : fretLine(f);
        el("rect", { x: lineX - 2.2, y: top, width: 4.4, height: bottom - top, fill: "url(#" + id + "-metal)" }, svg);
      });

      if (hasOpen) {
        el("rect", { x: nutX - 5, y: top - 3, width: 10, height: bottom - top + 6, rx: 1.5, fill: "url(#" + id + "-nut)", stroke: "#cbb892", "stroke-width": 0.8 }, svg);
      } else {
        el("rect", { x: left, y: top, width: 4, height: bottom - top, fill: "url(#" + id + "-metal)" }, svg);
      }

      if (opts.range) {
        frets.forEach((f) => {
          if (f >= opts.range[0] && f <= opts.range[1]) return;
          const x0 = f === 0 ? left : fretLine(f) - fw;
          const w = f === 0 ? openW : fw;
          el("rect", { x: x0, y: top, width: w, height: bottom - top, fill: "#0b0c0e", opacity: 0.38, "pointer-events": "none" }, svg);
        });
      }

      [0, 1, 2, 3, 4, 5].forEach((s) => {
        const y = sy(s);
        const active = opts.dimStrings ? opts.dimStrings[s] : true;
        const wound = s < 4;
        const color = opts.theme === "modern" ? (wound ? "#8a6a3e" : "#6d7276") : wound ? "#e2c79a" : "#eceeef";
        el("line", { x1: left, y1: y + 1.1, x2: right, y2: y + 1.1, stroke: "#1a100a", "stroke-width": FT.STRING_WIDTH[s] + 1.4, opacity: 0.45 }, svg);
        el("line", {
          x1: left,
          y1: y,
          x2: right,
          y2: y,
          stroke: active ? color : "#8a8074",
          "stroke-width": FT.STRING_WIDTH[s],
          "stroke-linecap": "round",
          opacity: active ? 1 : 0.35,
        }, svg);
        if (wound) {
          el("line", {
            x1: left,
            y1: y,
            x2: right,
            y2: y,
            stroke: opts.theme === "modern" ? "#5c4528" : "#8d704e",
            "stroke-width": FT.STRING_WIDTH[s] * 0.62,
            "stroke-dasharray": "1.1 2.6",
            opacity: active ? 0.7 : 0.25,
          }, svg);
        }
        el("text", {
          x: left - 16,
          y: y,
          "text-anchor": "end",
          "dominant-baseline": "central",
          fill: opts.theme === "modern" ? "#3a342c" : "#f5f2eb",
          "font-family": "DM Sans, Manrope, sans-serif",
          "font-size": 12,
          "font-weight": 600,
        }, svg).textContent = FT.STRING_SHORT[s];
      });

      frets.forEach((f) => {
        const marked = FT.MARKERS.includes(f) || f === 12;
        el("text", {
          x: fx(f),
          y: H - 12,
          "text-anchor": "middle",
          fill: opts.theme === "modern" ? (marked ? "#1d1d1f" : "#6e6e73") : marked ? "#f5f2eb" : "#9aa0a6",
          "font-family": "IBM Plex Mono, ui-monospace, monospace",
          "font-size": 11,
          "font-weight": marked ? 600 : 400,
        }, svg).textContent = String(f);
      });

      stringPos = sy;
      fretPos = fx;
      cellCenter = (s, f) => ({ x: fx(f), y: sy(s) });
    } else {
      const left = 34;
      const right = W - 10;
      const header = 28;
      const rh = (H - header - 8) / n;
      const nutY = header + (frets[0] === 0 ? rh : 0);
      const cw = (right - left) / 6;
      const sx = (s) => left + cw * (s + 0.5);
      const topOf = (f) => header + frets.indexOf(f) * rh;
      const cy = (f) => topOf(f) + rh * (f === 0 ? 0.5 : 0.62);
      const bottom = header + n * rh;

      el("rect", { x: left - 6, y: header - 6, width: right - left + 12, height: bottom - header + 12, rx: 10, fill: opts.theme === "modern" ? "#2a241c" : "#120e0c" }, svg);
      el("rect", { x: left, y: header, width: right - left, height: bottom - header, fill: "url(#" + id + "-wood)" }, svg);
      el("rect", { x: left, y: header, width: right - left, height: bottom - header, filter: "url(#" + id + "-grain)", opacity: opts.theme === "modern" ? 0.18 : 0.45 }, svg);

      if (frets[0] === 0) {
        el("rect", { x: left, y: header, width: right - left, height: rh, fill: opts.theme === "modern" ? "#b08958" : "#2a1a12" }, svg);
        el("rect", { x: left - 1, y: nutY - 5, width: right - left + 2, height: 10, rx: 1.5, fill: "url(#" + id + "-nut)", stroke: "#cbb892", "stroke-width": 0.8 }, svg);
      }

      frets.forEach((f) => {
        const single = FT.MARKERS.includes(f);
        if (!single && f !== 12) return;
        const y = topOf(f) + 12;
        const xs = f === 12 ? [(sx(1) + sx(2)) / 2, (sx(3) + sx(4)) / 2] : [(sx(2) + sx(3)) / 2];
        xs.forEach((x) => {
          el("circle", { cx: x, cy: y, r: 7.4, fill: "url(#" + id + "-pearl)", stroke: "#d8c49a", "stroke-width": 0.8 }, svg);
        });
      });

      frets.forEach((f) => {
        if (f === 0) return;
        const y = topOf(f) + rh;
        el("rect", { x: left, y: y - 2.1, width: right - left, height: 4.2, fill: "url(#" + id + "-metal)" }, svg);
      });

      if (opts.range) {
        frets.forEach((f) => {
          if (f >= opts.range[0] && f <= opts.range[1]) return;
          el("rect", { x: left, y: topOf(f), width: right - left, height: rh, fill: "#0b0c0e", opacity: 0.38, "pointer-events": "none" }, svg);
        });
      }

      [0, 1, 2, 3, 4, 5].forEach((s) => {
        const x = sx(s);
        const active = opts.dimStrings ? opts.dimStrings[s] : true;
        const wound = s < 4;
        const color = opts.theme === "modern" ? (wound ? "#8a6a3e" : "#6d7276") : wound ? "#e2c79a" : "#eceeef";
        el("line", { x1: x + 1, y1: header, x2: x + 1, y2: bottom, stroke: "#1a100a", "stroke-width": FT.STRING_WIDTH[s] + 1.3, opacity: 0.45 }, svg);
        el("line", {
          x1: x,
          y1: header,
          x2: x,
          y2: bottom,
          stroke: active ? color : "#8a8074",
          "stroke-width": FT.STRING_WIDTH[s],
          "stroke-linecap": "round",
          opacity: active ? 1 : 0.35,
        }, svg);
        if (wound) {
          el("line", {
            x1: x,
            y1: header,
            x2: x,
            y2: bottom,
            stroke: opts.theme === "modern" ? "#5c4528" : "#8d704e",
            "stroke-width": FT.STRING_WIDTH[s] * 0.62,
            "stroke-dasharray": "1.1 2.6",
            opacity: active ? 0.7 : 0.25,
          }, svg);
        }
        el("text", {
          x: x,
          y: 16,
          "text-anchor": "middle",
          fill: opts.theme === "modern" ? "#3a342c" : "#f5f2eb",
          "font-family": "DM Sans, Manrope, sans-serif",
          "font-size": 11,
          "font-weight": 600,
        }, svg).textContent = FT.STRING_SHORT[s];
      });

      frets.forEach((f) => {
        const marked = FT.MARKERS.includes(f) || f === 12;
        el("text", {
          x: left - 8,
          y: cy(f),
          "text-anchor": "end",
          "dominant-baseline": "central",
          fill: opts.theme === "modern" ? (marked ? "#1d1d1f" : "#6e6e73") : marked ? "#f5f2eb" : "#9aa0a6",
          "font-family": "IBM Plex Mono, ui-monospace, monospace",
          "font-size": 11,
          "font-weight": marked ? 600 : 400,
        }, svg).textContent = String(f);
      });

      cellCenter = (s, f) => ({ x: sx(s), y: cy(f) });
      board = { left, right, header, rh, cw, topOf, bottom };
    }

    function labelFor(s, f) {
      const pc = FT.pcOf(s, f);
      if (opts.questionMark && opts.target && opts.target.s === s && opts.target.f === f) return "?";
      if (opts.marks[s + "-" + f] && opts.marks[s + "-" + f].label) return opts.marks[s + "-" + f].label;
      if (opts.showNotes === "none") {
        if (opts.selected && opts.selected.s === s && opts.selected.f === f) return FT.noteLabel(pc, opts.spelling);
        return "";
      }
      if (opts.showNotes === "natural" && !FT.NATURAL[pc]) return "";
      if (opts.highlightPc !== null && opts.highlightPc !== undefined && pc !== opts.highlightPc && opts.showNotes !== "all") return "";
      return FT.noteLabel(pc, opts.spelling);
    }

    function markKind(s, f) {
      const key = s + "-" + f;
      if (opts.marks[key]) return opts.marks[key].kind;
      if (opts.target && opts.target.s === s && opts.target.f === f) return "target";
      if (opts.selected && opts.selected.s === s && opts.selected.f === f) return "selected";
      if (opts.highlightPc !== null && opts.highlightPc !== undefined && FT.pcOf(s, f) === opts.highlightPc) return "highlight";
      return "none";
    }

    const colors = {
      studio: { bone: "#f3ead6", ink: "#2a1c12", target: "#d8ab63", selected: "#d8ab63", highlight: "#38d9b4", correct: "#2f9e6b", wrong: "#c4534a" },
      modern: { bone: "#fffdf8", ink: "#1d1d1f", target: "#0071e3", selected: "#0071e3", highlight: "#0071e3", correct: "#248a3d", wrong: "#d70015" },
      lab: { bone: "#e8eef2", ink: "#101418", target: "#38d9b4", selected: "#38d9b4", highlight: "#38d9b4", correct: "#38d9b4", wrong: "#ff6b6b" },
    }[opts.theme];

    frets.forEach((f) => {
      [0, 1, 2, 3, 4, 5].forEach((s) => {
        const label = labelFor(s, f);
        const kind = markKind(s, f);
        if (!label && kind === "none") return;
        const c = cellCenter(s, f);
        const r = horizontal ? 13 : 14;
        const fill = kind === "none" ? colors.bone : colors[kind] || colors.target;
        const text = kind === "none" ? colors.ink : "#ffffff";
        if (kind !== "none" && opts.theme === "lab") {
          el("circle", { cx: c.x, cy: c.y, r: r + 6, fill: fill, opacity: 0.22, filter: "url(#" + id + "-glow)" }, svg);
        }
        if (kind !== "none") {
          el("circle", { cx: c.x, cy: c.y, r: r + 3.5, fill: "none", stroke: fill, "stroke-width": 2, opacity: 0.9 }, svg);
        }
        el("circle", { cx: c.x, cy: c.y + 1.2, r: r, fill: "#1a100a", opacity: 0.35 }, svg);
        el("circle", { cx: c.x, cy: c.y, r: r, fill: fill, stroke: kind === "none" ? "rgba(40,24,14,.45)" : "#ffffff", "stroke-width": kind === "none" ? 0.8 : 1.2 }, svg);
        const parts = String(label).split("/");
        if (parts.length === 2) {
          const t = el("text", { x: c.x, y: c.y, "text-anchor": "middle", fill: text, "font-family": "DM Sans, Manrope, sans-serif", "font-size": 9, "font-weight": 700 }, svg);
          el("tspan", { x: c.x, dy: "-0.45em" }, t).textContent = parts[0];
          el("tspan", { x: c.x, dy: "1.05em" }, t).textContent = parts[1];
        } else {
          el("text", {
            x: c.x,
            y: c.y + 0.5,
            "text-anchor": "middle",
            "dominant-baseline": "central",
            fill: text,
            "font-family": "DM Sans, Manrope, sans-serif",
            "font-size": label === "?" ? 16 : 11,
            "font-weight": 700,
          }, svg).textContent = label;
        }
      });
    });

    frets.forEach((f) => {
      [0, 1, 2, 3, 4, 5].forEach((s) => {
        let x, y, w, h;
        if (horizontal) {
          const fw = f === 0 ? board.openW : board.fw;
          x = f === 0 ? board.left : board.nutX + board.fw * frets.filter((z) => z > 0).indexOf(f);
          y = board.top + board.gap * (5 - s);
          w = fw;
          h = board.gap;
        } else {
          x = board.left + board.cw * s;
          y = board.topOf(f);
          w = board.cw;
          h = board.rh;
        }
        const hit = el("rect", {
          x, y, width: w, height: h,
          fill: "transparent",
          role: "button",
          tabindex: 0,
          "aria-label": FT.STRING_NAMES[s] + " string, fret " + f + ", " + FT.noteLabel(FT.pcOf(s, f), "sharps"),
        }, svg);
        hit.style.cursor = "pointer";
        const fire = () => opts.onTap && opts.onTap(s, f);
        hit.addEventListener("click", fire);
        hit.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fire();
          }
        });
      });
    });

    root.innerHTML = "";
    root.appendChild(svg);
    return svg;
  };
})();
