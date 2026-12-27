/* CPR hand places for an adult, a child and an infant, AED pad places, and help for severe choking. Words only: every number is shown
   from the key numbers tables under the picture (views[].refTable in data/visuals.json). Simplified figures. */
(function () {
"use strict";
/* the person lies on their back, seen from above, head at the top */
function body(F, k) {
  const skin = F.c("skin"), g = s => `<g transform="translate(170 40) scale(${k}) translate(-170 -40)">${s}</g>`;
  return g(`<circle cx="170" cy="46" r="34" fill="${skin}"/><path d="M152,76h36v14l46,10q20,6 22,30l10,128q0,14 -16,12l-22,-108v70l-6,58h-104l-6,-58v-70l-22,108q-16,2 -16,-12l10,-128q2,-24 22,-30l46,-10z" fill="${skin}"/><path d="M170,108v92" stroke="${F.c("bone")}" stroke-width="12" stroke-linecap="round"/><circle cx="136" cy="152" r="5" fill="${F.c("rose")}"/><circle cx="204" cy="152" r="5" fill="${F.c("rose")}"/><path d="M118,190q52,30 104,0" stroke="${F.c("bone")}" stroke-width="3" fill="none"/>`);
}
const hand = (F, x, y, k = 1) => `<path d="M${x - 16 * k},${y - 12 * k}h${32 * k}q${8 * k},${12 * k} 0,${24 * k}h${-32 * k}q${-8 * k},${-12 * k} 0,${-24 * k}z" fill="${F.c("peach")}" stroke="${F.c("steel")}" stroke-width="2"/>`;

function compress(F, view) {
  if (view === "infant") return infant(F);
  const child = view === "child", k = child ? 0.92 : 1, y = 40 + 136 * k;
  let out = child ? childBody(F) : body(F, 1);
  out += F.part("head", `<circle cx="170" cy="${child ? 50 : 46}" r="${child ? 40 : 36}" fill="transparent" stroke="${F.c("violet")}" stroke-width="4" stroke-dasharray="6 5"/>`);
  out += F.part("chest", `<circle cx="170" cy="${y}" r="${26 * k}" fill="${F.c("hl")}" opacity=".55" stroke="${F.c("caution")}" stroke-width="3"/>`);
  out += F.part("hands", hand(F, 170, y, child ? 0.85 : 1.1) + (child ? "" : `<path d="M154,${y - 6}h32M156,${y + 4}h28" stroke="${F.c("steel")}" stroke-width="2"/>`));
  out += F.part("pulse", `<circle cx="184" cy="${child ? 92 : 84}" r="9" fill="${F.c("red")}"/>`);
  out += F.label("head", 58, 24, { to: [134, 46] }) + F.label("pulse", 288, 62, { to: [184, child ? 92 : 84] });
  out += F.label("chest", 52, 214, { to: [150, y], wrap: 11 }) + F.label("hands", 294, 214, { to: [186, y + 4], wrap: 10 });
  return F.svg(340, 306, out);
}
/* a child: a bigger head for the body and shorter arms and legs */
function childBody(F) {
  const skin = F.c("skin");
  return `<circle cx="170" cy="50" r="38" fill="${skin}"/><path d="M154,84h32v10l36,10q18,8 20,26l8,92q0,14 -15,11l-18,-78v52l-4,56h-86l-4,-56v-52l-18,78q-15,3 -15,-11l8,-92q2,-18 20,-26l36,-10z" fill="${skin}"/><path d="M170,120v78" stroke="${F.c("bone")}" stroke-width="11" stroke-linecap="round"/><circle cx="142" cy="156" r="4" fill="${F.c("rose")}"/><circle cx="198" cy="156" r="4" fill="${F.c("rose")}"/>`;
}
/* a baby on their back: large head, short bent limbs, nappy; two thumbs on the breastbone, fingers round the chest */
function infant(F) {
  const skin = F.c("skin"), baby = F.c("baby");
  let out = `<g stroke="${baby}" stroke-width="24" stroke-linecap="round" fill="none"><path d="M126,140q-42,6 -46,48M214,140q42,6 46,48M142,240q-40,4 -34,52M198,240q40,4 34,52"/></g>`;
  out += `<circle cx="170" cy="66" r="50" fill="${baby}"/><path d="M128,126q42,-24 84,0q14,52 4,110q-46,30 -92,0q-10,-58 4,-110z" fill="${baby}"/><path d="M126,224q44,22 88,0q-4,42 -44,46q-40,-4 -44,-46z" fill="${F.c("cartilage")}"/>`;
  out += `<circle cx="154" cy="62" r="4" fill="${F.c("steel")}"/><circle cx="186" cy="62" r="4" fill="${F.c("steel")}"/><path d="M160,88q10,6 20,0" stroke="${F.c("steel")}" stroke-width="3" fill="none"/>`;
  out += `<path d="M170,136v58" stroke="${F.c("bone")}" stroke-width="10" stroke-linecap="round"/><circle cx="146" cy="160" r="4" fill="${F.c("rose")}"/><circle cx="194" cy="160" r="4" fill="${F.c("rose")}"/>`;
  out += F.part("head", `<circle cx="170" cy="66" r="52" fill="transparent" stroke="${F.c("violet")}" stroke-width="4" stroke-dasharray="6 5"/>`);
  out += F.part("chest", `<circle cx="170" cy="178" r="20" fill="${F.c("hl")}" opacity=".6" stroke="${F.c("caution")}" stroke-width="3"/>`);
  out += F.part("thumbs", [-1, 1].map(s => `<path d="M${170 + s * 72},214Q${170 + s * 46},196 ${170 + s * 9},178" stroke="${skin}" stroke-width="17" fill="none" stroke-linecap="round"/><ellipse cx="${170 + s * 82}" cy="222" rx="17" ry="24" fill="${skin}"/>`).join(""));
  out += F.part("pulse", `<circle cx="248" cy="156" r="9" fill="${F.c("red")}"/>`);
  out += F.label("head", 52, 30, { to: [120, 56] }) + F.label("pulse", 294, 96, { to: [250, 152] });
  out += F.label("chest", 46, 108, { to: [154, 170], wrap: 11 }) + F.label("thumbs", 170, 314, { to: [96, 228], wrap: 20 });
  return F.svg(340, 336, out);
}

function pads(F) {
  const pad = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${F.c("cartilage")}" stroke="${F.c("caution")}" stroke-width="3"/>`;
  let out = body(F, 1);
  out += F.part("pad1", pad(116, 102, 38, 44));
  out += F.part("pad2", pad(200, 178, 34, 46));
  out += F.part("aed", `<rect x="262" y="262" width="66" height="48" rx="8" fill="${F.c("caution")}"/><path d="M298,270l-10,18h9l-4,14l13,-20h-9z" fill="${F.c("flow")}"/>`);
  out += `<path d="M262,276Q240,240 232,224M262,290Q120,300 134,146" stroke="${F.c("steel")}" stroke-width="3" fill="none"/>`;
  out += F.label("pad1", 54, 86, { to: [116, 112], wrap: 10 }) + F.label("pad2", 290, 160, { to: [234, 192], wrap: 10 }) + F.label("aed", 294, 324, { to: [294, 308] });
  return F.svg(340, 340, out);
}

function choke(F) {
  const skin = F.c("skin"), shirt = F.c("grey"), helper = F.c("blue");
  const limb = (d, c, w) => `<path d="M${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  /* left: the client leans forward for back blows. Right: the helper stands behind with arms round the client. Below: an infant on an arm. */
  let out = limb("64,214L66,152L60,112", shirt, 26) + limb("60,112L98,70", shirt, 34) + limb("96,76L108,120", skin, 13) + `<circle cx="120" cy="54" r="22" fill="${skin}"/><circle cx="130" cy="58" r="3" fill="${F.c("steel")}"/>`;
  out += F.part("blows", `<circle cx="66" cy="78" r="17" fill="${F.c("hl")}" opacity=".9" stroke="${F.c("caution")}" stroke-width="3"/><path d="M28,42l22,20m0,0l-2,-13m2,13l-13,-1" stroke="${F.c("caution")}" stroke-width="4" fill="none"/>`);
  out += limb("216,214L218,150", helper, 24) + limb("218,150L222,88", helper, 30) + `<circle cx="226" cy="52" r="21" fill="${helper}"/>`;
  out += limb("246,214L248,152", shirt, 24) + limb("248,150L250,88", shirt, 30) + `<circle cx="256" cy="54" r="21" fill="${skin}"/><circle cx="267" cy="52" r="3" fill="${F.c("steel")}"/>`;
  out += limb("224,96L246,146L268,130", helper, 13);
  out += F.part("thrusts", `<circle cx="268" cy="128" r="12" fill="${F.c("peach")}" stroke="${F.c("steel")}" stroke-width="2"/><path d="M306,150l-22,-20m0,0l2,13m-2,-13l13,1" stroke="${F.c("caution")}" stroke-width="4" fill="none"/>`);
  out += limb("70,292L250,346", skin, 18);
  out += F.part("infant", limb("122,296l-32,-8M124,308l-28,14", F.c("baby"), 11) + `<ellipse cx="166" cy="306" rx="54" ry="23" transform="rotate(17 166 306)" fill="${F.c("baby")}"/><circle cx="236" cy="336" r="22" fill="${F.c("baby")}"/>`);
  out += F.part("iblows", `<circle cx="180" cy="292" r="12" fill="${F.c("hl")}" opacity=".9" stroke="${F.c("caution")}" stroke-width="3"/>`);
  out += F.label("blows", 58, 240, { to: [66, 94] }) + F.label("thrusts", 290, 240, { to: [268, 140], wrap: 11 });
  out += F.label("iblows", 190, 254, { to: [182, 282], wrap: 20 }) + F.label("infant", 286, 290, { to: [250, 322], wrap: 12 });
  return F.svg(340, 372, out);
}

window.VIZ.add("vz-cpr", { svg: (s, F) => s.view === "aed" ? pads(F) : s.view === "choke" ? choke(F) : compress(F, s.view) });
})();
