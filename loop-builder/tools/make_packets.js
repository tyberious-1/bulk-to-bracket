// make_packets.js <out dir> <cards cache json> <deck.dck> [deck.dck ...]
// One markdown packet per built deck for a reviewer (a person or a model): the commander(s) with full text, then every other card with type line and text, grouped as land / nonland.
const fs = require("fs"), path = require("path");
const [out, cachePath, ...decks] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const cache = JSON.parse(fs.readFileSync(cachePath)), by = new Map();
for (const c of Object.values(cache)) by.set(c.name, c);
const card = (n) => by.get(n) || by.get(n.split(" // ")[0]);
for (const f of decks) {
  const lines = fs.readFileSync(f, "utf8").split("\n"); let sec = "", cmd = [], main = [];
  for (const l of lines) { const m = l.match(/^\[(\w+)\]/); if (m) { sec = m[1].toLowerCase(); continue; } const k = l.match(/^(\d+) (.+?)(?:\|.*)?$/); if (!k) continue; (sec === "commander" ? cmd : sec === "main" ? main : []).push([Number(k[1]), k[2]]); }
  const fmt = (c, n) => { if (!c) return n + " (no card data)"; return "- **" + c.name + "** " + (c.mana_cost || "") + " | " + c.type_line + " | " + String(c.oracle_text || "").replace(/\n/g, " / ").slice(0, 420); };
  let md = "# Deck: " + cmd.map((x) => x[1]).join(" + ") + "\n\n## Commander(s)\n" + cmd.map(([, n]) => fmt(card(n), n)).join("\n") + "\n\n## Nonland cards\n";
  const lands = [], non = [];
  for (const [q, n] of main) { const c = card(n); if (c && /\bLand\b/.test(c.type_line.split("//")[0])) lands.push(q + " " + n); else non.push(fmt(c, n)); }
  md += non.join("\n") + "\n\n## Lands\n" + lands.join(", ") + "\n";
  fs.writeFileSync(path.join(out, path.basename(f, ".dck") + ".md"), md);
}
console.log(decks.length + " packets in " + out);
