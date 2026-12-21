// Loop Build (Seth 2026-12-12: "make decks like you would"). A deck is built the way a player builds one:
//   1 read the loop: what the commander consumes (its inputs) and what it makes (its outputs), from machine.js profiles
//   2 the parts: every need in the deck is a part, filled by the cards that produce what it consumes
//   3 size the parts: the commander's needs want many feeders; a feeder's own needs (an outlet's fodder) matter as much as
//     the feeder matters to the commander; removal, draw, wipes, ramp and creatures are parts too
//   4 fill by shortage: each pick goes where the deck is shortest, a card that fills two parts counts for both
//     (Fleshbag Marauder: an edict for Fumulus, fodder for the outlets, removal)
//   5 the report names the weakest parts in words
// Why: the score-and-fill builder matched the original app in goldfish and duels (2026-12-12); scores from many layers
// moved decks by margins. Fumulus showed the gap: 14 outlets and 1 returning fodder, 9 ramp rocks, Doom Blade over edicts.
// Pure helpers; deck.js runs the fill on the Machine Build path (default on; window.BTB_LOOP = false turns it off).

const LOOP_CMD_TARGET = 10;      // feeder strength a commander need wants (one strong engine fed every turn)
const LOOP_CMD_IMP = 3;          // how much a commander need counts against a card's own need
const LOOP_NEED_TARGET = 4;      // feeder strength any other card's need wants
const LOOP_NEED_IMP = 1;
const LOOP_INHERIT = 0.6;        // a feeder's need takes this share of the importance of the need it feeds
const LOOP_OVER = 0.15;          // value of feeding past a part's size (a backup, not a repeat)
// card.score (EDHREC / fallback) over this joins the gain as card quality. 25 until 2026-12-21: card.score reads plan words and
// EDHREC presence (3.5-8 for an EDHREC-listed card, ~0 off the page), which outweighed a job (2-3), so 123 of 1,800 picks over
// 30 builds did no job while a draw or removal card waited (Goblin Plate Mail over Archive Arbiter). At 50 the job leads.
const LOOP_SCORE_DIV = 50;
// Most a repeated trait costs a pick, in gain units (getRedundancyPenalty / 10). Uncapped it reached 9 by the end of a build
// ("artifacts" seen 23 times), so a draw artifact lost to any card the penalty never charged.
const LOOP_REDUNDANCY_CAP = 2;
const LOOP_OVER_CAP = 3;         // cost of a pick past its mana-value band's cap, in gain units

// A weak production counts a quarter: every creature "dies" at 0.5 and every card "enters", so a need fed by anything
// looked full after twenty ordinary creatures and the fodder that returns (strength 2) was never sought (Fumulus).
function loopFeed(f) {
  return f >= 1 ? f : f * 0.25;
}

// "Play the card in your head" (Seth 2026-12-10): a payoff is worth how often the deck sets it off, up to three times
// what one fed need is worth; a payoff with nothing to set it off adds little.
const LOOP_LIVE_MAX = 3;

function loopSat(fed, target) {
  return Math.min(fed, target) + Math.max(0, fed - target) * LOOP_OVER;
}

// What a commander needs beyond its triggers on other cards (2026-12-17, from playing Discovery and Hapatra). Three kinds of
// commander read as needing nothing, so the Loop had no part to fill for them. Each need below judges a card itself (fit) and
// has its own target. Read for commanders only. Targets come from Seth's Discovery list and the 657 Loop builds:
//   free spells off your library (discover, "cast it without paying"): the hit is worth its mana value, so fill the top of the
//     window it can cast; and ramp, because the commander is the engine (loopRampTarget)
//   stations (a ship): one creature taps for its power, so bodies of power 4+
//   taps or freezes their creatures: cards that use a tapped creature, and cheap attackers for the opening it makes
const LOOP_FREE_WEIGHT = 0.4, LOOP_FREE_TARGET = 20;
const LOOP_STATION_WEIGHT = 0.3, LOOP_STATION_TARGET = 8;
const LOOP_TAP_PAY_WEIGHT = 0.6, LOOP_TAP_PAY_TARGET = 6;
const LOOP_TAP_ATTACK_WEIGHT = 0.2, LOOP_TAP_ATTACK_TARGET = 10;
//   grants to its own creatures by power or toughness (Tetsuko: "power or toughness 1 or less can't be blocked"; The Boulder,
//   Flopsie: power 4 or greater; Ghalta, Kingpin: toughness greater than power): bodies inside the filter, worth what the grant
//   gives them (an unblockable 1/1 hits for 1, a 4/1 for 4); for evasion, equipment that adds power and keeps the body in the
//   filter, and cards that draw when a creature connects. Tetsuko hand list 2026-12-17: 26 covered bodies, power 58.
const LOOP_GRANT_WEIGHT = 0.5, LOOP_GRANT_TARGET = 20;
const LOOP_GRANT_PUMP_WEIGHT = 0.3, LOOP_GRANT_PUMP_TARGET = 4;
const LOOP_GRANT_HIT_WEIGHT = 0.4, LOOP_GRANT_HIT_TARGET = 5;

const loopOwnLines = (card) => getCardText(card).replace(/\([^)]*\)/g, "").split("\n").map((l) => l.trim()).filter(Boolean);
const loopPower = (card) => Number((card.raw && card.raw.power) ?? card.power) || 0;
const loopFrontType = (card) => getCardType(card).split("//")[0];

// The free spells a commander casts off its own library: { min, max, test } or null. A library an opponent owns does not
// count (The Caretaker), nor does casting from hand (Lady Octopus), nor cascade on the commander's own cast (once a game).
function loopFreeWindow(card) {
  for (const line of loopOwnLines(card)) {
    const d = /\bdiscover (\d+)/.exec(line);
    if (d) return { min: Number(d[1]) - 1, max: Number(d[1]), test: () => true };
    if (!/without paying (?:its|their) mana costs?/.test(line) || !/\btop\b[^.]*\blibrary|\beach player's library/.test(line) || /(?:their|opponent's) library/.test(line)) continue;
    const spellsOnly = /instant or sorcery (?:spell|card)/.test(line);
    const odd = /mana value is odd/.test(line);
    // "mana value less than or equal to ~'s power"
    const max = /less than or equal to [^.]*power/.test(line) ? loopPower(card) || Infinity : Infinity;
    return { min: Math.min(4, max - 1), max, test: (c) => (!spellsOnly || /instant|sorcery/.test(loopFrontType(c))) && (!odd || Number(c.cmc) % 2 === 1) };
  }
  return null;
}

const loopToughness = (card) => Number((card.raw && card.raw.toughness) ?? card.toughness) || 0;

// A commander's grant to its own creatures by power or toughness: { test, worth, evasion, keepsToughness } or null.
function loopBodyGrant(card) {
  for (const line of loopOwnLines(card)) {
    const m = /creatures? you control with (power or toughness|power|toughness) (\d+) or (less|greater)\b([^.]*)/.exec(line);
    const g = /creatures? you control with toughness greater than (?:its|their) power([^.]*)/.exec(line);
    if (!m && !g) continue;
    const rest = (m ? m[4] : g[1]);
    const evasion = /can't be blocked(?! by more than)/.test(rest);
    if (g) return { test: (c) => loopToughness(c) > loopPower(c), worth: (c) => Math.min(1, loopToughness(c) / 4), evasion, keepsToughness: false };
    const n = Number(m[2]), less = m[3] === "less", stat = m[1];
    const inside = (v) => (less ? v <= n : v >= n);
    const test = (c) => (stat === "power" ? inside(loopPower(c)) : stat === "toughness" ? inside(loopToughness(c)) : inside(loopPower(c)) || inside(loopToughness(c)));
    // what the grant is worth on the card: damage it carries through, so power (a 0/4 wall gets nothing from "can't be blocked")
    // (loopFeed quarters a feed under 1, so a 1-power body counts little and a 4/1 counts twice a 2/1)
    const worth = (c) => Math.max(0, loopPower(c)) / 2;
    return { test, worth, evasion, keepsToughness: less && stat !== "power" };
  }
  return null;
}

// A commander that asks for creatures with a keyword (2026-12-17, after Tetsuko): "whenever a creature you control with
// deathtouch deals combat damage" (Fynn), "creatures you control with flying attack" (Teo), "other creatures you control with
// flying have indestructible" (Sephara). The machine reader turns the trigger into an attack or damage need filtered by the
// keyword, and no card feeds it (0 feeders of 6,000 owned): having the keyword is what the commander asks of the card.
const LOOP_KEYWORDS = ["flying", "deathtouch", "haste", "trample", "lifelink", "first strike", "double strike", "menace", "vigilance", "reach", "defender", "hexproof", "indestructible"];
const LOOP_KEYWORD_WEIGHT = 0.5, LOOP_KEYWORD_TARGET = 15;
function loopHasKeyword(c, kw) {
  const ks = ((c.raw && c.raw.keywords) || c.keywords || []).map((k) => String(k).toLowerCase());
  if (ks.includes(kw)) return true;
  return loopOwnLines(c).some((l) => l.split(/,\s*/).every((w) => LOOP_KEYWORDS.includes(w.toLowerCase())) && l.toLowerCase().split(/,\s*/).includes(kw));
}
function loopKeywordAsk(card) {
  for (const line of loopOwnLines(card)) {
    const m = new RegExp("creatures? you control with (" + LOOP_KEYWORDS.join("|") + ")\\b").exec(line.toLowerCase());
    if (m) return m[1];
  }
  return null;
}

function loopTapsTheirs(card) {
  return loopOwnLines(card).some((l) => !/^(?:~|[^,.]*) doesn't untap during your/.test(l) && /\btap (?:up to \w+ )?(?:other )?target (?:artifact or creature|creature|nonland permanent|permanent)/.test(l) && !/you control\b(?=[^.]*\btap\b)/.test(l));
}

// A card that does more because a creature is tapped. "Enters tapped", a token made tapped and your own tap costs are not it.
function loopTapPayoff(card) {
  return loopOwnLines(card).some((l) => /tapped creatures? (?:your opponents|an opponent|that player|defending player|target player|they) controls?|(?:destroy|exile|damage to|return)[^.]*\btarget tapped (?:creature|permanent)|for each tapped creature|\ball tapped creatures\b|(?:creature|permanent)s? (?:an opponent controls|your opponents control) becomes? tapped|if (?:it|that creature) (?:was|is) tapped/.test(l)) ? 1 : 0;
}

function loopCommanderNeeds(card) {
  const out = [...getMachineProfile(card).consumes];
  const free = loopFreeWindow(card);
  if (free) out.push({ event: "free-cast", filter: [], weight: LOOP_FREE_WEIGHT, target: LOOP_FREE_TARGET, label: "big spells to cast for free",
    fit: (c) => (!/land/.test(loopFrontType(c)) && Number(c.cmc) >= free.min && Number(c.cmc) <= free.max && free.test(c) ? 1 : 0) });
  if (/(?:^|\n)station\b/.test(getCardText(card))) out.push({ event: "station", filter: [], weight: LOOP_STATION_WEIGHT, target: LOOP_STATION_TARGET, label: "strong creatures to station it",
    fit: (c) => (/creature/.test(loopFrontType(c)) && loopPower(c) >= 4 ? 1 : 0) });
  const grant = loopBodyGrant(card);
  if (grant) {
    out.push({ event: "grant-body", filter: [], weight: LOOP_GRANT_WEIGHT, target: LOOP_GRANT_TARGET, label: "creatures its grant covers",
      fit: (c) => (/creature/.test(loopFrontType(c)) && grant.test(c) ? grant.worth(c) : 0) });
    if (grant.keepsToughness) out.push({ event: "grant-pump", filter: [], weight: LOOP_GRANT_PUMP_WEIGHT, target: LOOP_GRANT_PUMP_TARGET, label: "power that keeps them covered",
      fit: (c) => (/equipment|aura/i.test(loopFrontType(c)) && loopOwnLines(c).some((l) => /(?:equipped|enchanted) creature gets \+\d+\/\+0\b/.test(l)) ? 1 : 0) });
    if (grant.evasion) out.push({ event: "grant-hit", filter: [], weight: LOOP_GRANT_HIT_WEIGHT, target: LOOP_GRANT_HIT_TARGET, label: "cards that draw when one connects",
      fit: (c) => (loopOwnLines(c).some((l) => /deals combat damage to (?:a player|an opponent)[^.]*\bdraws? /.test(l)) ? 1 : 0) });
  }
  const kw = loopKeywordAsk(card);
  if (kw) out.push({ event: "keyword-body", filter: [], weight: LOOP_KEYWORD_WEIGHT, target: LOOP_KEYWORD_TARGET, label: "creatures with " + kw,
    fit: (c) => (/creature/.test(loopFrontType(c)) && loopHasKeyword(c, kw) ? 1 : 0) });
  if (loopTapsTheirs(card)) {
    out.push({ event: "tap-payoff", filter: [], weight: LOOP_TAP_PAY_WEIGHT, target: LOOP_TAP_PAY_TARGET, label: "cards that use a tapped creature", fit: loopTapPayoff });
    out.push({ event: "tap-attackers", filter: [], weight: LOOP_TAP_ATTACK_WEIGHT, target: LOOP_TAP_ATTACK_TARGET, label: "attackers for the opening it makes",
      fit: (c) => (/creature/.test(loopFrontType(c)) && loopPower(c) >= 3 && Number(c.cmc) <= 4 ? 1 : 0) });
  }
  return out;
}

// machineFeeds, plus the commander needs above that judge a card themselves
function loopNeedFeeds(p, need) {
  if (!need.fit) return machineFeeds(p, need);
  if (!need.seen) need.seen = new Map();
  if (!need.seen.has(p)) need.seen.set(p, need.fit(p));
  return need.seen.get(p);
}

// Ramp for a commander whose free spells are the plan: twice its cost, at most 10 (Seth's list for a 5-drop runs 11; with one
// ramp card in the opening hand 5 mana is there by turn 4 in 81% of games, without one in 25%).
function loopRampTarget(commanderSources, commanderCmc) {
  return commanderSources.some((c) => loopFreeWindow(c)) ? Math.min(10, 2 * Math.round(commanderCmc)) : Math.max(1, Math.min(6, Math.round(commanderCmc) - 2));
}

// A part for each support role: removal, draw and wipes are jobs the deck needs whatever the plan; ramp follows the curve
// the commander sits on (a 4-drop in a 2.7 curve needs little: Fumulus ran 9 rocks).
function loopSupportParts(roleTarget, commanderCmc, creatureTarget, commanderSources = []) {
  const ramp = loopRampTarget(commanderSources, commanderCmc);
  return [
    { kind: "role", role: "removal", fed: 0, target: Math.max(6, roleTarget("removal")), imp: 1.4, label: "removal" },
    { kind: "role", role: "draw", fed: 0, target: Math.max(6, roleTarget("draw")), imp: 1.2, label: "card draw" },
    { kind: "role", role: "wipe", fed: 0, target: Math.min(2, roleTarget("wipe")), imp: 0.8, label: "wipes" },
    { kind: "role", role: "ramp", fed: 0, target: ramp, imp: 1, label: "ramp" },
    { kind: "creature", fed: 0, target: creatureTarget, imp: 0.5, label: "creatures" }
  ];
}

// The loop so far. members: cards in (commanders first); needs: every consumer entry with how fed it is.
function createLoopModel(commanderSources, supportParts) {
  const model = { members: [], needs: [], support: supportParts, commanders: commanderSources };
  for (const c of commanderSources) loopAddMember(model, c, true, null);
  return model;
}

// how strongly card p fills need n (machine needs through machineFeeds; support parts through the role list)
function loopFeeds(p, n, info) {
  if (n.kind === "role") return info && info.roles.includes(n.role) ? (info.quality == null ? 1 : info.quality) : 0;
  if (n.kind === "creature") return info && info.creature ? 1 : 0;
  return p ? loopNeedFeeds(p, n.need) : 0;
}

function loopAddMember(model, src, isCommander, info) {
  if (!src) return;
  // feed what is already there; a feeder of a need passes part of that need's importance to its own needs
  let inherited = 0;
  for (const n of model.needs) { const f = loopFeed(loopNeedFeeds(src, n.need)); if (f) { n.fed += f; inherited = Math.max(inherited, n.imp * LOOP_INHERIT); } }
  if (info) for (const s of model.support) s.fed += loopFeeds(src, s, info);
  for (const need of isCommander ? loopCommanderNeeds(src) : getMachineProfile(src).consumes) {
    let fed = 0;
    for (const m of model.members) fed += loopFeed(loopNeedFeeds(m, need));
    model.needs.push({
      need, fed, owner: src.name, commander: isCommander,
      target: isCommander ? need.target || LOOP_CMD_TARGET : LOOP_NEED_TARGET,
      imp: (isCommander ? LOOP_CMD_IMP : LOOP_NEED_IMP) * need.weight + (isCommander ? 0 : inherited),
      label: need.label || need.event + (need.filter && need.filter.length ? " (" + need.filter.join(" ") + ")" : "")
    });
  }
  model.members.push(src);
}

// Removal and draw get more urgent the emptier their part (2026-12-17 trace): a full removal card adds at most 1.4, a creature
// feeding one commander need 1.5-3, so the best of Tetsuko's 336 owned removal cards trailed the pick by 1.3-2.6 points all
// build long and the deck kept 1.3 of 8. An empty part counts double, a full one as before. Not a quota: a better card
// still wins. Seth 2026-12-01: draw and removal matter more than ramp.
function loopUrgency(s) {
  // Wipes too since 2026-12-21: with card.score halved, wipes that got in on their EDHREC score dropped out of 29 of 30 builds
  // (Seth 2026-12-17: a wipe is the way back when behind).
  return s.role === "removal" || s.role === "draw" || s.role === "wipe" ? 1 + Math.max(0, 1 - s.fed / s.target) : 1;
}

// What a card would add: shortage filled in every part it feeds, plus how well the deck already feeds its own needs (a
// payoff with nothing to set it off adds little; one with feeders in is live).
function loopGain(model, src, info) {
  let g = 0;
  if (src) for (const n of model.needs) { const f = loopFeed(loopNeedFeeds(src, n.need)); if (f) g += (loopSat(n.fed + f, n.target) - loopSat(n.fed, n.target)) * n.imp; }
  if (info) for (const s of model.support) { const f = loopFeeds(src, s, info); if (f) g += (loopSat(s.fed + f, s.target) - loopSat(s.fed, s.target)) * s.imp * loopUrgency(s); }
  if (src) for (const need of getMachineProfile(src).consumes) {
    let fed = 0;
    for (const m of model.members) fed += loopFeed(machineFeeds(m, need));
    g += Math.min(LOOP_LIVE_MAX, fed / LOOP_NEED_TARGET) * need.weight * LOOP_NEED_IMP * loopOutputWorth(need, model);
  }
  return g;
}

// What a card's own trigger gives (2026-12-18, live Tetsuko trace): the Loop paid a card for a trigger the deck sets off
// whatever the trigger made. Jace's Erasure fires on every draw (3 points) and mills one card in a deck that reads no mill;
// Tezzeret, Cruel Captain gets a loyalty counter for each artifact. An output that wins games or feeds the web on its own
// (cards, damage, an answer, a body, mana, a +1/+1 counter, evasion) counts in full; an output only another card can use
// (mill, life, proliferate, scry) counts when some card in the deck or the commander reads it, else a quarter.
const LOOP_OUTPUT_WEAK = 0.25;
const LOOP_OUTPUT_EVENTS = [[/\bmills?\b/, "graveyard"], [/\bgain \w+ life|\byou gain\b/, "lifegain"], [/\bproliferate\b/, "counter"]];
function loopOutputWorth(need, model) {
  const line = need && need.line;
  if (!line) return 1;
  const effect = line.replace(/^[^,]*,\s*/, "");
  if (/\bdraws? (?:a|an|one|two|three|x|that many|\w+) cards?\b|\bdeals? (?:\d+|x|that much|damage)|\bdamage\b|\b(?:destroy|exile|tap) (?:up to \w+ )?target\b|\breturn target\b[^.]*\bowner's hand|\bcreate\b|\+1\/\+1 counters?\b|\bcan't be blocked\b|\badd \{|\buntap\b|\bgain control\b|\bcopy\b|\bsearch your library\b|\bcast\b[^.]*without paying|\bgets? \+\d|\b(?:gains?|have|has) (?:flying|deathtouch|trample|lifelink|first strike|double strike|menace|vigilance|haste|hexproof|indestructible|shroud|protection)\b|\bloses? \d+ life|\bput [^.]*onto the battlefield/.test(effect)) return 1;
  for (const [re, event] of LOOP_OUTPUT_EVENTS) {
    if (!re.test(effect)) continue;
    const reads = model.members.some((m) => getMachineProfile(m).consumes.some((c) => c.event === event)) || model.needs.some((n) => n.need && n.need.event === event);
    if (reads) return 1;
  }
  return LOOP_OUTPUT_WEAK;
}

// A commander's own need as card quality (2026-12-17, Tetsuko): card.score comes from the plan's words, so it never sees what
// a commander asks of a card by its stats. A 4/1 under "power or toughness 1 or less can't be blocked" scored about -5 while
// a 1/3 that says "can't be blocked" scored +58; that 2.5-point gap (score / LOOP_SCORE_DIV) beat the grant's 0.5-1 point
// edge on every pick, and no 4/1 made the deck. While a commander need judged by fit is short, a card that fills it is worth
// fit x LOOP_CMD_SCORE in the same units as score / LOOP_SCORE_DIV; the Loop takes the better of the two (deck.js), not the
// sum, so a card the plan's words already lift gets nothing extra (the sum cost removal in 5 of 8 offline builds). Once the
// need is full it adds nothing.
const LOOP_CMD_SCORE = 2;
function loopCommanderScore(model, src) {
  if (!src) return 0;
  let g = 0;
  for (const n of model.needs) {
    if (!n.commander || typeof n.need.fit !== "function" || n.fed >= n.target) continue;
    g += n.need.fit(src) * LOOP_CMD_SCORE;
  }
  return g;
}

// The weakest parts, in words: the commander's needs and the needs of the cards feeding them, then support.
function loopReport(model) {
  const rows = [];
  const seen = new Set();
  for (const n of model.needs) {
    if (!n.commander && n.imp <= LOOP_NEED_IMP) continue;
    const key = (n.commander ? "cmd:" : "") + n.label;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ part: (n.commander ? n.owner.split(",")[0] + " needs " : "feeders need ") + n.label, fed: +n.fed.toFixed(1), target: n.target, short: n.fed < n.target });
  }
  for (const s of model.support) rows.push({ part: s.label, fed: +s.fed.toFixed(1), target: s.target, short: s.fed < s.target });
  return rows;
}
