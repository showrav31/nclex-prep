/* The front of the abdomen: four quadrants with their main organs, nine regions, and the order for assessment. "Right" and "left" are
   the client's, so the client's right is on the left of the screen. Organ shapes are simplified. */
(function () {
"use strict";
const TORSO = "M52,20h236q10,60 -20,120q-10,40 14,92q4,26 -18,50l-48,40h-92l-48,-40q-22,-24 -18,-50q24,-52 14,-92q-30,-60 -20,-120z";

function organs(F, faint) {
  const o = faint ? ".45" : ".9";
  return `<g opacity="${o}"><path d="M70,66q60,-30 120,0q-6,30 -40,40q-40,16 -74,8q-14,-20 -6,-48z" fill="${F.c("muscle")}"/>` +
    `<path d="M176,74q40,-14 62,14q8,40 -28,50q-30,6 -46,-12q22,-8 16,-28q-2,-14 -4,-24z" fill="${F.c("peach")}"/>` +
    `<ellipse cx="256" cy="92" rx="14" ry="24" fill="${F.c("violet")}"/>` +
    `<path d="M104,254v-106q10,-20 34,-6q34,12 68,-2q30,-14 34,8v70q-4,26 -30,28q-20,0 -26,20" stroke="${F.c("rose")}" stroke-width="20" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M136,176c20,-12 36,14 56,0s30,6 18,18s-40,-8 -56,8s-30,0 -16,10s40,4 54,0s20,14 -6,16s-40,-6 -48,6" stroke="${F.c("pink")}" stroke-width="11" fill="none" stroke-linecap="round"/>` +
    `<path d="M108,256q-12,16 -2,28" stroke="${F.c("caution")}" stroke-width="7" fill="none" stroke-linecap="round"/>` +
    `<ellipse cx="170" cy="284" rx="24" ry="18" fill="${F.c("fluid")}"/></g>`;
}
const zone = (F, id, x, y, w, h) => F.part(id, `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${F.c("hl")}" opacity=".06" stroke="${F.c("steel")}" stroke-width="1.5"/>`);
const frame = F => `<defs><clipPath id="vzAbd"><path d="${TORSO}"/></clipPath></defs><path d="${TORSO}" fill="${F.c("skin")}" opacity=".5"/>`;
const sides = F => F.text(8, 340, "client's right", { anchor: "start" }) + F.text(332, 340, "client's left", { anchor: "end" });
const navel = F => `<circle cx="170" cy="190" r="6" fill="${F.c("navel")}"/>`;

function quadrants(F, order) {
  let out = frame(F) + organs(F, true);
  const Q = [["ruq", 46, 36, 124, 154, 100, 130], ["luq", 170, 36, 124, 154, 240, 130], ["rlq", 46, 190, 124, 132, 100, 222], ["llq", 170, 190, 124, 132, 240, 222]];
  out += `<g clip-path="url(#vzAbd)">${Q.map(([id, x, y, w, h]) => zone(F, id, x, y, w, h)).join("")}</g>` + navel(F);
  if (order) out += `<path d="M112,252V118q0,-26 30,-26h56q30,0 30,26v134" stroke="${F.c("site")}" stroke-width="5" fill="none" stroke-dasharray="9 7" marker-end="url(#vzArr)"/><defs><marker id="vzArr" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0L10,5L0,10z" fill="${F.c("site")}"/></marker></defs><circle cx="112" cy="260" r="9" fill="${F.c("site")}"/>`;
  Q.forEach(([id, , , , , lx, ly]) => { out += F.label(id, lx, ly, { wrap: 14 }); });
  return F.svg(340, 350, out + sides(F));
}

function regions(F) {
  let out = frame(F) + organs(F, true);
  const xs = [46, 128, 212, 294], ys = [36, 132, 220, 322], ids = ["r-hypo", "epi", "l-hypo", "r-lumbar", "umb", "l-lumbar", "r-iliac", "supra", "l-iliac"];
  out += `<g clip-path="url(#vzAbd)">${ids.map((id, i) => zone(F, id, xs[i % 3], ys[(i / 3) | 0], xs[i % 3 + 1] - xs[i % 3], ys[((i / 3) | 0) + 1] - ys[(i / 3) | 0])).join("")}</g>` + navel(F);
  const LX = [62, 170, 278], LY = [78, 164, 252];
  ids.forEach((id, i) => { out += F.label(id, LX[i % 3], LY[(i / 3) | 0], { wrap: 11 }); });
  return F.svg(340, 350, out + sides(F));
}

window.VIZ.add("vz-abdomen", { svg: (s, F) => s.view === "regions" ? regions(F) : quadrants(F, s.view === "assess") });
})();
