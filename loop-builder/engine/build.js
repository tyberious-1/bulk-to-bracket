// Deck search for loop-builder (2026-12-21): pick the 99 by what the simulated loop does, not by a list of needs.
// Idea: start from a legal deck of the right shape (lands, a few plain support spells), then swap a card for an unused one whenever the
// goldfish result gets better (hill climb on the same shuffles, so a swap is judged on identical games). Pool cards come from records.js
// (hand-read) plus plain cards; the search cannot tell two plain cards apart, so plain spells only fill the support slots.
(function (root) {
  "use strict";
  const Sim = typeof require !== "undefined" ? require("./sim.js") : root.LoopSim;

  // How good a deck's loop is: damage by turn 8 carries most, cards drawn and spells cast show the loop running.
  // Turn 6 counts too, so a deck that does nothing until turn 8 does not win.
  // each theme the commander names counts up to themeCap cards, so one broad theme cannot crowd out a narrow one
  function themeScore(deck, cap) { const n = {}; for (const r of deck) if (r.themeIdx) for (const i of r.themeIdx) n[i] = (n[i] || 0) + 1; let s = 0; for (const k in n) s += Math.min(n[k], cap); return s; }
  function score(deck, games, opts) {
    const ev = Sim.evaluate(deck, games, opts.seed || 11, { turns: opts.horizon || 8, commander: opts.commander, commander2: opts.commander2, colors: !!opts.landsFn });
    const t6 = ev[5], t8 = ev[ev.length - 1];
    const W = opts.weights || { dmg: 1, ctrig: 0 };
    const cap = opts.dmgCap || Infinity;
    return W.dmg * (Math.min(t8.dmg, cap) + 0.5 * Math.min(t6.dmg, cap * 0.55)) + 1.5 * Math.min(t8.cast, opts.castCap || Infinity) + 1.0 * Math.min(t8.drawn, opts.drawCap || Infinity) + W.ctrig * Math.min(t8.ctrig, opts.ctrigCap || Infinity) + (W.prior || 0) * deck.reduce((s, r) => s + (r.prior || 0), 0) + (W.theme || 0) * themeScore(deck, opts.themeCap || 8) + (W.typal || 0) * Math.min(deck.reduce((s, r) => s + (r.typal || 0), 0), opts.typalCap || 24);   // each term capped at what a real game can reach
  }

  // pool: array of records (nonland). lands: record used for every land. size: nonland count wanted.
  // fixed: records that must stay (commander helpers, role minimums handled by `support`).
  // support: { min, pool } plain spells that fill interaction slots; the search never swaps those out.
  function build(pool, opts) {
    const minCre = opts.minCreatures || 0, creCount = (spells) => spells.filter((r) => r.types.has("creature")).length;
    const games = opts.games || 120, rounds = opts.rounds || 3, size = opts.size, landRec = opts.land;
    const rnd = (() => { let s = opts.seed || 5; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
    const support = opts.support || [];
    const free = pool.filter((r) => !support.includes(r));
    // start: the best-connected unread-free cards by a quick static look: cards with triggers or outputs first
    const weight = (r) => r.on.length * 3 + r.upk.length * 2 + r.cmb.length * 2 + r.res.length + r.etb.length + (r.tapMana ? 2 : 0) + (r.hasteAll ? 1 : 0);
    const sorted = free.slice().sort((a, b) => weight(b) - weight(a) || a.mv - b.mv);
    const picked = sorted.slice(0, Math.max(0, size - support.length));
    const rest = sorted.slice(picked.length);
    const mk = (spells) => spells.concat(opts.landsFn ? opts.landsFn(spells) : Array.from({ length: 99 - spells.length }, () => landRec));
    // body floor: a deck with too few creatures cannot block or carry anything, whatever the loop says
    if (minCre) {
      while (creCount(picked.concat(support)) < minCre) {
        const ci = rest.findIndex((r) => r.types.has("creature")); if (ci < 0) break;
        let oi = -1; for (let i = picked.length - 1; i >= 0; i--) if (!picked[i].types.has("creature")) { oi = i; break; } if (oi < 0) break;
        const out = picked[oi]; picked[oi] = rest[ci]; rest[ci] = out;
      }
    }
    let cur = picked.concat(support);
    let best = score(mk(cur), games, opts);
    const log = [{ step: "start", score: +best.toFixed(1) }];
    for (let round = 0; round < rounds; round++) {
      let improved = false;
      // try each unused candidate against the weakest-looking card to swap out: judge by the sim, not by a rule
      const outs = picked.slice();
      const blank = Sim.plainRecord("blank", 3, "Sorcery", 0);
      // value of each deck card = what the score drops when it is replaced by a blank spell; the weakest are the ones worth swapping out
      let weakest = [];
      const refreshWeakest = () => {
        const vals = outs.map((o) => ({ o, v: best - score(mk(cur.map((c) => (c === o ? blank : c))), games, opts) }));
        weakest = vals.sort((a, b) => a.v - b.v).slice(0, opts.weak || 10).map((x) => x.o);
      };
      refreshWeakest();
      // screening: a candidate that cannot beat even the weakest card, on a short run of the same games, is dropped without the full test
      const screenGames = opts.screenGames || Math.max(16, Math.round(games / 4)), tol = opts.screenTol == null ? 2 : opts.screenTol;
      let baseScreen = score(mk(cur), screenGames, opts), screenedOut = 0;
      let ci = 0; const restN = rest.length;
      for (const cand of rest.slice()) {
        if (opts.onProgress && ci++ % 8 === 0) opts.onProgress({ round: round + 1, rounds, done: ci, total: restN, swaps: log.length - 1 });
        if (opts.screen !== false && weakest.length) {
          const t0 = cur.map((c) => (c === weakest[0] ? cand : c));
          if (!(minCre && creCount(t0) < minCre) && score(mk(t0), screenGames, opts) < baseScreen - tol) { screenedOut++; continue; }
        }
        let bestSwap = null, bestScore = best;
        // sample a few cards to drop (the sim is the judge; sampling keeps this fast)
        const tries = weakest.slice();
        for (const out of tries) {
          const trial = cur.map((c) => (c === out ? cand : c));
          if (minCre && creCount(trial) < minCre) continue;
          const s = score(mk(trial), games, opts);
          if (s > bestScore + 0.05) { bestScore = s; bestSwap = out; }
        }
        if (bestSwap) {
          cur = cur.map((c) => (c === bestSwap ? cand : c));
          picked[picked.indexOf(bestSwap)] = cand; rest[rest.indexOf(cand)] = bestSwap; outs[outs.indexOf(bestSwap)] = cand;
          best = bestScore; improved = true;
          log.push({ step: "swap", in: cand.name, out: bestSwap.name, score: +best.toFixed(1) });
          refreshWeakest(); baseScreen = score(mk(cur), screenGames, opts);
        }
      }
      if (!improved) break;
    }
    return { deck: cur, score: best, log };
  }

  const api = { build, score };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LoopBuild = api;
})(typeof window !== "undefined" ? window : globalThis);
