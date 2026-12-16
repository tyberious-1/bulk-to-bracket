// Goldfish a Forge .dck: the deck plays alone against three 40-life opponents who do nothing, many games, in seconds.
// It answers "does the deck's plan happen?" before a Forge pod (5 minutes a game) is spent on it.
//
// Usage (repo root): node dev/tools/forge-sim/goldfish.js [--games N] [--seed N] [--json] <deck.dck> [<deck.dck> ...]
//   FORGE_CARDS=<dir>  the Forge cardsfolder, unzipped (default: $FORGE_CARDS, else dev/tools/forge-sim/work/cardsfolder)
//
// Cards are read from their Forge scripts (the same rules Forge plays), so every deck reads alike, precons included.
// Per deck it reports:
//   mull   share of games that mulliganed (kept 2-6 lands, at most two mulligans; Forge's AI keeps about as often)
//   hLands, hEarly  lands and spells costing 3 or less in the kept hand
//   hGood  share of kept hands with 3-4 lands and 2+ spells costing 3 or less
//   cmd    median turn the commander is cast
//   mana   share of available mana spent, turns 1-8
//   seen   cards seen by turn 8 (opening 7 + draws)
//   dry    own turns 4-10 that end with no spell left in hand (the deck has run out of cards)
//   pow6/8 total power on board at turns 6 and 8 (anthems applied)
//   dmg8/10 life the table has lost by turns 8 and 10 (attacks on the lowest opponent, drains on all)
//   kill1  median turn the first opponent dies; killAll the turn all three are dead (16 = not by turn 15)
//   fire8  triggers from any of the deck's permanents by turn 8 (how much engine the whole deck runs)
//   engT   median turn the commander first fires (its trigger or its own activated ability; 16 = never by turn 15)
//   feed10 distinct cards by turn 10 that set the commander off or that it cast for free (how much of the deck feeds it)
//   freeMV10 mana value the commander cast for free by turn 10 (Svella: the payout of her free cast off the top)
//   eng8   commander triggers by turn 8 (what its engine does: a Vampire enters, it attacks, a spell targets...)
//   inter  interaction in the deck: removal, counters, protection (not cast in a goldfish, counted)
//   conv   share of the table's life loss by turn 10 made by the web (trigger drains, poison x4, tokens' and counters' combat damage)
//   nocmd  damage by turn 10 with the commander never cast, over damage with it
//   recov  damage turns 7-10 after a wipe at the end of turn 6, over the same turns without it
//   dead   share of nonland cards cast by turn 10 that did nothing (fired or set off no trigger, dealt no combat damage, made
//          no mana, cards or tokens, pumped no attacker). conv/nocmd/recov/dead did not track pod wins on 36 decks (2026-12-03)
// Counters (2026-12-15): charge and +1/+1 counters put by triggers, proliferate, charge and proliferate doublers, station-gated
// triggers (Inspirit), and charge payoffs (mana, draw, "remove N" abilities, Darksteel Reactor). A counter put on another card is
// a link. Numbers from before 2026-12-15 are not comparable for counter decks.
// Colors are modeled: lands and rocks make the colors their scripts name, a fetch land is one tapped basic of any color.
// Known limits: no commander tax, no blockers, no
// cost reducers, X spells cast at X = 0 (a rock entering with X or kicked charge counters: X = 1), one interaction spell per
// turn is "cast" with leftover mana (spent on the opponents' turns). Read it as a comparison between decks, not a clock.
const fs = require("fs");
const path = require("path");

const args = process.argv.slice(2);
let SEED = 7; // --seed N (2026-12-14): a second seed measures run-to-run noise
let GAMES = 2000, JSON_OUT = false, DUEL = false, WIPE = 0, PRESSURE = false, POD = false;
const decks = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--games") GAMES = Number(args[++i]);
  else if (args[i] === "--seed") SEED = Number(args[++i]);
  else if (args[i] === "--json") JSON_OUT = true;
  else if (args[i] === "--duel") DUEL = true;
  else if (args[i] === "--wipe") WIPE = Number(args[++i]);
  else if (args[i] === "--pressure") PRESSURE = POD = true;
  else if (args[i] === "--pod") POD = true;
  else decks.push(args[i]);
}
const TURNS = 15;
const CARD_DIR = process.env.FORGE_CARDS || path.join(__dirname, "work", "cardsfolder");

// ---- card scripts --------------------------------------------------------------------------------------------------
let scriptIndex = null;
function loadIndex() {
  scriptIndex = new Map();
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".txt")) {
        const t = fs.readFileSync(p, "utf8");
        const m = t.match(/^Name:(.*)$/m);
        if (m) scriptIndex.set(m[1].trim().toLowerCase(), t);
      }
    }
  })(CARD_DIR);
}
function scriptOf(name) {
  if (!scriptIndex) loadIndex();
  const n = name.toLowerCase();
  return scriptIndex.get(n) || scriptIndex.get(n.split(" // ")[0]) || null;
}

function cmcOf(cost) {
  if (!cost || cost === "no cost") return 0;
  let n = 0;
  for (const sym of cost.trim().split(/\s+/)) {
    if (/^\d+$/.test(sym)) n += Number(sym);
    else if (sym === "X") n += 0;
    else n += 1;
  }
  return n;
}

const field = (front, key) => { const m = front.match(new RegExp("^" + key + ":(.*)$", "m")); return m ? m[1].trim() : ""; };
const prop = (line, key) => { const m = line.match(new RegExp("\\b" + key + "\\$ ?([^|]*)")); return m ? m[1].trim() : ""; };
const num = (v, d = 1) => (/^\d+$/.test(v) ? Number(v) : d);

// Everything the simulator needs from one card, read from its Forge script (front face).
function readCard(name) {
  const script = scriptOf(name);
  if (!script) return null;
  const front = script.split(/^ALTERNATE$/m)[0];
  const types = field(front, "Types");
  const lc = types.toLowerCase();
  const isLand = /\bland\b/.test(lc) && !/\bcreature\b/.test(lc);
  const isCreature = /\bcreature\b/.test(lc);
  const subtypes = types.split(/\s+/);
  const pt = field(front, "PT").split("/");
  const kw = (front.match(/^K:(.*)$/gm) || []).map((k) => k.slice(2).toLowerCase());
  const oracle = field(front, "Oracle").toLowerCase();
  const lines = front.split("\n");
  const svars = {};
  for (const l of lines) { const m = l.match(/^SVar:([^:]+):(.*)$/); if (m) svars[m[1]] = m[2]; }
  // an ability line plus the sub-abilities it chains to
  const chain = (l, depth = 0) => {
    let out = l;
    const sub = prop(l, "SubAbility") || prop(l, "Execute");
    if (sub && svars[sub] && depth < 4) out += " || " + chain(svars[sub], depth + 1);
    // a modal spell's modes (Charm: Pinecone Strike, Keep Out) live in SVars too; without this, modal removal read as none
    if (/\$ (Charm|GenericChoice)\b/.test(l) && depth < 4) for (const ch of prop(l, "Choices").split(",").map((s) => s.trim())) if (svars[ch]) out += " || " + chain(svars[ch], depth + 1);
    return out;
  };
  // counters (2026-12-15, Seth: "I like vehicles and spacecraft commanders, we should be able to measure those"; Inspirit's
  // counter web read as 1.9 links): the PutCounter steps of a chained line, by kind, and where they go
  const counterSteps = (l) => l.split(" || ").filter((s) => /\$ PutCounter\b/.test(s)).map((s) => ({
    kind: prop(s, "CounterType"), n: num(prop(s, "CounterNum"), 1), to: /Defined\$ Self/.test(s) || !/Defined\$|ValidTgts\$/.test(s) ? "self" : /Triggered/.test(prop(s, "Defined")) ? "cause" : "target" }));
  const prolifOf = (l) => (l.match(/\$ Proliferate\b/g) || []).length;
  const perCharge = (v) => /CardCounters\.CHARGE/.test(svars[v] || "");
  const evasion = kw.some((k) => /^(flying|shadow|horsemanship)$/.test(k)) ? "flying"
    : kw.some((k) => /^(menace|trample|intimidate|fear|skulk)$/.test(k)) || /CantBlockBy|Unblockable/.test(front) ? "evasive" : "";
  const card = {
    name, types, evasion, deathtouch: kw.includes("deathtouch"), isLand, isCreature, subtypes, cmc: cmcOf(field(front, "ManaCost")),
    power: num(pt[0], 0), toughness: num(pt[1], 0), haste: kw.includes("haste"), flash: kw.includes("flash"),
    tappedLand: isLand && /enters (the battlefield )?tapped/.test(oracle) && !/unless|you may pay|if you control/.test(oracle),
    landMana: 0, mana: 0, manaSick: false, fetchLands: 0, draw: 0, tokens: [], etbCounters: 0,
    anthems: [], drainEtb: 0, triggers: [], interaction: false, isInstant: /\binstant\b/.test(lc), sinks: [],
  };
  if (isLand) card.landMana = 1;
  // Vehicles (Crew N) and Spacecraft (Station N): a creature only once crewed this turn or charged to N
  const kwNum = (re) => { const k = kw.find((x) => re.test(x)); return k ? num(k.split(":")[1], 0) : 0; };
  card.crew = kwNum(/^crew:\d/);
  card.station = kwNum(/^station:\d/);
  if (card.station && !card.evasion && lines.some((r) => /counters_GE\d+_CHARGE/.test(r) && /AddKeyword\$ [^|]*Flying/.test(r))) card.evasion = "flying";
  // colors: what the card costs (pips) and what it makes (produces)
  card.generic = 0; card.pips = [];
  for (const sym of (field(front, "ManaCost") === "no cost" ? "" : field(front, "ManaCost")).trim().split(/\s+/).filter(Boolean)) {
    if (/^\d+$/.test(sym)) card.generic += Number(sym);
    else if (sym === "X") continue;
    else if (/P/.test(sym)) continue;                       // Phyrexian: pay with life
    else if (/^2/.test(sym)) card.generic += 1;            // {2/W}: pay generic
    else card.pips.push(sym === "C" ? "C" : sym.replace(/[^WUBRG]/g, ""));
  }
  const ALL = "WUBRGC";
  const produced = new Set();
  for (const raw of lines) {
    if (!/^A:AB\$ Mana/.test(raw)) continue;
    const p = prop(raw, "Produced");
    if (/Any|ColorIdentity|Chosen/.test(p)) for (const c of "WUBRG") produced.add(c);
    else for (const c of p.replace(/Combo/, "").split(/\s+/)) if (c && ALL.includes(c)) produced.add(c);
  }
  if (isLand) {
    for (const [t, c] of [["Plains", "W"], ["Island", "U"], ["Swamp", "B"], ["Mountain", "R"], ["Forest", "G"]]) if (subtypes.includes(t)) produced.add(c);
    // a fetch land (Evolving Wilds) or a land with no readable mana: one basic of any color, entering tapped
    if (!produced.size) { for (const c of "WUBRG") produced.add(c); card.tappedLand = true; }
  }
  card.produces = [...produced].join("");
  card.evolve = kw.includes("evolve");
  // damage doublers (Raphael: creatures with counters deal double): a replacement effect, read from R: lines
  const dbl = lines.find((r) => r.startsWith("R:") && /Event\$ DamageDone/.test(r) && /DmgTwice|Double/.test(r) && /ValidSource\$ Creature/.test(r));
  card.doubler = dbl ? prop(dbl, "ValidSource") : "";
  // counter doublers and payoffs (replacement effects and statics)
  card.chargeDouble = lines.some((r) => r.startsWith("R:") && /Event\$ AddCounter/.test(r) && /ValidCounterType\$ CHARGE/.test(r));
  card.prolifDouble = lines.some((r) => r.startsWith("R:") && /Event\$ Proliferate/.test(r));
  const win = lines.find((r) => r.startsWith("T:") && /Mode\$ Always/.test(r) && /counters_GE(\w+)_CHARGE/.test(r) && /WinsGame/.test(chain(r)));
  if (win) { const v = win.match(/counters_GE(\w+)_CHARGE/)[1]; card.winCharge = /^\d+$/.test(v) ? Number(v) : num((svars[v] || "").replace(/^Number\$/, ""), 20); }
  // charge counters it enters with; an X or multikicker count is cast at X = 1 (one kick), paying for it
  const etbC = kw.find((k) => /^etbcounter:charge:/.test(k));
  if (etbC) {
    const v = etbC.split(":")[2];
    card.etbCharge = /^\d+$/.test(v) ? Number(v) : 1;
    if (!/^\d+$/.test(v)) { const xs = (field(front, "ManaCost").match(/\bX\b/g) || []).length; const kick = kw.find((k) => /^multikicker:/.test(k)); const add = xs || (kick ? num(kick.split(":")[1], 2) : 0); card.generic += add; card.cmc += add; }
  }
  // triggers a Spacecraft gains at a station threshold (Inspirit: STATION 1+ the combat trigger) live in SVars behind a static
  const gated = [];
  for (const r of lines) {
    if (!r.startsWith("S:")) continue;
    const g = r.match(/counters_GE(\d+)_CHARGE/), at = prop(r, "AddTrigger");
    if (g && at && svars[at] && /AffectedDefined\$ Self/.test(r)) gated.push({ raw: "T:" + svars[at], gate: Number(g[1]) });
  }

  for (const item of [...lines.map((r) => ({ raw: r, gate: 0 })), ...gated]) {
    const raw = item.raw;
    const l = raw.startsWith("T:") ? chain(raw) : raw.startsWith("A:") ? chain(raw) : raw;
    const isSpell = raw.startsWith("A:SP$");
    const isAbility = raw.startsWith("A:AB$");
    const isTrig = raw.startsWith("T:");
    const isStatic = raw.startsWith("S:");
    // mana
    if (isAbility && /AB\$ Mana/.test(raw) && /Cost\$ T\b/.test(raw) && !isLand) {
      const paid = (prop(raw, "Cost").match(/\b\d+\b/g) || []).reduce((s, v) => s + Number(v), 0);
      if (perCharge(prop(raw, "Amount"))) card.manaPerCharge = true;   // Everflowing Chalice, Astral Cornucopia
      else card.mana = Math.max(card.mana, num(prop(raw, "Amount"), 1) - paid);
      card.manaSick = isCreature;
    }
    // Empowered Autogenerator: {T}: put a charge counter on it, then add that much mana
    if (isAbility && /AB\$ PutCounter/.test(raw) && /Cost\$ T$|Cost\$ T \|/.test(raw + " |") && /DB\$ Mana/.test(l) && perCharge(prop(l.slice(l.indexOf("DB$ Mana")), "Amount"))) {
      card.manaPerCharge = true; card.chargeOnTap = num(prop(raw, "CounterNum"), 1); card.manaSick = isCreature;
    }
    if ((isSpell || (isTrig && /Mode\$ ChangesZone/.test(raw) && /ValidCard\$ Card\.Self/.test(raw))) && prolifOf(l)) card.prolif = (card.prolif || 0) + prolifOf(l);
    if (isTrig && /Mode\$ ChangesZone/.test(raw) && /ValidCard\$ Card\.Self/.test(raw) && /\$ MultiplyCounter\b/.test(l)) card.etbMultiply = true;
    if (/ChangeZone/.test(l) && /Origin\$ Library/.test(l) && /Destination\$ Battlefield/.test(l) && /ChangeType\$ [^|]*Land/.test(l) && (isSpell || isTrig))
      card.fetchLands += num(prop(l, "ChangeNum"), 1);
    // impulse draw (exile the top cards, play them for a while): counted as draw, it refills the hand the same way
    const impulse = /\$ Dig\b/.test(l) && /DestinationZone\$ Exile/.test(l) && /\$ Effect\b[^|]*\|[^|]*StaticAbilities/.test(l) ? num(prop(l, "DigNum"), 1) : 0;
    if (impulse && (isSpell || (isTrig && /Mode\$ ChangesZone/.test(raw) && /ValidCard\$ Card\.Self/.test(raw)))) card.draw += impulse;
    // draw on cast or on entering
    if ((isSpell || (isTrig && /Mode\$ ChangesZone/.test(raw) && /ValidCard\$ Card\.Self/.test(raw))) && /\$ Draw\b/.test(l) && !/Defined\$ (Targeted|Player\.Opponent)/.test(l))
      card.draw += num(prop(l, "NumCards"), 1);
    // tokens on cast or on entering
    if ((isSpell || (isTrig && /Mode\$ ChangesZone/.test(raw) && /ValidCard\$ Card\.Self/.test(raw))) && /\$ Token\b/.test(l)) {
      card.tokens.push(...tokensOf(l));
      if (/\$ Attach\b/.test(l)) card.attachToToken = true;   // Foot Chopper: make a token, then equip it
    }
    if (/etbCounter:P1P1:(\d+)/i.test(raw)) card.etbCounters += Number(raw.match(/etbCounter:P1P1:(\d+)/i)[1]);
    // drain on entering
    if (isTrig && /Mode\$ ChangesZone/.test(raw) && /ValidCard\$ Card\.Self/.test(raw) && /\$ (LoseLife|DealDamage)/.test(l) && /Player\.Opponent|Opponent/.test(l))
      card.drainEtb += num(prop(l, "LifeAmount") || prop(l, "NumDmg"), 1);
    // anthems
    if (isStatic && /Mode\$ Continuous/.test(raw) && /Affected\$ Creature[^|]*YouCtrl/.test(raw) && /AddPower\$ \d/.test(raw))
      card.anthems.push({ affected: prop(raw, "Affected"), power: num(prop(raw, "AddPower"), 0) });
    // repeatable triggers (engines): what they listen for and what they do
    if (isTrig) {
      const mode = prop(raw, "Mode");
      const valid = prop(raw, "ValidCard") || prop(raw, "ValidSource") || prop(raw, "ValidActivatingPlayer") || "";
      const phase = prop(raw, "Phase");
      const t = { mode, valid, phase, draw: 0, tokens: [], drain: 0, counters: 0, countersAll: 0, counterTo: "",
        once: /ResolvedLimit\$ 1|ActivationLimit\$ 1/.test(raw), raid: /RaidTest|Count\$AttackersDeclared|AttackedThisTurn/.test(raw) || /if you attacked/i.test(prop(raw, "TriggerDescription")),
        afterCombat: (phase === "Main" && /PhaseCount\$ 2/.test(raw)) || /^(Main2|End of Turn|EndCombat|End Combat)$/.test(phase),
        oppTurns: /ValidPlayer\$ Opponent/.test(raw),
        leaves: mode === "ChangesZone" && /Origin\$ (Battlefield|Graveyard)/.test(raw) && !/Destination\$ Battlefield/.test(raw), self: /Card\.Self$/.test(valid) && mode === "ChangesZone" };
      if (/\$ Draw\b/.test(l) && !/Defined\$ (Targeted|Player\.Opponent)/.test(l)) t.draw = num(prop(l, "NumCards"), 1);
      if (impulse) t.draw += impulse;
      if (/\$ Token\b/.test(l)) t.tokens.push(...tokensOf(l));
      if (/\$ (LoseLife|DealDamage)/.test(l) && /Opponent/.test(l)) t.drain = num(prop(l, "LifeAmount") || prop(l, "NumDmg"), 1);
      if (/\$ Poison\b/.test(l)) t.poison = num(prop(l.slice(l.search(/\$ Poison\b/)), "Num"), 1);
      if (/PutCounterAll/.test(l) && /P1P1/.test(l)) t.countersAll = num(prop(l, "CounterNum"), 1);
      else if (/PutCounter/.test(l) && /P1P1/.test(l)) {
        t.counters = num(prop(l, "CounterNum"), 1);
        const def = prop(l.slice(l.indexOf("PutCounter")), "Defined");
        t.counterTo = /Triggered/.test(def) ? "cause" : /Self/.test(def) ? "self" : "target";
      }
      const ch = counterSteps(l).find((s) => s.kind === "CHARGE");
      if (ch) { t.charge = ch.n; t.chargeTo = ch.to; }
      t.choice = /\$ GenericChoice\b/.test(l) && Boolean(t.counters && t.charge);   // Inspirit: a +1/+1 counter OR two charge
      t.prolif = prolifOf(l);
      t.gate = item.gate;
      if (!t.self) card.triggers.push(t);
    }
    // repeatable tap abilities that make tokens or draw (Bloodline Keeper)
    if (isAbility && /Cost\$ T\b/.test(raw) && !/AB\$ Mana/.test(raw)) {
      const t = { mode: "Tap", valid: "", phase: "", draw: 0, tokens: [], drain: 0, counters: 0, countersAll: 0, counterTo: "" };
      if (/\$ Draw\b/.test(l)) t.draw = num(prop(l, "NumCards"), 1);
      if (/AB\$ Token\b/.test(raw)) t.tokens.push(...tokensOf(raw));
      if (/\$ (LoseLife|DealDamage)/.test(l) && /Opponent/.test(l)) t.drain = num(prop(l, "LifeAmount") || prop(l, "NumDmg"), 1);
      if (t.draw || t.tokens.length || t.drain) card.triggers.push(t);
    }
    // mana sinks (2026-12-08, Seth: "the goldfish needs to use abilities if it can"): activated abilities paid with mana (and
    // maybe {T}) that draw, make tokens, drain, put +1/+1 counters on this card, pump it, or explode like Ashling the Pilgrim
    // (third resolution in a turn removes the counters and deals that much to each creature and each player). Leftover
    // mana is spent on them each turn. Costs with anything but mana and {T} (sacrifice, discard, life, X) are left out.
    // once a game (exhaust, power-up, ActivationLimit 1 per game) and conditional ones (CheckSVar, IsPresent: a graveyard or board
    // condition the goldfish does not track) are left out; ActivationLimit per turn is kept as a per-turn cap
    if (isAbility && !/AB\$ Mana/.test(raw) && !/Exhaust\$ True|PowerUp\$ True|CheckSVar\$|IsPresent\$|ActivationZone\$|GameActivationLimit/.test(raw)) {
      const cost = prop(raw, "Cost").trim();
      // removing charge counters is a cost the goldfish tracks (Titan Forge: {T}, remove three: a 9/9 Golem)
      const sub = cost.match(/SubCounter<(\d+)\/CHARGE>/);
      const parts = cost.replace(/SubCounter<\d+\/CHARGE>/, "").split(/\s+/).filter(Boolean);
      const manaParts = parts.filter((s) => s !== "T");
      if ((parts.length || sub) && (manaParts.length || sub) && manaParts.every((s) => /^(\d+|[WUBRGC]|[WUBRG]\/[WUBRG])$/.test(s))) {
        const s = { limit: num(prop(raw, "ActivationLimit"), 0), generic: 0, pips: [], tap: parts.includes("T"), draw: 0, tokens: [], drain: 0, counters: 0, pump: 0, explode3: false,
          subCharge: sub ? Number(sub[1]) : 0, charge: 0, drawPerCharge: false };
        const cs = counterSteps(l).find((x) => x.kind === "CHARGE" && x.to === "self");
        if (cs && !card.chargeOnTap) s.charge = cs.n;   // Titan Forge, Insight Engine; the Autogenerator's is its mana ability
        for (const sym of manaParts) { if (/^\d+$/.test(sym)) s.generic += Number(sym); else s.pips.push(sym === "C" ? "C" : sym.replace(/[^WUBRG]/g, "")); }
        if (/\$ Draw\b/.test(l) && !/Defined\$ (Targeted|Player\.Opponent)/.test(l)) s.draw = num(prop(l.slice(l.search(/\$ Draw\b/)), "NumCards"), 1);
        if (/\$ Draw\b/.test(l) && perCharge(prop(l.slice(l.search(/\$ Draw\b/)), "NumCards"))) { s.drawPerCharge = true; s.draw = 0; }   // Insight Engine
        if (/AB\$ Token\b|DB\$ Token\b/.test(l)) s.tokens.push(...tokensOf(l.slice(l.search(/\$ Token\b/))));
        if (/\$ (LoseLife|DealDamage)\b/.test(l) && /Opponent/.test(l)) s.drain = num(prop(l, "LifeAmount") || prop(l, "NumDmg"), 1);
        if (/\$ PutCounter\b/.test(l) && /P1P1/.test(l) && /Defined\$ Self/.test(l)) s.counters = num(prop(l.slice(l.search(/\$ PutCounter\b/)), "CounterNum"), 1);
        if (/AB\$ Pump\b/.test(raw) && /Defined\$ Self/.test(raw)) s.pump = num(String(prop(raw, "NumAtt")).replace("+", ""), 0);
        if (/RemoveCounter/.test(l) && /DamageAll/.test(l) && /ResolvedThisTurn/.test(front)) s.explode3 = true;
        // "look at the top N, cast a spell from among them without paying" (Svella): a free cast off the top
        if (/\$ (PeekAndReveal|Dig)\b/.test(l) && /WithoutManaCost\$ True/.test(l + " " + Object.values(svars).join(" "))) s.freeTop = num(prop(raw, "PeekAmount") || prop(raw, "DigNum"), 1);
        // put a card onto the battlefield from hand (Oviya) or library (Sisay's tutor): a cheat; lands are ramp, read elsewhere
        if (/AB\$ ChangeZone\b/.test(raw) && /Origin\$ (Hand|Library)/.test(raw) && /Destination\$ Battlefield/.test(raw) && !/ChangeType\$ [^|]*Land/.test(raw))
          s.cheat = { from: /Origin\$ Hand/.test(raw) ? "hand" : "library", types: prop(raw, "ChangeType"), belowPower: /cmcLT/.test(prop(raw, "ChangeType")) };
        if (s.draw || s.tokens.length || s.drain || s.counters || s.pump > 0 || s.explode3 || s.freeTop || s.cheat || s.charge || s.drawPerCharge) card.sinks.push(s);
      }
    }
    // interaction: removal, counters, protection
    if ((isSpell || isTrig || isAbility) && /\$ (Destroy|DestroyAll|Counter|ChangeZoneAll|DamageAll|Fight|Sacrifice)\b/.test(l)) card.interaction = true;
    if ((isSpell || isTrig) && /\$ ChangeZone\b/.test(l) && /Origin\$ Battlefield/.test(l) && /ValidTgts/.test(l)) card.interaction = true;
    if ((isSpell || isTrig) && /\$ DealDamage\b/.test(l) && /ValidTgts\$ [^|]*(Creature|Any|Planeswalker)/.test(l)) card.interaction = true;
    if (isSpell && /\$ (Pump|PumpAll|Protection)\b/.test(l) && /KW\$ [^|]*(Hexproof|Indestructible|Protection|Shroud)/.test(l)) card.interaction = true;
    if ((isSpell || isAbility) && ((/\$ PumpAll\b/.test(l) && /ValidCards\$ (Creature|Permanent)[^|]*YouCtrl/.test(l) && /KW\$ [^|]*Indestructible/.test(l)) || (/\$ Phases\b/.test(l) && /YouCtrl|You\b/.test(l)))) card.boardProtect = true;
  }
  if (card.chargeOnTap && !card.produces) card.produces = "WUBRG";   // the Autogenerator: any one color
  return card;
}

// "b_1_1_ninja" -> a 1/1 Ninja; several scripts comma separated
function tokensOf(l) {
  const out = [];
  const n = num(prop(l, "TokenAmount"), 1);
  for (const script of prop(l, "TokenScript").split(",")) {
    const m = script.match(/^[a-z]+_(\d+)_(\d+)_([a-z_]+)/);
    const a = script.match(/^[a-z]+_a_([a-z]+)/);   // a noncreature token: Food, Treasure, Clue, Mutagen
    if (a) out.push({ n, power: 0, artifact: true, sub: [a[1][0].toUpperCase() + a[1].slice(1)] });
    if (m) out.push({ n, power: Number(m[1]), deathtouch: /_deathtouch/.test(script), evasion: /_flying|_shadow/.test(script) ? "flying" : /_menace|_trample/.test(script) ? "evasive" : "", sub: m[3].split("_").filter((w) => w && !/^(flying|lifelink|haste|trample|vigilance|deathtouch|menace|reach|noble|ward)$/.test(w)).map((w) => w[0].toUpperCase() + w.slice(1)) });
  }
  return out;
}

// ---- deck ----------------------------------------------------------------------------------------------------------
function readDeck(file) {
  let section = "", name = path.basename(file, ".dck");
  const commanders = [], main = [], missing = [];
  for (const raw of fs.readFileSync(file, "utf8").split("\n")) {
    const line = raw.trim();
    const s = line.match(/^\[(.*)\]$/);
    if (s) { section = s[1].toLowerCase(); continue; }
    if (/^Name=/.test(line)) { name = line.slice(5); continue; }
    const m = line.match(/^(\d+)\s+(.+)$/);
    if (!m) continue;
    const cardName = m[2].split("|")[0].trim();
    const card = readCard(cardName);
    if (!card) { missing.push(cardName); continue; }
    for (let i = 0; i < Number(m[1]); i++) (section === "commander" ? commanders : section === "main" ? main : []).push(card);
  }
  return { name, file, commanders, main, missing };
}

// Does permanent `perm` match a Forge filter like "Vampire.Other+YouCtrl", "Card.token+YouCtrl", "Creature.YouCtrl+HasCounters",
// "Creature.AttachedBy" (equipped by the source), "Card.Self"? `src` is the permanent whose trigger is asking.
function matchesValid(valid, perm, src) {
  if (!valid || !perm) return false;
  const card = perm.card;
  return valid.split(",").some((alt) => {
    const [base, ...q] = alt.split(".");
    const quals = q.join(".");
    if (/Self/.test(quals)) return perm === src;
    if (/Other/.test(quals) && perm === src) return false;
    if (/(^|\+)(nonToken|!token)/.test(quals) && perm.token) return false;
    if (/(^|\+)token/.test(quals) && !perm.token) return false;
    if (/HasCounters/.test(quals) && !(perm.counters > 0)) return false;
    if (/AttachedBy|EquippedBy/.test(quals) && perm.equippedBy !== src) return false;
    if (/nonLand/.test(quals) && perm.land) return false;
    if (/withDeathtouch/.test(quals) && !card.deathtouch) return false;
    if (base === "Card" || base === "Permanent") return true;
    if (base === "Creature") return Boolean(card.isCreature) && !perm.land;
    if (base === "Land") return Boolean(perm.land);
    if (base === "Artifact") return /Artifact/.test(card.types);
    if (base === "Enchantment") return /Enchantment/.test(card.types);
    return (card.subtypes || []).includes(base);
  });
}

function anthemApplies(a, creature, sourceName) {
  const aff = a.affected;
  if (/Other/.test(aff) && creature.name === sourceName) return false;
  if (/token/.test(aff) && !creature.token) return false;
  const base = aff.split(".")[0];
  if (base === "Creature") return true;
  return creature.subtypes.includes(base);
}

// --pressure: the friend pod's pressure on our seat, measured from 380 Hardest-AI pod games (hd_*.txt, 2026-12-02), per
// round (one of our turns): damage dealt to us, the chance a wipe is cast, how many of our permanents die, and the chance our
// commander is removed. Round 14+ repeats round 13. Permanents lost include wipe deaths, so spot removal takes 60% of it.
const POD_DAMAGE = [0, 0, 0, 0.2, 0.8, 1.7, 3.1, 4.0, 6.1, 6.2, 7.1, 12.7, 8.1, 10.5];
const POD_WIPE = [0, 0, 0, 0.02, 0.07, 0.24, 0.29, 0.25, 0.24, 0.30, 0.22, 0.17, 0.18, 0.17];
const POD_LOST = [0, 0.01, 0.08, 0.16, 0.23, 0.54, 0.67, 0.74, 0.85, 1.04, 0.87, 0.91, 1.03, 0.98];
const POD_CMD = [0, 0, 0, 0.01, 0.03, 0.09, 0.12, 0.14, 0.14, 0.20, 0.13, 0.18, 0.17, 0.15];
const podAt = (a, t) => a[Math.min(t, a.length - 1)];

// --pod: combat as the Hardest AI plays it in a four-player pod, measured 2026-12-02 over 40 pod logs (hd_*, long_*), all
// four seats pooled: the share of creatures able to attack that do attack, and the share of attackers that deal combat damage
// to a player. Flat from turn 3 to 12. Goldfish without it attacks with everything and always connects.
const POD_ATTACK = { "": 0.33, flying: 0.58, evasive: 0.42 };
const POD_CONNECT = { "": 0.80, flying: 0.91, evasive: 0.90 };

function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- one deck, many games ------------------------------------------------------------------------------------------
const castLog = {};
const drawLog = {};
const attLog = {};
const linkLog = {};
const loopSeen = new Set();
function simulate(deck, games, seed, opts = {}) {
  const WIPE_AT = opts.wipe != null ? opts.wipe : WIPE;
  const rng = mulberry32(seed);
  const cmd = deck.commanders;
  const cmdNames = new Set(cmd.map((c) => c.name));
  const needColors = [...new Set(cmd.flatMap((c) => c.pips.join("").split("")))].join("") || "WUBRG";
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const res = { engT: [], feed10: 0, freeMV10: 0, cmd: [], mana: 0, manaN: 0, seen8: 0, dry: 0, pow6: 0, pow8: 0, dmg8: 0, dmg10: 0, kill1: [], killAll: [], eng8: 0, fire8: 0, chain8: 0, links8: 0, build8: 0, blinks8: 0, mull: 0, handLands: 0, handEarly: 0, handGood: 0, d: { kill: [], cmd: [], dmg5: 0, dmg7: 0, cast5: 0, cast8: 0, trig8: 0, idle: 0, land6: 0 },
    p: { dead: [], dmgOut: 0, kills: 0, lifeLeft: 0 },
    web10: 0, castN10: 0, dead10: 0, dmg6: 0,
    w: { saved: 0, hand: 0, powPre: 0, pow2: 0, pow4: 0, links4: 0, dmg4: 0, rebuild: [] } };

  for (let g = 0; g < games; g++) {
    let lib, hand;
    for (let mull = 0; ; mull++) {
      lib = shuffle(deck.main.slice()); hand = lib.splice(0, 7);
      const lc = hand.filter((c) => c.isLand).length;
      if ((lc >= 2 && lc <= 6) || mull >= 2) {
        for (let b = 0; b < Math.max(0, mull - 1); b++) lib.push(hand.pop());
        const kl = hand.filter((c) => c.isLand).length, early = hand.filter((c) => !c.isLand && c.cmc <= 3).length;
        res.mull += mull ? 1 : 0; res.handLands += kl; res.handEarly += early; if (kl >= 3 && kl <= 4 && early >= 2) res.handGood++;
        break;
      }
    }
    let seen = 7;
    // who goes first is random, as in Forge: on the draw (half of duels, three in four pod games) the deck draws on turn 1
    const onDraw = rng() < (DUEL ? 0.5 : 0.75);
    const board = [];             // permanents: { card, sick, power, token }
    const cmdZone = opts.noCmd ? [] : cmd.slice();
    const opp = DUEL ? [40] : [40, 40, 40];
    let casts = 0, castsTurn = 0, landDrops6 = 0, idleTurns = 0;
    // chains: a trigger on one card set off by a different card (the deck feeding itself)
    let chains = 0, builds = 0; const linkPairs = new Set(), buildPairs = new Set();
    // a build link grows the board or hurts opponents (tokens, +1/+1 counters, drain); a draw link only fills the hand
    const chain = (p, cause, t) => {
      if (!cause || cause === p.card.name) return;
      if (cmdNames.has(p.card.name) && cause !== "token" && cause !== "attack" && curTurn <= 10) feeders.add(cause);
      const build = Boolean(t && (t.tokens.length || t.counters || t.countersAll || t.drain));
      chains++; if (build) builds++;
      if (process.env.GF_LINKS && curTurn <= 8) { const k = (cause === "token" ? "(token)" : cause) + " > " + p.card.name + (build ? "  [build]" : "  [draw/other]"); linkLog[k] = (linkLog[k] || 0) + 1; }
      if (cause !== "token" && cause !== "attack" && p.card.name !== "token") { linkPairs.add(cause + ">" + p.card.name); if (build) buildPairs.add(cause + ">" + p.card.name); }
    };
    let engine = 0, fires = 0, killed1 = 0, killedAll = 0, cmdAt = 0, engAt = 0, freeMV = 0; const feeders = new Set();
    // CONVERT: opponents' life lost to what the web made (trigger drains/poison, tokens' and counters' combat damage)
    // DEAD: cards cast by turn 10 that did nothing (no trigger fired or set off, no combat damage, no mana, no draw)
    let webDmg = 0; const castNames = [], used = new Set();
    const draw = (n) => { for (let i = 0; i < n && lib.length; i++) { hand.push(lib.shift()); seen++; } };
    const lowest = () => { let k = -1; for (let i = 0; i < 3; i++) if (opp[i] > 0 && (k < 0 || opp[i] < opp[k])) k = i; return k; };
    const poison = [0, 0, 0];
    const drainAll = (n) => { for (let i = 0; i < 3; i++) if (opp[i] > 0) opp[i] -= n; };
    const hitLowest = (n) => { let left = n; while (left > 0) { const k = lowest(); if (k < 0) break; const d = Math.min(left, opp[k]); opp[k] -= d; left -= d; } };

    // one trigger resolving: what it makes and whom its counters land on. causes: the permanents that set it off
    let depth = 0;
    const fire = (p, t, causes, causeName) => {
      // a loop (a token that makes a token) stops after a few layers, as a real loop would need a way to end
      if (depth > 6) { if (process.env.GF_DEBUG && !loopSeen.has(p.card.name)) { loopSeen.add(p.card.name); console.error("LOOP", p.card.name); } return; }
      depth++;
      try {
      if (t.gate && (p.charge || 0) < t.gate) return;   // a Spacecraft's trigger works only past its station threshold
      if (t.once) { p.fired = p.fired || new Map(); if (p.fired.get(t) === curTurn) return; p.fired.set(t, curTurn); }
      fires++; chain(p, causeName, t); if (cmdNames.has(p.card.name)) { engine++; if (!engAt) engAt = curTurn; }
      if (curTurn <= 10) { used.add(p.card.name); if (causeName) used.add(causeName); webDmg += (t.drain || 0) * opp.filter((v) => v > 0).length + (t.poison || 0) * 4; }
      if (process.env.GF_DRAWS && t.draw && curTurn <= 8) drawLog[p.card.name] = (drawLog[p.card.name] || 0) + Math.min(t.draw, lib.length);
      draw(t.draw); drainAll(t.drain);
      if (t.poison) { let k = -1; for (let i = 0; i < 3; i++) if (opp[i] > 0 && (k < 0 || poison[i] > poison[k])) k = i; if (k >= 0) { poison[k] += t.poison; if (poison[k] >= 10) opp[k] = 0; } }
      if (t.countersAll) for (const c of board) if (c.card.isCreature && !c.land) { c.power += t.countersAll; c.counters = (c.counters || 0) + t.countersAll; }
      // charge counters go where they do the most (Inspirit's choice: two charge counters when a station, rock or payoff wants
      // them, else the +1/+1 counter)
      const cTarget = t.charge ? (t.chargeTo === "self" ? p : t.chargeTo === "cause" ? causes[0] : chargeTarget(p)) : null;
      const takeCharge = Boolean(t.charge && cTarget);
      if (t.counters && !(t.choice && takeCharge)) {
        const to = t.counterTo === "cause" ? causes : t.counterTo === "self" ? [p] : [board.filter((c) => c.card.isCreature && !c.land).sort((a, b) => b.power - a.power)[0]].filter(Boolean);
        // a counter put on another chosen card is a link into it (the cause's own link is already counted by chain)
        for (const c of to) addP1P1(c, t.counters, t.counterTo === "target" && c !== p ? p.card.name : null);
      }
      if (takeCharge) addCharge(cTarget, t.charge, cTarget === p ? null : p.card.name);
      if (t.prolif) proliferate(p.card.name, t.prolif);
      for (const tk of t.tokens) for (let i = 0; i < tk.n; i++) makeToken(tk, p.card.name);
      } finally { depth--; }
    };
    // a permanent arrives: every "whenever X enters" trigger on the board that matches it, and evolve
    const arrive = (perm) => {
      const causeName = perm.token ? "token" : perm.card.name;
      for (const p of board.slice()) {
        if (p === perm) continue;
        for (const t of p.card.triggers) if (t.mode === "ChangesZone" && !t.leaves && matchesValid(t.valid, perm, p)) fire(p, t, [perm], causeName);
        if (p.card.evolve && perm.card.isCreature && !perm.land && perm.power > p.power) {
          p.power += 1; p.counters = (p.counters || 0) + 1; fires++; chain(p, causeName, { tokens: [], counters: 1, drain: 0 }); if (curTurn <= 10) { used.add(p.card.name); used.add(causeName); }
        }
      }
    };
    const makeToken = (tk, maker, equippedBy = null) => {
      const perm = { card: { name: "token", isCreature: !tk.artifact, subtypes: [tk.artifact ? "Artifact" : "Creature", ...(tk.sub || [])], token: true, triggers: [], anthems: [], types: tk.artifact ? "Artifact" : "Creature", evasion: tk.evasion || "", deathtouch: Boolean(tk.deathtouch) },
        sick: true, power: tk.power, token: true, counters: 0, equippedBy };
      board.push(perm);
      arrive(perm);
      return perm;
    };
    // counters (2026-12-15): charge counters fill stations and feed payoffs; a counter one card puts or spreads on another is a
    // link into it (Inspirit, proliferate, Geordi), so a counter web counts like a trigger web
    const isArt = (p) => /Artifact/.test(p.card.types || "");
    const addP1P1 = (perm, n, src) => {
      if (!perm || n <= 0) return;
      perm.power += n; perm.counters = (perm.counters || 0) + n;
      if (src) { chain(perm, src, { tokens: [], counters: n, drain: 0 }); if (curTurn <= 10) { used.add(perm.card.name); used.add(src); } }
    };
    const addCharge = (perm, n, src) => {
      if (!perm || n <= 0) return;
      if (isArt(perm)) for (const d of board) if (d.card.chargeDouble) n *= 2;
      perm.charge = (perm.charge || 0) + n;
      if (src) { chain(perm, src, { tokens: [], counters: n, drain: 0 }); if (curTurn <= 10) { used.add(perm.card.name); used.add(src); } }
      if (perm.card.winCharge && perm.charge >= perm.card.winCharge) for (let i = 0; i < opp.length; i++) opp[i] = 0;   // Darksteel Reactor
    };
    // what a charge counter does on a card: finish a station, add mana, feed an ability that spends counters, win
    const chargeUse = (p) => (p.land ? 0 : (p.card.station && (p.charge || 0) < p.card.station ? 3 : 0) + (p.card.winCharge ? 2.5 : 0)
      + (p.card.manaPerCharge ? 2 : 0) + ((p.card.sinks || []).some((s) => s.subCharge || s.drawPerCharge) ? 2 : 0));
    const chargeTarget = (src) => { let b = null, bv = 0; for (const p of board) { if (p === src || !isArt(p)) continue; const v = chargeUse(p); if (v > bv) { bv = v; b = p; } } return b; };
    const proliferate = (src, times) => {
      for (const d of board) if (d.card.prolifDouble) times *= 2;   // Tekuthal
      fires += times - 1;
      for (let k = 0; k < times; k++) for (const p of board.slice()) {
        if (p.land) continue;
        if (p.counters > 0) addP1P1(p, 1, src === p.card.name ? null : src);
        if (p.charge > 0) addCharge(p, 1, src === p.card.name ? null : src);
      }
    };
    const castSpell = (card) => {
      casts++; castsTurn++;
      if (curTurn <= 10 && !card.isLand) { castNames.push(card); if (card.draw || card.mana || card.fetchLands || card.tokens.length || card.drainEtb || card.interaction) used.add(card.name); }
      if (process.env.GF_CASTS && curTurn <= 8) castLog[card.name] = (castLog[card.name] || 0) + 1;
      if (cmdNames.has(card.name) || true) {
        // spell-cast triggers (Ivy, prowess-style engines): count the commander's
        for (const p of board.slice()) for (const t of p.card.triggers) if (t.mode === "SpellCast" && !t.oppTurns) fire(p, t, [], card.name);
      }
      if (process.env.GF_DRAWS && card.draw && curTurn <= 8) drawLog[card.name] = (drawLog[card.name] || 0) + card.draw;
      draw(card.draw);
      // fetched lands enter tapped (Cultivate, Rampant Growth); a basic of a color the deck needs, else any land
      for (let k = 0; k < card.fetchLands; k++) {
        let j = lib.findIndex((x) => x.isLand && /Basic/.test(x.types) && x.produces.split("").some((c) => needColors.includes(c)));
        if (j < 0) j = lib.findIndex((x) => x.isLand);
        if (j >= 0) { const land = lib.splice(j, 1)[0]; const lp = { card: land, land: true, power: 0, enteredTurn: curTurn, tapped: true }; board.push(lp); arrive(lp); }
      }
      const isPerm = !card.isLand && !/Instant|Sorcery/.test(card.types);
      if (!isPerm) for (const tk of card.tokens) for (let i = 0; i < tk.n; i++) makeToken(tk, card.name);
      if (isPerm) {
        const perm = { card, sick: !card.haste, power: card.power + card.etbCounters, counters: card.etbCounters, token: false, enteredTurn: curTurn, charge: 0 };
        board.push(perm);
        if (card.etbCharge) addCharge(perm, card.etbCharge, null);
        // Deepglow Skate: double each kind of counter on your permanents
        if (card.etbMultiply) for (const p of board.slice()) { if (p === perm || p.land) continue; if (p.counters > 0) addP1P1(p, p.counters, card.name); if (p.charge > 0) addCharge(p, p.charge, card.name); }
        if (card.manaPerCharge && !card.chargeOnTap && !card.manaSick) for (let k = 0; k < perm.charge; k++) pool.push({ colors: card.produces || "C", used: false });
        // its own enter-the-battlefield tokens come after it lands (Foot Chopper then equips the first)
        let first = true;
        for (const tk of card.tokens) for (let i = 0; i < tk.n; i++) { makeToken(tk, card.name, card.attachToToken && first ? perm : null); first = false; }
        // a rock taps for mana the turn it lands; a mana creature from next turn
        if (card.mana && !card.manaSick) for (let k = 0; k < card.mana; k++) pool.push({ colors: card.produces || "C", used: false });
        drainAll(card.drainEtb);
        arrive(perm);
      } else drainAll(card.drainEtb);
      if (card.prolif) proliferate(card.name, card.prolif);   // Tezzeret's Gambit, Experimental Augury
    };

    let landCount = 0, curTurn = 0, pool = [], wipeState = null;
    const pState = { life: 40, deadAt: 0, dmgOut: 0 };
    for (let turn = 1; turn <= TURNS; turn++) {
      if (PRESSURE && pState.deadAt) break;
      curTurn = turn;
      castsTurn = 0;
      if (turn > 1 || onDraw) draw(1);
      for (const p of board) { p.sick = false; p.tapped = false; p.crewed = false; if (p.pumped) { p.power -= p.pumped; p.pumped = 0; } }
      // upkeep / each-turn triggers and tap abilities
      for (const p of board.slice()) for (const t of p.card.triggers) {
        if ((t.mode === "Phase" && !t.afterCombat && !t.raid && !t.oppTurns) || t.mode === "Tap") fire(p, t, [], "");
      }
      // land drop: the land that adds a color the hand needs most, untapped first
      const handNeeds = (land) => hand.reduce((s, c) => s + (c.isLand ? 0 : c.pips.filter((p) => p.split("").some((col) => land.produces.includes(col))).length), 0)
        + cmdZone.reduce((s, c) => s + c.pips.filter((p) => p.split("").some((col) => land.produces.includes(col))).length, 0);
      let li = -1, liScore = -1e9;
      for (let i = 0; i < hand.length; i++) {
        const c = hand[i];
        if (!c.isLand) continue;
        const sc = handNeeds(c) * 2 + (c.tappedLand ? -3 : 0) + c.produces.length * 0.1;
        if (sc > liScore) { liScore = sc; li = i; }
      }
      if (li >= 0) { const land = hand.splice(li, 1)[0]; landCount++; if (turn <= 6) landDrops6++; const lp = { card: land, land: true, power: 0, enteredTurn: turn, tapped: land.tappedLand }; board.push(lp); arrive(lp); }
      // the mana this turn: untapped lands, rocks, and mana creatures that have been here since last turn
      pool = [];
      for (const p of board) {
        if (p.land) { if (!p.tapped) pool.push({ colors: p.card.produces, used: false }); continue; }
        if (p.card.mana && (!p.card.manaSick || p.enteredTurn < turn)) for (let k = 0; k < p.card.mana; k++) pool.push({ colors: p.card.produces || "C", used: false });
        // a rock that taps for its charge counters (the Autogenerator first adds one; it enters tapped)
        if (p.card.manaPerCharge && (!p.card.manaSick || p.enteredTurn < turn) && (!p.card.chargeOnTap || p.enteredTurn < turn)) {
          if (p.card.chargeOnTap) addCharge(p, p.card.chargeOnTap, null);
          for (let k = 0; k < (p.charge || 0); k++) pool.push({ colors: p.card.produces || "C", used: false });
        }
      }
      const total = pool.length;
      // pay a cost from the pool: each colored pip from the narrowest source that can make it, then generic
      const pay = (c, commit) => {
        const free = pool.filter((s) => !s.used);
        const taken = new Set();
        const pips = c.pips.slice().sort((a, b) => free.filter((s) => a.split("").some((x) => s.colors.includes(x))).length - free.filter((s) => b.split("").some((x) => s.colors.includes(x))).length);
        for (const pip of pips) {
          let best = null;
          for (const s of free) if (!taken.has(s) && pip.split("").some((x) => s.colors.includes(x)) && (!best || s.colors.length < best.colors.length)) best = s;
          if (!best) return false;
          taken.add(best);
        }
        const rest = free.filter((s) => !taken.has(s)).sort((a, b) => a.colors.length - b.colors.length);
        if (rest.length < c.generic) return false;
        if (commit) { for (const s of taken) s.used = true; for (let k = 0; k < c.generic; k++) rest[k].used = true; }
        return true;
      };
      const left = () => pool.filter((s) => !s.used).length;
      // cast: commander when it fits, ramp early, then the dearest spell that fits; interaction is held
      for (let guard = 0; guard < 20; guard++) {
        let best = -1, bestPri = -1e9, bestCmd = -1;
        for (let i = 0; i < cmdZone.length; i++) if (pay(cmdZone[i], false)) { bestCmd = i; break; }
        if (bestCmd >= 0) { const c = cmdZone.splice(bestCmd, 1)[0]; pay(c, true); castSpell(c); if (!cmdZone.length) cmdAt = turn; continue; }
        for (let i = 0; i < hand.length; i++) {
          const c = hand[i];
          if (c.isLand || c.cmc > left()) continue;
          if (c.interaction && !c.tokens.length && !c.draw && !c.isCreature) continue;
          if (!pay(c, false)) continue;
          let pri = c.cmc;
          if ((c.mana || c.fetchLands) && turn <= 5) pri += 50;
          if (c.draw && turn <= 6) pri += 10;
          if (pri > bestPri) { bestPri = pri; best = i; }
        }
        if (best < 0) break;
        const c = hand.splice(best, 1)[0];
        pay(c, true);
        castSpell(c);
      }
      // leftover mana: one held interaction spell is used on an opponent's turn
      const held = hand.findIndex((c) => !c.isLand && c.interaction && !c.boardProtect && pay(c, false));
      if (held >= 0) { const c = hand.splice(held, 1)[0]; pay(c, true); draw(c.draw); casts++; castsTurn++; if (turn <= 10) { castNames.push(c); used.add(c.name); } }
      // mana sinks: spend what is left, best value per activation first; Ashling-style explosions fire on the third
      // resolution only when they hit for at least 6 or kill an opponent, otherwise she banks counters (two a turn)
      const resolvedTurn = new Map();
      const cheatPick = (p, s) => {
        const zone = s.cheat.from === "hand" ? hand : lib;
        const ok = (c) => !c.isLand && s.cheat.types.split(",").some((ty) => {
          const [base, ...req] = ty.split(/[.+]/);
          const tl = c.types.toLowerCase();
          if (base !== "Permanent" && base !== "Card" && !tl.includes(base.toLowerCase())) return false;
          if (base === "Permanent" && /instant|sorcery/.test(tl)) return false;
          if (req.includes("Legendary") && !tl.includes("legendary")) return false;
          if (s.cheat.belowPower && c.cmc >= p.power) return false;
          return true;
        });
        let bi = -1; for (let i = 0; i < zone.length; i++) if (ok(zone[i]) && (bi < 0 || zone[i].cmc > zone[bi].cmc)) bi = i;
        return bi < 0 ? null : { zone, i: bi };
      };
      for (let guard = 0; guard < 40; guard++) {
        let best = null, bestV = 0;
        for (const p of board) {
          if (p.land || !p.card.sinks || !p.card.sinks.length) continue;
          for (const s of p.card.sinks) {
            if (s.tap && (p.tapped || (p.sick && p.card.isCreature))) continue;
            if (s.limit && (resolvedTurn.get(s) || 0) >= s.limit) continue;
            if (!pay(s, false)) continue;
            if (s.subCharge && (p.charge || 0) < s.subCharge) continue;
            let pick = null;
            if (s.cheat) { pick = cheatPick(p, s); if (!pick) continue; }
            let v = (pick ? pick.zone[pick.i].cmc * (s.cheat.from === "hand" ? 1.5 : 1) : 0) + (s.freeTop ? 8 : 0) + s.draw * 5 + s.tokens.reduce((a, tk) => a + tk.n * (tk.power || 0.5), 0) * 2 + s.drain * 2 * opp.filter((x) => x > 0).length + s.counters * 1.5 + s.pump
              + (s.charge ? s.charge * (chargeUse(p) > 0 ? 1.5 : 0.2) : 0) + (s.drawPerCharge ? ((p.charge || 0) + s.charge) * 5 : 0);
            if (s.explode3 && (resolvedTurn.get(s) || 0) === 2) {
              const dmg = (p.counters || 0) + s.counters;
              const low = Math.min(...opp.filter((x) => x > 0));
              if (dmg < 6 && dmg < low) continue;
              v = dmg * 2;
            }
            if (v > bestV) { bestV = v; best = [p, s]; }
          }
        }
        if (!best) break;
        const [p, s] = best;
        pay(s, true); if (s.tap) p.tapped = true;
        resolvedTurn.set(s, (resolvedTurn.get(s) || 0) + 1);
        fires++; if (cmdNames.has(p.card.name)) { engine++; if (!engAt) engAt = turn; } if (turn <= 10) used.add(p.card.name);
        draw(s.draw); drainAll(s.drain);
        if (s.subCharge) p.charge -= s.subCharge;
        if (s.charge) addCharge(p, s.charge, null);
        if (s.drawPerCharge) draw(p.charge || 0);
        for (const tk of s.tokens) for (let i = 0; i < tk.n; i++) makeToken(tk, p.card.name);
        if (s.cheat) {
          const pk = cheatPick(p, s);
          if (pk) { const c = pk.zone.splice(pk.i, 1)[0]; if (s.cheat.from === "library") seen++; if (cmdNames.has(p.card.name) && turn <= 10) freeMV += c.cmc; feeders.add(c.name); castSpell(c); }
        }
        if (s.freeTop) {
          const top = lib.slice(0, s.freeTop);
          let bi = -1; for (let i = 0; i < top.length; i++) if (!top[i].isLand && (bi < 0 || top[i].cmc > top[bi].cmc)) bi = i;
          const rest = top.filter((_, i) => i !== bi); lib.splice(0, s.freeTop); lib.push(...rest);
          if (bi >= 0) { const c = top[bi]; if (cmdNames.has(p.card.name) && turn <= 10) freeMV += c.cmc; feeders.add(c.name); castSpell(c); }
        }
        if (s.counters) { p.power += s.counters; p.counters = (p.counters || 0) + s.counters; }
        if (s.pump) p.power += s.pump, p.pumped = (p.pumped || 0) + s.pump;
        if (s.explode3 && resolvedTurn.get(s) === 3) {
          const dmg = p.counters || 0;
          p.power -= dmg; p.counters = 0;
          drainAll(dmg);
          if (turn <= 10) webDmg += dmg * opp.filter((x) => x > 0).length;
          if (PRESSURE) pState.life -= dmg;
          for (let k = board.length - 1; k >= 0; k--) {
            const c = board[k];
            if (!c.card.isCreature || c.land) continue;
            const tough = (c.token ? Math.max(1, c.power) : (c.card.toughness || 0) + (c.counters || 0));
            if (dmg >= tough) { board.splice(k, 1); if (cmdNames.has(c.card.name)) cmdZone.push({ ...c.card, generic: c.card.generic + 2, cmc: c.card.cmc + 2 }); }
          }
        }
      }
      if (turn <= 8) { res.mana += total ? (total - left()) / total : 1; res.manaN++; }
      // combat: every creature that can attacks the lowest opponent; attack triggers fire
      // crew and station: tapping another creature is not a {T} cost, so creatures cast this turn do it for free; a creature
      // that could attack taps only when it finishes a station or crews a Vehicle bigger than what it gives up
      const pilots = board.filter((p) => p.card.isCreature && !p.land);
      const tappedFor = new Set();
      const free = () => pilots.filter((c) => c.sick && !tappedFor.has(c) && c.power > 0).sort((a, b) => b.power - a.power);
      const ready = () => pilots.filter((c) => !c.sick && !tappedFor.has(c) && c.power > 0).sort((a, b) => a.power - b.power);
      for (const s of board.filter((p) => p.card.station && !p.land && (p.charge || 0) < p.card.station)) {
        for (const c of free()) { if ((s.charge || 0) >= s.card.station) break; s.charge = (s.charge || 0) + c.power; tappedFor.add(c); }
        const need = s.card.station - (s.charge || 0), pick = [];
        for (const c of ready()) { if (pick.reduce((t, x) => t + x.power, 0) >= need) break; pick.push(c); }
        if (need > 0 && pick.reduce((t, x) => t + x.power, 0) >= need) for (const c of pick) { s.charge = (s.charge || 0) + c.power; tappedFor.add(c); }
      }
      for (const v of board.filter((p) => p.card.crew && !p.land && !p.sick).sort((a, b) => b.power - a.power)) {
        const pick = [];
        let got = 0, given = 0;
        for (const c of free()) { if (got >= v.card.crew) break; pick.push(c); got += c.power; }
        for (const c of ready()) { if (got >= v.card.crew) break; pick.push(c); got += c.power; given += c.power; }
        if (got >= v.card.crew && given < v.power) { for (const c of pick) tappedFor.add(c); v.crewed = true; }
      }
      const onBoard = board.filter((p) => !p.land && (p.card.isCreature || p.crewed || (p.card.station && (p.charge || 0) >= p.card.station)));
      const creatures = onBoard.filter((p) => !tappedFor.has(p));
      const anthems = board.flatMap((p) => (p.card.anthems || []).map((a) => ({ a, src: p.card.name })));
      const powerOf = (p) => p.power + anthems.reduce((s, { a, src }) => s + (anthemApplies(a, p.card, src) ? a.power : 0), 0);
      const attackers = creatures.filter((p) => !p.sick && (!POD || rng() < POD_ATTACK[p.card.evasion || ""]));
      // creatures that deal combat damage to a player: all attackers in a goldfish, fewer in a pod
      const connected = POD ? attackers.filter((p) => rng() < POD_CONNECT[p.card.evasion || ""]) : attackers;
      if (process.env.GF_ATT) { attLog[turn] = (attLog[turn] || 0) + attackers.length; }
      for (const p of board.slice()) for (const t of p.card.triggers) {
        if (!/^(Attacks|DamageDone|AttackerUnblocked|AttackersDeclared|DamageDoneOnce|Taps)$/.test(t.mode) || !attackers.length) continue;
        const pool = /^(DamageDone|DamageDoneOnce|AttackerUnblocked)$/.test(t.mode) ? connected : attackers;
        if (!pool.length) continue;
        const who = t.mode === "AttackersDeclared" ? pool.slice(0, 1)
          : pool.filter((a) => matchesValid(t.valid || "Card.Self", a, p));
        if (!who.length) continue;
        if (t.mode === "DamageDoneOnce" || t.mode === "AttackersDeclared") fire(p, t, who, who.find((a) => a !== p) ? (who.find((a) => a !== p).token ? "token" : who.find((a) => a !== p).card.name) : p.card.name);
        else for (const a of who) fire(p, t, [a], a.token ? "token" : a.card.name);
      }
      for (const p of board.slice()) for (const t of p.card.triggers)
        if (t.mode === "Phase" && (t.afterCombat || t.raid) && !t.oppTurns && (!t.raid || attackers.length)) fire(p, t, [], t.raid ? "attack" : "");
      // a commander with no triggers (a static lord like Iroas or Samut): its engine is the team attacking under it
      if (board.some((p) => cmdNames.has(p.card.name) && !p.card.triggers.length)) engine += attackers.filter((p) => !cmdNames.has(p.card.name)).length;
      // a damage doubler on board doubles what the creatures it names deal; each doubled attacker is a link into it
      const doublers = board.filter((p) => p.card.doubler);
      const dealt = (a) => { let d = Math.max(0, powerOf(a)); for (const p of doublers) if (matchesValid(p.card.doubler, a, p)) { d *= 2; fires++; chain(p, a.token ? "token" : a.card.name, { tokens: [], counters: 0, drain: 1 }); } return d; };
      const hits = connected.map((p) => [p, dealt(p)]);
      if (turn <= 10) for (const [p, d] of hits) { if (d > 0) { used.add(p.card.name); for (const { a, src } of anthems) if (anthemApplies(a, p.card, src)) used.add(src); } if (p.token) webDmg += d; else if (p.counters > 0) webDmg += Math.min(d, p.counters); }
      hitLowest(hits.reduce((s, h) => s + h[1], 0));
      const pow = onBoard.reduce((s, p) => s + Math.max(0, powerOf(p)), 0);
      if (turn === 6) res.pow6 += pow;
      if (turn === 8) { res.pow8 += pow; res.seen8 += seen; res.eng8 += engine; res.fire8 += fires; res.chain8 += chains; res.links8 += linkPairs.size; res.build8 += builds; res.blinks8 += buildPairs.size; }
      const lost = 40 * opp.length - opp.reduce((s, v) => s + Math.max(0, v), 0);
      if (turn >= 3 && turn <= 8 && !castsTurn) idleTurns++;
      if (turn === 5) { res.d.dmg5 += lost; res.d.cast5 += casts; }
      if (turn === 7) res.d.dmg7 += lost;
      if (turn === 8) { res.d.cast8 += casts; res.d.trig8 += fires; }
      if (turn === 8) res.dmg8 += lost;
      if (turn === 6) res.dmg6 += lost;
      if (turn === 10) { res.dmg10 += lost; res.web10 += Math.min(webDmg, lost); res.castN10 += castNames.length; res.dead10 += castNames.filter((c) => !used.has(c.name)).length; }
      if (!killed1 && opp.some((v) => v <= 0)) killed1 = turn;
      if (!killedAll && opp.every((v) => v <= 0)) killedAll = turn;
      // dry: the hand has no spell AND no mana sink was used this turn (an all-land Ashling deck spends every turn on her)
      if (turn >= 4 && turn <= 10 && !hand.some((c) => !c.isLand) && !resolvedTurn.size) res.dry++;
      if (PRESSURE && !pState.deadAt) {
        pState.dmgOut = lost;
        const killCreature = (filter) => {
          let best = -1;
          for (let k = 0; k < board.length; k++) { const p = board[k]; if (!p.card.isCreature || p.land || !filter(p)) continue; if (best < 0 || p.power > board[best].power) best = k; }
          if (best < 0) return false;
          const p = board.splice(best, 1)[0];
          if (cmdNames.has(p.card.name)) cmdZone.push({ ...p.card, generic: p.card.generic + 2, cmc: p.card.cmc + 2 });
          return true;
        };
        if (rng() < podAt(POD_WIPE, turn)) {
          const pi = hand.findIndex((c) => c.boardProtect && pay(c, false));
          if (pi >= 0) { const c = hand.splice(pi, 1)[0]; pay(c, true); }
          else for (let k = board.length - 1; k >= 0; k--) { const p = board[k]; if (!p.card.isCreature || p.land) continue; board.splice(k, 1); if (cmdNames.has(p.card.name)) cmdZone.push({ ...p.card, generic: p.card.generic + 2, cmc: p.card.cmc + 2 }); }
        } else {
          if (rng() < podAt(POD_CMD, turn)) killCreature((p) => cmdNames.has(p.card.name));
          let spot = podAt(POD_LOST, turn) * 0.6;
          while (spot > 0) { if (rng() < Math.min(1, spot)) killCreature((p) => !p.token); spot -= 1; }
        }
        pState.life -= podAt(POD_DAMAGE, turn) * (0.5 + rng());
        if (pState.life <= 0) pState.deadAt = turn;
      }
      if (WIPE_AT) {
        if (turn === WIPE_AT) {
          wipeState = { pre: pow, chains: chains, lost: lost, rebuilt: 0 };
          res.w.powPre += pow; res.w.hand += hand.filter((c) => !c.isLand).length;
          const pi = hand.findIndex((c) => c.boardProtect && pay(c, false));
          if (pi >= 0) { const c = hand.splice(pi, 1)[0]; pay(c, true); res.w.saved++; }
          else {
            for (let k = board.length - 1; k >= 0; k--) {
              const p = board[k];
              if (!p.card.isCreature || p.land) continue;
              board.splice(k, 1);
              if (cmdNames.has(p.card.name)) cmdZone.push({ ...p.card, generic: p.card.generic + 2, cmc: p.card.cmc + 2 });
            }
          }
        } else if (wipeState && turn > WIPE_AT) {
          if (!wipeState.rebuilt && pow >= wipeState.pre * 0.5 && wipeState.pre > 0) wipeState.rebuilt = turn - WIPE_AT;
          if (turn === WIPE_AT + 2) res.w.pow2 += pow;
          if (turn === WIPE_AT + 4) { res.w.pow4 += pow; res.w.links4 += chains - wipeState.chains; res.w.dmg4 += lost - wipeState.lost; }
        }
      }
    }
    if (PRESSURE) { res.p.dead.push(pState.deadAt || 99); res.p.dmgOut += pState.dmgOut; res.p.kills += opp.filter((v) => v <= 0).length; res.p.lifeLeft += Math.max(0, pState.life); }
    if (WIPE_AT) res.w.rebuild.push(wipeState && wipeState.rebuilt ? wipeState.rebuilt : 9);
    res.cmd.push(cmdAt || TURNS + 1);
    res.engT.push(engAt || TURNS + 1); res.feed10 += feeders.size; res.freeMV10 += freeMV;
    res.kill1.push(killed1 || TURNS + 1);
    res.d.kill.push(killed1 || 99); res.d.cmd.push(cmdAt || 99); res.d.idle += idleTurns; res.d.land6 += landDrops6;
    res.killAll.push(killedAll || TURNS + 1);
  }
  return res;
}

function run(deck) {
  const r = simulate(deck, GAMES, SEED);
  const rn = simulate(deck, GAMES, SEED, { noCmd: true, wipe: 0 });
  const rw = simulate(deck, GAMES, SEED, { wipe: 6 });
  const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const nonland = deck.main.filter((c) => !c.isLand);
  return {
    deck: deck.name, missing: deck.missing.length,
    lands: deck.main.length - nonland.length, avgCmc: +(nonland.reduce((s, c) => s + c.cmc, 0) / nonland.length).toFixed(2),
    tapped: deck.main.filter((c) => c.tappedLand).length,
    mana: +(r.mana / r.manaN).toFixed(3), seen8: +(r.seen8 / GAMES).toFixed(1), dry: +(r.dry / GAMES).toFixed(2),
    pow6: +(r.pow6 / GAMES).toFixed(1), pow8: +(r.pow8 / GAMES).toFixed(1), dmg8: +(r.dmg8 / GAMES).toFixed(1), dmg10: +(r.dmg10 / GAMES).toFixed(1),
    mull: +(r.mull / GAMES).toFixed(2), hLands: +(r.handLands / GAMES).toFixed(1), hEarly: +(r.handEarly / GAMES).toFixed(1), hGood: +(r.handGood / GAMES).toFixed(2),
    engT: med(r.engT), feed10: +(r.feed10 / GAMES).toFixed(1), freeMV10: +(r.freeMV10 / GAMES).toFixed(1),
    cmd: med(r.cmd), kill1: med(r.kill1), killAll: med(r.killAll), eng8: +(r.eng8 / GAMES).toFixed(1), fire8: +(r.fire8 / GAMES).toFixed(1), chain8: +(r.chain8 / GAMES).toFixed(1), links8: +(r.links8 / GAMES).toFixed(1), build8: +(r.build8 / GAMES).toFixed(1), blinks8: +(r.blinks8 / GAMES).toFixed(1),
    inter: nonland.filter((c) => c.interaction).length,
    conv: r.dmg10 ? +(r.web10 / r.dmg10).toFixed(2) : 0, nocmd: r.dmg10 ? +(rn.dmg10 / r.dmg10).toFixed(2) : 0,
    recov: r.dmg10 > r.dmg6 ? +((rw.dmg10 - rw.dmg6) / (r.dmg10 - r.dmg6)).toFixed(2) : 0, dead: r.castN10 ? +(r.dead10 / r.castN10).toFixed(2) : 0,
  };
}

// --duel: one 40-life goldfish and the columns gf_parse.js reads from a Forge goldfish log, for a side-by-side check.
function runDuel(deck) {
  const r = simulate(deck, GAMES, SEED);
  const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const a = (k) => +(r.d[k] / GAMES).toFixed(1);
  return { deck: deck.name, missing: deck.missing.length, games: GAMES, kill: med(r.d.kill), cmd: med(r.d.cmd), dmg5: a("dmg5"), dmg7: a("dmg7"), cast5: a("cast5"), cast8: a("cast8"), trig8: a("trig8"), idle: a("idle"), land6: a("land6") };
}
if (DUEL) {
  const rows = decks.map((f) => runDuel(readDeck(f)));
  if (JSON_OUT) console.log(JSON.stringify(rows));
  else {
    const cols = ["games", "kill", "cmd", "dmg5", "dmg7", "cast5", "cast8", "trig8", "idle", "land6"];
    console.log("deck".padEnd(34) + cols.map((c) => c.padStart(7)).join(""));
    for (const r of rows) console.log((r.deck.slice(0, 32) + (r.missing ? "*" : "")).padEnd(34) + cols.map((c) => String(r[c]).padStart(7)).join(""));
  }
  if (process.env.GF_LINKS) for (const [n, c] of Object.entries(linkLog).sort((a, b) => b[1] - a[1])) console.error("LINK", (c / GAMES).toFixed(2), n);
  if (process.env.GF_ATT) console.error("ATT", Object.entries(attLog).map(([t, c]) => "t" + t + " " + (c / GAMES).toFixed(2)).join(" | "));
  if (process.env.GF_DRAWS) for (const [n, c] of Object.entries(drawLog).sort((a, b) => b[1] - a[1])) console.error("DRAW", (c / GAMES).toFixed(2), n);
  if (process.env.GF_CASTS) for (const [n, c] of Object.entries(castLog).sort((a, b) => b[1] - a[1])) console.error("CAST", (c / GAMES).toFixed(2), n);
  process.exit(0);
}
// --pressure: report survival and what the deck did to the table before it died.
//   dies   median turn our life hits 0 (99 = alive after turn 15)
//   dmgOut life the three opponents lost to us by then
//   kills  opponents we killed per game (of three)
if (PRESSURE) {
  const cols = ["dies", "dmgOut", "kills"];
  const rows = [];
  for (const f of decks) {
    const deck = readDeck(f);
    const r = simulate(deck, GAMES, SEED);
    const med = (a) => { const x = a.slice().sort((p, q) => p - q); return x[Math.floor(x.length / 2)]; };
    rows.push({ deck: deck.name, dies: med(r.p.dead), dmgOut: +(r.p.dmgOut / GAMES).toFixed(1), kills: +(r.p.kills / GAMES).toFixed(2) });
  }
  if (JSON_OUT) console.log(JSON.stringify(rows));
  else { console.log("deck (pod pressure)".padEnd(34) + cols.map((c) => c.padStart(8)).join("")); for (const r of rows) console.log(r.deck.slice(0, 33).padEnd(34) + cols.map((c) => String(r[c]).padStart(8)).join("")); }
  process.exit(0);
}
// --wipe N: every creature dies at the end of turn N unless the deck holds board protection it can pay for. Reports how the
// machine comes back: board power before, 2 and 4 turns after, links fired and damage dealt in the 4 turns after, the median
// turns to get back to half the board power (9 = not within the game), and how often protection saved the board.
if (WIPE) {
  const cols = ["saved", "hand", "powPre", "pow2", "pow4", "links4", "dmg4", "rebuild"];
  console.log(("deck (wipe after turn " + WIPE + ")").padEnd(34) + cols.map((c) => c.padStart(8)).join(""));
  for (const f of decks) {
    const deck = readDeck(f);
    const r = simulate(deck, GAMES, SEED);
    const med = (a) => { const x = a.slice().sort((p, q) => p - q); return x[Math.floor(x.length / 2)]; };
    const a = (k) => +(r.w[k] / GAMES).toFixed(1);
    const row = { saved: Math.round(100 * r.w.saved / GAMES) + "%", hand: a("hand"), powPre: a("powPre"), pow2: a("pow2"), pow4: a("pow4"), links4: a("links4"), dmg4: a("dmg4"), rebuild: med(r.w.rebuild) };
    console.log(deck.name.slice(0, 33).padEnd(34) + cols.map((c) => String(row[c]).padStart(8)).join(""));
  }
  process.exit(0);
}
const rows = decks.map((f) => run(readDeck(f)));
if (JSON_OUT) console.log(JSON.stringify(rows));
else {
  const cols = ["mull", "hLands", "hEarly", "hGood", "cmd", "lands", "tapped", "avgCmc", "mana", "seen8", "dry", "pow6", "pow8", "dmg8", "dmg10", "kill1", "killAll", "eng8", "fire8", "chain8", "links8", "build8", "blinks8", "inter", "conv", "nocmd", "recov", "dead"];
  console.log("deck".padEnd(34) + cols.map((c) => c.padStart(7)).join(""));
  for (const r of rows) console.log((r.deck.slice(0, 32) + (r.missing ? "*" : "")).padEnd(34) + cols.map((c) => String(r[c]).padStart(7)).join(""));
  if (rows.some((r) => r.missing)) console.log("* cards with no Forge script were left out");
}


if (process.env.GF_LINKS) for (const [n, c] of Object.entries(linkLog).sort((a, b) => b[1] - a[1])) console.error("LINK", (c / GAMES).toFixed(2), n);
