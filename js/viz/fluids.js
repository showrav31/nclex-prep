/* Where body water lives (inside cells, between cells, in the blood vessels) and what isotonic, hypotonic and hypertonic fluids do:
   the arrows and dots show which way water moves and the cell changes size. */
(function () {
"use strict";
const CELL = { parts: 56, iso: 56, hypo: 74, hyper: 38 };

window.VIZ.add("vz-fluids", {
  svg(s, F) {
    const r = CELL[s.view] || 56, cx = 96, cy = 170, water = F.c("water");
    let out = F.part("between", `<rect x="6" y="44" width="236" height="252" rx="18" fill="${water}" opacity=".2"/>`);
    out += F.part("vessel", `<rect x="246" y="44" width="88" height="252" rx="26" fill="${F.c("red")}" opacity=".35"/>` +
      [86, 134, 198, 250].map((y, i) => `<ellipse cx="${i % 2 ? 276 : 302}" cy="${y}" rx="13" ry="9" fill="${F.c("red")}"/>`).join(""));
    const shrunk = s.view === "hyper";
    const outline = shrunk ? Array.from({ length: 24 }, (_, i) => { const a = i * Math.PI / 12, k = i % 2 ? r - 6 : r + 3; return `${i ? "L" : "M"}${(cx + k * Math.cos(a)).toFixed(1)},${(cy + k * Math.sin(a)).toFixed(1)}`; }).join("") + "z" : "";
    out += F.part("cell", shrunk ? `<path class="vzcell" d="${outline}" fill="${F.c("peach")}"/>` : `<circle class="vzcell" cx="${cx}" cy="${cy}" r="${r}" fill="${F.c("peach")}"/>`);
    /* a thin line with a wide, invisible edge so that a finger can hit it */
    const edge = (color, w) => shrunk ? `<path d="${outline}" fill="none" stroke="${color}" stroke-width="${w}"/>` : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
    out += F.part("membrane", edge(F.c("rose"), 4) + edge("transparent", 22));
    out += `<circle cx="${cx - 8}" cy="${cy + 6}" r="${Math.round(r / 3.4)}" fill="${F.c("violet")}" opacity=".7"/>`;
    /* which way the water goes */
    const paths = {
      parts: [], iso: ["M290,60C200,70 190,110 214,150", "M214,190C190,240 220,270 290,280"],
      hypo: [`M262,120C220,110 190,150 ${cx + r - 14},${cy - 18}`, `M262,224C220,240 180,200 ${cx + r - 14},${cy + 20}`],
      hyper: [`M${cx + r - 10},${cy - 14}C180,120 220,110 270,112`, `M${cx + r - 10},${cy + 16}C180,210 220,236 270,232`]
    }[s.view] || [];
    const lines = paths.length ? paths : [`M${cx + r - 8},${cy - 12}C190,140 200,140 262,130`, `M262,210C200,200 190,200 ${cx + r - 8},${cy + 14}`];
    /* an arrow head shows the way even when nothing moves */
    out += `<defs><marker id="vzW" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="2.4" markerHeight="2.4" orient="auto"><path d="M0,0L10,5L0,10z" fill="${F.c("blue")}"/></marker></defs>`;
    out += F.part("water", lines.map(d => `<path d="${d}" stroke="${water}" stroke-width="10" fill="none" opacity=".55" stroke-linecap="round"${paths.length ? ' marker-end="url(#vzW)"' : ""}/>` + F.flow(d, 4, { c: "blue", speed: paths.length ? 0.28 : 0.1, r: 4.5 })).join(""));
    out += F.label("cell", cx, cy - r - 34, { to: [cx, cy - r + 10] });
    out += F.label("membrane", 62, 318, { to: [cx - r * 0.7, cy + r * 0.7] });
    out += F.label("between", 180, 66) + F.label("vessel", 290, 318, { to: [290, 290] });
    out += F.label("water", 180, 318, { to: [200, 234] });
    return F.svg(340, 338, out);
  }
});
})();
