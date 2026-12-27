/* Hand hygiene (which part of the hands each step cleans) and a sterile field with the things that break sterility. */
(function () {
"use strict";
/* one hand, fingers up, centred on x; thumb to the side given by s (+1 right, -1 left) */
function hand(F, x, s) {
  const skin = F.c("skin");
  let out = "";
  [[-30, 70, 92], [-11, 50, 112], [8, 56, 106], [27, 80, 82]].forEach(([dx, y, h]) => { out += `<rect x="${x + s * dx - 8}" y="${y}" width="16" height="${h}" rx="8" fill="${skin}"/>`; });
  out += `<path d="M${x - 38},150q38,-22 76,0v54q-4,34 -18,44h-40q-14,-10 -18,-44z" fill="${skin}"/>`;
  return out;
}
const thumb = (F, x, s) => `<path d="M${x + s * 30},214q${s * 30},-8 ${s * 40},-52" stroke="${F.c("skin")}" stroke-width="21" fill="none" stroke-linecap="round"/>`;
const zone = (F, d, w) => `<path d="${d}" stroke="${F.c("site")}" stroke-width="${w}" fill="none" stroke-linecap="round" opacity=".55"/>`;

function hands(F) {
  const L = 92, R = 248;
  let out = hand(F, L, 1) + hand(F, R, -1);
  out += F.part("thumbs", thumb(F, L, 1) + thumb(F, R, -1) + zone(F, `M${L + 46},198q14,-12 20,-30M${R - 46},198q-14,-12 -20,-30`, 13));
  out += F.part("palms", `<ellipse cx="${L}" cy="196" rx="26" ry="28" fill="${F.c("site")}" opacity=".55"/>`);
  out += F.part("backs", `<rect x="${R - 26}" y="162" width="52" height="64" rx="20" fill="${F.c("violet")}" opacity=".55"/>`);
  out += F.part("between", [L, R].map((x, i) => { const s = i ? -1 : 1; return zone(F, `M${x - s * 20},108v40M${x - s * 1},100v48M${x + s * 17},112v36`, 6) + `<rect x="${x - 36}" y="112" width="72" height="34" fill="transparent"/>`; }).join(""));
  out += F.part("tips", [[L - 30, 78], [L - 11, 58], [L + 8, 64], [L + 27, 88], [R + 30, 78], [R + 11, 58], [R - 8, 64], [R - 27, 88]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="${F.c("caution")}" opacity=".85"/>`).join(""));
  out += F.part("wrists", [L, R].map(x => `<rect x="${x - 24}" y="250" width="48" height="26" rx="8" fill="${F.c("rose")}" opacity=".7"/>`).join(""));
  out += F.text(L, 300, "palm side") + F.text(R, 300, "back side");
  out += F.label("tips", 170, 30, { to: [L + 8, 62] }) + F.label("between", 170, 112, { to: [R - 18, 130], wrap: 9 });
  out += F.label("thumbs", 170, 162, { to: [152, 172], wrap: 8 }) + F.label("palms", 34, 262, { to: [76, 208], wrap: 8 });
  out += F.label("backs", 306, 262, { to: [264, 208], wrap: 8 }) + F.label("wrists", 170, 264, { to: [R - 22, 262], wrap: 8 });
  return F.svg(340, 312, out);
}

function field(F) {
  const skin = F.c("skin"), green = F.c("site");
  let out = `<rect x="66" y="70" width="208" height="150" rx="4" fill="${green}" opacity=".35"/>`;
  out += F.part("edge", `<rect x="72" y="76" width="196" height="138" rx="3" fill="none" stroke="${F.c("caution")}" stroke-width="11" opacity=".75"/><rect x="72" y="76" width="196" height="138" fill="none" stroke="transparent" stroke-width="30"/>`);
  out += F.part("inside", `<rect x="94" y="96" width="62" height="38" rx="6" fill="${F.c("cartilage")}" stroke="${F.c("steel")}"/><path d="M110,156h66M110,168h50" stroke="${F.c("steel")}" stroke-width="6" stroke-linecap="round"/><rect x="92" y="94" width="92" height="84" fill="transparent"/>`);
  out += F.part("wet", `<path d="M204,160c14,-18 44,-8 40,12c10,16 -18,30 -34,20c-20,4 -24,-18 -6,-32z" fill="${F.c("water")}" opacity=".85"/>`);
  out += F.part("reach", `<path d="M326,40L212,118" stroke="${skin}" stroke-width="22" stroke-linecap="round"/><circle cx="208" cy="120" r="15" fill="${skin}"/>`);
  out += F.part("talk", `<circle cx="66" cy="34" r="22" fill="${skin}"/><path d="M80,42q-8,8 -14,0z" fill="${F.c("blood")}"/>` + [[96, 48], [104, 60], [92, 62], [112, 74], [100, 78]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="${F.c("water")}"/>`).join(""));
  out += `<path d="M58,232h44l8,70h-18l-12,-44l-12,44H50z" fill="${F.c("blue")}" opacity=".7"/><path d="M28,232h112" stroke="${F.c("steel")}" stroke-width="3" stroke-dasharray="7 5"/>`;
  out += F.part("below", `<path d="M100,236q26,10 20,40" stroke="${skin}" stroke-width="14" fill="none" stroke-linecap="round"/><circle cx="118" cy="280" r="12" fill="${skin}"/><path d="M28,232h112" stroke="transparent" stroke-width="16"/>`);
  out += F.part("away", `<circle cx="274" cy="262" r="24" fill="${skin}"/><path d="M248,304q26,-30 52,0z" fill="${F.c("grey")}"/><path d="M250,262a24,24 0 0 1 48,0q-12,-10 -24,-6t-24,6z" fill="${F.c("steel")}"/>`);
  out += F.label("talk", 140, 24, { to: [88, 36], wrap: 12 }) + F.label("reach", 252, 24, { to: [290, 66], wrap: 10 });
  out += F.label("inside", 36, 122, { to: [96, 118], wrap: 9 }) + F.label("edge", 36, 184, { to: [72, 180], wrap: 8 });
  out += F.label("wet", 308, 186, { to: [238, 180], wrap: 8 });
  out += F.label("below", 182, 296, { to: [128, 280], wrap: 12 }) + F.label("away", 274, 320, { to: [274, 300], wrap: 16 });
  return F.svg(340, 338, out);
}

window.VIZ.add("vz-sterile", { svg: (s, F) => s.view === "field" ? field(F) : hands(F) });
})();
