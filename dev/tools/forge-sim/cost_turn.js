// cost_turn.js [--games N] [--cost WUBRG] [--owned file] <deck.dck>...: the turn a deck can first pay a colored activation
// cost (default WUBRG) with its commander already on the battlefield (Sisay, 2026-12-20: in a played game her first fetch
// came on turn 13; one land was the only white AND green source for eight turns). Plays lands and mana makers only:
// mulligan a 7 with fewer than 2 or more than 5 lands once; draw from turn 2; one land a turn (the one that adds a color the
// cost still lacks, untapped first); cast the commander as soon as its cost is payable (turn 2 or later); then cast mana
// makers (rocks, mana creatures) with what is left, cheapest first. A turn counts when, with the commander out since an
// earlier turn, the untapped lands, rocks and non-sick creatures can pay every colored symbol of the cost at once.
// Lands: colors read from the card text; "any color" lands make all five; lands that say "enters tapped" (no "unless")
// are tapped; "unless" lands are untapped from turn 3; a fetch for a basic (Panoramas, Evolving Wilds) is a tapped land of
// the basic types it names; "{1}, {T}: add any color" filters count as colorless. Mana makers: nonland cards with
// "{T}: Add" in their text, at most 3 mana value. Not modeled: draw spells, ramp spells that fetch lands, removal of
// the commander, commander tax. Read it as a comparison between mana bases, not a clock.
const fs = require("fs");
const path = require("path");
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const GAMES = +opt("--games", 20000), COST = opt("--cost", "WUBRG");
const owned = JSON.parse(fs.readFileSync(opt("--owned", path.join(__dirname, "work/owned_dec16.json")), "utf8"));
const byName = new Map(); for (const c of owned) { if (!byName.has(c.name)) byName.set(c.name, c); const f = c.name.split(" // ")[0]; if (!byName.has(f)) byName.set(f, c); }
const textOf = (c) => (c.oracle_text || (c.card_faces || []).map((f) => f.oracle_text).join("\n") || "").replace(/\([^)]*\)/g, "");
const BASIC = { Plains: "W", Island: "U", Swamp: "B", Mountain: "R", Forest: "G" };
function classify(c, ident) {
  const t = textOf(c), type = c.type_line || "";
  if (/\bLand\b/.test(type.split("//")[0]) && !/Creature/.test(type)) {
    let cols = new Set(); for (const [b, k] of Object.entries(BASIC)) if (new RegExp("\\b" + b + "\\b").test(type)) cols.add(k);
    const main = t.split(/Spend this mana only/)[0];
    if (/\{T\}: Add one mana of any color|Add one mana of any color in your commander|any type that a land/i.test(main) && !/\{1\}, \{T\}: Add one mana of any color/.test(main)) for (const k of ident) cols.add(k);
    if (/Exotic Orchard|any color that a land an opponent/i.test(c.name + main)) for (const k of ident) cols.add(k);
    for (const m of main.matchAll(/\{T\}[^:]*: Add ([^.]*)/g)) for (const k of "WUBRG") if (m[1].includes("{" + k + "}")) cols.add(k);
    const fetch = main.match(/search your library for an? (?:basic )?([A-Za-z, ]*?)(?: or ([A-Za-z]+))? card/i);
    let tapped = /enters (?:the battlefield )?tapped(?! unless)/i.test(t), cond = /enters (?:the battlefield )?tapped unless/i.test(t);
    if (fetch && !cols.size) { const s = fetch[0]; for (const [b, k] of Object.entries(BASIC)) if (s.includes(b)) cols.add(k); if (/basic land card/.test(s) && !cols.size) for (const k of ident) cols.add(k); tapped = true; }
    if (/Vivid /.test(c.name)) { for (const k of ident) cols.add(k); tapped = true; }
    return { kind: "land", cols: [...cols].filter((k) => ident.includes(k)), tapped, cond };
  }
  if ((c.cmc || 0) <= 3 && /\{T\}(?:, [^:]*)?: Add/.test(t) && !/\{T\}, (?:Tap an untapped|Pay|Sacrifice|Exile)/.test(t) && !/^\{\d+\}, \{T\}: Add/m.test(t)) {
    const cols = new Set(); if (/any color/i.test(t)) for (const k of ident) cols.add(k);
    for (const m of t.matchAll(/\{T\}: Add ([^.]*)/g)) for (const k of "WUBRG") if (m[1].includes("{" + k + "}")) cols.add(k);
    const pips = (c.mana_cost || "").match(/\{[WUBRG]\}/g) || [];
    return { kind: "maker", cols: [...cols], mv: c.cmc || 0, pips: pips.map((p) => p[1]), creature: /Creature/.test(c.type_line || "") };
  }
  return { kind: "other" };
}
// can these sources (each an array of colors) pay these colored symbols, one source each? (bipartite matching)
function canPay(sources, need) {
  const match = new Array(sources.length).fill(-1);
  const tryK = (k, seen) => { for (let s = 0; s < sources.length; s++) { if (seen[s] || !sources[s].includes(need[k])) continue; seen[s] = true; if (match[s] < 0 || tryK(match[s], seen)) { match[s] = k; return true; } } return false; };
  for (let k = 0; k < need.length; k++) if (!tryK(k, [])) return false;
  return true;
}
function pay(sources, colored, generic) { // remove sources paying colored + generic; return remaining or null
  if (sources.length < colored.length + generic || !canPay(sources, colored)) return null;
  // greedy: for each colored symbol use the source with the fewest colors that has it
  const left = sources.slice().sort((a, b) => a.length - b.length);
  for (const k of colored) { const i = left.findIndex((s) => s.includes(k)); left.splice(i, 1); }
  left.sort((a, b) => a.length - b.length); left.splice(0, generic);
  return left;
}
function run(file) {
  const lines = fs.readFileSync(file, "utf8").split("\n");
  let section = "", cmd = null; const deck = [];
  for (const raw of lines) {
    const l = raw.trim(); const s = l.match(/^\[(.*)\]$/); if (s) { section = s[1].toLowerCase(); continue; }
    const m = l.match(/^(\d+)\s+(.+)$/); if (!m) continue; const c = byName.get(m[2].split("|")[0].trim()); if (!c) continue;
    if (section === "commander") cmd = c; else for (let i = 0; i < +m[1]; i++) deck.push(c);
  }
  const ident = cmd.color_identity;
  const cards = deck.map((c) => ({ name: c.name, ...classify(c, ident) }));
  const cmdPips = (cmd.mana_cost.match(/\{[WUBRG]\}/g) || []).map((p) => p[1]), cmdGeneric = cmd.cmc - cmdPips.length, need = COST.split("");
  const turns = [];
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let g = 0; g < GAMES; g++) {
    let lib, hand;
    for (let mull = 0; mull < 2; mull++) {
      lib = cards.slice(); for (let i = lib.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [lib[i], lib[j]] = [lib[j], lib[i]]; }
      hand = lib.splice(0, 7); const n = hand.filter((c) => c.kind === "land").length; if (n >= 2 && n <= 5) break;
    }
    const lands = [], makers = []; let cmdOut = 0, hit = 16;
    for (let turn = 1; turn <= 15; turn++) {
      if (turn > 1) hand.push(lib.shift());
      for (const L of lands) L.ready = true; for (const M of makers) M.ready = true;
      const avail = () => [...lands.filter((L) => L.ready && (!L.cond || turn >= 3)).map((L) => L.cols.length ? L.cols : ["C"]), ...makers.filter((M) => M.ready).map((M) => M.cols.length ? M.cols : ["C"])];
      if (cmdOut && cmdOut < turn && canPay(avail(), need)) { hit = turn; break; }
      // land drop: prefer one that adds a color the cost lacks among current sources, then untapped
      const handLands = hand.filter((c) => c.kind === "land");
      if (handLands.length) {
        const have = new Set(avail().flat());
        handLands.sort((a, b) => (b.cols.filter((k) => !have.has(k)).length - a.cols.filter((k) => !have.has(k)).length) || ((a.tapped ? 1 : 0) - (b.tapped ? 1 : 0)) || (b.cols.length - a.cols.length));
        const L = handLands[0]; hand.splice(hand.indexOf(L), 1); lands.push({ ...L, ready: !L.tapped });
      }
      let pool = avail();
      if (!cmdOut && turn >= 2) { const left = pay(pool, cmdPips, cmdGeneric); if (left) { pool = left; cmdOut = turn; } }
      const ms = hand.filter((c) => c.kind === "maker").sort((a, b) => a.mv - b.mv);
      for (const M of ms) { const left = pay(pool, M.pips, M.mv - M.pips.length); if (left) { pool = left; hand.splice(hand.indexOf(M), 1); makers.push({ ...M, ready: !M.creature }); } }
    }
    turns.push(hit);
  }
  turns.sort((a, b) => a - b);
  const by = (t) => (turns.filter((x) => x <= t).length / GAMES * 100).toFixed(0) + "%";
  const landN = cards.filter((c) => c.kind === "land").length, makerN = cards.filter((c) => c.kind === "maker").length;
  const tappedN = cards.filter((c) => c.kind === "land" && c.tapped).length;
  const src = {}; for (const k of ident) src[k] = cards.filter((c) => c.kind !== "other" && c.cols.includes(k)).length;
  console.log(`${path.basename(file)}: lands ${landN} (tapped ${tappedN}), mana makers ${makerN}, sources ${JSON.stringify(src)}`);
  console.log(`   ${COST} with commander out: by turn 6 ${by(6)}, by 8 ${by(8)}, by 10 ${by(10)}, median turn ${turns[Math.floor(GAMES / 2)]}${turns[Math.floor(GAMES / 2)] === 16 ? " (not by 15)" : ""}`);
}
for (const f of args) run(f);
