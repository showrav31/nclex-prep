/* How deep each burn depth goes, on a cut through the skin, and the four stages of wound healing. Words only, no percentages. */
(function () {
"use strict";
const LAYERS = [["epidermis", 74, 20, "epidermis"], ["dermis", 94, 76, "dermis"], ["fat", 170, 72, "fat"], ["muscle", 242, 62, "muscle"]];

function skin(F) {
  let out = LAYERS.map(([id, y, h, col]) => F.part(id, `<rect x="6" y="${y}" width="240" height="${h}" fill="${F.c(col)}"/>`)).join("");
  out += F.part("nerve", `<path d="M44,240v-60q0,-20 16,-30M44,190q-14,-10 -14,-34" stroke="${F.c("signal")}" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="22" y="146" width="44" height="90" fill="transparent"/>`);
  out += F.part("hair", `<path d="M214,168q-6,-50 4,-114" stroke="${F.c("steel")}" stroke-width="4" fill="none" stroke-linecap="round"/><ellipse cx="214" cy="164" rx="9" ry="12" fill="${F.c("navel")}"/>`);
  return out;
}
function depth(F, view) {
  const red = F.c("blood");
  let burn = "";
  if (view === "superficial") burn = `<path d="M64,74h132v14q-66,8 -132,0z" fill="${red}" opacity=".75"/>`;
  else if (view === "partial") burn = `<path d="M64,74h132v48q-66,18 -132,0z" fill="${red}" opacity=".7"/>` + [88, 130, 170].map((x, i) => `<path d="M${x - 17},74q17,${-30 + i * 3} 34,0z" fill="${F.c("fluid")}" stroke="${red}" stroke-width="2"/>`).join("");
  else if (view === "deep") burn = `<path d="M64,74h132v84q-66,20 -132,0z" fill="${red}" opacity=".75"/>` + [[92, 100], [130, 128], [168, 104], [112, 146], [156, 144]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="${F.c("cartilage")}" opacity=".9"/>`).join("");
  else burn = `<path d="M64,74h132v118q-66,30 -132,0z" fill="${F.c("cartilage")}"/><path d="M76,74q10,34 34,20q16,24 40,4q20,14 34,-24z" fill="${F.c("steel")}"/><path d="M64,74v118q66,30 132,0V74" fill="none" stroke="${red}" stroke-width="3"/>`;
  let out = skin(F) + F.part("burn", burn);
  const Y = { epidermis: 62, dermis: 118, fat: 200, muscle: 270 };
  LAYERS.forEach(([id, y, h]) => { out += F.label(id, 298, Y[id], { to: [238, y + h / 2] }); });
  out += F.label("burn", 120, 24, { to: [130, 72] }) + F.label("hair", 232, 28, { to: [218, 56] }) + F.label("nerve", 66, 322, { to: [44, 226] });
  return F.svg(340, 336, out);
}

function healing(F) {
  const card = (id, x, y, art) => F.part(id, `<rect x="${x}" y="${y}" width="158" height="144" rx="12" fill="${F.c("cartilage")}" fill-opacity=".25" stroke="${F.c("grey")}"/>` +
    `<g transform="translate(${x + 9} ${y + 12})"><rect y="14" width="140" height="14" fill="${F.c("epidermis")}"/><rect y="28" width="140" height="66" fill="${F.c("dermis")}"/>${art}</g>`);
  const cut = c => `<path d="M46,14L70,82L94,14z" fill="${F.c(c)}"/>`;
  const dots = (list, c, r) => list.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${F.c(c)}"/>`).join("");
  let out = card("clot", 8, 8, cut("blood") + `<path d="M46,14q24,-12 48,0z" fill="${F.c("blood")}"/>`);
  out += card("inflam", 174, 8, cut("rose") + dots([[58, 30], [78, 36], [68, 54], [40, 46], [100, 44], [72, 70]], "flow", 6));
  out += card("rebuild", 8, 160, cut("pink") + `<path d="M46,16h48" stroke="${F.c("epidermis")}" stroke-width="9"/><path d="M70,90v-40M70,66l-12,-20M70,58l12,-20" stroke="${F.c("red")}" stroke-width="3" fill="none"/>`);
  out += card("remodel", 174, 160, `<path d="M46,14h48v14h-48z" fill="${F.c("cartilage")}"/><path d="M56,28l28,10M56,42l28,8M58,58l24,6M62,72l18,6" stroke="${F.c("cartilage")}" stroke-width="5" stroke-linecap="round"/>`);
  [["clot", 87, 126], ["inflam", 253, 126], ["rebuild", 87, 278], ["remodel", 253, 278]].forEach(([id, x, y]) => { out += F.label(id, x, y, { wrap: 22 }); });
  return F.svg(340, 312, out);
}

window.VIZ.add("vz-burns", { svg: (s, F) => s.view === "healing" ? healing(F) : depth(F, s.view) });
})();
