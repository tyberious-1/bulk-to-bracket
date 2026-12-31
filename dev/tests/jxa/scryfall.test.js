runSuite("scryfall", {
  "convertScryfallCard: keeps the two format legalities, through the saved cache too": function () {
    const card = convertScryfallCard({ name: "Channel", type_line: "Sorcery", rarity: "uncommon", released_at: "2017-11-17", legalities: { commander: "banned", paupercommander: "not_legal", modern: "legal" } });
    assertEqual(card.legality, { commander: "banned", pauperCommander: "not_legal" });
    assertEqual(restoreCardFromPersistentCache(trimCardForPersistentCache(card)).legality, card.legality);
  },

  "convertScryfallCard: a card not released yet has no legality verdict": function () {
    const card = convertScryfallCard({ name: "Next Set Card", type_line: "Sorcery", released_at: "2999-01-01", legalities: { commander: "not_legal", paupercommander: "not_legal" } });
    assertEqual(card.legality, { commander: "", pauperCommander: "" });
  },

  "a pack's front card is not a deck card, so its name is searched again": function () {
    assertTrue(isNonDeckLayout({ layout: "front_card" }));
  },

  "convertScryfallCard: captures rarity, lowercased": function () {
    const card = convertScryfallCard({ name: "Llanowar Elves", type_line: "Creature — Elf Druid", rarity: "Common", cmc: 1, color_identity: ["G"] });
    assertEqual(card.rarity, "common");
  },

  "convertScryfallCard: missing rarity falls back to empty string, not undefined": function () {
    const card = convertScryfallCard({ name: "Test Card", type_line: "Sorcery", cmc: 1, color_identity: [] });
    assertEqual(card.rarity, "");
  }
});
