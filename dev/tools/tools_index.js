// tools_index.js: writes dev/tools/TOOLS.md, one line per tool script under dev/tools (and its precon_research folder),
// taken from the script's own header comment. Run it after adding or changing a tool:  node dev/tools/tools_index.js
// Why (Seth 2026-12-13): I rebuilt a play reader while playprof.js, pace.js and synergy.js already measured most of it.
// Look here before writing a new tool.
const fs = require("fs"), path = require("path");
const root = __dirname;
const skip = /node_modules|\/work\/|\/fixtures?\/|\/baselines\/|\/expert_lists\//;
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (skip.test(p + "/")) continue;
    if (e.isDirectory()) walk(p);
    else if (/\.(js|sh|py)$/.test(e.name) && e.name !== "tools_index.js") files.push(p);
  }
})(root);
function header(p) {
  const L = fs.readFileSync(p, "utf8").split("\n").slice(0, 25);
  const out = [];
  for (const l of L) {
    if (/^#!/.test(l)) continue;
    const m = l.match(/^\s*(?:\/\/|#|\*|\/\*\*?)\s?(.*)$/) || (out.length === 0 && l.match(/^\s*"""(.*)$/));
    if (m) { const t = m[1].replace(/\*\/$/, "").trim(); if (t) out.push(t); if (out.join(" ").length > 220) break; }
    else if (out.length) break;
    else if (l.trim() && !/^(const|let|var|import|from|require|use strict|"use strict"|set -)/.test(l.trim())) continue;
  }
  const s = out.join(" ").replace(/\s+/g, " ");
  return s ? (s.length > 240 ? s.slice(0, 237) + "..." : s) : "(no header comment: add one)";
}
const groups = {};
for (const p of files.sort()) { const rel = path.relative(root, p); const g = path.dirname(rel); (groups[g] = groups[g] || []).push([path.basename(rel), header(p)]); }
let md = "# Tool index (generated)\n\nOne line per script, from its header comment. Regenerate with `node dev/tools/tools_index.js`.\n" +
  "Look here before writing a new tool; scratchpad tools are lost on reboot, so move one here if it is worth keeping.\n";
for (const g of Object.keys(groups).sort()) {
  md += `\n## dev/tools/${g === "." ? "" : g}\n\n`;
  for (const [f, h] of groups[g]) md += `- \`${f}\`: ${h.replace(/\|/g, "/")}\n`;
}
fs.writeFileSync(path.join(root, "TOOLS.md"), md);
console.log(`wrote dev/tools/TOOLS.md: ${files.length} tools in ${Object.keys(groups).length} folders`);
