/* Heart (3D): chambers, valves and large vessels; blood flow step by step; the conduction system with a matching ECG beat (js/ecg.js).
   The heart is drawn from the front: her left of the screen is the client's right side. A teaching model, not to scale. */
(function () {
const E = window.VIZ.engine;
const curve = pts => E.spline(pts, 5);

/* vessel paths (also used for the moving dots) */
const SVC = curve([[-0.44, 1.0, -0.04], [-0.42, 0.65, -0.02], [-0.41, 0.36, 0]]);
const IVC = curve([[-0.44, -1.02, -0.16], [-0.46, -0.5, -0.14], [-0.43, -0.04, -0.04]]);
const TRUNK = curve([[-0.1, -0.04, 0.24], [-0.04, 0.22, 0.25], [0.07, 0.42, 0.14]]);
const LPA = curve([[0.07, 0.42, 0.14], [0.36, 0.52, 0], [0.82, 0.5, -0.1]]);
const RPA = curve([[0.07, 0.42, 0.14], [-0.12, 0.5, -0.2], [-0.82, 0.46, -0.2]]);
const AORTA = curve([[0.08, -0.02, 0.02], [-0.08, 0.34, 0.06], [-0.06, 0.68, 0], [0.12, 0.82, -0.12], [0.3, 0.7, -0.28], [0.34, 0.3, -0.38], [0.34, -0.95, -0.38]]);
const PV = [[[0.82, 0.36, -0.25], [0.55, 0.34, -0.22], [0.32, 0.32, -0.18]], [[0.82, 0.18, -0.25], [0.55, 0.22, -0.22], [0.32, 0.26, -0.18]],
  [[-0.82, 0.3, -0.36], [-0.3, 0.32, -0.34], [0.14, 0.32, -0.22]], [[-0.82, 0.14, -0.36], [-0.3, 0.22, -0.34], [0.14, 0.26, -0.22]]].map(curve);

const FLOW = [
  [SVC.concat([[-0.4, 0.15, 0.16]]), IVC.concat([[-0.4, 0.12, 0.16]])],
  [[[-0.4, 0.2, 0.24], [-0.33, -0.08, 0.3], [-0.24, -0.4, 0.32]]],
  [[[-0.22, -0.44, 0.34], [-0.1, -0.22, 0.36]].concat(TRUNK)],
  [LPA, RPA],
  [PV[0].concat([[0.24, 0.32, 0.04]]), PV[2].concat([[0.24, 0.32, 0.04]])],
  [[[0.24, 0.3, 0.1], [0.28, 0.02, 0.22], [0.34, -0.36, 0.24]]],
  [[[0.34, -0.4, 0.24], [0.14, -0.16, 0.2]].concat(AORTA)]
];
const SIGNAL = [null, [[[-0.47, 0.42, 0.26], [-0.2, 0.44, 0.1], [0.16, 0.36, 0.1]], [[-0.47, 0.42, 0.26], [-0.34, 0.2, 0.28], [-0.13, 0.03, 0.3]]], null,
  [[[-0.13, 0.03, 0.3], [0, -0.1, 0.32], [0.05, -0.3, 0.32], [0.2, -0.66, 0.26]]],
  [[[0, -0.4, 0.33], [-0.34, -0.55, 0.34], [-0.48, -0.3, 0.34]], [[0.2, -0.68, 0.26], [0.48, -0.46, 0.26], [0.52, -0.16, 0.24]]], null];

/* one beat of a normal rhythm from js/ecg.js, with the part that belongs to the step picked out */
const WAVE_PART = [[-0.22, -0.1], [-0.22, -0.09], [-0.1, -0.05], [-0.06, -0.03], [-0.05, 0.07], [0.18, 0.45]];
function beat(n) {
  if (typeof ecgModel !== "function") return "";
  const m = ecgModel("nsr", 60, 3, 3), b = m.beats.find(t => t > 0.4) || 1, from = b - 0.36, to = b + 0.55;
  const X = t => ((t - from) / (to - from) * 300).toFixed(1), Y = v => (70 - v * 52).toFixed(1);
  const path = (a, z) => { let d = ""; for (let i = Math.max(0, Math.ceil(a * m.fs)); i <= z * m.fs && i < m.v.length; i++) d += `${d ? "L" : "M"}${X(i / m.fs)} ${Y(m.v[i])}`; return d; };
  const part = n >= 0 ? WAVE_PART[n] : null;
  const names = [[-0.16, "P"], [0.04, "QRS"], [b ? 0.32 : 0, "T"]];
  return `<svg class="vzwave" viewBox="0 0 300 100" role="img" aria-label="One heartbeat on the ECG: P wave, QRS complex and T wave"><path d="${path(from, to)}" class="vzecg"/>${part ? `<path d="${path(b + part[0], b + part[1])}" class="vzecg on"/>` : ""}${names.map(([t, l]) => `<text x="${X(b + t)}" y="96" text-anchor="middle">${l}</text>`).join("")}</svg>`;
}

window.VIZ.add("vz-heart", {
  scene(s) {
    const beatView = s.view === "beat", solid = beatView ? 0.32 : 1, items = [];
    const mesh = (p, m, extra) => items.push(Object.assign({ p }, m, extra));
    const at = (p, pt) => items.push({ p, at: pt });
    /* back wall of the ventricles, so the chambers sit inside a heart shape */
    mesh("wall", E.ball([0.05, -0.33, -0.04], [0.62, 0.55, 0.3], { nu: 20, nv: 12, keep: c => c[2] < -0.02 }), { a: beatView ? 0.3 : 1, bias: -0.4 });
    mesh("ra", E.ball([-0.41, 0.17, 0.02], [0.27, 0.31, 0.2]), { a: solid });
    mesh("la", E.ball([0.24, 0.3, -0.12], [0.28, 0.21, 0.18]), { a: solid });
    mesh("rv", E.moved(E.ball([-0.22, -0.34, 0.1], [0.32, 0.34, 0.2]), p => [p[0] - (p[1] + 0.34) * 0.25, p[1], p[2]]), { a: solid });
    mesh("lv", E.moved(E.ball([0.29, -0.3, 0.02], [0.27, 0.43, 0.22]), p => [p[0] - (p[1] + 0.3) * 0.22, p[1], p[2]]), { a: solid });
    mesh("septum", E.tube(curve([[0.04, 0.02, 0.14], [0.08, -0.3, 0.2], [0.25, -0.72, 0.1]]), 0.04, { cap: true }), { a: solid, bias: 0.1 });
    mesh("svc", E.tube(SVC, 0.095, { cap: true }), { a: solid });
    mesh("ivc", E.tube(IVC, 0.1, { cap: true }), { a: solid });
    [TRUNK, LPA, RPA].forEach((path, i) => mesh("pulm-artery", E.tube(path, i ? 0.066 : 0.095, { cap: true }), { a: solid }));
    mesh("aorta", E.tube(AORTA, t => 0.105 - 0.03 * t, { cap: true }), { a: solid });
    [[[-0.05, 0.74, 0], [-0.1, 1.04, 0]], [[0.1, 0.84, -0.08], [0.1, 1.06, -0.08]], [[0.24, 0.78, -0.2], [0.32, 1.02, -0.2]]].forEach(b => mesh("aorta", E.tube(b, 0.04, { cap: true, seg: 6 }), { a: solid }));
    PV.forEach(path => mesh("pulm-veins", E.tube(path, 0.045, { cap: true, seg: 6 }), { a: solid }));
    if (!beatView) {
      mesh("tricuspid", E.ring([-0.32, -0.08, 0.27], [0.2, 1, 0.9], 0.1, 0.028), { bias: 0.25 });
      mesh("mitral", E.ring([0.27, 0.05, 0.22], [-0.1, 1, 0.9], 0.095, 0.028), { bias: 0.25 });
      mesh("pulm-valve", E.ring([-0.075, 0.1, 0.32], [0.25, 1, 0.5], 0.07, 0.024), { bias: 0.3 });
      mesh("aortic-valve", E.ring([0.07, -0.01, 0.25], [-0.3, 1, 0.8], 0.07, 0.024), { bias: 0.3 });
      at("svc", [-0.43, 0.85, 0.06]); at("ivc", [-0.45, -0.8, -0.05]); at("aorta", [-0.02, 0.8, 0.02]); at("pulm-artery", [0.5, 0.53, 0]); at("pulm-veins", [0.66, 0.2, -0.2]);
      at("tricuspid", [-0.38, -0.08, 0.3]); at("mitral", [0.33, 0.05, 0.26]); at("pulm-valve", [-0.12, 0.11, 0.36]); at("aortic-valve", [0.1, 0.0, 0.3]);
      at("septum", [0.14, -0.5, 0.22]); at("wall", [0.55, -0.6, 0]);
    } else {
      const wire = (p, pts, w) => items.push({ p, line: curve(pts), w, bias: 0.5 });
      const node = (p, pt) => { items.push({ p, dot: pt, r: 8, bias: 0.6 }); at(p, pt); };
      node("sa-node", [-0.47, 0.42, 0.26]); node("av-node", [-0.13, 0.03, 0.3]);
      items.push({ p: "sa-node", line: curve([[-0.47, 0.42, 0.26], [-0.36, 0.2, 0.3], [-0.13, 0.03, 0.3]]), w: 2, dash: true, bias: 0.5 });
      wire("bundle", [[-0.13, 0.03, 0.3], [-0.04, -0.06, 0.32], [0.01, -0.14, 0.33]], 6);
      wire("branches", [[0.01, -0.14, 0.33], [0.05, -0.34, 0.33], [0.2, -0.68, 0.27]], 4);
      wire("branches", [[0.01, -0.14, 0.33], [-0.04, -0.34, 0.34], [-0.02, -0.46, 0.34]], 4);
      wire("purkinje", [[-0.02, -0.46, 0.34], [-0.2, -0.6, 0.34], [-0.4, -0.52, 0.34], [-0.48, -0.3, 0.34]], 2.5);
      wire("purkinje", [[0.2, -0.68, 0.27], [0.36, -0.64, 0.26], [0.5, -0.44, 0.26], [0.53, -0.16, 0.24]], 2.5);
      at("bundle", [-0.04, -0.06, 0.32]); at("branches", [0.06, -0.36, 0.33]); at("purkinje", [-0.42, -0.5, 0.34]);
    }
    at("ra", [-0.52, 0.2, 0.2]); at("la", [0.4, 0.32, 0.05]); at("rv", [-0.32, -0.42, 0.3]); at("lv", [0.42, -0.32, 0.24]);
    const paths = beatView ? SIGNAL[s.n] : s.view === "flow" && s.n >= 0 ? FLOW[s.n] : null;
    return { items, cam: { yaw: 0, pitch: 0.05, zoom: 1.08 }, anim: paths ? t => paths.flatMap(p => E.flow(p, t, { n: beatView ? 2 : 4, c: beatView ? "signal" : "flow", r: 4.5 })) : null };
  },
  below: s => s.view === "beat" ? beat(s.n) : ""
});
})();
