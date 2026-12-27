/* Central lines (3D see-through chest): where a PICC, a central venous catheter and an implanted port run, and where the tip belongs.
   Screen left is the client's right. Vein shapes are simplified. */
(function () {
const E = window.VIZ.engine;
const curve = pts => E.spline(pts, 5);
const SKIN = [[1.5, 0.17, 0.17], [1.14, 0.19, 0.19], [1.02, 0.46, 0.24], [0.9, 0.68, 0.3], [0.6, 0.64, 0.34], [0.2, 0.55, 0.34], [-0.25, 0.46, 0.28], [-0.6, 0.48, 0.3]];

const SVC = [[-0.08, 0.7, 0], [-0.09, 0.52, 0], [-0.07, 0.34, 0.02]];
const VEINS = [
  ["svc", SVC, 0.085],
  ["brachio", [[-0.24, 0.84, 0], [-0.14, 0.78, 0], [-0.08, 0.7, 0]], 0.065], ["brachio", [[0.24, 0.84, 0], [0.08, 0.78, 0], [-0.08, 0.7, 0]], 0.065],
  ["subclavian", [[-0.62, 0.84, 0], [-0.42, 0.9, 0], [-0.24, 0.84, 0]], 0.055], ["subclavian", [[0.62, 0.84, 0], [0.42, 0.9, 0], [0.24, 0.84, 0]], 0.055],
  ["jugular", [[-0.13, 1.42, 0], [-0.17, 1.1, 0], [-0.24, 0.84, 0]], 0.048], ["jugular", [[0.13, 1.42, 0], [0.17, 1.1, 0], [0.24, 0.84, 0]], 0.048],
  ["arm-veins", [[-0.9, -0.3, 0], [-0.82, 0.2, 0], [-0.73, 0.62, 0], [-0.62, 0.84, 0]], 0.045], ["arm-veins", [[0.9, -0.3, 0], [0.82, 0.2, 0], [0.73, 0.62, 0], [0.62, 0.84, 0]], 0.045]
];
/* catheters: the part inside runs along the veins, a little in front so it shows */
const PICC_IN = [[-0.8, 0.24, 0.07], [-0.73, 0.62, 0.08], [-0.62, 0.84, 0.08], [-0.42, 0.9, 0.08], [-0.24, 0.84, 0.09], [-0.12, 0.74, 0.1], [-0.12, 0.6, 0.11], [-0.12, 0.42, 0.11]];
const PICC_OUT = [[-0.8, 0.24, 0.07], [-0.84, 0.12, 0.26], [-0.92, -0.04, 0.32]];
const CVC_IN = [[-0.2, 1.08, 0.12], [-0.21, 0.92, 0.1], [-0.18, 0.82, 0.12], [-0.07, 0.72, 0.12], [-0.05, 0.56, 0.13], [-0.06, 0.42, 0.13]];
const CVC_OUT = [[[-0.2, 1.08, 0.12], [-0.34, 1.12, 0.3], [-0.46, 1.0, 0.36]], [[-0.2, 1.08, 0.12], [-0.36, 1.2, 0.28], [-0.52, 1.14, 0.34]]];
const PORT_IN = [[0.36, 0.6, 0.28], [0.44, 0.74, 0.22], [0.42, 0.9, 0.1], [0.24, 0.84, 0.09], [0.06, 0.77, 0.1], [-0.05, 0.66, 0.11], [-0.01, 0.52, 0.12], [-0.02, 0.42, 0.12]];
const PATHS = { picc: PICC_IN, cvc: CVC_IN, port: PORT_IN };

window.VIZ.add("vz-lines", {
  scene(s) {
    const items = [Object.assign({ p: null }, E.loft(SKIN, { seg: 18 }), { c: "skin", a: 0.13, bias: -0.6 })];
    [-1, 1].forEach(k => items.push(Object.assign({ p: null }, E.tube(curve([[k * 0.62, 0.86, 0], [k * 0.82, 0.3, 0], [k * 0.93, -0.45, 0]]), t => 0.16 - 0.06 * t, { seg: 10 }), { c: "skin", a: 0.13, bias: -0.6 })));
    items.push(Object.assign({ p: "heart" }, E.ball([0.1, 0.08, -0.03], [0.3, 0.32, 0.2]), { a: 0.85 }), { p: "heart", at: [0.28, -0.04, 0.2] });
    VEINS.forEach(([p, pts, r]) => items.push(Object.assign({ p: p === "brachio" ? null : p }, E.tube(curve(pts), r, { cap: true, seg: 8 }), { a: 0.55, c: "blue" })));
    const show = k => s.view === "all" || !s.view || s.view === k;
    const cath = (p, pts, w) => items.push({ p, line: curve(pts), w: w || 4, bias: 0.6 });
    const hub = (p, at) => items.push({ p, dot: at, r: 6, bias: 0.7 });
    if (show("picc")) { cath("picc", PICC_IN); cath("picc", PICC_OUT); hub("picc", PICC_OUT[2]); items.push({ p: "picc", at: [-0.84, 0.14, 0.28] }); }
    if (show("cvc")) { cath("cvc", CVC_IN); CVC_OUT.forEach(l => { cath("cvc", l, 3.5); hub("cvc", l[l.length - 1]); }); items.push({ p: "cvc", at: [-0.42, 1.04, 0.36] }); }
    if (show("port")) {
      cath("port", PORT_IN);
      items.push(Object.assign({ p: "port" }, E.lathe([[0.01, 0.075], [0.09, 0.055], [0.12, -0.04], [0.01, -0.06]], [0.36, 0.56, 0.3], { seg: 14, sz: 0.6 }), { bias: 0.5 }), { p: "port", at: [0.42, 0.52, 0.34] });
    }
    items.push({ p: "tip", dot: [-0.07, 0.41, 0.14], r: 6, bias: 0.9 }, { p: "tip", at: [-0.09, 0.41, 0.14] });
    [["svc", [-0.16, 0.54, 0.08]], ["subclavian", [0.52, 0.89, 0.06]], ["jugular", [0.16, 1.2, 0.05]], ["arm-veins", [0.84, 0.1, 0.05]]].forEach(([p, at]) => items.push({ p, at }));
    const path = s.step && s.step.title && PATHS[s.view === "all" ? "picc" : s.view];
    return { items, cam: { yaw: 0, pitch: 0.02, zoom: 1.18, py: 58 }, anim: path && s.step.flow ? t => E.flow(curve(path), t, { n: 3, c: "flow", r: 3.5 }) : null };
  }
});
})();
