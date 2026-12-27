/* What the body does with a medicine (absorb, spread, break down, remove), the highest and lowest levels and the half-life as a curve
   without numbers, and the common reasons a medicine stays too long. */
(function () {
"use strict";
function route(F) {
  const line = d => `<path d="${d}" stroke="${F.c("medicine")}" stroke-width="10" fill="none" opacity=".28" stroke-linecap="round"/>` + F.flow(d, 3, { c: "medicine", speed: 0.3, r: 4.5 });
  let out = line("M70,66C74,110 100,124 120,140") + line("M140,168C130,184 150,190 160,178") + line("M188,140C214,110 232,100 250,92") + line("M186,174C206,200 228,220 246,236") + line("M262,270v40");
  out += F.part("absorb", `<path d="M40,30q56,-18 66,18q4,34 -42,34q-30,0 -26,-20q20,4 22,-10q-4,-14 -20,-22z" fill="${F.c("peach")}"/>`);
  out += F.part("break", `<path d="M96,144q36,-30 82,-8q-4,30 -34,36q-30,14 -48,-4q-10,-12 0,-24z" fill="${F.c("muscle")}"/>`);
  out += F.part("spread", `<circle cx="280" cy="76" r="34" fill="${F.c("red")}" opacity=".75"/><path d="M262,76h8l5,-12l8,24l6,-12h10" stroke="${F.c("flow")}" stroke-width="3" fill="none"/>`);
  out += F.part("remove", `<path d="M258,220c30,-12 44,36 18,56c-14,8 -28,-4 -16,-20c6,-8 2,-14 -4,-20c-6,-6 -6,-12 2,-16z" fill="${F.c("muscle")}"/>`);
  out += `<circle cx="262" cy="326" r="9" fill="${F.c("fluid")}"/>` + F.text(262, 356, "urine or stool");
  out += F.label("absorb", 70, 106, { to: [66, 82] }) + F.label("break", 100, 214, { to: [128, 172], wrap: 12 });
  out += F.label("spread", 274, 140, { to: [280, 108] }) + F.label("remove", 156, 272, { to: [250, 258], wrap: 12 });
  return F.svg(340, 366, out);
}

/* repeated doses: each dose lifts the level, then it falls by the same share in each half-life */
function levels(F) {
  const base = 250, X = t => 24 + t * 96, HALF = 0.7, k = Math.log(2) / HALF;
  let level = 0, d = `M${X(0)},${base}`;
  const peaks = [], troughs = [];
  for (let dose = 0; dose < 3; dose++) {
    const start = level;
    level = start + 100;
    d += `L${X(dose + 0.12)},${base - level}`;
    peaks.push([X(dose + 0.12), base - level]);
    for (let u = 0.15; u <= 1.0001; u += 0.05) d += `L${X(dose + u).toFixed(1)},${(base - level * Math.exp(-k * (u - 0.12))).toFixed(1)}`;
    level *= Math.exp(-k * 0.88);
    troughs.push([X(dose + 1), base - level]);
  }
  let out = F.part("window", `<rect x="24" y="80" width="296" height="120" fill="${F.c("green")}" opacity=".22"/>`);
  out += `<path d="M24,40v${base - 40}h300" stroke="${F.c("grey")}" stroke-width="2" fill="none"/>` + F.text(318, base + 16, "time →", { anchor: "end" }) + F.text(30, 34, "level", { anchor: "start" });
  out += F.part("curve", `<path d="${d}" stroke="${F.c("medicine")}" stroke-width="4" fill="none" stroke-linejoin="round"/><path d="${d}" stroke="transparent" stroke-width="18" fill="none"/>`);
  const [px, py] = peaks[2], [tx, ty] = troughs[1], half = [px + HALF * 96, base - (base - py) / 2];
  out += F.part("peak", `<circle cx="${px}" cy="${py}" r="10" fill="${F.c("caution")}"/>`);
  out += F.part("trough", `<circle cx="${tx}" cy="${ty}" r="10" fill="${F.c("blue")}"/>`);
  out += F.part("half", `<path d="M${px},${py}H${half[0]}V${half[1]}" stroke="${F.c("steel")}" stroke-width="3" stroke-dasharray="6 4" fill="none"/><circle cx="${half[0]}" cy="${half[1]}" r="8" fill="${F.c("steel")}"/>`);
  out += F.label("peak", 196, 40, { to: [px, py - 8] }) + F.label("trough", 150, base + 44, { to: [tx, ty + 8] });
  out += F.label("half", 292, 66, { to: [half[0], py] }) + F.label("window", 68, 66, { to: [56, 98], wrap: 12 }) + F.label("curve", 70, base + 44, { to: [56, 200], wrap: 10 });
  return F.svg(340, base + 70, out);
}

function builds(F) {
  const rows = [["kidney", `<path d="M44,-16c26,-8 34,30 10,42c-12,6 -22,-4 -12,-16c6,-8 -6,-14 -2,-20z" fill="M"/>`, "muscle"], ["liver", `<path d="M24,-8q24,-18 52,-4q-6,26 -30,28q-26,6 -22,-24z" fill="M"/>`, "muscle"],
    ["age", `<circle cx="36" cy="-2" r="11" fill="M"/><circle cx="62" cy="2" r="8" fill="M"/><path d="M36,10v12M62,11v11" stroke="M" stroke-width="7"/>`, "peach"], ["other", `<g transform="rotate(-30 50 0)"><rect x="26" y="-9" width="48" height="18" rx="9" fill="M"/></g><g transform="rotate(35 50 0)"><rect x="30" y="-7" width="40" height="14" rx="7" fill="M" opacity=".6"/></g>`, "medicine"],
    ["flow", `<path d="M50,20c-34,-22 -26,-44 -10,-40q8,2 10,9q2,-7 10,-9c16,-4 24,18 -10,40z" fill="M"/>`, "red"]];
  let out = "";
  rows.forEach(([id, art, c], i) => {
    const y = 6 + i * 62;
    out += F.part(id, `<rect x="6" y="${y}" width="328" height="56" rx="12" fill="${F.c(c)}" fill-opacity=".14" stroke="${F.c(c)}"/><g transform="translate(14 ${y + 28})">${art.replace(/="M"/g, `="${F.c(c)}"`)}</g>`);
    out += F.label(id, 222, y + 27, { wrap: 24 });
  });
  return F.svg(340, 318, out);
}

window.VIZ.add("vz-meds", { svg: (s, F) => s.view === "levels" ? levels(F) : s.view === "builds" ? builds(F) : route(F) });
})();
