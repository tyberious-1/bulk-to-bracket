function planEntry(name, decks, potentialDecks, synergy = 0, label = "Top Cards") {
  return { name, decks, potentialDecks, synergy, label };
}

// n distinct filler cards a theme page plays at a given rate.
function planCards(prefix, n, decks, potentialDecks) {
  const out = [];
  for (let i = 0; i < n; i += 1) out.push(planEntry(`${prefix} ${i}`, decks, potentialDecks));
  return out;
}

runSuite("plans", {
  "planWantedCards: drops lands, thin pages and rarely played cards": function () {
    const wanted = planWantedCards([
      planEntry("Common Card", 50, 100),
      planEntry("Rare Card", 5, 100),
      planEntry("Tiny Page", 1, 2),
      planEntry("Forest Thing", 90, 100, 0, "Lands")
    ]);
    assertEqual(Array.from(wanted.keys()).join(","), "Common Card");
  },

  "buildPlanOptions: a theme is identified by cards beyond the commander's staples": function () {
    // Both themes replay the same staples, so only their own cards define them.
    const staples = planCards("Staple", 20, 60, 100);
    const core = staples;
    const stats = {
      auras: [...staples, ...planCards("Aura", 10, 60, 100)],
      mill: [...staples, ...planCards("Mill", 10, 60, 100)]
    };
    const plans = buildPlanOptions(stats, core, () => true);
    // Disjoint distinctive sets never merge, so each theme is its own plan.
    assertEqual(plans.length, 2);
    assertEqual(plans[0].wanted, 10);
  },

  "buildPlanOptions: overlapping themes merge into one plan": function () {
    const staples = planCards("Staple", 10, 60, 100);
    const shared = planCards("Shared", 8, 70, 100);
    const stats = {
      auras: [...staples, ...shared, ...planCards("Aura", 4, 70, 100)],
      voltron: [...staples, ...shared, ...planCards("Volt", 4, 70, 100)]
    };
    const plans = buildPlanOptions(stats, staples, () => true);
    assertEqual(plans.length, 1);
    assertEqual(plans[0].themes.length, 2);
  },

  "buildPlanOptions: coverage counts only owned cards": function () {
    const staples = planCards("Staple", 10, 60, 100);
    const stats = { auras: [...staples, ...planCards("Aura", 20, 70, 100)] };
    const plans = buildPlanOptions(stats, staples, (name) => name.startsWith("Aura 1"));
    // Aura 1 plus Aura 10..19
    assertEqual(plans[0].owned, 11);
    assertEqual(plans[0].fullOwned, 11);
    assertTrue(plans[0].fullWanted >= plans[0].wanted);
    assertEqual(plans[0].wanted, 20);
    assertEqual(plans[0].coreOwned, 0);
  },

  "buildPlanOptions: a theme named for a kind of land is no plan unless the commander names it": function () {
    const staples = planCards("Staple", 10, 60, 100);
    const gates = ["Golgari", "Rakdos", "Selesnya", "Izzet", "Orzhov"].map((g) => planEntry(`${g} Guildgate`, 60, 100, 0, "Lands"));
    const snow = ["Forest", "Island", "Swamp", "Plains", "Mountain"].map((b) => planEntry(`Snow-Covered ${b}`, 60, 100, 0, "Lands"));
    const deserts = ["Fervent", "Glorious", "Indomitable", "Mindful", "Penitent"].map((d) => planEntry(`Desert of the ${d}`, 60, 100, 0, "Lands"));
    const stats = {
      guildgates: [...staples, ...gates, ...planCards("Gate Spell", 10, 60, 100)],
      deserts: [...staples, ...deserts, ...planCards("Desert Spell", 10, 60, 100)],
      snow: [...staples, ...snow, ...planCards("Snow Spell", 10, 60, 100)]
    };
    const themesOf = (plans) => plans.map((p) => p.themes.join("+")).sort().join(",");
    assertEqual(themesOf(buildPlanOptions(stats, staples, () => true)), "snow");
    assertEqual(themesOf(buildPlanOptions(stats, staples, () => true, ["deserts"])), "deserts,snow");
  },

  "buildPlanOptions: a light plan names the better-supported one": function () {
    const staples = planCards("Staple", 10, 60, 100);
    const stats = {
      auras: [...staples, ...planCards("Aura", 30, 70, 100)],
      mill: [...staples, ...planCards("Mill", 30, 70, 100)]
    };
    const plans = buildPlanOptions(stats, staples, (name) => name.startsWith("Aura") || name === "Mill 1");
    const mill = plans.find((p) => p.label === "Mill");
    assertTrue(mill.light);
    assertEqual(mill.betterPlan, "Auras");
    assertEqual(plans.find((p) => p.label === "Auras").light, false);
  },

  "buildPlanOptions: owning the staples does not rescue a plan with few signature cards": function () {
    const staples = planCards("Staple", 40, 60, 100);
    const stats = { mill: [...staples, ...planCards("Mill", 20, 70, 100)] };
    const plans = buildPlanOptions(stats, staples, (name) => name.startsWith("Staple") || name === "Mill 1");
    assertTrue(plans[0].fullOwned >= 30);
    assertTrue(plans[0].light);
  },

  "getActivePlanSignature: reads the signature of the plan being built": function () {
    const staples = planCards("Staple", 10, 60, 100);
    const stats = { auras: [...staples, ...planCards("Aura", 12, 70, 100)] };
    const plans = buildPlanOptions(stats, staples, () => true);
    const sig = getActivePlanSignature(planFocusMode(plans[0]), plans);
    assertTrue(sig.has(normalizeCardName("Aura 3")));
    assertTrue(!sig.has(normalizeCardName("Staple 3")));
    assertEqual(getActivePlanSignature("something else", plans).size, 0);
  },

  "buildPlanOptions: no theme data gives no plans": function () {
    assertEqual(buildPlanOptions({}, [], () => true).length, 0);
    assertEqual(buildPlanOptions(undefined, undefined, () => true).length, 0);
  },

  "buildCustomPlan: counts owned legal tribe members the commander's EDHREC page never mentions": function () {
    const owned = new Map([
      ["coral merfolk", { name: "Coral Merfolk", type_line: "Creature — Merfolk", text: "", colors: ["U"] }],
      ["quiet seer", { name: "Quiet Seer", type_line: "Creature — Merfolk Wizard", text: "", colors: ["U"] }],
      ["red merfolk", { name: "Red Merfolk", type_line: "Creature — Merfolk", text: "", colors: ["R"] }],
      ["bear", { name: "Bear", type_line: "Creature — Bear", text: "", colors: ["G"] }]
    ]);
    const plan = buildCustomPlan("Merfolk", owned, ["U", "G"], "Ivy, Gleeful Spellthief");
    assertEqual(plan.owned, 2);
    assertTrue(plan.custom);
    assertEqual(plan.light, true);
  },

  "buildCustomPlan: empty text gives no plan": function () {
    assertEqual(buildCustomPlan("  ", new Map(), ["U"]), null);
  },

  "planFocusMode: joins themes with the plan separator": function () {
    assertEqual(planFocusMode({ themes: ["auras", "voltron"] }), "auras~voltron");
  },

  "buildComboFocus: joins picks in order, drops blanks and repeats, keeps at most three": function () {
    assertEqual(buildComboFocus(["auras", "", "Auras", "voltron"]), "auras~voltron");
    assertEqual(buildComboFocus(["a", "b", "c", "d"]), "a~b~c");
    assertEqual(buildComboFocus([]), "");
    assertEqual(buildComboFocus(undefined), "");
  },

  "buildComboPlan: counts each owned card once across the combined themes": function () {
    const owned = new Map([
      ["coral merfolk", { name: "Coral Merfolk", type_line: "Creature — Merfolk", text: "", colors: ["U"] }],
      ["quiet seer", { name: "Quiet Seer", type_line: "Creature — Merfolk Wizard", text: "", colors: ["U"] }],
      ["pond wizard", { name: "Pond Wizard", type_line: "Creature — Wizard", text: "", colors: ["U"] }],
      ["bear", { name: "Bear", type_line: "Creature — Bear", text: "", colors: ["G"] }]
    ]);
    const plan = buildComboPlan(["Merfolk", "Wizard"], owned, ["U", "G"], "Ivy, Gleeful Spellthief");
    // Quiet Seer is both a Merfolk and a Wizard: three cards, not four.
    assertEqual(plan.owned, 3);
    assertEqual(plan.label, "Merfolk + Wizard");
    assertEqual(planFocusMode(plan), "Merfolk~Wizard");
    assertTrue(plan.combo);
    assertEqual(plan.light, true);
  },

  "buildComboPlan: no themes gives no plan": function () {
    assertEqual(buildComboPlan([], new Map(), ["U"]), null);
  }
});

runSuite("plans: collection-filled options", {
  "addCollectionPlans: fills open slots from detected themes, skipping covered ones": function () {
    const owned = new Map();
    for (let i = 0; i < 8; i += 1) {
      owned.set(`golem ${i}`, { name: `Golem ${i}`, type_line: "Artifact Creature — Golem", text: "", colors: [] });
      owned.set(`elf ${i}`, { name: `Elf ${i}`, type_line: "Creature — Elf", text: "", colors: ["G"] });
    }
    const existing = [{ themes: ["artifacts"], label: "Artifacts", owned: 30, wanted: 40, examples: [], light: false }];
    const plans = addCollectionPlans(existing, ["artifacts", "elves", "aggro"], owned, ["G"], "Oviya");
    // artifacts is already covered; aggro matches nothing; elves has 8 owned.
    assertEqual(plans.length, 2);
    assertEqual(plans[1].label, "Elves");
    assertTrue(plans[1].fromCollection);
  },

  "addCollectionPlans: leaves a full list alone": function () {
    const full = [1, 2, 3].map((n) => ({ themes: ["t" + n], label: "T" + n, owned: 5, examples: [] }));
    assertEqual(addCollectionPlans(full, ["elves"], new Map(), ["G"]).length, 3);
  }
});

runSuite("plans: distinct options", {
  "buildPlanOptions: drops a plan that mostly repeats a chosen one": function () {
    const staples = planCards("Staple", 10, 60, 100);
    // a, b, c each overlap enough to merge into one {a,b,c} plan; d is separate.
    const shared = planCards("Shared", 8, 70, 100);
    const stats = {
      a: [...staples, ...shared, ...planCards("A", 3, 70, 100)],
      b: [...staples, ...shared, ...planCards("B", 3, 70, 100)],
      c: [...staples, ...shared, ...planCards("C", 3, 70, 100)],
      d: [...staples, ...planCards("D", 10, 70, 100)]
    };
    const plans = buildPlanOptions(stats, staples, () => true);
    for (let i = 0; i < plans.length; i += 1) {
      for (let j = i + 1; j < plans.length; j += 1) {
        const common = plans[i].themes.filter((t) => plans[j].themes.includes(t)).length;
        assertTrue(common <= 1);
      }
    }
  },
  "formatThemeLabel: keeps the sign and slash in counter themes": function () {
    assertEqual(formatThemeLabel(normalizeThemeName("-1/-1 Counters")), "-1/-1 Counters");
    assertEqual(formatThemeLabel(normalizeThemeName("+1/+1 Counters")), "+1/+1 Counters");
    assertEqual(formatThemeLabel("go-wide"), "Go Wide");
  }
});

// The plan read off the commander (readCommanderPlan, applyCommanderPlanRead): Seth's picks are the answer key (2026-12-09).
runSuite("plans: commander plan read", {
  "reads fuel, payout and rider": () => {
    assertEqual(readCommanderPlan(["Whenever you cast an enchantment spell, if you don't control a creature named Keimi, create Keimi, a legendary 3/3 black and green Frog creature token with \"Whenever you cast an enchantment spell, each opponent loses 1 life and you gain 1 life.\""], ["G", "U"]).join("~"), "enchantress~lifegain");
    assertEqual(readCommanderPlan(["{6}{R}{G}, {T}: Look at the top four cards of your library. You may cast a spell from among them without paying its mana cost."], ["R", "G"]).join("~"), "stompy");
    assertEqual(readCommanderPlan(["Hexproof (This creature can't be the target of spells or abilities your opponents control.)\nWhenever Geist of Saint Traft attacks, create a 4/4 white Angel creature token with flying that's tapped and attacking."], ["W", "U"]).join("~"), "voltron");
    assertEqual(readCommanderPlan(["Ukkima can't be blocked.", "Whenever a creature you control deals combat damage to a player, put a +1/+1 counter on that creature."], ["U", "B", "R"]).join("~"), "unblockable~counters");
  },
  "a creature type the commander builds around, and a lone attacker": () => {
    assertEqual(readCommanderPlan(["Vigilance\nYou may look at the top card of your library any time.\nYou may cast Ally spells from the top of your library."], ["W"]).length, 0); // casting a type is not rewarding it
    assertEqual(readCommanderPlan(["Other Dwarves you control get +1/+1."], ["R", "W"]).join("~"), "dwarf tribal");
    assertEqual(readCommanderPlan(["Whenever another nontoken creature you control dies, if it was enchanted or equipped, return it to its owner's hand.\nCreature tokens you control that are enchanted or equipped get +1/+1."], ["R", "W"]).join("~"), "voltron");
    assertEqual(readCommanderPlan(["Equipped creatures you control get +1/+1."], ["R"]).join("~"), "voltron");
    assertEqual(readCommanderPlan(["Rough Divide — Whenever a creature you control attacks alone, it gains double strike until end of turn.\nWhenever Squall deals combat damage to a player, return target permanent card with mana value 3 or less from your graveyard to the battlefield."], ["W", "B"]).join("~"), "voltron");
    assertEqual(readCommanderPlan(["Whenever another creature you control dies, put a +1/+1 counter on Uglúk."], ["B", "R"]).length, 0);
    assertEqual(readCommanderPlan(["{G}, Sacrifice a Food: Put a +1/+1 counter on target creature. Activate only as a sorcery.\n{1}{B}, Sacrifice a Food: You draw a card and you lose 1 life."], ["B", "G"]).join("~"), "food");
  },
  "a free instant or sorcery is not stompy": () => {
    assertEqual(readCommanderPlan(["{4}, {T}: Add {W}{U}{B}{R}{G}. When you next cast a spell this turn, exile cards until you exile an instant or sorcery card with lesser mana value. You may cast that card without paying its mana cost."], ["W", "U", "B", "R", "G"]).length, 0);
  },
  "no read, no change": () => {
    assertEqual(readCommanderPlan(["Flying"], ["W"]).length, 0);
    const plans = [{ themes: ["frogs"], owned: 19, light: false }];
    assertEqual(applyCommanderPlanRead(plans, [], new Map(), ["G"]).length, 1);
  },
  "an offered plan that fits the read moves first; ties go to the closer fit": () => {
    const a = { themes: ["tokens", "aggro", "equipment"], owned: 23, light: false };
    const b = { themes: ["equipment", "voltron", "auras"], owned: 38, light: false };
    assertEqual(applyCommanderPlanRead([a, b], ["voltron"], new Map(), ["W", "U"])[0], b);
  }
});

// Reader rules added 2026-12-24 (Ivy, Jhoira, Sokka).
runSuite("plans: commander plan read, engines", {
  "spells aimed at one creature read as the Auras plan (Ivy)": () => {
    assertEqual(readCommanderPlan(["Flying\nWhenever a player casts a spell that targets only a single creature other than Ivy, Gleeful Spellthief, you may copy that spell. The copy targets Ivy."], ["G", "U"]).join(","), "auras");
  },
  "a historic cast trigger reads as artifacts (Jhoira)": () => {
    assertEqual(readCommanderPlan(["Whenever you cast a historic spell, draw a card."], ["U", "R"]).join(","), "artifacts");
  },
  "a group attack trigger reads as the go-wide plan (Sokka)": () => {
    assertEqual(readCommanderPlan(["Vigilance\nWhenever Sokka and at least one other creature attack, draw a card."], ["W", "U"]).join(","), "tokens");
  },
  "a plan that names the read theme beats one that reaches it through an alias (Voltron is an alias of auras)": () => {
    const viaAlias = { themes: ["tokens", "aggro", "voltron"], owned: 11, light: false };
    const named = { themes: ["auras", "clones", "mutate"], owned: 41, light: false };
    assertEqual(applyCommanderPlanRead([viaAlias, named], ["auras"], new Map(), ["G", "U"])[0], named);
  },
  "a lone attack trigger is not go wide": () => {
    assertEqual(readCommanderPlan(["Whenever Kotori attacks, draw a card."], ["W"]).length, 0);
  }
});

// Commander plan from the text's own engines (2026-12-24): promote an offered plan that names one when EDHREC's first does not.
const MELIRA_TEXT = "If you would get one or more poison counters, instead you get one poison counter and you can't get additional poison counters this turn.\nExile Melira: Choose another target creature or artifact. When it's put into a graveyard this turn, return that card to the battlefield under its owner's control.";
runSuite("plans: text engine read", {
  "the default plan names none of the commander's engines: an offered plan that does leads": () => {
    const counters = { themes: ["plus 1 plus 1 counters"], owned: 10, light: false };
    const reanimator = { themes: ["reanimator"], owned: 380, light: false };
    const infect = { themes: ["infect"], owned: 27, light: false };
    assertEqual(applyTextEngineRead([counters, reanimator, infect], [MELIRA_TEXT], new Map(), ["W"])[0], infect);
  },
  "the default plan already names an engine: unchanged": () => {
    const infect = { themes: ["infect"], owned: 27, light: false };
    const counters = { themes: ["plus 1 plus 1 counters"], owned: 10, light: false };
    assertEqual(applyTextEngineRead([infect, counters], [MELIRA_TEXT], new Map(), ["W"])[0], infect);
  },
  "a default that names the commander's trigger stays even when a rarer engine word shows (Aang: counters, not Lessons)": () => {
    const counters = { themes: ["plus 1 plus 1 counters"], owned: 40, light: false };
    const lessons = { themes: ["lessons"], owned: 20, light: false };
    const aang = "Aang has vigilance as long as there's a Lesson card in your graveyard.\nWhenever another creature you control dies, put a +1/+1 counter on Aang.";
    assertEqual(applyTextEngineRead([counters, lessons], [aang], new Map(), ["W"])[0], counters);
  },
  "a generic word is not an engine (card draw, etb, a creature type)": () => {
    assertEqual(getCommanderEngineThemes(["Whenever Sokka and at least one other creature attack, draw a card."]).length, 0);
    const plans = [{ themes: ["control"], owned: 29, light: false }];
    assertEqual(applyTextEngineRead(plans, ["Vigilance\nWhenever Sokka and at least one other creature attack, draw a card."], new Map(), ["W"])[0], plans[0]);
  }
});

// A theme page as getEDHREC hands it over: entries with deck counts. "Staple" is on the commander's main page at the same
// rate, so only "Theme Card" sets the theme apart.
const THEME_PAGE = [
  { name: "Theme Card", decks: 60, potentialDecks: 100, synergy: 0.4, label: "Creatures" },
  { name: "Staple", decks: 90, potentialDecks: 100, synergy: 0, label: "Creatures" }
];
const OTHER_PAGE = [{ name: "Other Card", decks: 50, potentialDecks: 100, synergy: 0.3, label: "Creatures" }];
const MAIN_PAGE = [{ name: "Staple", decks: 900, potentialDecks: 1000, synergy: 0, label: "Top Cards" }];

runSuite("plans: clicked theme signature", {
  "a clicked theme uses the cards that set its EDHREC page apart, not the staples": function () {
    // Three better-played themes keep "sagas" out of the dominant-theme rule.
    const big = (n) => [{ name: "Big " + n, decks: 900, potentialDecks: 1000, synergy: 0.3, label: "Creatures" }];
    const signatures = getThemeSignatures({ sagas: THEME_PAGE, a: big(1), b: big(2), c: big(3) }, MAIN_PAGE);
    const active = getActivePlanSignature("sagas", [], signatures);
    assertTrue(active.has(normalizeCardName("Theme Card")), "theme card is boosted");
    assertTrue(!active.has(normalizeCardName("Staple")), "staple is not");
  },
  "a combined focus uses every theme that has a page": function () {
    const signatures = getThemeSignatures({ sagas: THEME_PAGE, wheels: OTHER_PAGE }, MAIN_PAGE);
    const active = getActivePlanSignature("sagas~wheels~nothing", [], signatures);
    assertTrue(active.has(normalizeCardName("Theme Card")) && active.has(normalizeCardName("Other Card")), "both themes");
  },
  "an offered plan keeps its own list, and a theme with no page adds nothing": function () {
    const signatures = getThemeSignatures({ sagas: THEME_PAGE }, MAIN_PAGE);
    const plan = { themes: ["sagas"], signature: [["Plan Card", 0.5]] };
    const active = getActivePlanSignature(planFocusMode(plan), [plan], signatures);
    assertEqual(Array.from(active.keys()).join(), normalizeCardName("Plan Card"));
    assertEqual(getActivePlanSignature("dragons", [], signatures).size, 0);
    assertEqual(getActivePlanSignature("", [], signatures).size, 0);
  }
});
