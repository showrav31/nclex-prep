/* Where to listen (3D body, front and back): heart valve areas and lung fields as tappable spots.
   Screen left is the client's right while she looks at the front. Spot positions are approximate teaching positions. */
(function () {
const E = window.VIZ.engine;
/* y, half width, half depth */
const BODY = [[1.32, 0.17, 0.17], [1.08, 0.19, 0.19], [0.98, 0.45, 0.24], [0.86, 0.68, 0.3], [0.62, 0.66, 0.36], [0.32, 0.6, 0.38], [0.02, 0.53, 0.33], [-0.32, 0.47, 0.29], [-0.72, 0.53, 0.33], [-1.05, 0.56, 0.32]];
function ringAt(y) {
  for (let i = 0; i < BODY.length - 1; i++) { const a = BODY[i], b = BODY[i + 1]; if (y <= a[0] && y >= b[0]) { const k = (a[0] - y) / (a[0] - b[0]); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; } }
  return [0.5, 0.3];
}
/* a point on the skin: side +1 front, -1 back */
const skin = (x, y, side, lift = 0.015) => { const [rx, rz] = ringAt(y); return [x, y, side * (rz * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2)) + lift)]; };
const onSkin = (pts, side) => E.spline(pts.map(p => [p[0], p[1], 0]), 5).map(p => skin(p[0], p[1], side));

/* id: [x, y, side]. x < 0 is the client's right */
const SPOTS = {
  heart: { aortic: [-0.12, 0.62, 1], pulmonic: [0.12, 0.62, 1], erb: [0.12, 0.47, 1], tricuspid: [0.1, 0.32, 1], mitral: [0.31, 0.22, 1] },
  front: { trachea: [0, 0.98, 1], "right-upper": [-0.32, 0.68, 1], "left-upper": [0.32, 0.68, 1], "right-middle": [-0.38, 0.3, 1] },
  back: { "upper-back": [-0.34, 0.68, -1], "between-blades": [0.11, 0.55, -1], "right-base": [-0.3, 0.1, -1], "left-base": [0.3, 0.1, -1] }
};
const EXTRA = { "upper-back": [[0.34, 0.68, -1]] };

window.VIZ.add("vz-listen", {
  scene(s) {
    const items = [Object.assign({ p: null }, E.loft(BODY, { seg: 24 }), { c: "skin" }),
      Object.assign({ p: null }, E.ball([0, 1.52, 0], [0.22, 0.26, 0.22]), { c: "skin" })];
    [-1, 1].forEach(k => items.push(Object.assign({ p: null }, E.tube(E.spline([[k * 0.6, 0.84, 0], [k * 0.8, 0.5, 0], [k * 0.88, -0.25, 0]], 5), t => 0.13 - 0.05 * t, { cap: true }), { c: "skin" })));
    const line = (pts, side, w) => items.push({ p: null, line: onSkin(pts, side), w: w || 2, c: "bone", a: 0.85, bias: 0.12 });
    // landmarks: collar bones, breastbone and ribs in front; spine and shoulder blades behind
    [-1, 1].forEach(k => {
      line([[k * 0.05, 0.86], [k * 0.3, 0.9], [k * 0.55, 0.92]], 1, 3);
      [0.72, 0.56, 0.4, 0.22].forEach(y => line([[k * 0.06, y], [k * 0.3, y - 0.02], [k * 0.52, y - 0.12]], 1));
      line([[k * 0.14, 0.82], [k * 0.46, 0.76], [k * 0.34, 0.36], [k * 0.14, 0.82]], -1, 2.5);
      [0.2, 0.02].forEach(y => line([[k * 0.06, y], [k * 0.3, y - 0.02], [k * 0.46, y - 0.1]], -1));
    });
    line([[0, 0.84], [0, 0.55], [0, 0.26]], 1, 5);
    line([[0, 1.05], [0, 0.4], [0, -0.55]], -1, 4);
    const spots = SPOTS[s.view];
    Object.keys(spots).forEach(p => [spots[p]].concat(EXTRA[p] || []).forEach(([x, y, side]) => {
      const pt = skin(x, y, side, 0.03);
      items.push({ p, dot: pt, r: 9, bias: 0.2 }, { p, at: pt, n: [0, 0, side] });
    }));
    return { items, cam: { yaw: s.view === "back" ? Math.PI : 0, pitch: 0, zoom: 1.32 } };
  }
});
})();
