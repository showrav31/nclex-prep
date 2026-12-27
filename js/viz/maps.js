/* Thinking maps: the Erikson and Piaget stages in order (their ages are in the key number tables under the picture), Maslow's needs,
   and the six clinical judgment steps as a loop. */
(function () {
"use strict";
const ERIKSON = ["e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8"], PIAGET = ["p1", "p2", "p3", "p4"];
const TINT = ["site", "blue", "violet", "rose", "caution", "green", "muscle", "steel"];
const box = (F, id, x, y, w, h, c, rx = 10) => F.part(id, `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${F.c(c)}" fill-opacity=".32" stroke="${F.c(c)}" stroke-width="2"/>`);
const arrow = (F, d) => `<path d="${d}" stroke="${F.c("steel")}" stroke-width="3" fill="none" marker-end="url(#vzM)"/>`;
const marker = F => `<defs><marker id="vzM" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0L10,5L0,10z" fill="${F.c("steel")}"/></marker></defs>`;

function stairs(F, ids, h) {
  let out = marker(F) + arrow(F, `M24,14V${ids.length * h - 8}`);
  ids.forEach((id, i) => { out += box(F, id, 44, 6 + i * h, 288, h - 10, TINT[i]) + F.label(id, 188, 6 + i * h + (h - 10) / 2 - 1, { wrap: 34 }); });
  out += `<text class="vzt" x="12" y="${ids.length * h / 2}" text-anchor="middle" transform="rotate(-90 12 ${ids.length * h / 2})">younger to older</text>`;
  return F.svg(340, ids.length * h + 4, out);
}

function maslow(F) {
  const rows = [["self", "violet"], ["esteem", "blue"], ["love", "green"], ["safety", "caution"], ["body", "rose"]];
  let out = "";
  rows.forEach(([id, c], i) => {
    const top = 8 + i * 58, bottom = top + 54, a = 40 + i * 25, b = 40 + (i + 1) * 25 - 2;
    out += F.part(id, `<path d="M${170 - a},${top}h${2 * a}L${170 + b},${bottom}H${170 - b}z" fill="${F.c(c)}" fill-opacity=".38" stroke="${F.c(c)}" stroke-width="2"/>`);
    out += F.label(id, 170, top + 27, { wrap: i ? 20 : 10 });
  });
  out += F.text(170, 316, "start at the bottom");
  return F.svg(340, 326, out);
}

function loop(F) {
  const ids = ["cj1", "cj2", "cj3", "cj4", "cj5", "cj6"], cx = 170, cy = 168;
  const at = i => [cx + 106 * Math.sin(i * Math.PI / 3), cy - 124 * Math.cos(i * Math.PI / 3)];
  let out = marker(F) + `<ellipse cx="${cx}" cy="${cy}" rx="106" ry="124" fill="none" stroke="${F.c("grey")}" stroke-width="3" stroke-dasharray="3 7"/>`;
  [0.5, 1.5, 2.5, 3.5, 4.5, 5.5].forEach(i => { const [x, y] = at(i), [x2, y2] = at(i + 0.08); out += arrow(F, `M${x},${y}L${x2},${y2}`); });
  ids.forEach((id, i) => { const [x, y] = at(i); out += box(F, id, x - 58, y - 25, 116, 50, TINT[i], 14) + F.label(id, x, y - 3, { wrap: 13 }); });
  return F.svg(340, 336, out);
}

window.VIZ.add("vz-maps", { svg: (s, F) => s.view === "piaget" ? stairs(F, PIAGET, 62) : s.view === "maslow" ? maslow(F) : s.view === "judgment" ? loop(F) : stairs(F, ERIKSON, 46) });
})();
