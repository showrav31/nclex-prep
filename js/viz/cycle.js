/* One heartbeat: filling, the squeeze of the atria, the squeeze of the ventricles and the relaxation, with the valves and what the two
   blood pressure numbers mean. The ECG beat underneath (js/ecg.js) marks where in the beat the picture is. */
(function () {
"use strict";
/* phase: av = inlet valves open, out = outlet valves open, a / v = atria / ventricles squeezing, wave = part of the ECG beat */
const PHASES = {
  fill: { av: true, out: false, a: 0, v: 0, wave: [0.72, 1.0] },
  atria: { av: true, out: false, a: 1, v: 0, wave: [0.06, 0.26] },
  close: { av: false, out: false, a: 0, v: 0.5, wave: [0.30, 0.40] },
  eject: { av: false, out: true, a: 0, v: 1, wave: [0.40, 0.66] },
  relax: { av: false, out: false, a: 0, v: 0, wave: [0.66, 0.74] },
  bp: { av: false, out: true, a: 0, v: 1, wave: [0.40, 0.66] }
};
const ORDER = ["fill", "atria", "close", "eject", "relax"];

window.VIZ.add("vz-cycle", {
  svg(s, F) {
    const key = (s.step && s.step.phase) || "fill";
    const chamber = (cls, x, y, rx, ry, col) => `<ellipse class="${cls}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${F.c(col)}" style="transform-box:fill-box;transform-origin:center"/>`;
    let out = F.part("artery", `<path d="M92,206V70c0,-34 -40,-40 -52,-14M188,206V70c0,-34 40,-40 52,-14" stroke="${F.c("red")}" stroke-width="16" fill="none" stroke-linecap="round" opacity=".8"/>`);
    out += F.part("atria", chamber("vza", 62, 128, 46, 34, "blue") + chamber("vza", 218, 128, 46, 34, "red"));
    out += F.part("ventricles", chamber("vzv", 84, 228, 52, 62, "blue") + chamber("vzv", 196, 228, 52, 62, "red"));
    const flap = (x, y, open) => open ? `<path d="M${x - 24},${y}l8,20M${x + 24},${y}l-8,20" />` : `<path d="M${x - 24},${y}l24,8l24,-8" />`;
    const valves = (cls, y, xs, open) => `<g class="${cls}" stroke="${F.c("valve")}" stroke-width="7" fill="none" stroke-linecap="round">${xs.map(x => flap(x, y, open)).join("")}</g>` + xs.map(x => `<rect x="${x - 28}" y="${y - 8}" width="56" height="34" fill="transparent"/>`).join("");
    const p = PHASES[key];
    out += F.part("av", valves("vzav-open", 164, [66, 214], true) + valves("vzav-shut", 164, [66, 214], false));
    const outlet = (cls, open) => `<g class="${cls}" stroke="${F.c("valve")}" stroke-width="6" fill="none" stroke-linecap="round">${[92, 188].map(x => open ? `<path d="M${x - 10},128l3,-20M${x + 10},128l-3,-20"/>` : `<path d="M${x - 10},118l10,7l10,-7"/>`).join("")}</g>`;
    out += F.part("outlet", outlet("vzout-open", true) + outlet("vzout-shut", false) + [92, 188].map(x => `<rect x="${x - 16}" y="100" width="32" height="34" fill="transparent"/>`).join(""));
    const gauge = (id, y, col, on, word) => F.part(id, `<rect x="262" y="${y}" width="66" height="62" rx="12" fill="${F.c(col)}" opacity="${on ? ".65" : ".18"}" stroke="${F.c(col)}" stroke-width="${on ? 4 : 1}"/>` + F.text(295, y + 35, word));
    out += gauge("systolic", 96, "rose", p.v === 1, "squeeze") + gauge("diastolic", 214, "blue", p.v === 0, "rest");
    out += F.label("artery", 140, 20, { to: [96, 56] }) + F.label("atria", 30, 58, { to: [44, 108], wrap: 8 }) + F.label("ventricles", 140, 312, { to: [110, 276] });
    out += F.label("outlet", 140, 66, { to: [94, 122], wrap: 8 }) + F.label("av", 140, 148, { to: [90, 170], wrap: 7 });
    out += F.label("systolic", 296, 180, { wrap: 11 }) + F.label("diastolic", 296, 298, { wrap: 11 });
    return F.svg(340, 332, out);
  },
  /* without a step the beat goes round by itself; a step stays in its own phase */
  anim(svg, t, s) {
    const key = (s.step && s.step.phase) || (t === null ? "fill" : ORDER[Math.floor(t / 1.6) % ORDER.length]), p = PHASES[key];
    const beat = t === null || !s.step ? 0 : Math.max(0, Math.sin(t * 4));
    const set = (sel, k) => svg.querySelectorAll(sel).forEach(e => { e.style.transform = `scale(${k.toFixed(3)})`; });
    set(".vza", 1 - 0.14 * p.a * (1 - 0.4 * beat));
    set(".vzv", 1 - 0.14 * p.v * (1 - 0.4 * beat));
    const see = (sel, on) => { const e = svg.querySelector(sel); if (e) e.style.display = on ? "" : "none"; };
    see(".vzav-open", p.av); see(".vzav-shut", !p.av); see(".vzout-open", p.out); see(".vzout-shut", !p.out);
  },
  below(s) {
    const key = (s.step && s.step.phase) || "", w = key && PHASES[key].wave;
    const m = ecgModel("nsr", 60, 1.4, 3), W = 320, H = 92, X = i => (i / (m.v.length - 1)) * W, Y = v => 62 - v * 46;
    const beat = m.beats[0] !== undefined ? m.beats[0] : 0.4, t0 = beat - 0.36; // the window of one beat
    const d = (a, b) => m.v.map((v, i) => [i, v]).filter(([i]) => { const f = i / m.fs - t0; return f >= a && f <= b; }).map(([i, v], n) => `${n ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join("");
    const whole = m.v.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join("");
    return `<svg class="vzwave" viewBox="0 0 ${W} ${H}" role="img" aria-label="One ECG beat${w ? ", with this part of the beat marked" : ""}"><path class="vzecg" d="${whole}"/>${w ? `<path class="vzecg on" d="${d(w[0], w[1])}"/>` : ""}<text x="6" y="14">ECG</text></svg>`;
  }
});
})();
