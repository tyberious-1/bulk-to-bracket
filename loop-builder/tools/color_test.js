// color_test.js: a two-colour deck must cast more with a fixed mana base than with all one colour. Sanity check of the land/colour model.
const Sim = require("../engine/sim.js");
const mk = (n, mv, mc) => Sim.plainRecord(n, mv, "Creature", 2, { mana_cost: mc });
const land = (n, prod, tapped) => Sim.plainRecord(n, 0, "Land", 0, { produced_mana: prod, oracle: tapped ? "enters tapped." : "" });
const spells = []; for (let i = 0; i < 12; i++) spells.push(mk("U" + i, 2, "{1}{U}")); for (let i = 0; i < 12; i++) spells.push(mk("R" + i, 2, "{1}{R}"));
const mix = (lands) => spells.concat(lands);
const Is = Array.from({ length: 38 }, () => land("Island", ["U"])), Mt = Array.from({ length: 19 }, () => land("Mountain", ["R"]));
const decks = { "all Island": mix(Is.concat(Array.from({ length: 0 }))).slice(0, 62), "19+19 split": mix(Mt.concat(Is.slice(0, 19))), "split, all tapped": mix(Mt.map((l) => land("T", ["R"], 1)).concat(Is.slice(0, 19).map((l) => land("T", ["U"], 1)))) };
for (const [k, d] of Object.entries(decks)) { const e = Sim.evaluate(d, 400, 1, { turns: 6, colors: true }); console.log(k.padEnd(20), "cards", d.length, "| spells cast by T6", e[5].cast, "| damage", e[5].dmg); }
