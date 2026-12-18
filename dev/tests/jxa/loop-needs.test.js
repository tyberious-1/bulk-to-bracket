// what the Loop reads a commander as needing beyond its triggers (loopCommanderNeeds, loop-deck.js)
function lnCard(name, type, text, cmc = 3, power, toughness) {
  return sanitizeCard({ name, type: type.toLowerCase(), rawType: type, text: text.toLowerCase(), rawText: text, cmc, raw: { oracle_text: text, power, toughness } });
}
const lnNeeds = (c) => loopCommanderNeeds(c).map((n) => n.event);
const lnShip = () => lnCard("Ship", "Legendary Artifact — Spacecraft", "Whenever Ship enters or attacks, discover 5. (Exile cards from the top of your library until you exile a nonland card with mana value 5 or less. Cast it without paying its mana cost or put it into your hand.)\nStation (Tap another creature you control.)\nSTATION 6+\nFlying", 5);
const lnFrost = () => lnCard("Frost", "Legendary Creature — Cleric", "When Frost enters, for each opponent, tap up to one target creature that player controls. Put a stun counter on each of those creatures.\n{2}{U}: Untap target creature.", 4);
const lnBear = () => lnCard("Bear", "Legendary Creature — Bear", "Whenever another creature enters, you gain 1 life.", 5);
runSuite("loop-needs", {
  "a trigger counts by what it gives: a mill or loyalty output nothing reads is a quarter (2026-12-18)": () => {
    const m = { members: [], needs: [] };
    const own = (c) => getMachineProfile(c).consumes[0];
    assertEqual(loopOutputWorth(own(lnCard("Erasure", "Enchantment", "Whenever you draw a card, you may have target player mill a card.", 2)), m), 0.25);
    assertEqual(loopOutputWorth(own(lnCard("Tez", "Legendary Planeswalker — Tezzeret", "Whenever an artifact you control enters, put a loyalty counter on Tez.", 3)), m), 0.25);
    assertEqual(loopOutputWorth(own(lnCard("Venom", "Creature — Human Assassin", "Whenever another creature you control enters, Venom gains deathtouch until end of turn.", 2, "2", "2")), m), 1);
    assertEqual(loopOutputWorth(own(lnCard("Piracy", "Enchantment", "Whenever a creature you control deals combat damage to an opponent, you may draw a card.", 4)), m), 1);
    const reader = lnCard("Ghoul", "Creature — Zombie", "Whenever one or more cards are put into your graveyard from your library, put a +1/+1 counter on Ghoul.", 2, "1", "1");
    assertEqual(loopOutputWorth(own(lnCard("Erasure", "Enchantment", "Whenever you draw a card, you may have target player mill a card.", 2)), { members: [reader], needs: [] }), 1);
    const sah = own(lnCard("Sahagin", "Creature — Merfolk", "Whenever you cast a noncreature spell, if at least four mana was spent to cast it, put a +1/+1 counter on Sahagin and it can't be blocked this turn.", 2, "1", "3"));
    assertTrue(sah.weight < 0.5, "Sahagin's trigger needs a 4-mana spell");
  },
  "a discover commander wants spells at the top of its window, and strong bodies for its station": () => {
    assertEqual(JSON.stringify(lnNeeds(lnShip())), JSON.stringify(["free-cast", "station"]));
    const free = loopCommanderNeeds(lnShip())[0];
    assertEqual([3, 4, 5, 6].map((mv) => loopNeedFeeds(lnCard("S" + mv, "Sorcery", "", mv), free)).join(""), "0110");
    assertEqual(loopNeedFeeds(lnCard("L", "Land", "", 0), free), 0);
    const st = loopCommanderNeeds(lnShip())[1];
    assertEqual(loopNeedFeeds(lnCard("Big", "Creature — Beast", "", 4, "4"), st), 1);
    assertEqual(loopNeedFeeds(lnCard("Small", "Creature — Elf", "", 1, "1"), st), 0);
  },
  "only free spells off your own library count": () => {
    assertTrue(!loopFreeWindow(lnCard("Thief", "Legendary Creature — Alien", "At the beginning of each end step, target opponent exiles cards from the top of their library until they exile a nonland card. You may cast that card without paying its mana cost.")));
    assertTrue(!loopFreeWindow(lnCard("Octo", "Legendary Creature — Human", "{T}: You may cast an artifact spell from your hand without paying its mana cost.")));
    const odd = loopFreeWindow(lnCard("Odd", "Legendary Creature — Sphinx", "Whenever Odd attacks, reveal the top card of your library. You may cast it without paying its mana cost if its mana value is odd."));
    assertTrue(odd.test({ cmc: 5, type: "sorcery" }) && !odd.test({ cmc: 4, type: "sorcery" }));
  },
  "a commander that taps their creatures wants cards that use a tapped creature": () => {
    assertEqual(JSON.stringify(lnNeeds(lnFrost())), JSON.stringify(["tap-payoff", "tap-attackers"]));
    assertEqual(loopTapPayoff(lnCard("Dreams", "Sorcery", "Draw a card for each tapped creature target opponent controls.")), 1);
    assertEqual(loopTapPayoff(lnCard("Kill", "Sorcery", "Destroy target tapped creature.")), 1);
    assertEqual(loopTapPayoff(lnCard("Freeze", "Instant", "Tap target creature. Put three stun counters on it.")), 0);
    assertTrue(!loopTapsTheirs(lnCard("Sleeper", "Legendary Creature — Frog", "Sleeper doesn't untap during your untap step.")));
  },
  "ramp: twice the cost for free spells, the old count for everyone else": () => {
    assertEqual(loopRampTarget([lnShip()], 5), 10);
    assertEqual(loopRampTarget([lnBear()], 5), 3);
    assertEqual(loopRampTarget([lnFrost()], 4), 2);
  },
  "a grant by power or toughness wants covered bodies worth their power, pumps that keep them covered, and hit payoffs": () => {
    const tet = lnCard("Tet", "Legendary Creature — Human Ninja", "Creatures you control with power or toughness 1 or less can't be blocked.", 2, "1", "1");
    assertEqual(JSON.stringify(lnNeeds(tet)), JSON.stringify(["grant-body", "grant-pump", "grant-hit"]));
    const [body, pump, hit] = loopCommanderNeeds(tet);
    const f = (p, t) => loopNeedFeeds(lnCard("C" + p + t, "Creature — Wizard", "", 2, p, t), body);
    assertEqual([f("4", "1"), f("1", "3"), f("0", "4"), f("3", "3")].map((v) => v.toFixed(2)).join(" "), "2.00 0.50 0.00 0.00");
    assertEqual(loopNeedFeeds(lnCard("Axe", "Artifact — Equipment", "Equipped creature gets +2/+0.\nEquip {2}", 1), pump), 1);
    assertEqual(loopNeedFeeds(lnCard("Sword", "Artifact — Equipment", "Equipped creature gets +2/+2.\nEquip {2}", 2), pump), 0);
    assertEqual(loopNeedFeeds(lnCard("Thief", "Creature — Human Rogue", "Whenever this creature deals combat damage to a player, draw a card.", 3, "1", "3"), hit), 1);
    const big = lnCard("Big", "Legendary Creature — Elemental", "Each creature you control with power 4 or greater can't be blocked by more than one creature.", 4, "4", "4");
    assertEqual(JSON.stringify(lnNeeds(big)), JSON.stringify(["grant-body"]));
  },
  "a short commander need counts as card quality in proportion to fit, and stops once full": () => {
    const tet = lnCard("Tet", "Legendary Creature — Human Ninja", "Creatures you control with power or toughness 1 or less can't be blocked.", 2, "1", "1");
    const model = createLoopModel([tet], []);
    const c = (p, t) => lnCard("C" + p + t, "Creature — Wizard", "", 2, p, t);
    assertEqual([c("4", "1"), c("2", "1"), c("1", "3"), c("3", "3")].map((x) => loopCommanderScore(model, x)).join(" "), "4 2 1 0");
    assertEqual(loopCommanderScore(model, lnCard("Axe", "Artifact — Equipment", "Equipped creature gets +2/+0.\nEquip {2}", 1)), 2);
    for (const n of model.needs) n.fed = n.target;
    assertEqual(loopCommanderScore(model, c("4", "1")), 0);
    assertEqual(loopCommanderScore(createLoopModel([lnBear()], []), c("4", "1")), 0);
  },
  "a commander that asks for creatures with a keyword wants creatures that have it": () => {
    const fynn = lnCard("Fynn", "Legendary Creature — Human Warrior", "Deathtouch\nWhenever a creature you control with deathtouch deals combat damage to a player, that player gets two poison counters.", 2, "1", "3");
    const need = loopCommanderNeeds(fynn).find((n) => n.event === "keyword-body");
    assertEqual(need.label, "creatures with deathtouch");
    const snake = lnCard("Snake", "Creature — Snake", "Deathtouch", 2, "1", "1");
    const kw = sanitizeCard({ name: "Kw", type: "creature — snake", rawType: "Creature — Snake", text: "", rawText: "", cmc: 2, raw: { oracle_text: "", power: "2", toughness: "2", keywords: ["Deathtouch"] } });
    const bear = lnCard("Bear", "Creature — Bear", "Whenever this creature attacks, it gains deathtouch until end of turn.", 2, "2", "2");
    assertEqual([snake, kw, bear].map((c) => loopNeedFeeds(c, need)).join(""), "110");
    const seph = lnCard("Seph", "Legendary Creature — Angel", "Flying, lifelink\nOther creatures you control with flying have indestructible.", 7, "7", "7");
    assertEqual(loopCommanderNeeds(seph).find((n) => n.event === "keyword-body").label, "creatures with flying");
  },
  "removal and draw count double while empty, as before once full; other parts never": () => {
    assertEqual([0, 4, 8, 12].map((fed) => loopUrgency({ role: "removal", fed, target: 8 })).join(" "), "2 1.5 1 1");
    assertEqual(loopUrgency({ role: "draw", fed: 0, target: 10 }), 2);
    assertEqual(loopUrgency({ role: "ramp", fed: 0, target: 4 }), 1);
    assertEqual(loopUrgency({ kind: "creature", fed: 0, target: 7 }), 1);
  },
  "other commanders keep their needs": () => assertEqual(JSON.stringify(lnNeeds(lnBear())), JSON.stringify(["enter"]))
});
