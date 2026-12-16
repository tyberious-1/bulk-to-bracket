// synergy.js <log>... : how much a deck's cards set each other off in pod games, and how REPEATABLY, not who won
// (Seth 2026-12-11: "winning isn't the only metric; how good a deck performs repeatably is also a good measure").
// A trigger = an "Add To Stack: <player> triggered <card>" line: a card reacted to something (a cast, an attack, a death,
// a token, an upkeep). Lands are left out (Hedge Maze, Path of Ancestry are not the deck's web). Per deck, pooled over logs:
//   trig/g     nonland triggers per game, commander's own triggers apart (cmd/g)
//   per spell  triggers per spell cast: how much each spell sets off (higher = the cards feed each other)
//   +cmd       per spell with the commander's own triggers counted: a commander engine (Seven of Nine draws per modal
//              spell) shows here, not in per spell (2026-12-12: per spell scored Seven's right plan as a loss)
//   srcs/g     distinct cards that triggered in a game: how wide the web is (one engine card vs many)
//   on@6       share of games with 3+ nonland triggers by round 6: the engine came online early
//   spread     game-to-game spread of trig/g (coefficient of variation: 0 = every game alike, 1+ = feast or famine)
//   dead       share of games with 0-1 nonland triggers all game
// Rounds count each player's turn as one (Forge's turn number / players). Commander = the deck's name in the log.
const fs = require("fs");
// --pool <label> --keep <regex> (2026-12-13): pool every deck whose name does not match <regex> under <label>, for runs of
// --min N (2026-12-14): hide decks with fewer than N games (default 6; pods of 4 games per deck need --min 4).
// many commanders with one game each (the 665-commander duels); spread is then across commanders, not one deck's games.
const logs = [];
let pool = null, keep = null, minGames = 6;
for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (a === "--pool") pool = process.argv[++i]; else if (a === "--keep") keep = new RegExp(process.argv[++i]); else if (a === "--min") minGames = Number(process.argv[++i]); else logs.push(a); }
if (!logs.length) { console.error("usage: node synergy.js <log>... [--pool <label> --keep <regex>] [--min N]"); process.exit(1); }
const short = (s) => s.replace(/ [A-Z#\d]$/, "").split(",")[0];
const decks = {};
for (const f of logs) {
  for (const g of fs.readFileSync(f, "utf8").split(/^Game Result: .*$/m)) {
    if (!/Game Outcome: /.test(g)) continue;
    const lands = new Set(), players = new Set(), per = {};
    let turn = 0;
    const P = (p) => (per[p] = per[p] || { trig: 0, cmd: 0, casts: 0, srcs: new Set(), by6: 0 });
    for (const l of g.split("\n")) {
      let m;
      if ((m = l.match(/^Turn: Turn (\d+) \(Ai\(\d\)-(.+)\)$/))) { turn = +m[1]; players.add(m[2]); continue; }
      if ((m = l.match(/^Land: Ai\(\d\)-(.+?) played (.+?)(?: \(\d+\))?$/))) { lands.add(m[2].trim()); continue; }
      if ((m = l.match(/^Add To Stack: Ai\(\d\)-(.+?) (cast|triggered) (.+?)(?: targeting.*)?$/))) {
        const p = P(m[1]), card = m[3].replace(/ \(\d+\)$/, "").trim();
        if (m[2] === "cast") { p.casts++; continue; }
        if (lands.has(card)) continue;
        const round = Math.ceil(turn / Math.max(players.size, 1));
        if (short(m[1]) === card.split(",")[0]) { p.cmd++; continue; }
        p.trig++; p.srcs.add(card); if (round <= 6) p.by6++;
      }
    }
    for (const [name, p] of Object.entries(per)) {
      const key = pool && !(keep && keep.test(name)) ? pool : short(name);
      const d = (decks[key] = decks[key] || []);
      d.push(p);
    }
  }
}
const avg = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const cv = (a) => { const m = avg(a); return m ? Math.sqrt(avg(a.map((x) => (x - m) ** 2))) / m : 0; };
console.log("deck                  games  trig/g  cmd/g  per spell   +cmd  srcs/g  on@6   spread  dead");
for (const [d, gs] of Object.entries(decks).sort((a, b) => avg(b[1].map((p) => p.trig)) - avg(a[1].map((p) => p.trig)))) {
  if (gs.length < minGames) continue;
  const t = gs.map((p) => p.trig);
  const ps = avg(gs.map((p) => p.trig)) / (avg(gs.map((p) => p.casts)) || 1);
  const psc = (avg(gs.map((p) => p.trig)) + avg(gs.map((p) => p.cmd))) / (avg(gs.map((p) => p.casts)) || 1);
  const pct = (x) => (Math.round(100 * x) + "%").padStart(5);
  console.log(`${d.slice(0, 20).padEnd(20)} ${String(gs.length).padStart(6)} ${avg(t).toFixed(1).padStart(7)} ${avg(gs.map((p) => p.cmd)).toFixed(1).padStart(6)} ${ps.toFixed(2).padStart(10)} ${psc.toFixed(2).padStart(6)} ${avg(gs.map((p) => p.srcs.size)).toFixed(1).padStart(7)} ${pct(gs.filter((p) => p.by6 >= 3).length / gs.length)} ${cv(t).toFixed(2).padStart(7)} ${pct(gs.filter((p) => p.trig <= 1).length / gs.length)}`);
}
