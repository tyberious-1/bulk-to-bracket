const CASES = {"Great Forest Druid": {"name":"Great Forest Druid","type":"Creature — Treefolk Druid","text":"{T}: Add one mana of any color.","cmc":2,"colors":["G"]},
  "Firdoch Core": {"name":"Firdoch Core","type":"Kindred Artifact — Shapeshifter","text":"Changeling (This card is every creature type.)\n{T}: Add one mana of any color.\n{4}: This artifact becomes a 4/4 artifact creature until end of turn.","cmc":3,"colors":[]},
  "Long-Bodied Grey Dog": {"name":"Long-Bodied Grey Dog","type":"Creature — Dog","text":"Flash\nReach\nWhen this creature enters, create a tapped Treasure token. (It's an artifact with \"{T}, Sacrifice this token: Add one mana of any color.\")","cmc":3,"colors":[]},
  "Restorative Technique": {"name":"Restorative Technique","type":"Sorcery","text":"Target player gains 2 life, then searches their library for a basic land card, puts it onto the battlefield tapped, then shuffles. Put a +1/+1 counter on up to one target creature.","cmc":3,"colors":["G"]},
  "Flamebraider": {"name":"Flamebraider","type":"Creature — Elemental Bard","text":"{T}: Add two mana in any combination of colors. Spend this mana only to cast Elemental spells or activate abilities of Elemental sources.","cmc":2,"colors":["R"]},
  "Kree Sentinel": {"name":"Kree Sentinel","type":"Artifact Creature — Kree Robot Villain","text":"Reach\nBasic landcycling {2} ({2}, Discard this card: Search your library for a basic land card, reveal it, put it into your hand, then shuffle.)","cmc":5,"colors":["R"]},
  "Protective Response": {"name":"Protective Response","type":"Instant","text":"Convoke (Your creatures can help cast this spell. Each creature you tap while casting this spell pays for {1} or one mana of that creature's color.)\nDestroy target attacking or blocking creature.","cmc":3,"colors":["W"]},
  "Fblthp, Knows the Way": {"name":"Fblthp, Knows the Way","type":"Legendary Creature — Homunculus Scout","text":"Domain — Fblthp's power is equal to the number of basic land types among lands you control.\nWhen Fblthp enters, search your library for up to X basic land cards with different names, reveal them, put them into your hand, then shuffle.","cmc":2,"colors":["G"]},
  "Dire Fleet Hoarder": {"name":"Dire Fleet Hoarder","type":"Creature — Human Pirate","text":"When this creature dies, create a Treasure token. (It's an artifact with \"{T}, Sacrifice this token: Add one mana of any color.\")","cmc":2,"colors":["B"]},
  "Hydro-Channeler": {"name":"Hydro-Channeler","type":"Creature — Merfolk Wizard","text":"{T}: Add {U}. Spend this mana only to cast an instant or sorcery spell.\n{1}, {T}: Add one mana of any color. Spend this mana only to cast an instant or sorcery spell.","cmc":2,"colors":["U"]},
  "Unexpected Assistance": {"name":"Unexpected Assistance","type":"Instant","text":"Convoke (Your creatures can help cast this spell. Each creature you tap while casting this spell pays for {1} or one mana of that creature's color.)\nDraw three cards, then discard a card.","cmc":5,"colors":["U"]}};
runSuite("scoring", {
  "cardMatchesRole removal: graveyard targets and your own creature are not removal; up-to destroy, tuck, narrow counters and two-target bounce are (2026-12-21)": function () {
    const rem = (c) => cardMatchesRole(c, "removal", false);
    assertTrue(rem({ name: "Aether Tradewinds", type: "Instant", text: "Return target permanent you control and target permanent you don't control to their owners' hands.", cmc: 3 }), "Aether Tradewinds bounces the opponent's permanent");
    assertTrue(rem({"name":"She-Hulk, Jade Defender","type":"Legendary Creature — Gamma Hero","text":"Reach, trample\nPower-up — {4}{G}{G}: Destroy up to one target artifact or enchantment. Put a +1/+1 counter on She-Hulk. (Activate each power-up ability only once. Reduce the cost by her mana cost if she entered this turn.)","cmc":4,"colors":["G"]}), "She-Hulk, Jade Defender is removal");
    assertTrue(rem({"name":"Run Aground","type":"Instant","text":"Put target artifact or creature on top of its owner's library.","cmc":4,"colors":["U"]}), "Run Aground is removal");
    assertTrue(rem({"name":"Temporal Cleansing","type":"Sorcery","text":"Convoke (Your creatures can help cast this spell. Each creature you tap while casting this spell pays for {1} or one mana of that creature's color.)\nThe owner of target nonland permanent puts it into their library second from the top or on the bottom.","cmc":4,"colors":["U"]}), "Temporal Cleansing is removal");
    assertTrue(rem({"name":"Trickster's Stratagem","type":"Sorcery","text":"The owner of target creature an opponent controls puts it into their library second from the top or on the bottom. Then up to one target creature you control connives. (Draw a card, then discard a card. If you discarded a nonland card, put a +1/+1 counter on that creature.)","cmc":4,"colors":["U"]}), "Trickster's Stratagem is removal");
    assertTrue(rem({"name":"Annul","type":"Instant","text":"Counter target artifact or enchantment spell.","cmc":1,"colors":["U"]}), "Annul is removal");
    assertTrue(rem({"name":"Reject","type":"Instant","text":"Counter target creature or planeswalker spell unless its controller pays {3}. If that spell is countered this way, exile it instead of putting it into its owner's graveyard.","cmc":2,"colors":["U"]}), "Reject is removal");
    assertTrue(rem({"name":"Wanderwine Farewell","type":"Kindred Sorcery — Merfolk","text":"Convoke (Your creatures can help cast this spell. Each creature you tap while casting this spell pays for {1} or one mana of that creature's color.)\nReturn one or two target nonland permanents to their owners' hands. Then if you control a Merfolk, create a 1/1 white and blue Merfolk creature token for each permanent returned to its owner's hand this way.","cmc":7,"colors":["U"]}), "Wanderwine Farewell is removal");
    assertTrue(!rem({"name":"Golgari Findbroker","type":"Creature — Elf Shaman","text":"When this creature enters, return target permanent card from your graveyard to your hand.","cmc":4,"colors":["B","G"]}), "Golgari Findbroker is not removal");
    assertTrue(!rem({"name":"Restore with Empathy","type":"Instant","text":"Return target permanent card from your graveyard to your hand. You gain 4 life.","cmc":3,"colors":["G"]}), "Restore with Empathy is not removal");
    assertTrue(!rem({"name":"Practiced Scrollsmith","type":"Creature — Dwarf Cleric","text":"First strike\nWhen this creature enters, exile target noncreature, nonland card from your graveyard. Until the end of your next turn, you may cast that card.","cmc":3,"colors":["R","W"]}), "Practiced Scrollsmith is not removal");
    assertTrue(!rem({"name":"Rile","type":"Sorcery","text":"Rile deals 1 damage to target creature you control. That creature gains trample until end of turn.\nDraw a card.","cmc":1,"colors":["R"]}), "Rile is not removal");
    assertTrue(!rem({"name":"Personify","type":"Instant","text":"Exile target creature you control, then return that card to the battlefield under its owner's control. Create a 1/1 colorless Shapeshifter creature token with changeling. (It's every creature type.)","cmc":2,"colors":["W"]}), "Personify is not removal");
    assertTrue(!rem({"name":"Hologram Stalker","type":"Creature — Hirogen Warrior","text":"When this creature enters, return target permanent card from your graveyard to your hand.\nWhenever a card leaves your graveyard, create a 3/3 colorless Illusion artifact creature token. This ability triggers only once each turn.","cmc":6,"colors":["G"]}), "Hologram Stalker is not removal");
  },
  "cardMatchesRole draw: a trigger on drawing is draw only when its effect draws again (Human Torch is a payoff)": function () {
    const draw = (c) => cardMatchesRole(c, "draw", false);
    assertTrue(!draw({ name: "Human Torch, Johnny Storm", type: "Legendary Creature — Human Hero", text: "Flying\nWhenever you draw a card, if you control another Hero, Human Torch deals 1 damage to target opponent.\nPower-up — {6}{R}: Put three +1/+1 counters on Human Torch. (Activate each power-up ability only once. Reduce the cost by his mana cost if he entered this turn.)", cmc: 3 }), "Human Torch");
    assertTrue(draw({ name: "Sample Doubler", type: "Enchantment", text: "Whenever you draw your first card each turn, draw a card.", cmc: 4 }), "a trigger that draws again");
  },
  "cardMatchesRole draw: impulse draw and digging into the hand count, recursion does not (2026-12-21)": function () {
    const draw = (c) => cardMatchesRole(c, "draw", false);
    assertTrue(draw({"name":"Wrenn's Resolve","type":"Sorcery","text":"Exile the top two cards of your library. Until the end of your next turn, you may play those cards.","cmc":2,"colors":["R"]}), "Wrenn's Resolve is draw");
    assertTrue(draw({"name":"Stock Up","type":"Sorcery","text":"Look at the top five cards of your library. Put two of them into your hand and the rest on the bottom of your library in any order.","cmc":3,"colors":["U"]}), "Stock Up is draw");
    assertTrue(draw({"name":"Silicate Surveyor","type":"Creature — Tholian Scout","text":"Reach\nWhen this creature enters, exile the top card of your library. Until the end of your next turn, you may play that card.","cmc":5,"colors":["R"]}), "Silicate Surveyor is draw");
    assertTrue(draw({"name":"Burning Curiosity","type":"Sorcery","text":"As an additional cost to cast this spell, you may blight 1. (You may put a -1/-1 counter on a creature you control.)\nExile the top two cards of your library. If this spell's additional cost was paid, exile the top three cards instead. Until the end of your next turn, you may play those cards.","cmc":3,"colors":["R"]}), "Burning Curiosity is draw");
    assertTrue(!draw({"name":"Raise Dead","type":"Sorcery","text":"Return target creature card from your graveyard to your hand.","cmc":1,"colors":["B"]}), "Raise Dead is not draw");
    assertTrue(!draw({"name":"Way of the Paradox","type":"Legendary Enchantment","text":"When Way of the Paradox enters, empower Jace 5. (Put five loyalty counters on a Jace token you control. If you don't control one, first create a blue Jace planeswalker token with \"[−1]: Surveil 1\" and \"[−3]: Draw a card.\")\nWhenever you activate a loyalty ability, you gain 1 life. You may play an additional land this turn.","cmc":3,"colors":["G"]}), "Way of the Paradox is not draw");
    assertTrue(!draw({"name":"Tablet of Discovery","type":"Artifact","text":"When this artifact enters, mill a card. You may play that card this turn. (To mill a card, put the top card of your library into your graveyard.)\n{T}: Add {R}.\n{T}: Add {R}{R}. Spend this mana only to cast instant and sorcery spells.","cmc":3,"colors":["R"]}), "Tablet of Discovery is not draw");
  },
  "cardMatchesRole ramp: mana in words counts, a self-discount and a land to hand do not (2026-12-21, new bulk vs Scryfall tags)": function () {
    const ramp = (c) => cardMatchesRole(c, "ramp", false);
    for (const n of ["Great Forest Druid", "Firdoch Core", "Long-Bodied Grey Dog", "Restorative Technique"]) assertTrue(ramp(CASES[n]), n + " is ramp");
    for (const n of ["Kree Sentinel", "Protective Response", "Fblthp, Knows the Way", "Dire Fleet Hoarder", "Hydro-Channeler", "Unexpected Assistance", "Flamebraider"]) assertTrue(!ramp(CASES[n]), n + " is not ramp");
    assertTrue(!ramp({ name: "Foraging Wickermaw", type: "Creature", text: "When this creature enters, surveil 1. (Look at the top card of your library. You may put it into your graveyard.)\n{1}: Add one mana of any color. This creature becomes that color until end of turn.", cmc: 2 }), "a paid filter is not ramp");
    assertTrue(!ramp({ name: "Omni-Cheese Pizza", type: "Artifact — Food", text: "When this artifact enters, draw a card.\n{1}, {T}, Sacrifice this artifact: Add one mana of any color.", cmc: 2 }), "a paid one-shot filter is not ramp");
    assertTrue(!ramp({ name: "Wizard's Rockets", type: "Artifact", text: "This artifact enters tapped.\n{X}, {T}, Sacrifice this artifact: Add X mana in any combination of colors.", cmc: 1 }), "X for X is not ramp");
    assertTrue(ramp({ name: "Mana Geode", type: "Artifact", text: "When this artifact enters, scry 1.\n{T}: Add one mana of any color.", cmc: 3 }), "Mana Geode is ramp");
  },
  "cardMatchesRole: removal that only hits a creature blocking it is a combat trick, not removal": function () {
    const panther = { name: "Urborg Panther", type: "Creature — Nightstalker Cat", text: "{B}, Sacrifice this creature: Destroy target creature blocking it.\nSacrifice a creature named Feral Shadow, a creature named Breathstealer, and this creature: Search your library for a card named Spirit of the Night, put that card onto the battlefield, then shuffle.", cmc: 3 };
    assertTrue(!cardMatchesRole(panther, "removal", false), "Urborg Panther");
    const blocked = { name: "Sample", type: "Creature", text: "Whenever this creature becomes blocked by a creature, destroy that creature at end of combat.", cmc: 3 };
    assertTrue(!cardMatchesRole(blocked, "removal", false), "destroys only its blocker");
    const verdict = { name: "Divine Verdict", type: "Instant", text: "Destroy target attacking or blocking creature.", cmc: 4 };
    assertTrue(cardMatchesRole(verdict, "removal", false), "Divine Verdict stays removal");
  },
  "detectRole: exiling only your own creatures is not a wipe": function () {
    const own = { type: "Enchantment", text: "When this enchantment enters, exile all creatures you control. Then create that many 5/5 red dragon creature tokens with flying." };
    assertTrue(detectRole(own, false) !== "wipe", "Day of the Dragons");
    const wrath = { type: "Sorcery", text: "Exile all creatures." };
    assertEqual(detectRole(wrath, false), "wipe");
  },
  "detectRole: a pacifism-style aura counts as removal": function () {
    const card = { type: "Enchantment — Aura", text: "Enchant creature. Enchanted creature can't attack or block." };
    assertEqual(detectRole(card, false), "removal");
  },
  "detectRole: a freeze aura counts as removal": function () {
    const card = { type: "Enchantment — Aura", text: "Enchant creature. When this Aura enters, tap enchanted creature. Enchanted creature doesn't untap during its controller's untap step." };
    assertEqual(detectRole(card, false), "removal");
  },
  "detectRole: theft counts as removal, a threaten effect does not": function () {
    const steal = { type: "Enchantment — Aura", text: "Enchant creature. You control enchanted creature." };
    const mind = { type: "Sorcery", text: "Gain control of target creature." };
    const threaten = { type: "Sorcery", text: "Gain control of target creature until end of turn. Untap that creature. It gains haste until end of turn." };
    assertEqual(detectRole(mind, false), "removal");
    assertEqual(detectRole(threaten, false), "synergy");
    assertEqual(detectRole(steal, false), "removal");
  },
  "detectRole: bounce and tucking count as removal": function () {
    assertEqual(detectRole({ type: "Instant", text: "Return target nonland permanent to its owner's hand." }, false), "removal");
    assertEqual(detectRole({ type: "Instant", text: "Put target creature on the bottom of its owner's library." }, false), "removal");
  },
  "isFlexibleTribalPayoff: detects Herald's Horn's chosen-type templating": function () {
    const card = {
      type: "Artifact",
      text: "As this artifact enters, choose a creature type. Creature spells you cast of the chosen type cost {1} less to cast. At the beginning of your upkeep, look at the top card of your library. If it's a creature card of the chosen type, you may reveal it and put it into your hand."
    };
    assertTrue(isFlexibleTribalPayoff(card), "expected Herald's Horn to be detected as a flexible tribal payoff");
  },
  "isFlexibleTribalPayoff: a plain mana rock is not a flexible tribal payoff": function () {
    const card = { type: "Artifact", text: "{T}: Add {C}{C}." };
    assertTrue(!isFlexibleTribalPayoff(card), "a Mind Stone-shaped rock should not match");
  },
  "detectRole: Herald's Horn falls through to synergy outside a tribal deck": function () {
    const card = {
      type: "Artifact",
      text: "As this artifact enters, choose a creature type. Creature spells you cast of the chosen type cost {1} less to cast. At the beginning of your upkeep, look at the top card of your library. If it's a creature card of the chosen type, you may reveal it and put it into your hand."
    };
    assertEqual(detectRole(card, false), "synergy");
  },
  "detectRole: Herald's Horn counts as ramp inside an actual tribal deck": function () {
    const card = {
      type: "Artifact",
      text: "As this artifact enters, choose a creature type. Creature spells you cast of the chosen type cost {1} less to cast. At the beginning of your upkeep, look at the top card of your library. If it's a creature card of the chosen type, you may reveal it and put it into your hand."
    };
    assertEqual(detectRole(card, true), "ramp");
  },
  "detectRole: isTribalDeck defaults to false when omitted": function () {
    const card = {
      type: "Artifact",
      text: "As this artifact enters, choose a creature type. Creature spells you cast of the chosen type cost {1} less to cast."
    };
    assertEqual(detectRole(card), "synergy");
  },
  "detectRole: a plain mana rock is ramp regardless of isTribalDeck": function () {
    const card = { type: "Artifact", text: "{T}: Add {C}{C}." };
    assertEqual(detectRole(card, false), "ramp");
    assertEqual(detectRole(card, true), "ramp");
  },
  "detectRole: a Treasure that only appears after combat damage is not ramp (Goldvein Pick, Prying Blade)": function () {
    const pick = { type: "Artifact \u2014 Equipment", text: "Equipped creature gets +1/+1. Whenever equipped creature deals combat damage to a player, create a Treasure token. Equip {1}" };
    const blade = { type: "Artifact \u2014 Equipment", text: "Equipped creature gets +1/+0. Whenever equipped creature deals combat damage to a player, create a Treasure token. Equip {2}" };
    assertTrue(detectRole(pick, false) !== "ramp", "Goldvein Pick");
    assertTrue(detectRole(blade, false) !== "ramp", "Prying Blade");
  },
  "detectRole: a red card's attack-trigger Treasure is ramp, the same text on a colorless card is not": function () {
    const text = "Whenever this creature attacks, create a Treasure token.";
    assertEqual(detectRole({ type: "Creature \u2014 Goblin", text: text, colors: ["R"] }, false), "ramp");
    assertTrue(detectRole({ type: "Creature \u2014 Construct", text: text, colors: [] }, false) !== "ramp", "colorless");
  },
  "detectRole: a red card's Treasure that waits for its own death is still not ramp": function () {
    const card = { type: "Creature \u2014 Goblin", text: "When this creature dies, create a Treasure token.", colors: ["R"] };
    assertTrue(detectRole(card, false) !== "ramp", "dies trigger");
  },
  "detectRole: a draw spell with a Treasure rider is draw, not ramp (Deadly Dispute)": function () {
    const card = { type: "Instant", text: "As an additional cost to cast this spell, sacrifice an artifact or creature. Draw two cards and create a Treasure token." };
    assertEqual(detectRole(card, false), "draw");
  },
  "detectRole: a Treasure made when the card enters is still ramp": function () {
    const card = { type: "Artifact \u2014 Equipment", text: "When this Equipment enters, create a Treasure token. Equipped creature gets +1/+0. Equip {2}" };
    assertEqual(detectRole(card, false), "ramp");
  },
  "detectRole: putting a land from your hand onto the battlefield is ramp": function () {
    const card = { type: "Instant", text: "Target creature gets +2/+2 until end of turn. You may put a land card from your hand onto the battlefield." };
    assertEqual(detectRole(card, false), "ramp");
  },
  "getRoleContributions: Kindred Discovery's draw trigger is suppressed outside a tribal deck": function () {
    const card = {
      type: "Enchantment",
      text: "As this enchantment enters, choose a creature type. Whenever a creature you control of the chosen type enters or attacks, draw a card."
    };
    assertEqual(getRoleContributions(card, false), []);
    assertEqual(getRoleContributions(card, true), ["draw"]);
  },
  "isActiveBuildTribal: no theme focused falls back to the commander's overall tribal tendency": function () {
    const tribalProfile = { wantsTribal: true };
    const nonTribalProfile = { wantsTribal: false };
    const noFocus = { themeFocus: "", focusedTribalTypes: [] };
    assertTrue(isActiveBuildTribal(tribalProfile, noFocus) === true);
    assertTrue(isActiveBuildTribal(nonTribalProfile, noFocus) === false);
  },
  "isActiveBuildTribal: a non-tribal focus (Control) overrides an otherwise-tribal commander": function () {
    // Charix, the Raging Isle supports Crab tribal (wantsTribal true), but a
    // user actively focused on Control right now is not building tribal --
    // the active focus decides, not the commander's general potential.
    const strategyProfile = { wantsTribal: true };
    const controlFocus = { themeFocus: "control", focusedTribalTypes: [] };
    assertTrue(isActiveBuildTribal(strategyProfile, controlFocus) === false);
  },
  "isActiveBuildTribal: a tribal focus is tribal even if the general profile isn't": function () {
    const strategyProfile = { wantsTribal: false };
    const tribalFocus = { themeFocus: "crab tribal", focusedTribalTypes: ["crab"] };
    assertTrue(isActiveBuildTribal(strategyProfile, tribalFocus) === true);
  },
  "scoreFallbackCard: minimalBuild suppresses the keyword-tag theme bonus": function () {
    // This is the mechanism behind the Rosheen Meanderer case that prompted
    // minimal build mode: a card earns this bonus for merely mentioning a
    // theme word (here "+1/+1 counter") in its own text, with no check that
    // it actually pays off a counters strategy -- e.g. Human Torch, Johnny
    // Storm riding this into a slot it has no real synergy with.
    const card = { type: "Creature", text: "When this creature enters, put a +1/+1 counter on it.", cmc: 3 };
    const commanderThemes = ["counters"];
    const strategyProfile = { wantsCreatures: false, wantsTokens: false, wantsSacrifice: false, wantsGoWide: false, wantsTribal: false, tribalTypes: [] };
    const commanderColors = ["G"];

    const normalModePrefs = getModePreferences("", strategyProfile);
    const minimalModePrefs = getModePreferences("minimal", strategyProfile);

    const normalScore = scoreFallbackCard(card, commanderThemes, strategyProfile, commanderColors, normalModePrefs);
    const minimalScore = scoreFallbackCard(card, commanderThemes, strategyProfile, commanderColors, minimalModePrefs);

    assertClose(normalScore - minimalScore, 4, 0.001, "expected exactly the +4 keyword-tag bonus to be missing under minimalBuild");
  },

  "scoreFallbackCard: curveFirst adds a cheap-removal bonus for 2-CMC-or-less removal": function () {
    const cheapRemoval = { type: "Instant", text: "Destroy target creature.", cmc: 1 };
    const strategyProfile = { wantsCreatures: false, wantsTokens: false, wantsSacrifice: false, wantsGoWide: false, wantsTribal: false, tribalTypes: [] };
    const commanderColors = ["W"];
    const commanderThemes = [];

    const normalModePrefs = getModePreferences("", strategyProfile);
    const curveFirstModePrefs = getModePreferences("curveFirst", strategyProfile);

    const normalScore = scoreFallbackCard(cheapRemoval, commanderThemes, strategyProfile, commanderColors, normalModePrefs);
    const curveFirstScore = scoreFallbackCard(cheapRemoval, commanderThemes, strategyProfile, commanderColors, curveFirstModePrefs);

    assertClose(curveFirstScore - normalScore, 4, 0.001, "expected exactly the +4 cheap-removal bonus under curveFirst");
  },

  "scoreFallbackCard: curveFirst does not bonus removal costing more than 2": function () {
    const expensiveRemoval = { type: "Sorcery", text: "Destroy target creature.", cmc: 5 };
    const strategyProfile = { wantsCreatures: false, wantsTokens: false, wantsSacrifice: false, wantsGoWide: false, wantsTribal: false, tribalTypes: [] };
    const commanderColors = ["W"];
    const commanderThemes = [];

    const normalModePrefs = getModePreferences("", strategyProfile);
    const curveFirstModePrefs = getModePreferences("curveFirst", strategyProfile);

    const normalScore = scoreFallbackCard(expensiveRemoval, commanderThemes, strategyProfile, commanderColors, normalModePrefs);
    const curveFirstScore = scoreFallbackCard(expensiveRemoval, commanderThemes, strategyProfile, commanderColors, curveFirstModePrefs);

    assertClose(curveFirstScore - normalScore, 0, 0.001, "expensive removal should score the same under curveFirst");
  },

  "getThemeFocusAdjustment: a chosen plan's signature card gets a lift scaled by inclusion": function () {
    const card = { name: "Plan Card", type: "creature", text: "", oracle_text: "", cmc: 2, colors: [] };
    const base = { themeFocus: "auras", themeFocusAliases: [], focusedThemeSignals: ["auras"] };
    const without = getThemeFocusAdjustment(card, [], base);
    const low = getThemeFocusAdjustment(card, [], { ...base, planSignature: new Map([["plan card", 0.2]]) });
    const high = getThemeFocusAdjustment(card, [], { ...base, planSignature: new Map([["plan card", 0.8]]) });
    assertTrue(low > without);
    assertTrue(high > low);
  }
  ,
  "detectCardTags: a low-stat ask is glass cannon, not toughness or power matters (Seth, 2026-12-18)": function () {
    const has = (tag, c) => detectCardTags(c).indexOf(tag) !== -1;
    const tet = { name: "Tetsuko", type: "", text: "creatures you control with power or toughness 1 or less can't be blocked.", raw: {} };
    assertTrue(has("glass cannon", tet), "Tetsuko asks for glass cannons");
    assertTrue(!has("toughness matters", tet) && !has("power matters", tet), "Tetsuko is not walls or big power");
    assertTrue(!has("power matters", { type: "", text: "creatures your opponents control without flying or reach can't block creatures with power 2 or less.", raw: {} }), "Sidar Kondo wants small power");
    assertTrue(has("glass cannon", { type: "creature — elemental", text: "", raw: { power: "4", toughness: "1" } }), "a 4/1 is a glass cannon");
    assertTrue(has("glass cannon", { type: "creature — illusion", text: "flying", raw: { power: "2", toughness: "1" } }), "a 2/1 is a glass cannon");
    assertTrue(!has("glass cannon", { type: "creature — merfolk", text: "", raw: { power: "1", toughness: "1" } }), "a 1/1 is not");
    assertTrue(has("toughness matters", { type: "creature — wall", text: "defender", raw: { power: "0", toughness: "4" } }), "walls stay toughness matters");
    assertTrue(has("power matters", { type: "creature", text: "creatures you control with power 4 or greater have trample.", raw: {} }), "power 4 or greater stays power matters");
  }
  ,
  "detectCardTags: attachment hosers are not voltron, attachment payoffs and movers are": function () {
    const card = (name, type, text) => ({ name: name, type: type, text: text, cmc: 3 });
    const tags = (c) => detectCardTags(c);
    assertTrue(tags(card("Street Sweeper", "artifact creature — construct", "whenever this creature attacks, destroy all auras attached to target land.")).indexOf("voltron") === -1, "Street Sweeper destroys Auras");
    assertTrue(tags(card("Disarm", "instant", "unattach all equipment from target creature.")).indexOf("voltron") === -1, "Disarm removes Equipment");
    assertTrue(tags(card("Stolen Uniform", "instant", "choose target creature you control and target equipment. gain control of that equipment until end of turn. attach it to the chosen creature.")).indexOf("voltron") !== -1, "Stolen Uniform moves Equipment");
    assertTrue(tags(card("Enchantment Alteration", "instant", "attach target aura attached to a creature or land to another permanent of that type.")).indexOf("voltron") !== -1, "Enchantment Alteration moves an Aura");
    assertTrue(tags(card("Brood Keeper", "creature — dragon", "flying\nwhenever an aura becomes attached to this creature, create a 2/2 red dragon creature token with flying.")).indexOf("voltron") !== -1, "Brood Keeper");
    assertTrue(tags(card("Plain Equipment", "artifact — equipment", "equipped creature gets +1/+1.\nequip {1}")).indexOf("voltron") !== -1, "an Equipment still counts");
  }
  ,
  "detectRole: exiling a card from a graveyard is not removal, exiling a permanent still is": function () {
    const role = (name, type, text) => detectRole({ name: name, type: type, text: text, cmc: 3 });
    assertTrue(role("Fiend-shaped", "creature — spirit", "flying\n{2}{b}: exile target creature card from a graveyard. put a +1/+1 counter on this creature.") !== "removal", "Inherited Fiend");
    assertTrue(role("Lantern-shaped", "artifact", "when this artifact enters, exile target card from a graveyard.") !== "removal", "Lantern of the Lost");
    assertEqual(role("Swords-shaped", "instant", "exile target creature. its controller gains life equal to its power."), "removal");
    assertEqual(role("Comma-shaped", "sorcery", "exile target creature, then return target creature card from your graveyard to the battlefield."), "removal");
    assertEqual(role("Both-shaped", "creature — spirit", "when this creature enters, exile target creature an opponent controls.\n{2}: exile target card from a graveyard."), "removal");
  },
  "cardMatchesRole: draw in reminder text counts only when the card really draws": function () {
    const draw = (text) => cardMatchesRole({ name: "Sample", type: "Creature", text: text, cmc: 3 }, "draw", false);
    assertTrue(!draw("When this creature enters, create a Blood token. (It's an artifact with \"{1}, {T}, discard a card, sacrifice this artifact: Draw a card.\")"), "Blood token");
    assertTrue(!draw("Dredge 2 (If you would draw a card, you may mill two cards instead. If you do, return this card from your graveyard to your hand.)"), "dredge");
    assertTrue(!draw("When this creature enters, learn. (You may reveal a Lesson card you own from outside the game and put it into your hand, or discard a card to draw a card.)"), "learn");
    assertTrue(!draw("Gift a card (You may promise an opponent a gift as you cast this spell. If you do, they draw a card before its other effects.)"), "gift");
    assertTrue(draw("When this creature enters, investigate. (Create a Clue token. It's an artifact with \"{2}, sacrifice this artifact: Draw a card.\")"), "Clue stays");
    assertTrue(draw("When this creature enters, create a Blood token. (It's an artifact with \"{1}, {T}, discard a card, sacrifice this artifact: Draw a card.\")\nWhenever this creature attacks, draw a card."), "real draw beside a Blood token");
  },
  "cardMatchesRole: draw and removal wordings the literal lists could not hold (Scryfall-tag check, 2026-11-03)": function () {
    const has = (role, text) => cardMatchesRole({ name: "Sample", type: "Instant", text: text, cmc: 3 }, role, false);
    assertTrue(has("draw", "Target player draws two cards."), "target player draws two");
    assertTrue(has("draw", "Draw X cards, where X is the number of card types among cards in your graveyard."), "draw X cards");
    assertTrue(has("draw", "Draw cards equal to the greatest mana value among permanents you control."), "draw cards equal to");
    assertTrue(!has("draw", "Discard up to two cards, then draw that many cards."), "a rummage is not net draw");
    assertTrue(!has("draw", "Exile target nonland permanent. Its controller draws a card."), "the opponent drawing is not draw");
    assertTrue(!has("draw", "Each player discards their hand, then draws seven cards."), "a symmetrical wheel is not draw");
    assertTrue(has("removal", "Plasma Bolt deals 2 damage to any target."), "burn of 2 to any target");
    assertTrue(has("removal", "Explosive Apparatus deals X damage to any target."), "X damage to any target");
    assertTrue(!has("removal", "When this creature enters, it deals 1 damage to any target."), "a 1-damage ping is not removal");
    assertTrue(has("removal", "When this enchantment enters, exile up to one other target nonland permanent until this enchantment leaves the battlefield."), "exile up to one target");
    assertTrue(!has("removal", "Exile up to one target creature. Return it to the battlefield under its owner's control at the beginning of the next end step."), "a flicker is not removal");
    assertTrue(has("removal", "Put target creature into its owner's library second from the top."), "tuck into the library");
    assertTrue(has("removal", "Target creature's owner puts it on their choice of the top or bottom of their library."), "owner puts it on the library");
    assertTrue(has("removal", "Return up to two target creatures to their owners' hands."), "bounce up to two");
    assertTrue(!has("removal", "Return target creature you control to its owner's hand."), "bouncing your own creature is not removal");
    assertTrue(has("removal", "Enchant permanent. Enchanted permanent doesn't untap during its controller's untap step."), "aura that keeps a permanent tapped");
  }
});
