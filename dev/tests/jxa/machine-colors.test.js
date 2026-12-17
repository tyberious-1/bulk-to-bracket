// machine.js reads the color a need names. Cards are built the way the live app stores them: manaCost on the card, color
// identity in colors, and a slimmed raw with no colors field (slimScryfallRaw).
function mcCard(name, type, manaCost, text = "", colors = []) {
  return sanitizeCard({ name, type: type.toLowerCase(), rawType: type, text: text.toLowerCase(), rawText: text, cmc: 3, manaCost, colors, raw: { oracle_text: text } });
}
const mcGadwick = () => getMachineProfile(mcCard("Gadwick", "Legendary Creature — Human Wizard", "{X}{U}{U}{U}", "Whenever you cast a blue spell, tap target nonland permanent an opponent controls.")).consumes[0];
const mcDenizen = () => getMachineProfile(mcCard("Denizen", "Creature — Human", "{2}{W}", "Whenever another white creature you control enters, you gain 1 life.")).consumes[0];
runSuite("machine-colors", {
  "a blue spell feeds 'whenever you cast a blue spell'": () => {
    assertEqual(machineFeeds(mcCard("Sleep", "Sorcery", "{2}{U}{U}", "", ["U"]), mcGadwick()), 1);
    assertEqual(machineFeeds(mcCard("Hybrid", "Instant", "{W/U}", "", ["W", "U"]), mcGadwick()), 1);
  },
  "a colorless card with a blue identity does not": () => {
    assertEqual(machineFeeds(mcCard("Blue Rock", "Artifact", "{2}", "{T}: Add {U}.", ["U"]), mcGadwick()), 0);
    assertEqual(machineFeeds(mcCard("Bear", "Creature — Bear", "{1}{G}"), mcGadwick()), 0);
  },
  "color and kind must hold together": () => {
    assertEqual(machineFeeds(mcCard("Knight", "Creature — Knight", "{W}"), mcDenizen()), 1);
    assertEqual(machineFeeds(mcCard("Aura", "Enchantment", "{W}"), mcDenizen()), 0);
    assertTrue(machineFeeds(mcCard("Raise", "Sorcery", "{3}{B}", "Create two 1/1 white Soldier creature tokens."), mcDenizen()) > 0);
    assertEqual(machineFeeds(mcCard("Goblins", "Sorcery", "{W}", "Create two 1/1 red Goblin creature tokens."), mcDenizen()), 0);
  },
  "multicolored and colorless are read": () => {
    const multi = getMachineProfile(mcCard("Crew", "Creature — Giant", "{2}{R}", "Whenever you cast a multicolored spell, untap this creature.")).consumes[0];
    assertEqual(machineFeeds(mcCard("Charm", "Instant", "{U}{R}"), multi), 1);
    assertEqual(machineFeeds(mcCard("Shock", "Instant", "{R}"), multi), 0);
    const none = getMachineProfile(mcCard("Nursery", "Enchantment", "{2}{R}", "Whenever you cast a colorless spell, this enchantment deals 1 damage to any target.")).consumes[0];
    assertEqual(machineFeeds(mcCard("Myr", "Artifact Creature — Myr", "{2}"), none), 1);
    assertEqual(machineFeeds(mcCard("Shock", "Instant", "{R}"), none), 0);
  },
  "dead text judges a color need now": () => {
    const gad = mcCard("Gadwick", "Legendary Creature — Human Wizard", "{X}{U}{U}{U}", "Whenever you cast a blue spell, tap target nonland permanent an opponent controls.");
    const blue = [1, 2, 3].map((i) => mcCard("B" + i, "Instant", "{U}"));
    const red = [1, 2, 3].map((i) => mcCard("R" + i, "Instant", "{R}"));
    const known = machineKnownWords([...blue, ...red]);
    assertEqual(machineOwnFed(gad, blue, known), 3);
    assertEqual(machineOwnFed(gad, red, known), 0);
  }
});
