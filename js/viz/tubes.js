/* Where common tubes sit and what their parts are called, and where bowel stomas are. Simplified cut-away drawings. */
(function () {
"use strict";
const line = (F, d, c, w, extra = "") => `<path d="${d}" stroke="${F.c(c)}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;

function ng(F) {
  let out = `<path d="M96,20q76,-22 104,36q10,26 0,40l26,34q4,10 -14,10q4,30 -20,36l-4,24q36,10 40,40v92H66v-92q4,-34 48,-44v-42q-44,-26 -42,-70q2,-48 24,-64z" fill="${F.c("skin")}" opacity=".5"/>`;
  out += F.part("airway", line(F, "M190,132q-28,6 -32,30v92", "blue", 16, 'opacity=".75"'));
  out += F.part("gullet", line(F, "M172,118q-34,8 -36,44v96q0,18 18,26", "muscle", 16, 'opacity=".8"'));
  out += F.part("stomach", `<path d="M150,272q54,-18 66,20q6,40 -46,40q-34,0 -28,-20q22,4 26,-10q-2,-18 -18,-30z" fill="${F.c("peach")}"/>`);
  out += F.part("ngt", line(F, "M268,150Q250,104 214,116Q170,112 146,138Q136,150 136,170v90q2,26 40,38q18,6 22,-6", "site", 5));
  out += F.part("mark", `<rect x="212" y="107" width="12" height="18" rx="3" fill="${F.c("hl")}" stroke="${F.c("steel")}"/>`);
  out += F.label("ngt", 286, 176, { to: [262, 138] }) + F.label("mark", 270, 56, { to: [220, 108], wrap: 12 });
  out += F.label("airway", 270, 236, { to: [164, 210] }) + F.label("gullet", 58, 196, { to: [132, 206] }) + F.label("stomach", 290, 318, { to: [214, 306] });
  return F.svg(340, 346, out);
}

function cath(F) {
  let out = `<path d="M70,16h200q10,80 -20,128q-12,40 -18,80h-48l-6,-60h-16l-6,60h-48q-6,-40 -18,-80q-30,-48 -20,-128z" fill="${F.c("skin")}" opacity=".5"/>`;
  out += `<path d="M14,252h312" stroke="${F.c("steel")}" stroke-width="5"/>` + F.text(62, 244, "bed level");
  out += F.part("bladder", `<path d="M122,82q48,-30 96,0q14,56 -48,68q-62,-12 -48,-68z" fill="${F.c("fluid")}" opacity=".55" stroke="${F.c("caution")}" stroke-width="3"/>`);
  out += F.part("urethra", line(F, "M170,150v46", "muscle", 20, 'opacity=".8"'));
  out += F.part("ctube", line(F, "M170,128v78q0,26 34,22q30,-6 38,28v28", "site", 7));
  out += F.part("balloon", `<circle cx="170" cy="132" r="17" fill="${F.c("glass")}" stroke="${F.c("site")}" stroke-width="4"/>`);
  out += F.part("strap", `<rect x="196" y="214" width="26" height="30" rx="5" fill="${F.c("violet")}" opacity=".8" transform="rotate(-12 209 229)"/>`);
  out += F.part("bag", `<rect x="212" y="280" width="68" height="66" rx="10" fill="${F.c("cartilage")}" stroke="${F.c("steel")}" stroke-width="2"/><rect x="216" y="316" width="60" height="26" rx="6" fill="${F.c("fluid")}"/>`);
  out += F.label("bladder", 70, 66, { to: [132, 92] }) + F.label("balloon", 58, 138, { to: [154, 132] }) + F.label("urethra", 64, 190, { to: [160, 176] });
  out += F.label("ctube", 114, 290, { to: [240, 262], wrap: 16 }) + F.label("strap", 292, 196, { to: [220, 224], wrap: 10 }) + F.label("bag", 160, 332, { to: [214, 320] });
  return F.svg(340, 354, out);
}

function trach(F) {
  /* a cut through the neck from the side: the front of the neck is on the right */
  let out = `<path d="M92,12h120q-4,70 22,120q22,50 8,102q14,40 40,60v30H60v-30q40,-30 36,-90q14,-90 -4,-192z" fill="${F.c("skin")}" opacity=".45"/>`;
  out += F.part("windpipe", line(F, "M168,40v270", "blue", 42, 'opacity=".35"'));
  out += line(F, "M134,40v280", "muscle", 16, 'opacity=".5"');
  out += F.part("outer", line(F, "M246,150q-78,-4 -78,66v36", "steel", 22));
  out += F.part("inner", line(F, "M270,150h-26q-76,-4 -76,66v32", "cartilage", 9));
  out += F.part("cuff", `<ellipse cx="168" cy="232" rx="23" ry="19" fill="${F.c("glass")}" stroke="${F.c("site")}" stroke-width="3" opacity=".9"/><path d="M168,212v40" stroke="${F.c("steel")}" stroke-width="20"/><path d="M168,214v36" stroke="${F.c("cartilage")}" stroke-width="9"/>`);
  out += F.part("flange", `<rect x="236" y="120" width="13" height="62" rx="5" fill="${F.c("violet")}"/>`);
  out += F.part("ties", line(F, "M242,124Q200,82 106,96M242,178Q190,190 104,150", "site", 4, 'stroke-dasharray="10 6"'));
  out += F.part("pilot", line(F, "M186,226q70,14 76,44", "site", 3) + `<ellipse cx="266" cy="284" rx="11" ry="17" fill="${F.c("glass")}" stroke="${F.c("site")}" stroke-width="3" transform="rotate(-28 266 284)"/>`);
  out += F.part("obturator", line(F, "M300,30v30q0,34 -34,40", "caution", 7) + `<circle cx="300" cy="24" r="10" fill="${F.c("caution")}"/>`);
  out += F.label("windpipe", 64, 52, { to: [150, 62] }) + F.label("outer", 282, 214, { to: [180, 196], wrap: 12 }) + F.label("inner", 296, 150, { to: [268, 150], wrap: 9 });
  out += F.label("cuff", 62, 236, { to: [146, 234] }) + F.label("flange", 196, 112, { to: [238, 126], wrap: 12 }) + F.label("ties", 46, 118, { to: [110, 97] });
  out += F.label("pilot", 298, 318, { to: [272, 292], wrap: 10 }) + F.label("obturator", 232, 32, { to: [296, 40] });
  return F.svg(340, 342, out);
}

function ostomy(F) {
  let out = `<path d="M48,14h244q8,66 -20,124q-12,52 14,104q-4,44 -46,82H100q-42,-38 -46,-82q26,-52 14,-104q-28,-58 -20,-124z" fill="${F.c("skin")}" opacity=".5"/>`;
  out += line(F, "M140,212c22,-18 44,8 64,-6s10,30 -12,28s-46,-4 -50,14s40,20 52,6s10,18 -10,22s-52,0 -56,-20q-6,-10 -30,0", "pink", 13);
  out += line(F, "M108,268V110q8,-26 36,-14q30,16 60,-2q28,-14 28,20v126q0,30 -36,30q-22,0 -24,30", "rose", 24);
  const stoma = (id, x, y) => F.part(id, `<circle cx="${x}" cy="${y}" r="16" fill="${F.c("red")}" stroke="${F.c("flow")}" stroke-width="3"/><circle cx="${x}" cy="${y}" r="6" fill="${F.c("blood")}"/>`);
  out += stoma("ileo", 130, 252) + stoma("ascending", 108, 168) + stoma("transverse", 170, 104) + stoma("sigmoid", 232, 228);
  out += `<circle cx="170" cy="176" r="5" fill="${F.c("navel")}"/>`;
  out += F.label("ileo", 62, 310, { to: [124, 262] }) + F.label("ascending", 46, 150, { to: [94, 166], wrap: 10 });
  out += F.label("transverse", 170, 46, { to: [170, 90], wrap: 20 }) + F.label("sigmoid", 292, 282, { to: [240, 240], wrap: 11 });
  out += F.text(8, 342, "client's right", { anchor: "start" }) + F.text(332, 342, "client's left", { anchor: "end" });
  return F.svg(340, 352, out);
}

window.VIZ.add("vz-tubes", { svg: (s, F) => ({ ng, cath, trach, ostomy }[s.view] || ng)(F) });
})();
