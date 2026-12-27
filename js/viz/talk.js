/* The response ladder: what to do first when someone is upset, and when someone may not be safe. The words to say and to avoid are in
   the steps. Own example phrases; safe messaging: no ways of self-harm are named and secrecy is never promised. */
(function () {
"use strict";
const LADDERS = { upset: ["safe", "listen", "name", "choice", "limit", "help"], safety: ["ask", "stay", "remove", "tell", "document"] };
const TINT = ["green", "site", "blue", "violet", "caution", "rose"];

window.VIZ.add("vz-talk", {
  svg(s, F) {
    const ids = LADDERS[s.view] || LADDERS.upset, n = ids.length, H = n * 52 + 36;
    let out = `<path d="M36,8V${H - 8}M304,8V${H - 8}" stroke="${F.c("bone")}" stroke-width="10" stroke-linecap="round" fill="none"/>`;
    ids.forEach((id, i) => {
      const y = H - 66 - i * 52; // the first rung is at the bottom
      out += F.part(id, `<rect x="36" y="${y}" width="268" height="40" rx="10" fill="${F.c(TINT[i])}" fill-opacity=".34" stroke="${F.c(TINT[i])}" stroke-width="2"/>`);
      out += F.label(id, 170, y + 19, { wrap: 34 });
    });
    out += F.text(170, H - 6, "start here ↑");
    return F.svg(340, H, out);
  }
});
})();
