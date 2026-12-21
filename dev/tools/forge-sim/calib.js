// calib.js <log>... [--cards "A|B"]: compare Forge builds (2026-12-20: 2.0.16 vs daily snapshot) on the same pods.
// Per log: games, minutes per game, turns per game, winners, attack spread (per attacking player per combat, the share of
// its attackers sent at its most-attacked opponent; 1.0 = always everything at one player), and how often the named cards'
// abilities were activated (cards forge_fit flags as aiIdle). Reads run_sim.sh logs (Forge "sim" output).
const fs = require("fs");
const args = process.argv.slice(2);
const ci = args.indexOf("--cards");
const cards = ci >= 0 ? args.splice(ci, 2)[1].split("|").map((s) => s.trim()) : [];
for (const f of args) {
  const t = fs.readFileSync(f, "utf8").split("\n");
  const ms = [], winners = {}, turns = [];
  let lastTurn = 0;
  const atk = {}; // attacker -> {turn -> {defender -> n}}
  let turn = 0;
  const act = Object.fromEntries(cards.map((c) => [c, 0]));
  for (const l of t) {
    let m;
    if ((m = l.match(/^Turn: Turn (\d+) /))) { turn = +m[1]; lastTurn = turn; continue; }
    if ((m = l.match(/^Game Result: Game \d+ ended in (\d+) ms\. (.*) has won/))) { ms.push(+m[1]); turns.push(lastTurn); const w = m[2].replace(/^Ai\(\d\)-/, "").split(",")[0]; winners[w] = (winners[w] || 0) + 1; continue; }
    if ((m = l.match(/^Game Result: Game \d+ ended in (\d+) ms/))) { ms.push(+m[1]); turns.push(lastTurn); winners.draw = (winners.draw || 0) + 1; continue; }
    if ((m = l.match(/^Combat: (Ai\(\d\))-.*? assigned .* to attack (Ai\(\d\))/))) {
      const a = (atk[m[1]] = atk[m[1]] || {}); const k = f + turn; const row = (a[k] = a[k] || {}); row[m[2]] = (row[m[2]] || 0) + 1; continue;
    }
    for (const c of cards) if (l.includes("activated " + c)) act[c]++;
  }
  let share = 0, n = 0;
  for (const a of Object.values(atk)) for (const row of Object.values(a)) { const v = Object.values(row); const tot = v.reduce((x, y) => x + y, 0); if (tot >= 2) { share += Math.max(...v) / tot; n++; } }
  const avg = (a) => a.length ? (a.reduce((x, y) => x + y, 0) / a.length) : 0;
  console.log(`${f.split("/").pop()}: games ${ms.length} | ${(avg(ms) / 60000).toFixed(1)} min/game | last turn ${avg(turns).toFixed(0)} | spread ${n ? (share / n).toFixed(2) : "-"} over ${n} multi-attacker combats | wins ${JSON.stringify(winners)}${cards.length ? " | activations " + JSON.stringify(act) : ""}`);
}
