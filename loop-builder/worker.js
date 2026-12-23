// worker.js: builds the deck off the page's thread. Receives {cards, labelLines, commander, format, games, rounds}; posts progress and a result.
importScripts("engine/sim.js", "engine/build.js", "engine/lands.js", "engine/pipeline.js");
onmessage = (e) => {
  try {
    const d = e.data, Sim = self.LoopSim, Pipe = self.LoopPipeline;
    const labels = new Map(d.labelLines.map((l) => [l.split("|")[0].trim(), l]));
    const prep = Pipe.prepare(d.cards, labels, d.commander, { format: d.format });
    postMessage({ type: "prep", notes: prep.notes, pool: prep.pool.length });
    const built = Pipe.buildDeck(prep, { games: d.games, rounds: d.rounds, onProgress: (p) => postMessage({ type: "progress", p }) });
    const stats = Sim.evaluate(built.spells.concat(built.lands), 400, 3, { turns: 8, commander: prep.commander, colors: true });
    const jobs = {}; for (const r of built.spells) jobs[r.name] = Pipe.jobOf(r);
    postMessage({ type: "done", names: built.names, landCounts: [...built.landCounts], jobs, stats, loop: Pipe.loopSentence(prep.commander), score: built.score, notes: prep.notes, forge: Pipe.toForge(prep, built, "LB"), moxfield: Pipe.toMoxfield(prep, built), support: prep.support.map((r) => r.name) });
  } catch (err) { postMessage({ type: "error", message: String(err && err.message || err) }); }
};
