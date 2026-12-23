// worker.js: builds the deck off the page's thread.
// In: { cards, labelLines, commander, format, games, rounds, fun, themesOff, typalOff, support, minCreatures, seed }
// Out: { type: "prep" | "progress" | "done" | "error", ... }
importScripts("engine/sim.js", "engine/build.js", "engine/lands.js", "engine/themes.js", "engine/pipeline.js");
onmessage = (e) => {
  try {
    const d = e.data, Sim = self.LoopSim, Pipe = self.LoopPipeline;
    const labels = new Map(d.labelLines.map((l) => [l.split("|")[0].trim(), l]));
    const popts = { partner: d.partner, format: d.format, fun: d.fun, themesOff: d.themesOff, typalOff: d.typalOff, support: d.support };
    const prep = Pipe.prepare(d.cards, labels, d.commander, popts);
    postMessage({ type: "prep", notes: prep.notes, pool: prep.pool.length });
    const built = Pipe.buildDeck(prep, { games: d.games, rounds: d.rounds, minCreatures: d.minCreatures, seed: d.seed, onProgress: (p) => postMessage({ type: "progress", p }) });
    postMessage({ type: "stage", text: "Playing the finished deck alone 400 times…" });
    const stats = Sim.evaluate(built.spells.concat(built.lands), 400, 3, { turns: 8, commander: prep.commander, colors: true });
    const report = Pipe.describe(prep, built, d.cards, popts);
    postMessage({ type: "done", names: built.names, landCounts: [...built.landCounts], stats, report, loop: Pipe.planSentence(prep, report, !!(prep.commander.on.length || prep.commander.upk.length || prep.commander.cmb.length || prep.commander.etb.length)), score: built.score, notes: prep.notes, forge: Pipe.toForge(prep, built, "LB"), moxfield: Pipe.toMoxfield(prep, built) });
  } catch (err) { postMessage({ type: "error", message: String(err && err.message || err) }); }
};
