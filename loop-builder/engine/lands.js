// lands.js: choose the mana base. chooseLands(spells, commander, landPool, n) -> n land records.
// Rule: count the coloured pips of the spells (commander counts double); take untapped lands that make two or more of the wanted colours first,
// then lands that enter tapped but fix, then basics split by pip share. Lands with an ability beyond mana are kept for the pool step (a later job).
(function (root) {
  function chooseLands(spells, commander, landPool, n, basicMaker) {
    const pip = {}; const add = (r, w) => { for (const k in r.pips || {}) if (k.length === 1) pip[k] = (pip[k] || 0) + r.pips[k] * w; };
    spells.forEach((r) => add(r, 1)); [].concat(commander || []).forEach((c) => add(c, 2));
    const cols = Object.keys(pip).filter((k) => pip[k] > 0), total = cols.reduce((s, k) => s + pip[k], 0) || 1;
    const fixes = (l) => l.produces.filter((c) => cols.includes(c)).length;
    const pool = landPool.filter((l) => fixes(l) >= 2).sort((a, b) => (a.tappedLand - b.tappedLand) || (fixes(b) - fixes(a)));
    const chosen = [];
    const maxFixers = Math.min(22, Math.floor(n * 0.6));
    for (const l of pool) { if (chosen.length >= maxFixers) break; if (!l.tappedLand || chosen.filter((x) => x.tappedLand).length < 6) chosen.push(l); }
    // basics by pip share, counting what the fixers already make
    const made = {}; chosen.forEach((l) => l.produces.forEach((c) => { if (cols.includes(c)) made[c] = (made[c] || 0) + 1; }));
    const rest = n - chosen.length, want = {}; let given = 0;
    const budget = rest + chosen.reduce((s, l) => s + fixes(l), 0);
    for (const c of cols) want[c] = Math.max(0, Math.round((pip[c] / total) * budget) - (made[c] || 0));
    for (const c of cols.sort((a, b) => pip[b] - pip[a])) { for (let i = 0; i < want[c] && given < rest; i++, given++) chosen.push(basicMaker(c)); }
    const topCol = cols.sort((a, b) => pip[b] - pip[a])[0] || "C";
    while (chosen.length < n) chosen.push(basicMaker(topCol));
    return chosen.slice(0, n);
  }
  const api = { chooseLands };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LoopLands = api;
})(typeof window !== "undefined" ? window : globalThis);
