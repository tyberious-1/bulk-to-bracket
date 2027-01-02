// The "Colorless creatures" theme (2027-01-01): Vannifar, Evolved Enigma puts a +1/+1 counter on each colorless creature, and
// the builder scored an artifact creature, a devoid creature, a morph and a green Bear all the same for it.
const CT_VANNIFAR = "At the beginning of combat on your turn, choose one —\n• Cloak a card from your hand. (Put it onto the battlefield face down as a 2/2 creature with ward {2}. Turn it face up any time for its mana cost if it's a creature card.)\n• Put a +1/+1 counter on each colorless creature you control.";

function ctCard(name, type, manaCost, text, colors) {
  return { name, type: type.toLowerCase(), rawType: type, text: (text || "").toLowerCase(), rawText: text || "", manaCost, cmc: 3, colors: colors || [], raw: {} };
}
const CT_MORPH = "Morph {2}{U} (You may cast this card face down as a 2/2 creature for {3}. Turn it face up any time for its morph cost.)";
const CT_GOOD = {
  "artifact creature": ctCard("Plain Golem", "Artifact Creature — Golem", "{3}", ""),
  "colorless with a colored ability": ctCard("Blue Helper", "Artifact Creature — Construct", "{2}", "{U}: This creature gains flying until end of turn.", ["U"]),
  "devoid creature": ctCard("Void Drone", "Creature — Eldrazi Drone", "{2}{U}", "Devoid (This card has no color.)", ["U"]),
  "morph": ctCard("Hidden Bird", "Creature — Bird", "{3}{U}", CT_MORPH, ["U"]),
  "cloak": ctCard("Hide Away", "Instant", "{2}{U}", "Cloak the top card of your library.", ["U"]),
  "manifest": ctCard("Dread It", "Sorcery", "{1}{G}", "Manifest dread.", ["G"]),
  "thopter maker": ctCard("Gadget Maker", "Creature — Artificer", "{2}{U}", "When this creature enters, create a 1/1 colorless Thopter artifact creature token with flying.", ["U"]),
  "spawn maker": ctCard("Call Them", "Sorcery", "{2}{G}", "Create two 0/1 colorless Eldrazi Spawn creature tokens.", ["G"]),
  "payoff": ctCard("Gray Banner", "Enchantment", "{2}{G}", "Colorless creatures you control get +1/+1.", ["G"])
};
const CT_BAD = {
  "green creature": ctCard("Plain Bear", "Creature — Bear", "{1}{G}", "", ["G"]),
  "blue artifact creature": ctCard("Blue Golem", "Artifact Creature — Golem", "{2}{U}", "", ["U"]),
  "hybrid cost": ctCard("Half Elf", "Creature — Elf", "{1}{G/U}", "", ["G", "U"]),
  "mana rock": ctCard("Plain Rock", "Artifact", "{2}", "{T}: Add {C}."),
  "clue maker": ctCard("Look Closer", "Sorcery", "{1}{U}", "Investigate. (Create a Clue token. It's an artifact with \"{2}, Sacrifice this token: Draw a card.\")", ["U"]),
  "opponent manifests": ctCard("Shift Away", "Instant", "{1}{U}", "Exile target creature. Its controller manifests the top card of their library.", ["U"]),
  "foretell": ctCard("See Ahead", "Instant", "{3}{U}", "Draw two cards.\nForetell {1}{U} (During your turn, you may pay {2} and exile this card from your hand face down. Cast it on a later turn for its foretell cost.)", ["U"]),
  "answer to colorless": ctCard("Refuse", "Instant", "{U}", "Counter target colorless spell.", ["U"]),
  "land": ctCard("Plain Waste", "Land", "", "{T}: Add {C}.")
};

runSuite("colorless-theme", {
  "the card reader tags what puts colorless creatures on the board, and nothing else": function () {
    for (const [label, card] of Object.entries(CT_GOOD)) assertTrue(detectCardTags(card).includes("colorless creatures"), label + " should be tagged");
    for (const [label, card] of Object.entries(CT_BAD)) assertEqual(detectCardTags(card).includes("colorless creatures"), false, label);
  },
  "payoffs: helping a target colorless creature and casting colorless spells count, killing one or a seven-mana rider does not": function () {
    const payoff = (text) => getColorlessCreatureJobs(ctCard("Test", "Enchantment", "{2}{R}", text, ["R"])).includes("payoff");
    assertTrue(payoff("{1}: Target colorless creature gains haste until end of turn."), "Forerunner of Slaughter");
    assertTrue(payoff("Whenever you cast a colorless spell, this enchantment deals 1 damage to any target."), "Molten Nursery");
    assertTrue(payoff("If a triggered ability of a colorless spell you control or another colorless permanent you control triggers, that ability triggers an additional time."), "Echoes of Eternity");
    assertEqual(payoff("Destroy target colorless creature."), false, "an answer");
    assertEqual(payoff("Whenever you cast a colorless spell with mana value 7 or greater, draw a card."), false, "seven-mana rider");
    assertEqual(payoff("{T}: Add {C}. Spend this mana only to cast a colorless spell."), false, "mana");
  },
  "the theme can be picked, and finds its owned cards without asking Scryfall": function () {
    assertTrue(APP_THEMES.includes("colorless creatures"), "in the theme picker");
    assertTrue(DETECTABLE_CARD_TAGS.has("colorless creatures"), "on the Theme tab");
    for (const theme of ["colorless creatures", "Colorless"]) {
      assertTrue(getThemeAliases(theme).includes("colorless creatures"), theme + " reaches the tag");
      for (const [label, card] of Object.entries(CT_GOOD)) assertTrue(cardMatchesThemeText(card, theme), theme + ": " + label);
      for (const [label, card] of Object.entries(CT_BAD)) assertEqual(cardMatchesThemeText(card, theme), false, theme + ": " + label);
    }
  },
  "a commander that names colorless creatures is read, one that only makes or answers them is not": function () {
    const read = (t) => getCommanderCenter([t]).some((c) => c.kind === "colorless");
    assertTrue(read(CT_VANNIFAR), "Vannifar");
    assertTrue(read("Whenever Azlask or another colorless creature you control dies, you get an experience counter."), "Azlask");
    assertTrue(read("Other colorless creatures you control get +3/+2."), "Kozilek, the Broken Reality");
    assertTrue(read("Whenever you put one or more +1/+1 counters on another colorless creature, you may put a +1/+1 counter on Omarthis."), "Omarthis");
    assertEqual(read("Whenever you cast a noncreature spell, create a 1/1 colorless Thopter artifact creature token with flying."), false, "Saheeli");
    assertEqual(read("Create a 3/3 colorless creature token."), false, "a token maker");
    assertEqual(read("Destroy target colorless creature."), false, "an answer");
  },
  "for Vannifar each colorless card scores above a green creature": function () {
    const needs = parseCommanderNeeds([CT_VANNIFAR]);
    assertEqual(getEngineBonus(CT_BAD["green creature"], needs), 0, "green creature");
    for (const [label, card] of Object.entries(CT_GOOD)) assertTrue(getEngineBonus(card, needs) > 0, label + " earns a bonus");
    assertTrue(getEngineBonus(CT_GOOD.payoff, needs) > getEngineBonus(CT_GOOD["artifact creature"], needs), "a payoff beats a plain body");
  },
  "a commander that does not care about colorless scores them as before": function () {
    const needs = parseCommanderNeeds(["Whenever you gain life, draw a card."]);
    assertEqual(getCenterLinks(CT_GOOD["artifact creature"], needs).some((l) => /colorless/.test(l.link)), false);
  },
  "the plan read off Vannifar is the colorless plan": function () {
    assertEqual(readCommanderPlan([CT_VANNIFAR], ["G", "U"]).join("~"), "colorless creatures");
    assertEqual(readCommanderPlan(["Whenever you cast a noncreature spell, create a 1/1 colorless Thopter artifact creature token with flying."], ["U", "R"]).includes("colorless creatures"), false);
    assertTrue(getCommanderThemeGroups([CT_VANNIFAR]).plays.includes("colorless creatures"), "offered when EDHREC gives no themes");
  }
});
