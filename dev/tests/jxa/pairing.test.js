// Commander pairing (comprehensive rules 702.124): each partner ability pairs only with its own kind.
function pairCard(name, text, type) {
  return { name, type: type || "legendary creature — human", text: text || "", colors: [], rarity: "rare" };
}
const PAIR_PLAIN_A = pairCard("Plain A", "Flying\nPartner (You can have two commanders if both have partner.)");
const PAIR_PLAIN_B = pairCard("Plain B", "Partner");
const PAIR_UKKIMA = pairCard("Ukkima, Stalking Shadow", "Partner with Cazur, Ruthless Stalker (When this creature enters, target player may put Cazur into their hand from their library, then shuffle.)\nUkkima can't be blocked.");
const PAIR_CAZUR = pairCard("Cazur, Ruthless Stalker", "Partner with Ukkima, Stalking Shadow (When this creature enters...)");
const PAIR_JENNY = pairCard("Jenny Flint", "Partner with Madame Vastra\nTrample");
const PAIR_FRIEND_A = pairCard("Friend A", "Partner—Friends forever (You can have two commanders if both have this ability.)");
const PAIR_FRIEND_B = pairCard("Friend B", "Partner—Friends forever");
const PAIR_SURVIVOR_A = pairCard("Survivor A", "Partner—Survivors (You can have two commanders if both have this ability.)");
const PAIR_SURVIVOR_B = pairCard("Survivor B", "Partner—Survivors");
const PAIR_CHOOSER = pairCard("Chooser", "Choose a Background (You can have a Background as a second commander.)");
const PAIR_BACKGROUND = pairCard("Some Background", "Commander creatures you own have menace.", "legendary enchantment — background");
const PAIR_DOCTOR = pairCard("Some Doctor", "Haste", "legendary creature — time lord doctor");
const PAIR_COMPANION = pairCard("Companion", "Doctor's companion (You can have two commanders if the other is the Doctor.)");

function bothWays(a, b) {
  assertEqual(isLegalCommanderPair(a, b), isLegalCommanderPair(b, a), `${a.name} + ${b.name} depends on order`);
  return isLegalCommanderPair(a, b);
}

runSuite("pairing", {
  "each partner ability pairs with its own kind": () => {
    for (const [a, b] of [[PAIR_PLAIN_A, PAIR_PLAIN_B], [PAIR_UKKIMA, PAIR_CAZUR], [PAIR_FRIEND_A, PAIR_FRIEND_B],
      [PAIR_SURVIVOR_A, PAIR_SURVIVOR_B], [PAIR_CHOOSER, PAIR_BACKGROUND], [PAIR_DOCTOR, PAIR_COMPANION]]) {
      assertTrue(bothWays(a, b), `${a.name} + ${b.name} refused`);
    }
  },

  "a partner-with card does not pair with a plain partner card": () => {
    assertTrue(!bothWays(PAIR_UKKIMA, PAIR_PLAIN_A), "Ukkima + a plain partner allowed");
  },

  "a partner-with card pairs only with the card it names": () => {
    assertTrue(!bothWays(PAIR_UKKIMA, PAIR_JENNY), "Ukkima + Jenny Flint allowed");
  },

  "a partner-text ability pairs only with the same text": () => {
    assertTrue(!bothWays(PAIR_SURVIVOR_A, PAIR_PLAIN_A), "Survivors + plain partner allowed");
    assertTrue(!bothWays(PAIR_SURVIVOR_A, PAIR_FRIEND_A), "Survivors + Friends forever allowed");
  },

  "a card that only mentions partner in its text has no partner ability": () => {
    const mention = pairCard("Mention", "Whenever you cast a spell, target partner draws a card.");
    assertTrue(!canHaveCommanderPartner(mention), "a mention read as an ability");
    assertTrue(!bothWays(mention, PAIR_PLAIN_A), "a mention pairs");
  },

  "every partner ability still opens the second commander field": () => {
    for (const card of [PAIR_PLAIN_A, PAIR_UKKIMA, PAIR_FRIEND_A, PAIR_SURVIVOR_A, PAIR_CHOOSER, PAIR_BACKGROUND, PAIR_DOCTOR, PAIR_COMPANION]) {
      assertTrue(canHaveCommanderPartner(card) && Boolean(getCommanderPartnerLabel(card)), `${card.name} has no second commander field`);
    }
  }
});
