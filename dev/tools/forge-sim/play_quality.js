// play_quality.js <log>... [--by <regex with a group, on the file name>] [--skip <regex on deck names>] : how well a deck PLAYS, turn by turn, not who won
// (Seth 2026-12-13: "I dont care about wins or losses at the moment just consider how the deck plays and turn quality of
// play in to a measurable thing"). A player judges a turn by four questions; each own turn 1-10 the deck lived gets one
// point per yes (defined before any run, so the numbers cannot shape the definition):
//   mana     did it use its mana? mana sources tapped from this own turn to its next own turn >= 60% of the sources it had
//            (lands played so far + distinct nonland cards that have tapped for mana). Turn 1 is skipped (one land).
//   act      did it do something? cast a spell or activated an ability on its own turn
//   engine   did its cards work together? 1+ nonland trigger from its own cards (commander's own triggers included)
//   impact   did it touch the opponent? attacked, dealt damage to an opponent or their permanents, or removed one of
//            their permanents (a permanent of theirs leaving the battlefield right after this player put something on
//            the stack: an approximation)
//   plan     (added 2026-12-13) did the turn move the plan? a plan_rules.js cast/trigger event for commanders with an entry,
//            else plan_check.js's generic check (the commander's own triggers), plus the commander cast or attacking
// A "good turn" scores 3+ of 5. Deck lines (pooled over games):
//   good    share of own turns 2-10 that were good turns      mana/act/engine/impact  share of turns with that yes
//   miss    missed land drops on own turns 1-5, per game       cmdT  median own turn the commander was first cast
//   spread  game-to-game spread of the good-turn share (standard deviation): low = the deck plays alike every game
//   killT   median own turn the deck won on (games it won); won = share of games won. Added 2026-12-14 for games against the
//           lands-only dummies (Dummy_Vehicle / Dummy_Background), where the kill turn is the comparison with goldfish kill1
// Reads only what the log states. Ownership is by card name: a name a player cast, played, triggered or activated is
// theirs. Mana lines name no player; one is credited to whoever puts the next thing on the stack.
const fs = require("fs");
const RULES = require("./plan_rules");
const args = process.argv.slice(2);
let by = null, skip = null; const logs = [];
for (let i = 0; i < args.length; i++) { if (args[i] === "--by") by = new RegExp(args[++i]); else if (args[i] === "--skip") skip = new RegExp(args[++i]); else logs.push(args[i]); }
if (!logs.length) { console.error("usage: node play_quality.js <log>... [--by <regex>]"); process.exit(1); }
const short = (s) => s.replace(/ [A-Z#\d]$/, "").split(",")[0].trim();
const strip = (s) => s.replace(/ \(\d+\)$/, "").trim();
const decks = {};
// plan_rules.js "cast" and "trigger" rules only (no card types loaded here: rules that need typeOf are skipped)
function planRule(player, kind, card) {
  const full = Object.keys(RULES).find((k) => k.split(",")[0] === short(player)); if (!full) return false;
  const on = kind === "cast" ? "cast" : kind === "triggered" ? "trigger" : null; if (!on) return false;
  const h = { typeOf: () => "", cmcOf: () => 0, suited: () => false };
  return RULES[full].some((r) => { if (r.on !== on) return false; try { return !!r.when(on === "cast" ? { card } : { source: card }, h); } catch (e) { return false; } });
}
for (const f of logs) {
  for (const g of fs.readFileSync(f, "utf8").split(/^Game Result: .*$/m)) {
    if (!/Game Outcome: /.test(g)) continue;
    const owner = {}, P = {}, landNames = new Set();
    let cur = null, pendingMana = [];
    const pl = (p) => (P[p] = P[p] || { turns: [], lands: 0, srcs: new Map(), cmdT: null, own: 0 });
    const T = (p) => { const x = pl(p); return x.turns[x.turns.length - 1]; };
    for (const l of g.split("\n")) {
      let m;
      if ((m = l.match(/^Turn: Turn \d+ \(Ai\(\d\)-(.+)\)$/))) {
        cur = m[1]; const x = pl(cur); x.own++;
        x.turns.push({ n: x.own, land: false, mana: 0, srcs: 0, act: false, engine: false, impact: false, plan: false });
        continue;
      }
      if (!cur) continue;
      if ((m = l.match(/^Land: Ai\(\d\)-(.+?) played (.+)$/))) {
        const x = pl(m[1]), n = strip(m[2]); owner[n] = m[1]; landNames.add(n); x.lands++; const t = T(m[1]); if (t) t.land = true; continue;
      }
      if ((m = l.match(/^Mana: (.+?) - /))) { pendingMana.push(strip(m[1])); continue; }
      if ((m = l.match(/^Add To Stack: Ai\(\d\)-(.+?) (cast|triggered|activated) (.+?)(?: targeting.*)?$/))) {
        const p = m[1], card = strip(m[3]), x = pl(p); owner[card] = owner[card] || p;
        const t = T(p);
        for (const s of pendingMana) { if (!landNames.has(s) && !x.srcs.has(s)) x.srcs.set(s, x.own); if (t) t.mana++; }
        pendingMana = [];
        if (m[2] === "cast" && short(p) === card.split(",")[0] && x.cmdT == null) x.cmdT = x.own;
        if (p === cur && t && (m[2] === "cast" || m[2] === "activated")) t.act = true;
        if (m[2] === "triggered" && !landNames.has(card) && t) t.engine = true;
        if (t && card.split(",")[0] === short(p) && m[2] !== "activated") t.plan = true;
        if (t && planRule(p, m[2], card)) t.plan = true;
        cur._last = p; P._last = p;
        continue;
      }
      if ((m = l.match(/^Combat: Ai\(\d\)-(.+?) assigned (.+) to attack/))) { const t = T(m[1]); if (t && m[1] === cur) { t.impact = true; if (m[2].includes(short(m[1]))) t.plan = true; } continue; }
      if ((m = l.match(/^Damage: (.+?) deals \d+ (?:combat )?damage to (.+?)\.$/))) {
        const src = owner[strip(m[1])]; const tgt = m[2].replace(/^Ai\(\d\)-/, ""); const tgtOwner = P[tgt] ? tgt : owner[strip(m[2])];
        if (src && tgtOwner && src !== tgtOwner) { const t = T(src); if (t) t.impact = true; }
        continue;
      }
      if ((m = l.match(/^Zone Change: (.+?) was put into (Graveyard|Exile|Hand|Library) from Battlefield/))) {
        const o = owner[strip(m[1])], actor = P._last;
        if (o && actor && o !== actor) { const t = T(actor); if (t) t.impact = true; }
      }
    }
    const losers = [...g.matchAll(/^Game Outcome: Ai\(\d\)-(.+?) has lost/gm)].map((m) => m[1]);
    for (const [name, x] of Object.entries(P)) {
      if (name === "_last" || (skip && skip.test(name))) continue;
      // sources available on each own turn: lands played up to and including that turn + nonland sources (rocks, dorks,
      // Treasure, lands put in without a Land line) from the own turn they first tapped. Fixed 2026-12-13: counting every
      // source seen all game from turn 2 on charged Picard 7 sources on 4 lands and failed full-mana turns.
      let lands = 0; const turns = x.turns.slice(0, 10);
      const won = losers.length > 0 && !losers.includes(name);
      const g2 = { good: 0, n: 0, mana: 0, act: 0, engine: 0, impact: 0, plan: 0, miss: 0, cmdT: x.cmdT, won, killT: won ? x.own : null };
      turns.forEach((t, i) => {
        if (t.land) lands++; else if (i < 5) g2.miss++;
        if (i === 0) return;
        let nonland = 0; for (const seen of x.srcs.values()) if (seen <= t.n) nonland++;
        const srcs = lands + nonland;
        const s = { mana: srcs > 0 && t.mana >= 0.6 * srcs, act: t.act, engine: t.engine, impact: t.impact, plan: t.plan };
        if (process.env.PQ_DEBUG && name.includes(process.env.PQ_DEBUG)) console.error(`  own t${t.n}: mana ${t.mana}/${srcs} land ${t.land} act ${t.act} engine ${t.engine} impact ${t.impact} plan ${t.plan}`);
        g2.n++; for (const k of ["mana", "act", "engine", "impact", "plan"]) if (s[k]) g2[k]++;
        if (s.mana + s.act + s.engine + s.impact + s.plan >= 3) g2.good++;
      });
      if (!g2.n) continue;
      const key = by ? ((f.match(by) || [])[1] || short(name)) : short(name);
      (decks[key] = decks[key] || []).push(g2);
    }
  }
}
const med = (a) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : "-"; };
const pc = (v) => (100 * v).toFixed(0).padStart(4) + "%";
console.log("deck                         games   good   mana    act engine impact   plan   miss  cmdT  spread  killT   won  good-turn bar");
const rows = Object.entries(decks).map(([k, gs]) => {
  const sum = (f) => gs.reduce((t, g) => t + g[f], 0), n = sum("n");
  const shares = gs.map((g) => g.good / g.n), mean = shares.reduce((t, v) => t + v, 0) / shares.length;
  const sd = Math.sqrt(shares.reduce((t, v) => t + (v - mean) ** 2, 0) / shares.length);
  return { k, games: gs.length, good: sum("good") / n, mana: sum("mana") / n, act: sum("act") / n, engine: sum("engine") / n, impact: sum("impact") / n, plan: sum("plan") / n, miss: sum("miss") / gs.length, cmdT: med(gs.map((g) => g.cmdT)), sd, killT: med(gs.map((g) => g.killT)), won: gs.filter((g) => g.won).length / gs.length };
}).sort((a, b) => b.good - a.good);
for (const r of rows) console.log(r.k.slice(0, 28).padEnd(29) + String(r.games).padStart(5) + pc(r.good) + pc(r.mana) + pc(r.act) + pc(r.engine) + pc(r.impact) + pc(r.plan) + r.miss.toFixed(2).padStart(7) + String(r.cmdT).padStart(6) + r.sd.toFixed(2).padStart(8) + String(r.killT).padStart(7) + pc(r.won) + "  |" + "#".repeat(Math.round(r.good * 30)));
