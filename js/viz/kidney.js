/* One nephron (the kidney's working unit) and the hormones that keep blood pressure and body water up. */
(function () {
"use strict";
const TUBE = "M112,82c20,-18 30,22 46,4c14,-14 16,20 16,44v150c0,34 40,34 40,0v-140c0,-30 14,-52 26,-36c10,14 14,-14 28,-6";

function nephron(F) {
  const t = (id, d, color, w = 16) => F.part(id, `<path d="${d}" stroke="${F.c(color)}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`);
  let out = F.part("capsule", `<path d="M96,40c-62,0 -62,92 0,92c14,0 24,-12 24,-24" stroke="${F.c("fat")}" stroke-width="13" fill="none" stroke-linecap="round"/>`);
  out += F.part("glomerulus", `<path d="M20,62c30,0 40,6 52,10c30,-26 46,30 12,22c-30,-8 4,-42 22,-12c14,28 -40,40 -42,10c0,-20 30,-26 34,-6c4,18 -30,22 -54,24" stroke="${F.c("red")}" stroke-width="6" fill="none" stroke-linecap="round"/>`);
  out += t("proximal", "M112,82c20,-18 30,22 46,4c14,-14 16,20 16,44", "peach");
  out += t("loop", "M174,130v150c0,34 40,34 40,0v-140", "violet");
  out += t("distal", "M214,140c0,-30 14,-52 26,-36c10,14 14,-14 28,-6", "green");
  out += t("duct", "M286,52v252", "blue", 20) + `<path d="M268,98h18" stroke="${F.c("green")}" stroke-width="14" fill="none"/>`;
  out += F.flow(TUBE + "h18v206", 8, { speed: 0.09, r: 3.5 });
  out += F.label("glomerulus", 56, 164, { to: [66, 118] }) + F.label("capsule", 88, 18, { to: [84, 44] });
  out += F.label("proximal", 178, 36, { to: [142, 86], wrap: 16 }) + F.label("loop", 112, 254, { to: [176, 254] });
  out += F.label("distal", 232, 182, { to: [226, 106] }) + F.label("duct", 262, 334, { to: [286, 300] });
  return F.svg(340, 356, out);
}

function hormones(F) {
  const AT = { low: [104, 6, "rose"], renin: [14, 82, "muscle"], liver: [194, 82, "peach"], ace: [104, 158, "pink"], angio2: [104, 232, "violet"], vessels: [5, 316, "red"], aldosterone: [118, 316, "green"], adh: [231, 316, "blue"], up: [104, 396, "green"] };
  const wide = id => id === "vessels" || id === "aldosterone" || id === "adh" ? 104 : 132;
  const arrow = d => `<path d="${d}" stroke="${F.c("steel")}" stroke-width="2.5" fill="none" marker-end="url(#vzA)"/>`;
  let out = `<defs><marker id="vzA" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="${F.c("steel")}"/></marker></defs>`;
  out += arrow("M122,52L90,80") + arrow("M106,128L150,156") + arrow("M234,128L190,156") + arrow("M170,204v26");
  out += arrow("M140,278L70,314") + arrow("M170,278v36") + arrow("M200,278L272,314"); // angiotensin II acts on all three
  out += arrow("M57,362L112,394") + arrow("M170,362v32") + arrow("M283,362L228,394");
  Object.entries(AT).forEach(([id, [x, y, col]]) => { out += F.part(id, `<rect x="${x}" y="${y}" width="${wide(id)}" height="46" rx="12" fill="${F.c(col)}" opacity=".45" stroke="${F.c(col)}" stroke-width="2"/>`); });
  Object.entries(AT).forEach(([id, [x, y]]) => { out += F.label(id, x + wide(id) / 2, y + 18, { wrap: wide(id) > 104 ? 18 : 13 }); });
  return F.svg(340, 448, out);
}

window.VIZ.add("vz-kidney", { svg: (s, F) => s.view === "hormones" ? hormones(F) : nephron(F) });
})();
