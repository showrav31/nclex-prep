/* Common client positions, drawn as simple figures from the side or from above, and safe body mechanics. Schematic. */
(function () {
"use strict";
/* side views: the mattress top is at y = 176. Points: head, shoulder, hip, knee, ankle, elbow, hand */
const SIDE = {
  supine: { head: [54, 160], sh: [86, 164], hip: [168, 164], knee: [226, 164], ankle: [288, 164], el: [122, 170], hand: [158, 170] },
  semi: { head: [88, 100], sh: [108, 124], hip: [176, 166], knee: [232, 166], ankle: [292, 166], el: [128, 160], hand: [164, 170], bed: 32 },
  high: { head: [170, 54], sh: [172, 90], hip: [188, 166], knee: [242, 164], ankle: [300, 166], el: [182, 140], hand: [214, 154], bed: 74 },
  tripod: { head: [214, 70], sh: [192, 96], hip: [146, 166], knee: [204, 168], ankle: [208, 236], el: [222, 124], hand: [256, 116], table: true, sit: true },
  prone: { head: [56, 160], sh: [88, 164], hip: [168, 164], knee: [226, 164], ankle: [288, 160], el: [68, 172], hand: [34, 170], face: true },
  legs: { head: [54, 160], sh: [86, 164], hip: [168, 164], knee: [222, 126], ankle: [284, 112], el: [122, 170], hand: [158, 170], prop: true },
  knee: { head: [70, 156], sh: [104, 152], hip: [200, 100], knee: [208, 168], ankle: [276, 170], el: [110, 172], hand: [72, 172] }
};
/* from above, lying on a bed: main line and the upper leg and arm that make the position */
const TOP = {
  lateral: { head: [62, 96], sh: [98, 104], hip: [176, 108], knee: [214, 138], ankle: [258, 130], knee2: [228, 112], ankle2: [296, 124], el: [122, 140], hand: [96, 150], pillow: [236, 126] },
  sims: { head: [62, 100], sh: [100, 108], hip: [178, 112], knee: [190, 160], ankle: [244, 160], knee2: [236, 108], ankle2: [298, 108], el: [138, 72], hand: [180, 70], pillow: [196, 156] }
};
const limb = (F, pts, c, w) => `<path d="M${pts.map(p => p.join(",")).join("L")}" stroke="${F.c(c)}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;

function figure(F, p, gown) {
  let out = F.part("trunk", limb(F, [p.sh, p.hip], gown, 28));
  out += limb(F, [p.hip, p.knee, p.ankle], "skin", 17) + limb(F, [p.sh, p.el, p.hand], "skin", 11);
  out += F.part("head", `<circle cx="${p.head[0]}" cy="${p.head[1]}" r="17" fill="${F.c("skin")}"/>` + (p.face ? `<path d="M${p.head[0] - 6},${p.head[1] + 15}l4,8l4,-8z" fill="${F.c("steel")}"/>` : `<circle cx="${p.head[0] + 5}" cy="${p.head[1] - 6}" r="2.5" fill="${F.c("steel")}"/>`));
  out += F.part("knees", `<circle cx="${p.knee[0]}" cy="${p.knee[1]}" r="12" fill="${F.c("violet")}" opacity=".6"/>`);
  return out;
}

function side(F, p) {
  const frame = F.c("steel");
  let out = `<path d="M20,224h300M34,224v-30M306,224v-30" stroke="${frame}" stroke-width="5" fill="none"/>`;
  if (p.sit) out += `<rect x="40" y="178" width="134" height="20" rx="6" fill="${F.c("glass")}"/>`;
  else if (p.bed) {
    const a = p.bed * Math.PI / 180, hx = 180, x = hx - 160 * Math.cos(a), y = 188 - 160 * Math.sin(a);
    out += `<rect x="178" y="178" width="140" height="20" rx="6" fill="${F.c("glass")}"/>` + F.part("bedhead", `<path d="M${x},${y}L${hx},188" stroke="${F.c("glass")}" stroke-width="20" stroke-linecap="round"/>`);
  } else out += `<rect x="24" y="178" width="294" height="20" rx="6" fill="${F.c("glass")}"/>`;
  if (p.prop) out += F.part("pillow", `<path d="M236,178q4,-52 62,-52q14,26 6,52z" fill="${F.c("cartilage")}" stroke="${frame}"/>`);
  if (p.table) out += F.part("table", `<path d="M232,128h90M300,128v96" stroke="${frame}" stroke-width="7" fill="none"/><rect x="240" y="110" width="50" height="14" rx="6" fill="${F.c("cartilage")}" stroke="${frame}"/>`);
  out += figure(F, p, "pleura");
  out += F.label("head", p.head[0], Math.max(16, p.head[1] - 46), { to: [p.head[0], p.head[1] - 14] });
  out += F.label("trunk", (p.sh[0] + p.hip[0]) / 2 + (p.sit ? -70 : 16), p.sit ? 80 : 252, { to: [(p.sh[0] + p.hip[0]) / 2, (p.sh[1] + p.hip[1]) / 2 + 6] });
  out += F.label("knees", p.sit ? 270 : 284, p.sit ? 196 : Math.max(20, p.knee[1] - 62), { to: [p.knee[0], p.knee[1]] });
  if (p.bed) out += F.label("bedhead", 58, 248, { to: [180 - 100 * Math.cos(p.bed * Math.PI / 180), 188 - 100 * Math.sin(p.bed * Math.PI / 180)], wrap: 14 });
  if (p.prop) out += F.label("pillow", 282, 226, { to: [280, 168] });
  if (p.table) out += F.label("table", 284, 66, { to: [278, 108] });
  return F.svg(340, 272, out);
}

function top(F, p) {
  let out = `<rect x="14" y="30" width="312" height="170" rx="16" fill="${F.c("glass")}" opacity=".6"/><rect x="24" y="44" width="62" height="104" rx="14" fill="${F.c("cartilage")}"/>`;
  out += limb(F, [p.hip, p.knee2, p.ankle2], "peach", 18);
  out += F.part("pillow", `<ellipse cx="${p.pillow[0]}" cy="${p.pillow[1]}" rx="30" ry="15" fill="${F.c("cartilage")}" stroke="${F.c("steel")}"/>`);
  out += figure(F, p, "pleura");
  out += F.text(170, 20, "seen from above");
  out += F.label("head", 46, 176, { to: [p.head[0], p.head[1] + 14] }) + F.label("trunk", 140, 220, { to: [(p.sh[0] + p.hip[0]) / 2, p.hip[1] + 8] });
  out += F.label("knees", 286, 58, { to: [p.knee[0] + 6, p.knee[1] - 6] }) + F.label("pillow", 272, 220, { to: [p.pillow[0] + 8, p.pillow[1] + 10] });
  return F.svg(340, 240, out);
}

function mechanics(F) {
  const skin = F.c("skin"), steel = F.c("steel");
  let out = `<path d="M20,300h300" stroke="${steel}" stroke-width="4"/>`;
  out += F.part("base", `<path d="M96,296h46M176,296h46" stroke="${F.c("site")}" stroke-width="12" stroke-linecap="round"/><path d="M96,296h126" stroke="${F.c("site")}" stroke-width="2" stroke-dasharray="6 5"/>`);
  out += limb(F, [[118, 292], [112, 232], [148, 196]], "blue", 20);
  out += limb(F, [[198, 292], [196, 228], [156, 196]], "blue", 20);
  out += F.part("knees", `<circle cx="112" cy="232" r="14" fill="${F.c("violet")}" opacity=".75"/><circle cx="196" cy="228" r="14" fill="${F.c("violet")}" opacity=".75"/>`);
  out += F.part("back", limb(F, [[152, 194], [166, 106]], "pleura", 34) + `<path d="M140,190l14,-86" stroke="${F.c("caution")}" stroke-width="5" stroke-dasharray="7 5"/>`);
  out += `<circle cx="174" cy="72" r="22" fill="${skin}"/>`;
  out += F.part("load", `<rect x="190" y="142" width="58" height="50" rx="6" fill="${F.c("peach")}" stroke="${steel}" stroke-width="2"/>`);
  out += limb(F, [[166, 116], [182, 162], [220, 168]], "skin", 13);
  out += F.label("back", 70, 110, { to: [142, 146], wrap: 10 }) + F.label("load", 288, 122, { to: [240, 150], wrap: 10 });
  out += F.label("knees", 58, 220, { to: [100, 232], wrap: 9 }) + F.label("base", 160, 322, { to: [160, 298], wrap: 18 });
  return F.svg(340, 338, out);
}

window.VIZ.add("vz-positions", { svg: (s, F) => s.view === "body" ? mechanics(F) : TOP[s.view] ? top(F, TOP[s.view]) : side(F, SIDE[s.view] || SIDE.supine) });
})();
