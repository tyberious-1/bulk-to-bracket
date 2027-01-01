function bracketInfoFor(names, commander) {
  const card = (name) => ({ name, type: "Sorcery", source: "edhrec", role: "synergy", cmc: 3 });
  const filler = Array.from({ length: 20 }, (_, i) => card(`Filler ${i}`));
  return estimateDeckBracket([...names.map(card), ...filler], [], ["B"], commander || "Test Commander");
}

runSuite("bracket", {
  "generateWarnings returns fallbackGenericRatio of 0 with no fallback-generic cards": function () {
    const deck = [
      { name: "Sol Ring", type: "Artifact", source: "edhrec", role: "ramp" },
      { name: "Forest", type: "Basic Land - Forest", source: "basic-land", role: "land" }
    ];
    const bracketInfo = {
      bracket: 2,
      gameChangers: [],
      roleCounts: {
        ramp: { total: 10 }, draw: { total: 10 }, removal: { total: 10 }, wipe: { total: 3 }
      }
    };
    const result = generateWarnings(deck, [], bracketInfo);
    assertEqual(result.fallbackGenericRatio, 0);
  },

  "generateWarnings flags a nonzero fallbackGenericRatio when any fallback-generic card is present": function () {
    // Mirrors the real Rosheen Meanderer case that motivated this signal: just
    // two fallback-generic picks out of ~60 nonland slots (~3%) -- far below
    // any flat ratio threshold worth picking, so the signal has to fire on
    // any presence at all, not a proportion.
    const deck = [
      { name: "Human Torch, Johnny Storm", type: "Creature", source: "fallback-generic", role: "synergy" },
      { name: "Iron Spider, Stark Upgrade", type: "Creature", source: "fallback-generic", role: "synergy" },
      ...Array.from({ length: 58 }, (_, i) => ({ name: `Edhrec Pick ${i}`, type: "Creature", source: "edhrec", role: "synergy" })),
      { name: "Forest", type: "Basic Land - Forest", source: "basic-land", role: "land" }
    ];
    const bracketInfo = {
      bracket: 2,
      gameChangers: [],
      roleCounts: {
        ramp: { total: 10 }, draw: { total: 10 }, removal: { total: 10 }, wipe: { total: 3 }
      }
    };
    const result = generateWarnings(deck, [], bracketInfo);
    assertTrue(result.fallbackGenericRatio > 0, "expected a nonzero ratio when a fallback-generic card is present");
    assertTrue(result.fallbackGenericRatio < 0.1, "expected the ratio to still be small, matching the real motivating case");
  },

  "generateWarnings still returns a warnings array under the new return shape": function () {
    const deck = [];
    const bracketInfo = {
      bracket: 2,
      gameChangers: [],
      roleCounts: {
        ramp: { total: 0 }, draw: { total: 0 }, removal: { total: 0 }, wipe: { total: 0 }
      }
    };
    const result = generateWarnings(deck, [], bracketInfo);
    assertTrue(Array.isArray(result.warnings), "expected warnings to be an array");
    assertTrue(result.warnings.includes("Ramp count is on the low side."), "expected the pre-existing ramp warning to still fire");
  },

  // Commander update of 2026-12-14: renamed brackets, new Game Changer caps and the fast-mana rule.
  "bracket labels use the 2026-12-14 names": function () {
    assertEqual(getBracketLabel(2), "Bracket 2 — Battlecruiser");
    assertEqual(getBracketLabel(3), "Bracket 3 — Clash");
    assertEqual(getBracketLabel(4), "Bracket 4 — High-Power");
    assertEqual(getBracketLabel(5), "Bracket 5 — Unlimited");
  },

  "game changer caps and fast mana set the bracket (2026-12-14 rules)": function () {
    const card = (name) => ({ name, type: "Sorcery", source: "edhrec", role: "synergy", cmc: 3 });
    const filler = Array.from({ length: 20 }, (_, i) => card(`Filler ${i}`));
    const bracketOf = (names) => estimateDeckBracket([...names.map(card), ...filler], [], ["B"], "Test Commander").bracket;
    assertEqual(bracketOf(["Consecrated Sphinx"]), 2, "Consecrated Sphinx left the list");
    assertEqual(bracketOf(["Demonic Tutor", "Rhystic Study"]), 3, "two plain game changers are Clash");
    assertEqual(bracketOf(["Mox Opal"]), 4, "a fast-mana game changer is not allowed at Clash");
    assertEqual(bracketOf(["Demonic Tutor", "Rhystic Study", "Necropotence", "Entomb"]), 4, "four game changers");
    assertEqual(bracketOf(["Demonic Tutor", "Rhystic Study", "Necropotence", "Entomb", "Griselbrand", "Mana Drain", "Tainted Pact"]), 5, "seven game changers");
    assertEqual(bracketOf(["Mox Opal", "Mox Amber", "Ancient Tomb", "Gemstone Caverns"]), 5, "four fast-mana game changers");
    assertEqual(bracketOf(["Armageddon"]), 5, "mass land denial is only allowed at Unlimited");
  },

  // The report names what raised the bracket (Seth, 2027-01-01, after Chrome Mox made a Svella deck Bracket 4).
  "raisedBy names the one card that set the bracket and the bracket without it": function () {
    const info = bracketInfoFor(["Chrome Mox"]);
    assertEqual(info.bracket, 4);
    assertEqual(info.raisedBy.length, 1);
    assertEqual(info.raisedBy[0].cards.join("|"), "Chrome Mox");
    assertTrue(/fast-mana/i.test(info.raisedBy[0].why), info.raisedBy[0].why);
    assertEqual(info.bracketWithout, 2);
  },

  "raisedBy is empty when nothing raised the bracket": function () {
    const info = bracketInfoFor([]);
    assertEqual(info.bracket, 2);
    assertEqual(info.raisedBy.length, 0);
    assertEqual(info.bracketWithout, null);
  },

  "raisedBy lists only what set the final bracket, and bracketWithout keeps the rest": function () {
    const info = bracketInfoFor(["Armageddon", "Rhystic Study"]);
    assertEqual(info.bracket, 5);
    assertEqual(info.raisedBy.map((r) => r.cards.join("|")).join(";"), "Armageddon");
    assertEqual(info.bracketWithout, 3, "Rhystic Study alone is still Bracket 3");
  },

  "raisedBy gives both reasons when two rules reach the same bracket": function () {
    const info = bracketInfoFor(["Chrome Mox", "Demonic Tutor", "Rhystic Study", "Necropotence"]);
    assertEqual(info.bracket, 4);
    assertEqual(info.raisedBy.length, 2, "four Game Changers, and one of them is fast mana");
    assertEqual(info.raisedBy[0].cards.length, 4);
    assertEqual(info.raisedBy[1].cards.join("|"), "Chrome Mox");
  },

  "raisedBy names extra turns, combo pieces and tutors": function () {
    assertEqual(bracketInfoFor(["Time Warp", "Time Stretch"]).raisedBy[0].cards.join("|"), "Time Warp|Time Stretch");
    assertEqual(bracketInfoFor(["Protean Hulk", "Food Chain"]).raisedBy[0].cards.join("|"), "Protean Hulk|Food Chain");
    const tutors = bracketInfoFor(["Diabolic Intent", "Eladamri's Call", "Green Sun's Zenith"]);
    assertEqual(tutors.bracket, 3);
    assertEqual(tutors.raisedBy[0].cards.length, 3);
  },

  "a Game Changer commander is named, with no bracket offered without it": function () {
    const info = bracketInfoFor([], "Tergrid, God of Fright");
    assertEqual(info.bracket, 3);
    assertEqual(info.raisedBy[0].cards.join("|"), "Tergrid, God of Fright");
    assertEqual(info.bracketWithout, null, "the commander cannot be cut");
  },

  "describeBracketReason says what raised it in plain words": function () {
    const text = describeBracketReason(bracketInfoFor(["Chrome Mox"]));
    assertTrue(text.startsWith("Raised to Bracket 4 by Chrome Mox"), text);
    assertTrue(text.endsWith("Without it, this deck would be Bracket 2."), text);
    assertTrue(describeBracketReason(bracketInfoFor(["Time Warp", "Time Stretch"])).endsWith("Without these cards, this deck would be Bracket 2."));
    assertEqual(describeBracketReason(bracketInfoFor([])), "Nothing found that raises it.");
  }
});
