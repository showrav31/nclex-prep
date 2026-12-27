/* The main blood-supply areas of the brain (seen from the left side) and the quick stroke check. A simplified map: real areas
   overlap, and much of the front and middle cerebral supply is on surfaces this side view cannot show. */
(function () {
"use strict";
const BRAIN = "M44,160c-8,-62 52,-116 128,-116c80,0 136,48 134,108c-2,36 -26,46 -54,48c-8,22 -40,28 -66,18c-14,14 -54,16 -72,0c-34,6 -66,-20 -70,-58z";

function areas(F) {
  let out = `<defs><clipPath id="vzBrain"><path d="${BRAIN}"/></clipPath></defs>`;
  const clip = d => `<g clip-path="url(#vzBrain)">${d}</g>`;
  out += F.part("mca", clip(`<path d="M30,230V130C70,92 130,84 200,100c34,10 50,40 46,130z" fill="${F.c("rose")}"/>`));
  out += F.part("aca", clip(`<path d="M20,20H236L220,106C190,88 120,78 70,112L30,150z" fill="${F.c("blue")}"/>`));
  out += F.part("pca", clip(`<path d="M236,20h90v220H240c10,-80 0,-110 -20,-134z" fill="${F.c("green")}"/>`));
  out += `<path d="${BRAIN}" fill="none" stroke="${F.c("grey")}" stroke-width="3"/><path d="M96,170c30,-24 76,-30 120,-20M90,120c20,6 30,-8 46,-4M170,72c4,18 24,20 26,36" stroke="${F.c("grey")}" stroke-width="2" fill="none" opacity=".7"/>`;
  out += F.part("bstem", `<path d="M214,196c24,-10 66,-6 66,20c-4,28 -46,34 -66,16z" fill="${F.c("violet")}"/><path d="M188,196c16,4 30,12 30,30l-6,56h-24l2,-52c-4,-12 -8,-20 -2,-34z" fill="${F.c("violet")}" opacity=".85"/>`);
  out += F.label("aca", 76, 22, { to: [110, 76], wrap: 18 }) + F.label("mca", 74, 252, { to: [130, 170], wrap: 16 });
  out += F.label("pca", 286, 40, { to: [266, 110], wrap: 12 }) + F.label("bstem", 272, 272, { to: [232, 232], wrap: 14 });
  out += F.text(20, 318, "← front", { anchor: "start" }) + F.text(320, 318, "back →", { anchor: "end" });
  return F.svg(340, 330, out);
}

function fast(F) {
  const card = (id, x, y, inner) => F.part(id, `<rect x="${x}" y="${y}" width="152" height="124" rx="14" fill="${F.c("cartilage")}" opacity=".35" stroke="${F.c("grey")}"/>` + inner);
  const skin = F.c("skin"), ink = F.c("steel");
  let out = card("face", 10, 8, `<circle cx="86" cy="58" r="38" fill="${skin}"/><circle cx="72" cy="48" r="4" fill="${ink}"/><circle cx="100" cy="50" r="4" fill="${ink}"/><path d="M68,74c10,8 22,4 36,14" stroke="${ink}" stroke-width="4" fill="none" stroke-linecap="round"/>`);
  out += card("arm", 178, 8, `<circle cx="254" cy="34" r="16" fill="${skin}"/><path d="M254,50v40M254,60h-52M254,60l22,18l20,16" stroke="${skin}" stroke-width="11" fill="none" stroke-linecap="round"/>`);
  out += card("speech", 10, 142, `<path d="M40,158h90a12,12 0 0 1 12,12v32a12,12 0 0 1 -12,12H82l-20,18v-18H40a12,12 0 0 1 -12,-12v-32a12,12 0 0 1 12,-12z" fill="${F.c("glass")}"/><path d="M46,186q8,-16 16,0t16,0q6,12 12,-4t12,10t14,-8" stroke="${ink}" stroke-width="3" fill="none"/>`);
  out += card("time", 178, 142, `<circle cx="254" cy="192" r="36" fill="${F.c("caution")}" opacity=".8"/><path d="M254,192v-24M254,192l18,10" stroke="${F.c("flow")}" stroke-width="5" stroke-linecap="round"/>`);
  out += F.label("face", 86, 114) + F.label("arm", 254, 114) + F.label("speech", 86, 248) + F.label("time", 254, 248);
  return F.svg(340, 276, out);
}

window.VIZ.add("vz-stroke", { svg: (s, F) => s.view === "fast" ? fast(F) : areas(F) });
})();
