/* Blood sugar over time against the usual range (no numbers), with the pancreas, insulin, a body cell and the liver underneath. */
(function () {
"use strict";
const CURVE = {
  how: "M20,120C50,118 66,62 100,60S150,118 180,120S230,104 250,110S300,122 320,118",
  low: "M20,104C70,98 100,112 140,122S200,164 240,170S300,176 320,176",
  high: "M20,112C50,108 70,70 110,52S180,30 220,28S290,30 320,26"
};
window.VIZ.add("vz-glucose", {
  svg(s, F) {
    const d = CURVE[s.view] || CURVE.how;
    let out = F.part("band", `<rect x="14" y="76" width="312" height="60" rx="8" fill="${F.c("green")}" opacity=".25"/>`);
    out += `<path d="M14,16v174h312" stroke="${F.c("grey")}" stroke-width="2" fill="none"/>`;
    out += F.part("curve", `<path d="${d}" stroke="${F.c(s.view === "how" ? "site" : "caution")}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="${d}" stroke="transparent" stroke-width="22" fill="none"/>` + F.flow(d, 1, { speed: 0.14, r: 6, c: "hl" }));
    out += F.text(320, 205, "time →", { anchor: "end" });
    /* the players */
    const off = s.view === "high";
    out += F.part("pancreas", `<path d="M22,262c10,-20 40,-8 58,-14c18,-8 34,-6 36,6c2,14 -18,10 -34,18c-20,10 -52,12 -60,-10z" fill="${F.c("fat")}"/>`);
    out += F.part("insulin", `<g fill="none" stroke="${F.c("violet")}" stroke-width="6" stroke-linecap="round"${off ? ' stroke-dasharray="5 9"' : ""}><circle cx="152" cy="258" r="11"/><path d="M163,258h36M189,258v12M199,258v9"/></g><rect x="136" y="240" width="72" height="38" fill="transparent"/>`);
    out += F.part("cell", `<circle cx="264" cy="258" r="32" fill="${F.c("peach")}"/><circle cx="270" cy="264" r="10" fill="${F.c("violet")}" opacity=".7"/>` + [[248, 250], [262, 238], [278, 250], [252, 272]].slice(0, s.view === "low" ? 1 : off ? 0 : 4).map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${F.c("hl")}"/>`).join(""));
    out += F.part("liver", `<path d="M108,344c20,-28 90,-30 122,-10c4,22 -50,26 -78,20c-24,12 -46,10 -44,-10z" fill="${F.c("muscle")}"/>`);
    out += F.label("band", 58, 40, { to: [58, 90], wrap: 12 }) + F.label("curve", 236, 184, { to: s.view === "low" ? [236, 170] : s.view === "high" ? [236, 30] : [236, 108] });
    out += F.label("pancreas", 62, 300, { to: [62, 274] }) + F.label("insulin", 170, 300, { to: [170, 270] }) + F.label("cell", 278, 308, { to: [268, 290] });
    out += F.label("liver", 278, 346, { to: [226, 340] });
    return F.svg(340, 372, out);
  }
});
})();
