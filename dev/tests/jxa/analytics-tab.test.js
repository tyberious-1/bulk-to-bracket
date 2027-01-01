function anCollection(names) {
  return { entries: names.map((n) => ({ rawName: n, normalizedName: normalizeCardName(n), quantity: 1 })), uniqueRawNames: names };
}
function anCache(name, card) {
  cardCache.set(normalizeCardName(name), card);
}

runSuite("analytics-tab", {
  "load state: cards never looked up are waiting, cards Scryfall does not know are unknown": () => {
    cardCache.clear();
    anCache("Bear", { name: "Bear", type: "creature — bear", text: "", colors: ["G"] });
    anCache("Typo Card", null);
    assertEqual(getCollectionLoadState(anCollection(["Bear", "Typo Card", "New One", "New Two"])), { total: 4, loaded: 1, waiting: 2, unknown: ["Typo Card"] });
  },

  "notice: a partly loaded collection says so and offers the rest": () => {
    const html = renderLoadNotice({ total: 8912, loaded: 12, waiting: 8900, unknown: [] });
    assertTrue(html.includes("12 of 8912"), html);
    assertTrue(html.includes("fetchCardDataBtn"), html);
  },

  "notice: a fully loaded collection shows nothing": () => {
    assertEqual(renderLoadNotice({ total: 5, loaded: 5, waiting: 0, unknown: [] }), "");
  },

  "notice: unknown names are listed, escaped, without a fetch button": () => {
    const html = renderLoadNotice({ total: 2, loaded: 1, waiting: 0, unknown: ["A <b> Card"] });
    assertTrue(html.includes("A &lt;b&gt; Card"), html);
    assertTrue(!html.includes("fetchCardDataBtn"), html);
  }
});
