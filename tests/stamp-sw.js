// Keeps the service worker's version numbers honest (not part of the app).
//   node tests/stamp-sw.js      after changing any app file or data file
// sw.js records a hash of the app files (SHELL), of the data files (DATA) and of the visuals (VIZ). When a hash no longer matches, the matching
// version is bumped (VERSION v16 -> v17, DATA_VERSION d1 -> d2, VIZ_VERSION z1 -> z2) and the hash is updated, so that phones fetch the changed files. tests/check-data.js fails when a hash is stale.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const root = path.join(__dirname, "..");
const swPath = path.join(root, "sw.js");

function lists(sw) {
  const arr = name => JSON.parse(sw.match(new RegExp("const " + name + " = (\\[[\\s\\S]*?\\]);"))[1].replace(/,\s*\]/, "]"));
  return { shell: arr("SHELL"), data: arr("DATA"), viz: arr("VIZ") };
}
function hashOf(files) {
  const h = crypto.createHash("sha1");
  files.filter(f => f !== "./").slice().sort().forEach(f => { h.update(f + "\0"); h.update(fs.readFileSync(path.join(root, f))); h.update("\0"); });
  return h.digest("hex").slice(0, 16);
}
function current() {
  const sw = fs.readFileSync(swPath, "utf8"), { shell, data, viz } = lists(sw);
  return { sw, shell: hashOf(shell), data: hashOf(data), viz: hashOf(viz) };
}
module.exports = { current };

if (require.main === module) {
  let { sw, shell, data, viz } = current();
  const get = n => (sw.match(new RegExp("const " + n + " = \"([^\"]*)\";")) || [])[1];
  const set = (n, v) => { sw = sw.replace(new RegExp("(const " + n + " = \")[^\"]*(\";)"), "$1" + v + "$2"); };
  const bump = (v, p) => p + (parseInt(v.slice(p.length), 10) + 1);
  [["SHELL_HASH", shell, "VERSION", "v"], ["DATA_HASH", data, "DATA_VERSION", "d"], ["VIZ_HASH", viz, "VIZ_VERSION", "z"]].forEach(([hn, h, vn, p]) => {
    const old = get(hn);
    if (old === h) return console.log(`${vn} ${get(vn)}: unchanged`);
    const before = get(vn);
    if (old !== "pending") set(vn, bump(before, p));
    set(hn, h);
    console.log(`${vn}: ${before} -> ${old === "pending" ? before : bump(before, p)}`);
  });
  fs.writeFileSync(swPath, sw);
  const s2 = fs.readFileSync(swPath, "utf8");
  console.log("VERSION", (s2.match(/const VERSION = "([^"]*)"/) || [])[1], "· DATA_VERSION", (s2.match(/const DATA_VERSION = "([^"]*)"/) || [])[1], "· VIZ_VERSION", (s2.match(/const VIZ_VERSION = "([^"]*)"/) || [])[1]);
}
