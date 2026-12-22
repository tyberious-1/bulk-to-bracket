// options.js: read the numbered option lines ("   12) text") on stdin and print them grouped:
// identical options (eight "Thopter Token ... gain 3 life") become one line "12, 15-17, 20) text  (x6)".
const lines = require("fs").readFileSync(0, "utf8").split("\n");
const groups = new Map();
for (const l of lines) {
  const m = l.match(/^\s+(\d+)\) (.*)$/);
  if (!m) continue;
  const key = m[2].replace(/\(\d+\)/g, "").replace(/ ::.*$/, (x) => x).trim();
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(+m[1]);
}
const range = (a) => { const o = []; for (let i = 0; i < a.length;) { let j = i; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++; o.push(j > i + 1 ? `${a[i]}-${a[j]}` : a.slice(i, j + 1).join(", ")); i = j + 1; } return o.join(", "); };
const wrap = (t, w) => { const out = []; let cur = ""; for (const word of t.split(" ")) { if ((cur + " " + word).trim().length > w) { out.push(cur); cur = word; } else cur = (cur + " " + word).trim(); } if (cur) out.push(cur); return out; };
for (const [text, nums] of groups) {
  const [head, ...rest] = text.split(" :: "); const body = rest.join(" :: ");
  console.log(`   ${range(nums)}) ${head}${nums.length > 1 ? `   (x${nums.length})` : ""}`);
  if (body && body !== head && !head.includes(body)) for (const l of wrap(body, 95)) console.log("        " + l);
}
