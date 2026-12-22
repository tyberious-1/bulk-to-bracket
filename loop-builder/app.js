(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const pools = window.LOOP_POOLS, Sim = window.LoopSim, Build = window.LoopBuild;
  for (const p of pools) { const o = document.createElement("option"); o.textContent = p.commander; $("cmd").appendChild(o); }
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

  function recFor(recs, c) { return recs.get(c.name) || Sim.plainRecord(c.name, c.mv, c.type, c.power); }

  // the loop in words, from the commander's own record
  function loopSentence(rec) {
    const bits = [];
    for (const t of rec.on) {
      const ev = { "cast.nc": "you cast a noncreature spell", "cast.is": "you cast an instant or sorcery", "cast.art": "you cast an artifact spell", "cast.any": "you cast a spell" }[t.ev] || t.ev;
      const outs = t.outs.map((o) => o.kind === "tok" ? "a " + (o.args[1] === "X" || o.args[1] === "M" ? "X/X" : o.args[1] + "/" + o.args[1]) + " token" : o.kind === "draw" ? "draw " + o.args[0] + (o.cond ? " (" + o.cond.replace("s", "if ") + "+ mana)" : "") : o.kind === "dmg" ? o.args[0] + " damage" : o.kind).join(", ");
      bits.push("each time " + ev + ": " + outs);
    }
    return bits.length ? "Runs on: " + bits.join("; ") + "." : "No trigger read for this commander yet.";
  }

  // which job a card does in the deck, from its record
  function job(r) {
    if (r.types.has("land")) return "Lands";
    if (r.tapMana || r.res.some((o) => o.kind === "mana")) return "Mana";
    if (r.on.length || r.hit.length || r.hasteAll || r.dblArt || r.dblEnter || r.anth || r.anthT) return "Engine (fires on events)";
    if (r.upk.length || r.cmb.length || (r.act && r.act.length) || r.stay) return "Makers (make bodies or spells every turn)";
    if (r.etb.some((o) => o.kind === "team") || r.res.some((o) => o.kind === "team") || r.pa) return "Finishers (scale with the board)";
    if (r.res.some((o) => o.kind === "draw" || o.kind === "free")) return "Card flow";
    if (r.etb.length || r.res.some((o) => o.kind === "tok")) return "Makers (make bodies or spells every turn)";
    if (!r.listed) return "Plain spells (not read: removal, counters, creatures)";
    return "Other";
  }

  function table(rows, headers) {
    return "<table><tr>" + headers.map((h) => "<th>" + h + "</th>").join("") + "</tr>" + rows.map((r) => "<tr>" + r.map((c, i) => "<td" + (i ? ' class="num"' : "") + ">" + c + "</td>").join("") + "</tr>").join("") + "</table>";
  }

  const auto = /[?&]auto=(\d+)/.exec(location.search);   // ?auto=1 builds at once (used for screenshots); auto=N picks pool N
  $("go").onclick = (ev) => {
    const p = pools[$("cmd").selectedIndex];
    $("status").textContent = "Building… the search plays thousands of short games; about 20 to 60 seconds."; $("out").innerHTML = "";
    const work = () => {
      const recs = Sim.parseRecords(p.records), cmdr = recs.get(p.commander);
      const pool = p.cards.map((c) => recFor(recs, c)).filter((r) => !r.types.has("land") && r.name !== p.commander);
      const support = p.support.map((n) => pool.find((r) => r.name === n)).filter(Boolean);
      const land = Sim.plainRecord("Land", 0, "Basic Land", 0);
      const t0 = Date.now();
      const res = Build.build(pool, { games: Number($("games").value), rounds: Number($("rounds").value), size: 62, land, support, commander: cmdr, seed: 5 });
      const refDeck = p.reference.map((n) => pool.find((r) => r.name === n)).filter(Boolean);
      const deck99 = (spells) => spells.concat(Array.from({ length: 99 - spells.length }, () => land));
      const mine = Sim.evaluate(deck99(res.deck), 600, 3, { turns: 8, commander: cmdr }), ref = Sim.evaluate(deck99(refDeck), 600, 3, { turns: 8, commander: cmdr });
      const groups = {};
      for (const r of res.deck) (groups[job(r)] = groups[job(r)] || []).push(r.name);
      const refSet = new Set(p.reference), shared = res.deck.filter((r) => refSet.has(r.name)).length;
      const maxD = Math.max(...mine.map((x) => x.dmg), ...ref.map((x) => x.dmg));
      const bar = (v, cls) => '<span class="bar ' + (cls || "") + '" style="width:' + Math.round((v / maxD) * 100) + 'px"></span> ' + v;
      let html = "<h2>The loop</h2><p>" + esc(loopSentence(cmdr)) + "</p>";
      html += "<div class='grid'><div><h2>Deck (" + res.deck.length + " spells + lands)</h2>";
      for (const g of Object.keys(groups).sort()) html += "<div class='grp'>" + esc(g) + " (" + groups[g].length + ")</div><div class='cards'>" + groups[g].map(esc).join("; ") + "</div>";
      html += "</div><div><h2>Played alone, 600 games</h2>" + table(mine.filter((x) => x.turn >= 4).map((x, i) => {
        const rr = ref.find((y) => y.turn === x.turn);
        return ["T" + x.turn, bar(x.dmg), bar(rr.dmg, "ref"), x.drawn, x.cast];
      }), ["", "Damage dealt, this deck (blue)", "reference list (grey)", "Cards drawn", "Spells cast"]);
      html += "<p class='note'>The reference list is the hand-built " + esc(p.commander.split(",")[0]) + " deck. This deck shares " + shared + " of its " + refDeck.length + " read cards.<br>Goldfish numbers only say how hard the loop runs with no opponent. They do not test interaction or board wipes.</p></div></div>";
      html += "<p style='color:#777'>Search: " + res.log.length + " steps, " + ((Date.now() - t0) / 1000).toFixed(0) + " s, score " + res.score.toFixed(1) + ".</p>";
      $("out").innerHTML = html; $("status").textContent = "";
    };
    if (auto) work(); else setTimeout(work, 30);
  };
  if (auto) { $("cmd").selectedIndex = Math.min(Number(auto[1]) - 1, pools.length - 1); $("games").value = 20; $("rounds").value = 2; $("go").onclick(); }
})();
