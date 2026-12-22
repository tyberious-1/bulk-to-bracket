// fetch_cards.js <out.json> <deck.dck>...: full Scryfall card objects (cmc, mana_cost, produced_mana, oracle text) for every card name in the decks.
// Sends card names only. Basic lands are skipped.
const fs = require("fs");
const [, , out, ...decks] = process.argv;
const names = new Set();
for (const d of decks) for (const line of fs.readFileSync(d, "utf8").split("\n")) { const m = line.match(/^\d+ (.+?)\s*$/); if (m) { const n = m[1].split("|")[0].split(" // ")[0]; if (!/^(Island|Mountain|Plains|Swamp|Forest|Wastes)$/.test(n)) names.add(n); } }
(async () => {
  const cards = [], missing = [], want = [...names];
  for (let i = 0; i < want.length; i += 75) {
    const res = await fetch("https://api.scryfall.com/cards/collection", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": "loop-builder/1.0" }, body: JSON.stringify({ identifiers: want.slice(i, i + 75).map((name) => ({ name })) }) });
    if (!res.ok) throw new Error("Scryfall " + res.status);
    const data = await res.json(); cards.push(...(data.data || [])); missing.push(...(data.not_found || []).map((x) => x.name));
    await new Promise((r) => setTimeout(r, 100));
  }
  fs.writeFileSync(out, JSON.stringify(cards)); console.log("wrote", cards.length, "of", want.length, "not found:", missing.join(", "));
})();
