// The machine reader: how the cards of a deck feed each other (Seth 2026-11-04 "the web", 2026-12-01 "a well-oiled
// machine"). A link is an EVENT CHAIN, not shared words: one card does something (a token enters, a +1/+1 counter is
// placed, a creature attacks, a creature dies, life is gained, a spell is cast) and another card's trigger or payoff
// reads it. Sharing a creature type is not a link by itself; a Vampire is a link only to a card that does something
// when a Vampire enters, attacks or dies.
//
// Checked against play: dev/tools/forge-sim/goldfish.js counts the links that actually fire in solo games (from Forge's
// own card scripts); this reader must rank decks the way those in-play links do (TMNT lists far above builder Iroas).
//
// Pure functions over cards: no DOM, no network. Depends on: cards.js (getCardText, getCardType, getCardSubtypes),
// abilities.js (getCardAbilities).

// A consumer stops gaining much from more feeders after this many: redundancy is insurance (two engines, several
// feeders), but the fifteenth token maker adds little to one token payoff.
const MACHINE_FEEDER_FULL = 6;
const MACHINE_FEEDER_EXTRA = 0.25;

// How often a creature attacks in a four-player game: measured 2026-12-02 over 40 Forge pod logs (Hardest AI, all four
// seats pooled), the share of creatures able to attack that did. Flat from turn 3 to 12. A card that pays off on attacks
// gets about a third of a trigger per creature-turn, not one; enter and cast triggers always happen. Evasive creatures
// attack more because they are safe to send. (Attackers then hit a player 80-90% of the time.)
const MACHINE_ATTACK_RATE = { plain: 0.33, evasive: 0.42, flying: 0.58 };
const MACHINE_CONNECT_RATE = { plain: 0.80, evasive: 0.90, flying: 0.91 };
// A grow link's weight: 1 + MACHINE_GROW_WEIGHT x attack rate x connect rate (flying x2.1, plain x1.5)
const MACHINE_GROW_WEIGHT = 2;
// How often a repeating ability fires, by what sets it off: measured 2026-12-04 over 234 Forge pod logs (all seats, fires per
// own turn after the card is cast): upkeep/end step 1.11, another creature enters or dies 0.55, you cast 0.38, this creature
// attacks or deals combat damage 0.18, lifelink creature 0.11. Scaled so upkeep stays at the old flat 2 for every repeating
// trigger: Epicure of Blood read 14 lifegain feeders at full strength in Evelyn M11 and fired twice per cast in pods.
const MACHINE_FIRE_RATE = { step: 2, other: 1, cast: 0.7, self: 0.35, lifelink: 0.2 };
// Activated abilities fired 0.05-0.07 per turn in the same logs at any cost (Forge AI; players use them more: Inferred), so a
// mana-costed one counts as 1, a one-shot (sacrifice ~) as 1, a free tap or sacrifice outlet keeps 2.
function machineRepeat(ab) {
  if (ab.kind === "activated") { const cost = ab.cost || []; return cost.includes("mana") || cost.includes("sacrifice-self") ? 1 : 2; }
  if (ab.kind !== "triggered") return 2;
  const line = ab.line;
  if (/^when ~ enters/.test(line)) return 1;
  if (/^at the beginning of/.test(line)) return MACHINE_FIRE_RATE.step;
  if (/^whenever ~ (?:attacks|deals (?:combat )?damage|blocks|becomes blocked)/.test(line)) return MACHINE_FIRE_RATE.self;
  if (/^whenever you cast/.test(line)) return MACHINE_FIRE_RATE.cast;
  if (/^whenever /.test(line)) return MACHINE_FIRE_RATE.other;
  return 2;
}
// A Saga reads lore counters other cards put on it (proliferate, "another counter of that kind"): a chapter sooner each
// time. Only two or three Sagas are out at once, so a pusher feeds each Saga in the deck a little.
const MACHINE_SAGA_LORE_WEIGHT = 0.15;
// Returning your own enchantment or historic permanent to hand is a recast: another cast trigger (Dathon draws, a Saga
// starts over at chapter I). Riptide Chimera, Geothermal Kami, Guardians of Koilos.
const MACHINE_REBUY_RE = /\breturn (?:an?|another|up to one (?:other )?target|another target|target) (?:other )?(enchantment|historic permanent|saga)s? you control to (?:its owner's|your) hand/;
function machineEvasion(text, keywords) {
  const kw = (keywords || []).map((k) => String(k).toLowerCase());
  if (kw.includes("flying") || kw.includes("shadow")) return "flying";
  if (["menace", "trample", "intimidate", "fear", "skulk"].some((k) => kw.includes(k)) || /~ can.t be blocked/.test(text)) return "evasive";
  return "plain";
}

const MACHINE_TYPE_WORDS = ["creature", "artifact", "enchantment", "land", "planeswalker", "instant", "sorcery", "token", "nontoken", "legendary"];

const MACHINE_KEYWORD_TYPES = ["deathtouch", "flying", "lifelink", "trample", "menace", "haste", "vigilance", "first strike", "double strike", "infect", "toxic"];
function machineWords(phrase) {
  return String(phrase || "").replace(/\b(?:one or more|another|other|a|an|the|you control|under your control|and\/or|or|and|of|your)\b/g, " ")
    .split(/[\s,]+/).map((w) => w.replace(/s$/, "")).filter((w) => w && w !== "~");
}

// A card's color words, from its mana cost. Not from card.colors, which holds color IDENTITY (a colorless rock that makes
// blue would read blue), and not from raw.colors, which the live app's slimmed cards do not keep (slimScryfallRaw).
// "colorles" is machineWords' reading of "colorless". Gadwick counted no blue spells in a mono-blue deck (2026-12-17).
const MACHINE_COLOR_NAMES = { w: "white", u: "blue", b: "black", r: "red", g: "green" };
const MACHINE_COLOR_WORDS = new Set([...Object.values(MACHINE_COLOR_NAMES), "colorles", "multicolored", "monocolored"]);
function machineColors(card) {
  const raw = card.raw || {};
  const face = (raw.card_faces && raw.card_faces[0]) || (card.card_faces && card.card_faces[0]) || {};
  const cost = String(card.manaCost || card.mana_cost || raw.mana_cost || face.mana_cost || "").split("//")[0].toLowerCase();
  const devoid = /\bdevoid\b/.test(getCardText(card).split("\n")[0]);
  const found = devoid ? [] : Object.keys(MACHINE_COLOR_NAMES).filter((c) => new RegExp("\\{[^}]*" + c + "[^}]*\\}").test(cost)).map((c) => MACHINE_COLOR_NAMES[c]);
  return found.length ? [...found, found.length > 1 ? "multicolored" : "monocolored"] : ["colorles"];
}

// What a card makes happen: event -> { strength, types } (types: the kinds of permanents involved, for filters)
function machineProduces(card) {
  const out = new Map();
  // each production is also kept on its own (variants), so a filter is checked against one thing the card makes: a Saga
  // that makes a Food token is not a "nontoken artifact" entering (Weapons Manufacturing read Leaves from the Vine as one)
  const add = (event, strength, types = []) => {
    const cur = out.get(event) || { strength: 0, types: new Set(), variants: [] };
    cur.strength = Math.max(cur.strength, strength);
    types.forEach((t) => cur.types.add(t));
    cur.variants.push({ strength, types: new Set(types) });
    out.set(event, cur);
  };
  const type = getCardType(card).split("//")[0];
  const front = type.split("—")[0];
  const subtypes = getCardSubtypes(card).map((s) => s.replace(/s$/, ""));
  const ownTypes = [...MACHINE_TYPE_WORDS.filter((t) => front.includes(t)), ...subtypes, ...machineColors(card), "nontoken"];
  if (front.includes("land")) return out;   // every deck has lands; land drops are not a deck choice
  const text = getCardText(card);
  // a creature's keywords are part of what it is for a filter ("a creature with deathtouch": Fynn read no feeders at all),
  // including one it can give itself ("~ gains deathtouch until end of turn")
  if (front.includes("creature")) {
    const kw = ((card.raw && card.raw.keywords) || card.keywords || []).map((k) => String(k).toLowerCase());
    for (const m of text.matchAll(/(?:~|this creature) (?:has|gains?) ((?:\w+(?:, | and | or )?)+?)(?: until| as long|\.|$)/g)) kw.push(...m[1].split(/, | and | or /));
    for (const k of MACHINE_KEYWORD_TYPES) if (kw.includes(k)) ownTypes.push(k);
  }
  const attackRate = MACHINE_ATTACK_RATE[machineEvasion(text, (card.raw && card.raw.keywords) || card.keywords)];
  if (front.includes("creature")) { add("enter", 1, ownTypes); add("attack", attackRate, ownTypes); add("dies", 0.5, ownTypes); }
  else add("enter", 1, ownTypes);
  // historic: artifacts, legendaries and Sagas (Jhoira, Weatherlight Captain read no feeders without it)
  const historic = /artifact|legendary/.test(front) || subtypes.includes("saga") ? ["historic"] : [];
  // a card with an Adventure is an adventure spell too (Edgewall Innkeeper reads only those)
  if ((card.raw && card.raw.layout) === "adventure") historic.push("adventure");
  historic.push(...machineColors(card));
  add("cast", 1, front.includes("creature") ? ["creature", ...MACHINE_TYPE_WORDS.filter((t) => t !== "creature" && front.includes(t)), ...subtypes, ...historic] : ["noncreature", ...MACHINE_TYPE_WORDS.filter((t) => front.includes(t)), ...subtypes, ...historic]);
  // a card with cycling makes a cycle event (Lightning Rift reads it)
  if (/\bcycling\b/.test(text) || ((card.raw && card.raw.keywords) || card.keywords || []).some((k) => /cycling/i.test(k))) add("cycle", 1);
  // a lifelink creature gains life only when it deals damage (0.11 per turn in pods); a card that gives others lifelink stays 1
  if (/\blifelink\b/.test(text)) add("lifegain", ownTypes.includes("lifelink") && !/(?:creatures|other \w+s?) you control (?:have|gain) [^.]*lifelink/.test(text) ? MACHINE_FIRE_RATE.lifelink : 1);
  // a creature that comes back by itself (persist, undying, unearth, "return ~ from your graveyard") is fodder an outlet can
  // use again and again: each return is another death (Reassembling Skeleton; Fumulus picked 1 of 41 owned)
  if (front.includes("creature") && /\b(?:persist|undying|unearth|encore|escape)\b|return ~ from your graveyard to (?:the battlefield|your hand)|return this card from your graveyard to (?:the battlefield|your hand)/.test(text)) add("dies", 2, ownTypes);
  for (const ab of getCardAbilities(card)) {
    const repeat = ab.kind === "activated" || ab.kind === "triggered" ? machineRepeat(ab) : 1;
    const labels = (ab.effects || []).map((e) => e.label);
    const line = ab.line;
    const tok = /\bcreate[sd]? (?:an? |two |three |four |x |that many |\d+ )?([^.]*?) tokens?/.exec(line);
    if (tok || labels.includes("create-token")) {
      const words = tok ? machineWords(tok[1]) : [];
      const isCreatureToken = /creature/.test(tok ? tok[1] : "");
      add("token", repeat, ["token", ...words]);
      add("enter", repeat, ["token", ...words, ...(isCreatureToken ? ["creature"] : ["artifact"])]);
      if (isCreatureToken) { add("attack", repeat * 0.5 * MACHINE_ATTACK_RATE[/flying/.test(tok[1]) ? "flying" : /menace|trample/.test(tok[1]) ? "evasive" : "plain"], ["token", "creature", ...words]); add("dies", repeat * 0.5, ["token", "creature", ...words]); }
    }
    if (/\+1\/\+1 counters?\b/.test(line) && /\b(?:put|puts|enters? with|distribute|proliferate)\b/.test(line)) add("counter", repeat);
    if (/\bproliferate\b/.test(line)) add("counter", repeat);
    // choosing modes is a dilemma (Seven of Nine, Elim Garak): a modal spell once, a modal trigger every time it fires
    // (Retreat to Hagra on each land drop); "choose two colors" names no modes (Tablet of the Guilds)
    if (/\bchoose (?:one|two|three|one or more|any number|up to \w+)(?: or (?:more|both))? ?—/.test(line) || (ab.kind === "keyword" && /^(?:spree|escalate|entwine)\b/.test(line))) add("modal", repeat);
    if (/\bproliferate\b|\blore counters?\b|another counter of (?:that|each) kind/.test(line)) add("lore", repeat);
    const rebuy = MACHINE_REBUY_RE.exec(line);
    if (rebuy) add("cast", repeat, ["noncreature", "enchantment", "historic", ...(rebuy[1] === "historic permanent" ? ["artifact", "legendary", "saga"] : ["saga"])]);
    if (labels.includes("gain-life")) add("lifegain", repeat);
    if (labels.includes("draw") || labels.includes("loot") || /exile the top (?:card|\w+ cards) of your library/.test(line) && /you may (?:play|cast)/.test(getCardText(card))) add("draw", repeat);
    if (labels.includes("sacrifice") || (ab.cost || []).includes("sacrifice-other")) { add("sacrifice", repeat); add("dies", repeat); }
    // an edict makes another player sacrifice (Plaguecrafter, Devour Flesh): it sets off "whenever a player sacrifices"
    if (/\b(?:each opponent|target opponent|target player|each player|each other player|that player) sacrifices? (?:a|an|two|three|x|half)\b/.test(line)) add("edict", repeat);
    if (labels.includes("land-to-battlefield")) add("landfall", repeat);
    if (labels.includes("discard-self")) add("discard", repeat);
    if (labels.includes("mill-self") || labels.includes("surveil")) add("graveyard", repeat);
  }
  return out;
}

// What a card reads: [{ event, filter: [words], weight, needsCounter }]
function machineConsumes(card) {
  const out = [];
  // how often a growing body of this card attacks and hits a player (0 for a noncreature)
  const isCreature = /creature/.test(getCardType(card).split("//")[0].split("—")[0]);
  const evasion = machineEvasion(getCardText(card), (card.raw && card.raw.keywords) || card.keywords);
  const grows = isCreature ? MACHINE_ATTACK_RATE[evasion] * MACHINE_CONNECT_RATE[evasion] : 0;
  if (getCardSubtypes(card).map((s) => s.replace(/s$/, "")).includes("saga")) out.push({ event: "lore", filter: [], weight: MACHINE_SAGA_LORE_WEIGHT });
  for (const ab of getCardAbilities(card)) {
    const before = out.length;
    const line = ab.line.replace(/^[a-z' ]+ — /, "");
    // a list of types is one subject ("an insect, leech, slug, or worm you control attacks": Fumulus read nothing)
    const clause = line.split(/,(?! and| or)(?! (?:an? )?[a-z-]+(?:,| or| and))/)[0];
    if (ab.kind === "triggered") {
      // a card's own enter or upkeep trigger reads nothing else in the deck
      if (/^when ~ enters\b/.test(clause) && !/\bor (?:another|a|an)\b/.test(clause)) continue;
      // raid: a phase trigger that pays off only if you attacked reads the attack (Michelangelo)
      // a phase trigger that counts this turn's deaths reads the deck's deaths (Mahadi: a Treasure for each creature that died)
      if (/^at the beginning of/.test(clause)) {
        if (/if you attacked/.test(line)) out.push({ event: "attack", filter: [], weight: 1 });
        else if (/\b(?:for each|number of) (?:creatures?|nontoken creatures?) (?:that )?died this turn|if a creature died this turn/.test(line)) out.push({ event: "dies", filter: [], weight: 1 });
        continue;
      }
      if (/opponent/.test(clause.split(/ you control| you cast/)[0]) && !/you control/.test(clause)) continue;
      // the subject is only this card ("whenever ~ attacks", "whenever ~ enters or attacks"): it reads its own action
      const subject = (/^whenever (.*?) (?:you control )?(?:enters?|attacks?|deals?|dies|becomes)\b/.exec(clause) || [])[1] || "";
      if (/^~$|^~ or (?:~|it)$/.test(subject.trim()) || /^(?:~|equipped creature|enchanted creature)$/.test(subject.trim())) continue;
      const needsCounter = /with (?:a|one or more) (?:\+1\/\+1 )?counters? on (?:it|them)/.test(clause);
      let m;
      if (/^whenever you face a dilemma/.test(clause)) out.push({ event: "modal", filter: [], weight: 1 });
      else if ((m = /^whenever (.*?) (?:you control )?enters?\b/.exec(clause)) && !/\bland\b/.test(m[1])) out.push({ event: /\btokens?\b/.test(m[1]) ? "token" : "enter", filter: machineWords(m[1].replace(/~ or /, "")), weight: 1, needsCounter });
      else if (/landfall|whenever (?:a|one or more) lands? (?:you control )?enters?/.test(line)) out.push({ event: "landfall", filter: [], weight: 1 });
      else if (/whenever you create (?:one or more |a )?tokens?/.test(clause)) out.push({ event: "token", filter: [], weight: 1 });
      else if ((m = /^whenever (.*?) (?:you control )?(?:attacks?|deals? combat damage)/.exec(clause))) out.push({ event: "attack", filter: machineWords(m[1].replace(/~ or /, "").replace(/with .* on (?:it|them)/, "")), weight: /^whenever ~ (?:attacks|deals)/.test(clause) ? 0.5 : 1, needsCounter });
      else if (/^whenever you attack/.test(clause)) out.push({ event: "attack", filter: [], weight: 1 });
      // "a creature dealt damage by ~ this turn dies" (Sengir Vampire) reads what this card kills, not the deck's deaths
      else if ((m = /^whenever (.*?) (?:you control )?dies\b/.exec(clause))) { if (!/dealt damage by ~/.test(m[1])) out.push({ event: "dies", filter: machineWords(m[1]), weight: 1 }); }
      // what gets sacrificed matters too: fodder that returns by itself is sacrificed again and again
      else if (/^whenever you sacrifice/.test(clause)) { out.push({ event: "sacrifice", filter: [], weight: 1 }); out.push({ event: "dies", filter: [], weight: 0.5 }); }
      // any player's sacrifice: your outlets and the edicts you cast on opponents both set it off (Fumulus)
      else if (/^whenever (?:a player|an opponent|one or more players) sacrifices?/.test(clause)) { out.push({ event: "sacrifice", filter: [], weight: 1 }); out.push({ event: "edict", filter: [], weight: 1 }); out.push({ event: "dies", filter: [], weight: 0.5 }); }
      else if (/^whenever you gain life/.test(clause)) out.push({ event: "lifegain", filter: [], weight: 1 });
      else if (/^whenever you draw/.test(clause)) out.push({ event: "draw", filter: [], weight: 1 });
      else if (/^whenever you discard/.test(clause)) out.push({ event: "discard", filter: [], weight: 1 });
      else if (/counters? (?:is|are) put on/.test(clause)) out.push({ event: "counter", filter: [], weight: 1 });
      // a cast trigger narrowed after the word "spell" fires on few of the deck's spells: one that targets this card
      // (heroic), one cast on an opponent's turn, one of mana value 4+ (Triton Fortune Hunter, Voracious Tome-Skimmer,
      // Tanufel Rimespeaker drew under once a game in pods)
      else if (/^whenever (?:a player|you) cycles?\b/.test(clause)) out.push({ event: "cycle", filter: [], weight: 1 });
      else if ((m = /^whenever you cast (?:an|a|your)? ?(.*?)spell/.exec(clause))) out.push({ event: "cast", filter: [...machineWords(m[1]), ...(/spells? that (?:has|have) (?:an? )?(\w+)/.exec(clause) || []).slice(1)].filter((w, i, all) => !/spells? that (?:has|have) (?:an? )?\w+/.test(clause) || i === all.length - 1), weight: /spells? (?:that targets|during an opponent|with (?:mana value|power|toughness) \d|with flash|from (?:exile|your graveyard|anywhere other))/.test(clause) ? 0.25 : 1 });
      else if (/cards? (?:leaves?|are put into) your graveyard|from your graveyard/.test(clause)) out.push({ event: "graveyard", filter: [], weight: 0.5 });
      // a trigger narrowed by a condition the deck rarely meets: the second draw in a turn (Gurgling Anointer), a creature
      // that came from a graveyard (Breathless Knight)
      // a second payoff for a narrower spell in the same trigger ("if it's a Saga spell, ~ deals 2 damage": Dathon)
      if ((m = /^whenever you cast\b.*\bif it's an? (\w+) spell/.exec(line))) out.push({ event: "cast", filter: [m[1]], weight: 1 });
      // ... or a spell that cost a lot (Sahagin: "if at least four mana was spent to cast it", 2026-12-18)
      if (out.length && /\b(?:second|third) card each turn|entered from (?:a|your) graveyard|cast it from (?:a|your) graveyard|if at least (?:three|four|five|six|seven|\d) mana was spent/.test(line)) out[out.length - 1].weight = Math.min(out[out.length - 1].weight, 0.25);
      // A creature that grows from the trigger turns the engine's output into damage: the counter stays and hits on every
      // later attack, so the link is worth more the more often the body attacks and connects (pods 2026-12-02: hand-built
      // and M10 Evelyn won 12/48 on flying growers fed by lifegain; M9, 7/48, ran the same engine into ground growers and
      // small bodies). Opponents answer a big creature ~3x as often, so several growers beat one: the bonus is per card.
      if (grows && out.length && !out[out.length - 1].grows && /\bput (?:a|an|one|two|three|x|that many|\w+) \+1\/\+1 counters? on ~/.test(line)) {
        out[out.length - 1].weight *= 1 + MACHINE_GROW_WEIGHT * grows;
        out[out.length - 1].grows = true;
      }
    } else {
      // payoffs that read board state other cards make
      if (/with (?:a |one or more )?(?:\+1\/\+1 )?counters? on (?:it|them)/.test(line) && /you control/.test(line)) out.push({ event: "counter", filter: [], weight: 1 });
      if (/\b(?:creature )?tokens you control (?:get|have)/.test(line)) out.push({ event: "token", filter: [], weight: 1 });
      // a static anthem for your creatures pays per body, and tokens are the bodies a deck makes in numbers (King Darien:
      // the machine read him as consuming nothing, so cheap token makers lost to cards that read his counters)
      else if (ab.kind !== "spell" && /\b(?:other )?creatures you control get \+\d+\/\+\d+/.test(line) && !/until end of turn/.test(line)) out.push({ event: "token", filter: [], weight: 1 });
      // an ability paid by tapping other permanents of a type needs that type in the deck (Crackling Perimeter: Gates)
      let tm;
      if (ab.kind === "activated" && (tm = /^tap (?:an|two|three|x) untapped (\w+?)s? you control\b/.exec(line)) && !["creature", "artifact"].includes(tm[1])) out.push({ event: "enter", filter: [tm[1]], weight: 1 });
      if (/^sacrifice (?:a|another) (creature|artifact|token)/.test(line) && ab.kind === "activated") out.push({ event: "dies", filter: [], weight: 0.5, outlet: true });
    }
    // the ability's words ride along, so a reader can ask what the trigger gives (loop-deck.js loopOutputWorth)
    for (let i = before; i < out.length; i++) if (!out[i].line) out[i].line = line;
  }
  return out;
}

const machineCache = new WeakMap();
function getMachineProfile(card) {
  if (!card) return { produces: new Map(), consumes: [] };
  const hit = machineCache.get(card);
  if (hit) return hit;
  const profile = { produces: machineProduces(card), consumes: machineConsumes(card) };
  machineCache.set(card, profile);
  return profile;
}

// Does producer card p feed consumer entry c? 0 if not, else the producer's strength for that event.
function machineFeeds(p, c) {
  const pro = getMachineProfile(p).produces.get(c.event);
  if (!pro) return 0;
  const filter = c.filter.filter((w) => !["creature", "card", "permanent", "spell"].includes(w) || c.filter.length === 1);
  let strength = pro.strength;
  if (c.filter.some((w) => MACHINE_COLOR_WORDS.has(w))) {
    // a color narrows the kind beside it ("a white creature"), so both must hold for one thing the card makes
    const colors = c.filter.filter((w) => MACHINE_COLOR_WORDS.has(w));
    const kinds = c.filter.filter((w) => !MACHINE_COLOR_WORDS.has(w) && !["nontoken", "card", "permanent", "spell"].includes(w));
    const fits = (types) => colors.some((w) => types.has(w)) && (!kinds.length || kinds.some((w) => types.has(w))) && (!c.filter.includes("nontoken") || types.has("nontoken"));
    strength = Math.max(0, ...pro.variants.map((v) => (fits(v.types.size ? v.types : pro.types) ? v.strength : 0)));
    if (!strength) return 0;
  } else if (filter.length) {
    const wants = filter.filter((w) => w !== "nontoken");
    if (wants.length && !wants.some((w) => pro.types.has(w))) return 0;
    // "nontoken" is checked per production: a Saga that makes a Food token is not a nontoken artifact entering (Weapons
    // Manufacturing read Leaves from the Vine as one). A production with no kinds named takes the card's own.
    if (filter.includes("nontoken")) {
      const fits = (types) => types.has("nontoken") && (!wants.length || wants.some((w) => types.has(w)));
      strength = Math.max(0, ...pro.variants.map((v) => fits(v.types.size ? v.types : pro.types) ? v.strength : 0));
      if (!strength) return 0;
    }
  }
  if (c.needsCounter && !getMachineProfile(p).produces.has("counter")) return strength * 0.5;
  return strength;
}

// The machine value of a whole deck (commanders count double as consumers and producers): per consumer, the feeders it
// has, full value up to MACHINE_FEEDER_FULL and a little after.
function machineDeckScore(cards, commanders = []) {
  const all = [...commanders, ...cards];
  let score = 0;
  for (const c of all) {
    for (const need of getMachineProfile(c).consumes) {
      let feeders = 0;
      for (const p of all) if (p !== c) feeders += machineFeeds(p, need);
      const capped = Math.min(feeders, MACHINE_FEEDER_FULL) + Math.max(0, feeders - MACHINE_FEEDER_FULL) * MACHINE_FEEDER_EXTRA;
      score += capped * need.weight * (commanders.includes(c) ? 2 : 1);
    }
  }
  return score;
}

// Dead text (Seth 2026-12-04, Dathon: Crackling Perimeter with no Gates, Lightning Rift with no cycling, Weapons
// Manufacturing with no artifacts): a card whose own triggers or costs the deck never sets off. Only needs whose filter
// words the reader understands are judged: every kind some card in the given pool makes, plus nonbasic land types (lands
// feed nothing in the reader and the builder never picks lands for a payoff). Colors are read since 2026-12-17 (machineColors).
// A need with any other word ("enchanted", "power 2") is a reading gap, not dead text:
// Gadwick, Hateful Eidolon and Mentor of the Meek read 0 feeders. The light Saga lore read is left out.
const MACHINE_DEAD_FED = 2;
function machineKnownWords(cards) {
  const known = new Set(["gate", "desert", "cave", "town", "sphere"]);
  for (const c of cards) if (c) for (const pro of getMachineProfile(c).produces.values()) pro.types.forEach((t) => known.add(t));
  return known;
}
// How many times the members set off card's judged needs (Infinity: nothing to judge, the card is never dead).
function machineOwnFed(card, members, known) {
  const needs = getMachineProfile(card).consumes.filter((n) => n.weight >= 0.5 && n.filter.every((w) => known.has(w)));
  if (!needs.length) return Infinity;
  let fed = 0;
  for (const need of needs) for (const m of members) if (m && m !== card) fed += machineFeeds(m, need);
  return fed;
}

