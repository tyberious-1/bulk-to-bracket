// review.js <duel log>: per own turn of the human seat ("Claude"), what the game looked like and what was done.
// Reads the log of a duel.sh / loop.sh game (state blocks "-- T<n> <player> <phase>" and "  [type] message" lines).
// Output: one row per own turn: lands in play, creatures, Thopters, spells cast, damage dealt, then the life of every player.
const fs = require("fs");
const me = process.argv[3] || "Claude";
const lines = fs.readFileSync(process.argv[2], "utf8").split("\n");
const clean = (s) => s.replace(/\s*\(\d{1,4}\)/g, "").trim();
const turns = {}; let cur = null, turnOf = null;
for (let i = 0; i < lines.length; i++) {
  const l = lines[i]; let m;
  if ((m = l.match(/^  \[turn\] Turn (\d+) \((.*)\)/))) { cur = +m[1]; turnOf = m[2].replace(/^Ai\(\d\)-/, ""); turns[cur] = turns[cur] || { n: cur, who: turnOf, cast: [], dmg: {}, lifeAtStart: null, lands: 0 }; continue; }
  if (!cur) continue;
  const t = turns[cur];
  if ((m = l.match(/^  \[stack_add\] (.*?) cast (.*?)(?: targeting .*)?$/))) { if (m[1] === t.who) t.cast.push(clean(m[2])); continue; }
  if ((m = l.match(/^  \[damage\] (.*) deals (\d+) (combat )?damage to (Friend_\w+|Claude)\./))) { if (t.who === me && m[3]) t.dmg[m[4]] = (t.dmg[m[4]] || 0) + +m[2]; continue; }
  if ((m = l.match(/^-- T(\d+) (\S+) MAIN1/)) && +m[1] === cur && !t.lifeAtStart) {
    const life = {}; let board = "", mine = "";
    for (let j = i + 1; j < i + 14 && j < lines.length; j++) {
      const s = lines[j]; let k;
      if ((k = s.match(/^   (\w+): life (-?\d+), hand (\d+), lands (\d+)\/(\d+)/))) { life[k[1]] = +k[2]; if (k[1] === me) { t.hand = +k[3]; t.lands = +k[5]; } }
      if (/^     board:/.test(s) && !board) { board = s; }
    }
    t.lifeAtStart = life;
    const th = board.match(/(\d+)x Thopter Token/); const one = /(^|; |board: )Thopter Token/.test(board);
    t.thopters = th ? +th[1] : one ? 1 : 0;
    t.board = board;
  }
}
const names = { Claude: "You", Friend_Picard: "Picard", Friend_Tellah: "Tellah", Friend_Squirrels: "Squirrels" };
console.log("turn  lands hand thopters | spells cast | combat damage dealt | life at start of turn (You/Picard/Tellah/Squirrels)");
for (const t of Object.values(turns).filter((x) => x.who === me)) {
  const L = t.lifeAtStart || {};
  const life = ["Claude", "Friend_Picard", "Friend_Tellah", "Friend_Squirrels"].map((p) => (L[p] === undefined ? "?" : L[p])).join("/");
  const d = Object.entries(t.dmg).map(([p, v]) => `${names[p]} ${v}`).join(", ") || "-";
  console.log(`T${String(t.n).padEnd(3)} ${String(t.lands).padStart(4)} ${String(t.hand ?? "?").padStart(4)} ${String(t.thopters ?? 0).padStart(8)} | ${t.cast.join(", ") || "(none)"} | ${d} | ${life}`);
}
