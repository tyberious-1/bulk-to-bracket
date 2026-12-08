// Usage: node podread.js <log> [<log> ...]   -- four-player pods: per deck, wins split by how they were won, near-wins and
// elimination order. Pools the logs given (each log's games are read on their own, so lanes can be passed together).
//   win(all)  won because every opponent lost          win(alt)  won by a card's effect (e.g. Peace in Our Time)
//   near      did not win but was one of the last two players alive (eliminated last, or alive when an alt-win ended it)
//   1st out   was the first player eliminated
//   avgOut    average place it went out in (1 = first out, 3 = last out before the winner; alive at an alt win = 3)
//   wLife     average life the winner had left in games this deck lost as one of the last two (low = it came close)
//   close     near-wins where this deck dealt the winner at least CLOSE_DMG damage (default 10): it pressured the winner,
//             not only outlived the others (a Svella "near-win" dealt 5 damage all game, 2026-12-08)
//   dWin      average damage this deck dealt the eventual winner in its near-win games
// Damage is credited to the player who cast, played or activated the source card, or else who last attacked with it (tokens).
// Reads only what the log states: Turn, Life and Game Outcome lines. A player whose life never reached 0 but who lost (empty
// library, alt win) is placed at the game's end.
const fs = require("fs");
const logs = process.argv.slice(2);
if (!logs.length) { console.error("usage: node podread.js <log> [<log> ...]"); process.exit(1); }
const short = (n) => n.replace(/ H$/, "").replace(/,.*$/, "");
const D = {};
const CLOSE_DMG = +(process.env.CLOSE_DMG || 10);
const deck = (n) => (D[n] = D[n] || { games: 0, winAll: 0, winAlt: 0, near: 0, close: 0, dWin: [], first: 0, outSum: 0, outN: 0, wLife: [], altBy: {} });
let games = 0, timeouts = 0;
for (const f of logs) {
  const text = fs.readFileSync(f, "utf8");
  for (const g of text.split(/(?=^Turn: Turn 1 \()/m).slice(1)) {
    if (!/^Game Outcome: .* has won/m.test(g)) continue;
    // A game that hits the Forge clock (-c) ends with every player "has won": a draw, not a win for anyone.
    if ((g.match(/^Game Outcome: .* has won/gm) || []).length > 1) { timeouts++; continue; }
    games++;
    const names = {}, life = {}, out = [];
    let lastLife = {};
    const owner = {}, dmgTo = {}, attackers = {};   // card name -> seat; dmgTo[from seat][to seat] = damage
    for (const l of g.split("\n")) {
      let m;
      if ((m = l.match(/^(?:Add To Stack: |Land: )Ai\((\d)\)-.*? (?:cast|played|activated|triggered) (.+?)(?: targeting .*)?$/))) {
        owner[m[2].replace(/ \(\d+\)$/, "")] = m[1];
      } else if ((m = l.match(/^Combat: Ai\((\d)\)-.*? assigned (.+) to attack /))) {
        attackers[m[1]] = m[2];   // names joined by ", " and " and ": matched by inclusion below (tokens have no cast line)
      } else if ((m = l.match(/^Damage: (.+?) deals (\d+) (?:combat |non-combat )?damage to Ai\((\d)\)/))) {
        const src = m[1].replace(/ \(\d+\)$/, "");
        const from = owner[src] || Object.keys(attackers).find((k) => attackers[k].includes(src));
        if (from && from !== m[3]) { dmgTo[from] = dmgTo[from] || {}; dmgTo[from][m[3]] = (dmgTo[from][m[3]] || 0) + +m[2]; }
      } else if ((m = l.match(/^Life: Life: Ai\((\d)\)-(.*?) (-?\d+) > (-?\d+)$/))) {
        names[m[1]] = m[2]; lastLife[m[1]] = +m[4];
        if (+m[4] <= 0 && !out.includes(m[1])) out.push(m[1]);
      } else if ((m = l.match(/^Game Outcome: Ai\((\d)\)-(.*?) has (won|lost)(.*)$/))) {
        names[m[1]] = m[2];
        if (m[3] === "won") life.winner = m[1], life.alt = /due to effect|by spell/.test(m[4]) ? (m[4].match(/'([^']+)'/) || [])[1] || "effect" : "";
        else if (!out.includes(m[1])) out.push(m[1]);   // lost at the end (library, alt win): placed last, in log order
      }
    }
    const w = life.winner;
    for (const s of Object.keys(names)) {
      const d = deck(short(names[s]));
      d.games++;
      if (s === w) { if (life.alt) { d.winAlt++; d.altBy[life.alt] = (d.altBy[life.alt] || 0) + 1; } else d.winAll++; continue; }
      const place = out.indexOf(s) + 1;   // 1 = first out
      if (place === 1) d.first++;
      if (place) { d.outSum += place; d.outN++; }
      if (place && place === out.length) {
        d.near++;
        if (w && lastLife[w] !== undefined) d.wLife.push(lastLife[w]);
        const dealt = (dmgTo[s] && dmgTo[s][w]) || 0;
        d.dWin.push(dealt);
        if (dealt >= CLOSE_DMG) d.close++;
      }
    }
  }
}
const pct = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "-");
console.log(`${games} games` + (timeouts ? ` (+${timeouts} timed out, no winner, left out)` : ""));
console.log("deck".padEnd(16), "games", "win(all)", "win(alt)", " near", "  close", "dWin", "1st out", "avgOut", "wLife", " alt wins by");
for (const [n, d] of Object.entries(D).sort((a, b) => b[1].winAll + b[1].winAlt - (a[1].winAll + a[1].winAlt))) {
  const wl = d.wLife.length ? Math.round(d.wLife.reduce((a, b) => a + b, 0) / d.wLife.length) : "-";
  console.log(n.slice(0, 16).padEnd(16), String(d.games).padStart(5), `${d.winAll} ${pct(d.winAll, d.games)}`.padStart(8),
    `${d.winAlt} ${pct(d.winAlt, d.games)}`.padStart(8), `${d.near} ${pct(d.near, d.games)}`.padStart(8),
    `${d.close} ${pct(d.close, d.games)}`.padStart(7), String(d.dWin.length ? Math.round(d.dWin.reduce((a, b) => a + b, 0) / d.dWin.length) : "-").padStart(4),
    pct(d.first, d.games).padStart(7), (d.outN ? (d.outSum / d.outN).toFixed(2) : "-").padStart(6), String(wl).padStart(5),
    " " + Object.entries(d.altBy).map(([k, v]) => `${k} ${v}`).join(", "));
}
