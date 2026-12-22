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
for (const [text, nums] of groups) console.log(`   ${range(nums)}) ${text.length > 150 ? text.slice(0, 149) + "…" : text}${nums.length > 1 ? `   (x${nums.length})` : ""}`);
