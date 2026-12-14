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
const LOOP_SCORE_DIV = 25;       // card.score (EDHREC / fallback) over this joins the gain as card quality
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

// A part for each support role: removal, draw and wipes are jobs the deck needs whatever the plan; ramp follows the curve
// the commander sits on (a 4-drop in a 2.7 curve needs little: Fumulus ran 9 rocks).
function loopSupportParts(roleTarget, commanderCmc, creatureTarget) {
  const ramp = Math.max(1, Math.min(6, Math.round(commanderCmc) - 2));
  return [
    // floor (2026-12-14): below its target, removal's shortage counts as much as a commander need. Plan cards outbid it at
    // 1.4 (removal short in 69% of 659 Loop decks, 2.4 fewer interaction cards than the old builder), and in 1,314 duels
    // decks with 15+ removal hit a commander, biggest creature or artifact/enchantment 0.48 times a game vs 0.16 at 0-8.
    { kind: "role", role: "removal", fed: 0, target: Math.max(6, roleTarget("removal")), imp: 1.4, floorImp: LOOP_CMD_IMP, label: "removal" },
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
  return p ? machineFeeds(p, n.need) : 0;
}

function loopAddMember(model, src, isCommander, info) {
  if (!src) return;
  // feed what is already there; a feeder of a need passes part of that need's importance to its own needs
  let inherited = 0;
  for (const n of model.needs) { const f = loopFeed(machineFeeds(src, n.need)); if (f) { n.fed += f; inherited = Math.max(inherited, n.imp * LOOP_INHERIT); } }
  if (info) for (const s of model.support) s.fed += loopFeeds(src, s, info);
  for (const need of getMachineProfile(src).consumes) {
    let fed = 0;
    for (const m of model.members) fed += loopFeed(machineFeeds(m, need));
    model.needs.push({
      need, fed, owner: src.name, commander: isCommander,
      target: isCommander ? LOOP_CMD_TARGET : LOOP_NEED_TARGET,
      imp: (isCommander ? LOOP_CMD_IMP : LOOP_NEED_IMP) * need.weight + (isCommander ? 0 : inherited),
      label: need.event + (need.filter && need.filter.length ? " (" + need.filter.join(" ") + ")" : "")
    });
  }
  model.members.push(src);
}

// What a card would add: shortage filled in every part it feeds, plus how well the deck already feeds its own needs (a
// payoff with nothing to set it off adds little; one with feeders in is live).
function loopGain(model, src, info) {
  let g = 0;
  if (src) for (const n of model.needs) { const f = loopFeed(machineFeeds(src, n.need)); if (f) g += (loopSat(n.fed + f, n.target) - loopSat(n.fed, n.target)) * n.imp; }
  if (info) for (const s of model.support) {
    const f = loopFeeds(src, s, info);
    if (!f) continue;
    const below = Math.max(0, Math.min(s.fed + f, s.target) - s.fed);
    g += (loopSat(s.fed + f, s.target) - loopSat(s.fed, s.target) - below) * s.imp + below * (s.floorImp || s.imp);
  }
  if (src) for (const need of getMachineProfile(src).consumes) {
    let fed = 0;
    for (const m of model.members) fed += loopFeed(machineFeeds(m, need));
    g += Math.min(LOOP_LIVE_MAX, fed / LOOP_NEED_TARGET) * need.weight * LOOP_NEED_IMP;
  }
  return g;
}

// A floor part still under its target (removal): the deck takes it outside the curve, as the role-and-type builder did
// (2026-12-14: the floor alone moved interaction 9.4 -> 11.1 of a 12 target; a pick below target gains floorImp x quality,
// about 2-3, and a card past its mana band's cap costs LOOP_OVER_CAP 3, so removal lost wherever loop cards filled its band).
function loopFloorShort(model, src, info) {
  if (!info) return false;
  for (const s of model.support) if (s.floorImp && s.fed < s.target && loopFeeds(src, s, info)) return true;
  return false;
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
