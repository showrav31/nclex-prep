/* Acid-base balance as a see-saw: carbon dioxide (the lungs) on the left, bicarbonate (the kidneys) on the right, and a pointer for
   acid or alkaline. The side that goes down is the side the blood moves to: left = acid, right = alkaline. A step called
   compensation brings the beam part of the way back. Words only: the normal ranges come from the reference data table below. */
(function () {
"use strict";
/* for each view: how much carbon dioxide and bicarbonate (1 = usual), and the tilt (+1 acid, -1 alkaline) */
const START = { normal: [1, 1, 0], "resp-acid": [1.5, 1, 1], "resp-alk": [0.55, 1, -1], "met-acid": [1, 0.55, 1], "met-alk": [1, 1.5, -1] };
const DONE = { "resp-acid": [1.5, 1.35, 0.4], "resp-alk": [0.55, 0.75, -0.4], "met-acid": [0.7, 0.55, 0.4], "met-alk": [1.3, 1.5, -0.4] };

function lungs(F, x, y) {
  return `<path d="M${x - 4},${y - 24}v14" stroke="${F.c("grey")}" stroke-width="5" fill="none"/>` +
    [-1, 1].map(s => `<path d="M${x - 4 + s * 4},${y - 12}c${s * 20},-6 ${s * 28},18 ${s * 24},38c${s * -6},8 ${s * -22},6 ${s * -24},-4z" fill="${F.c("pink")}"/>`).join("");
}
function kidneys(F, x, y) {
  return [-1, 1].map(s => `<path d="M${x + s * 6},${y - 16}c${s * 22},-8 ${s * 30},30 ${s * 12},40c${s * -10},6 ${s * -18},-4 ${s * -10},-14c${s * 4},-6 ${s * 2},-10 ${s * -2},-14c${s * -4},-4 ${s * -4},-9 0,-12z" fill="${F.c("muscle")}"/>`).join("");
}

window.VIZ.add("vz-acidbase", {
  svg(s, F) {
    const comp = s.step && s.step.comp, [co2, hco3, tilt] = (comp && DONE[s.view]) || START[s.view] || START.normal;
    const d = tilt * 30, ly = 190 + d, ry = 190 - d, x = 170 - tilt * 104;
    /* pH scale */
    let out = `<rect x="26" y="44" width="96" height="16" rx="8" fill="${F.c("rose")}"/><rect x="122" y="44" width="96" height="16" fill="${F.c("green")}"/><rect x="218" y="44" width="96" height="16" rx="8" fill="${F.c("violet")}"/>`;
    out += F.text(58, 76, "Acid") + F.text(170, 76, "Normal") + F.text(276, 76, "Alkaline");
    out += F.part("ph", `<path d="M${x - 11},24h22l-11,19z" fill="${F.c("hl")}" stroke="currentColor" stroke-width="1.5"/><rect x="${x - 22}" y="20" width="44" height="34" fill="transparent"/>`);
    /* beam and pans */
    out += F.part("beam", `<path d="M58,${ly}L282,${ry}" stroke="${F.c("steel")}" stroke-width="9" stroke-linecap="round" fill="none"/><path d="M170,190l24,46h-48z" fill="${F.c("steel")}"/>`);
    const block = (id, cx, by, amount, color, name) => {
      const h = 24 + amount * 30, arrow = amount > 1.05 ? " ↑" : amount < 0.95 ? " ↓" : "";
      return F.part(id, `<rect x="${cx - 36}" y="${by - 6 - h}" width="72" height="${h}" rx="8" fill="${F.c(color)}"/>` + (s.quiz ? "" : F.text(cx, by - 6 - h / 2 + 5, name + arrow, { cls: "vzon" })));
    };
    out += block("co2", 62, ly, co2, "blue", "CO₂") + block("hco3", 278, ry, hco3, "green", "HCO₃⁻");
    out += F.part("lungs", lungs(F, 66, 284)) + F.part("kidneys", kidneys(F, 274, 282));
    out += F.label("lungs", 66, 334) + F.label("kidneys", 274, 334);
    out += F.label("co2", 62, ly + 22, { wrap: 12 }) + F.label("hco3", 278, ry + 22, { wrap: 12 });
    out += F.label("ph", 170, 100, { to: [x, 56] });
    return F.svg(340, 356, out);
  }
});
})();
