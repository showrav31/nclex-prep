/* What high and low potassium, calcium and magnesium do, on a body map. The affected areas of the chosen view are coloured; a step
   picks one out. Rhythm strips (js/ecg.js) are shown under the picture only where the app already draws that rhythm. */
(function () {
"use strict";
const AFFECTS = {
  "k-high": ["muscle", "nerves", "heart", "gut"], "k-low": ["muscle", "heart", "gut", "reflex"],
  "ca-high": ["brain", "muscle", "heart", "gut", "kidneys"], "ca-low": ["nerves", "muscle", "heart", "airway"],
  "mg-high": ["reflex", "brain", "heart", "airway"], "mg-low": ["reflex", "nerves", "heart", "brain"]
};

window.VIZ.add("vz-electrolytes", {
  svg(s, F) {
    const on = new Set(AFFECTS[s.view] || []), col = (id, base) => on.has(id) ? F.c(base) : F.c("grey");
    const skin = F.c("skin");
    let out = `<g fill="${skin}" opacity=".55"><circle cx="170" cy="50" r="34"/><path d="M158,80h24v14l44,10c10,4 14,10 16,20l18,112c2,12 -16,16 -19,4l-20,-96v60l6,44c3,14 -2,26 -6,40l-8,128c0,14 -26,14 -27,0l-6,-112h-4l-6,112c-1,14 -27,14 -27,0l-8,-128c-4,-14 -9,-26 -6,-40l6,-44v-60l-20,96c-3,12 -21,8 -19,-4l18,-112c2,-10 6,-16 16,-20l44,-10z"/></g>`;
    out += F.part("brain", `<path d="M146,44c0,-22 48,-24 50,-2c10,6 4,24 -10,22c-8,8 -26,6 -30,-2c-14,2 -18,-12 -10,-18z" fill="${col("brain", "pink")}"/>`);
    out += F.part("airway", `<path d="M170,78v44M170,122l-16,14M170,122l16,14" stroke="${col("airway", "blue")}" stroke-width="7" fill="none" stroke-linecap="round"/>`);
    out += F.part("nerves", `<path d="M170,92v128M170,110l-42,14l-16,62l-10,40M170,110l42,14l16,62l10,40M170,220l-20,60M170,220l20,60" stroke="${col("nerves", "signal")}" stroke-width="3" fill="none" stroke-dasharray="7 4"/>`);
    out += F.part("heart", `<path d="M180,168c-30,-18 -30,-44 -10,-44c6,0 10,4 12,9c2,-5 8,-9 14,-9c20,2 14,30 -16,44z" fill="${col("heart", "red")}"/>`);
    out += F.part("kidneys", `<ellipse cx="146" cy="196" rx="9" ry="15" fill="${col("kidneys", "muscle")}"/><ellipse cx="196" cy="196" rx="9" ry="15" fill="${col("kidneys", "muscle")}"/>`);
    out += F.part("gut", `<path d="M150,214c14,-8 30,8 42,0M150,228c14,-8 30,8 42,0M154,242c12,-8 24,8 34,0" stroke="${col("gut", "peach")}" stroke-width="9" fill="none" stroke-linecap="round"/>`);
    out += F.part("muscle", `<ellipse cx="117" cy="150" rx="9" ry="28" transform="rotate(12 117 150)" fill="${col("muscle", "muscle")}"/><ellipse cx="150" cy="306" rx="12" ry="34" transform="rotate(5 150 306)" fill="${col("muscle", "muscle")}"/><ellipse cx="190" cy="306" rx="12" ry="34" transform="rotate(-5 190 306)" fill="${col("muscle", "muscle")}"/>`);
    if (on.has("reflex")) out += F.part("reflex", `<circle cx="151" cy="366" r="12" fill="${col("reflex", "violet")}"/><circle cx="189" cy="366" r="12" fill="${col("reflex", "violet")}"/>`);
    out += F.label("brain", 56, 30, { to: [150, 44] }) + F.label("airway", 284, 62, { to: [173, 96] });
    out += F.label("nerves", 50, 96, { to: [140, 120] }) + F.label("heart", 290, 120, { to: [192, 140] });
    out += F.label("muscle", 42, 242, { to: [112, 168] }) + F.label("kidneys", 296, 192, { to: [204, 196] });
    out += F.label("gut", 292, 250, { to: [192, 232] }) + F.label("reflex", 56, 388, { to: [142, 368] });
    return F.svg(340, 432, out);
  },
  below(s) {
    const v = s.viewData;
    if (!v || !v.ecg) return "";
    return `<div class="vzecgbox">${ecgSvg({ rhythm: v.ecg.rhythm, rate: v.ecg.rate, seconds: 4 })}<p class="note">${esc(v.ecg.note)}</p></div>`;
  }
});
})();
