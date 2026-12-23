// app.js: the Loop Builder page. CSV in -> card data from Scryfall (names only, cached in this browser) -> commander -> worker builds -> deck out.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const Pipe = window.LoopPipeline, Coll = window.LoopCollection;
  let cards = [], labelLines = [], labelSet = new Set(), engineSet = new Set();

  // ---- the card cache (IndexedDB: the whole collection's card data is a few MB) ----
  const idb = () => new Promise((res, rej) => { const r = indexedDB.open("loop-builder", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const kvGet = async (k) => { try { const db = await idb(); return await new Promise((res) => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); } catch (e) { return undefined; } };
  const kvSet = async (k, v) => { try { const db = await idb(); await new Promise((res) => { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = res; t.onerror = res; }); } catch (e) { /* no cache: fine */ } };

  fetch("data/labels.txt").then((r) => r.ok ? r.text() : Promise.reject(new Error("data/labels.txt is missing"))).then((t) => {
    labelLines = t.split("\n").filter((l) => l.trim() && l[0] !== "#");
    for (const l of labelLines) { const n = l.split("|")[0].trim(); labelSet.add(n); if (/(on:|upk:|cmb:|etb:|res:|act:|hit:|tap:|dbl:|anth|pa:)/.test(l.split("|")[3] || "")) engineSet.add(n); }
    $("loadstat").textContent = "Card readings loaded: " + labelLines.length + " cards.";
  }).catch((e) => { $("loadstat").innerHTML = "<span class='err'>" + esc(e.message) + ". Without it the builder reads no card text.</span>"; });

  async function load(file) {
    const text = typeof file === "string" ? file : await file.text();
    let rows;
    try { rows = Coll.parseCsv(text, { decks: $("decks").checked }); } catch (e) { $("loadstat").innerHTML = "<span class='err'>" + esc(e.message) + "</span>"; return; }
    const names = [...new Set(rows.map((r) => r.name))];
    const cache = (await kvGet("cards")) || {};
    const need = names.filter((n) => !cache[n]);
    const bar = $("lprog"); bar.style.display = need.length ? "" : "none"; bar.max = need.length || 1; bar.value = 0;
    for (let i = 0; i < need.length; i += 75) {
      $("loadstat").textContent = "Reading card data from Scryfall (card names only): " + Math.min(i + 75, need.length) + " of " + need.length + "…";
      try {
        const res = await fetch("https://api.scryfall.com/cards/collection", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ identifiers: need.slice(i, i + 75).map((name) => ({ name })) }) });
        if (!res.ok) throw new Error("Scryfall answered " + res.status);
        const data = await res.json();
        for (const c of data.data || []) { const n = Pipe.normCard(c); cache[c.name.split(" // ")[0]] = n; cache[c.name] = n; }
      } catch (e) { $("loadstat").innerHTML = "<span class='err'>" + esc(e.message) + ". Try again in a minute.</span>"; return; }
      bar.value = i + 75; await new Promise((r) => setTimeout(r, 110));
    }
    if (need.length) await kvSet("cards", cache);
    const rar = new Map(); for (const r of rows) { const o = rar.get(r.name); if (!o || (o !== "common" && r.rarity === "common")) rar.set(r.name, r.rarity); }
    cards = names.map((n) => cache[n]).filter(Boolean).map((c) => Object.assign({}, c, { rarity: rar.get(c.name.split(" // ")[0]) || c.rarity }));
    bar.style.display = "none";
    $("loadstat").textContent = rows.length + " cards in " + names.length + " different names; " + cards.length + " found. Pick a commander below.";
    fillCommanders();
  }

  function fillCommanders() {
    const pauper = $("fmt").value === "pauper", q = $("filter").value.trim().toLowerCase();
    const isCmdr = (c) => c.legal && (pauper ? (c.rarity === "uncommon" && /Creature/.test(c.type_line)) : (/Legendary (?:\w+ )*Creature/.test(c.type_line) || /can be your commander/i.test(c.oracle_text)));
    const list = cards.filter(isCmdr).filter((c) => !q || c.name.toLowerCase().includes(q)).sort((a, b) => (a.name < b.name ? -1 : 1));
    const sel = $("cmd"); sel.innerHTML = ""; sel.size = 1;
    const mk = (label, items) => { if (!items.length) return; const g = document.createElement("optgroup"); g.label = label; for (const c of items) { const o = document.createElement("option"); o.value = c.name; o.textContent = (engineSet.has(c.name) ? "● " : "   ") + c.name + "  (" + (c.color_identity.join("") || "C") + ")"; g.appendChild(o); } sel.appendChild(g); };
    mk("Trigger read ●", list.filter((c) => engineSet.has(c.name))); mk("Not read (builds around the body)", list.filter((c) => !engineSet.has(c.name)));
    $("go").disabled = !list.length; sel.size = Math.min(12, Math.max(2, list.length)); if (list.length) sel.selectedIndex = 0;
  }
  // test hook: ?csv=<url of a csv>&cmd=<commander name>[&effort=30,2] loads, picks and builds with no clicks
  const qp = new URLSearchParams(location.search);
  if (qp.get("csv")) fetch(qp.get("csv")).then((r) => r.text()).then(async (t) => { await load(t); if (qp.get("cmd")) { $("filter").value = qp.get("cmd"); fillCommanders(); const o = [...$("cmd").options].find((x) => x.value === qp.get("cmd")); if (o) { $("cmd").value = o.value; if (qp.get("effort")) $("effort").value = qp.get("effort"); $("go").click(); } } });
  $("csv").onchange = (e) => { if (e.target.files[0]) load(e.target.files[0]); };
  $("filter").oninput = fillCommanders; $("fmt").onchange = fillCommanders;

  function download(name, text) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" })); a.download = name; a.click(); }
  const table = (rows, heads) => "<table><tr>" + heads.map((h) => "<th>" + h + "</th>").join("") + "</tr>" + rows.map((r) => "<tr>" + r.map((c, i) => "<td" + (i ? ' class="num"' : "") + ">" + c + "</td>").join("") + "</tr>").join("") + "</table>";

  $("go").onclick = () => {
    const commander = $("cmd").value; if (!commander) return;
    const [games, rounds] = $("effort").value.split(",").map(Number);
    $("go").disabled = true; $("out").innerHTML = ""; $("status").textContent = "Starting…"; const pb = $("prog"); pb.style.display = ""; pb.value = 0;
    const t0 = Date.now();
    const w = new Worker("worker.js");
    w.onmessage = (e) => {
      const m = e.data;
      if (m.type === "prep") $("status").textContent = "Searching " + m.pool + " candidate cards…";
      else if (m.type === "progress") { const p = m.p; pb.value = ((p.round - 1) + p.done / p.total) / p.rounds; $("status").textContent = "Round " + p.round + " of up to " + p.rounds + ": " + p.swaps + " swaps so far (" + Math.round((Date.now() - t0) / 1000) + " s)"; }
      else if (m.type === "error") {
        if (qp.get("report")) fetch("/__result", { method: "POST", body: JSON.stringify({ ok: false, error: m.message }) }); $("status").innerHTML = "<span class='err'>" + esc(m.message) + "</span>"; pb.style.display = "none"; $("go").disabled = false; w.terminate(); }
      else if (m.type === "done") { show(commander, m, Math.round((Date.now() - t0) / 1000)); pb.style.display = "none"; $("status").textContent = ""; $("go").disabled = false; w.terminate(); }
    };
    w.onerror = (e) => {
      if (qp.get("report")) fetch("/__result", { method: "POST", body: JSON.stringify({ ok: false, error: e.message }) }); $("status").innerHTML = "<span class='err'>The builder stopped: " + esc(e.message || "worker error") + ". Serve this folder with a small web server (see README) instead of opening the file directly.</span>"; $("go").disabled = false; };
    w.postMessage({ cards, labelLines, commander, format: $("fmt").value, games, rounds });
  };

  function show(commander, m, secs) {
    if (qp.get("report")) fetch("/__result", { method: "POST", body: JSON.stringify({ ok: true, secs, names: m.names, forge: m.forge, loop: m.loop, jobs: m.jobs }) });
    const groups = {}; for (const n of m.names) (groups[m.jobs[n]] = groups[m.jobs[n]] || []).push(n);
    const lands = m.landCounts.map(([n, c]) => (c > 1 ? c + " " : "") + n).join("; ");
    const maxD = Math.max(...m.stats.map((x) => x.dmg), 1);
    let html = "<h2>" + esc(commander) + "</h2><p>" + esc(m.loop) + "</p>";
    html += "<p><button id='dl1'>Download for Forge (.dck)</button> <button id='dl2'>Download list (Moxfield .txt)</button> <button id='cp'>Copy list</button> <span class='note'>Built in " + secs + " s. " + m.names.length + " spells + " + m.landCounts.reduce((s, x) => s + x[1], 0) + " lands.</span></p>";
    html += "<div style='display:flex;gap:2em;flex-wrap:wrap'><div style='flex:2;min-width:20em'><h3>The deck</h3>";
    for (const g of Object.keys(groups).sort()) html += "<div class='grp'>" + esc(g) + " (" + groups[g].length + ")</div><div class='cards'>" + groups[g].map(esc).join("; ") + "</div>";
    html += "<div class='grp'>Lands</div><div class='cards'>" + esc(lands) + "</div></div>";
    html += "<div style='flex:1;min-width:16em'><h3>Played alone, 400 games</h3>" + table(m.stats.filter((x) => x.turn >= 3).map((x) => ["T" + x.turn, "<span class='bar' style='width:" + Math.round((x.dmg / maxD) * 90) + "px'></span> " + x.dmg, x.drawn, x.cast]), ["", "Damage", "Cards drawn", "Spells cast"]);
    html += "<p class='note'>Goldfish only: no opponent, so these numbers say how hard the plan runs, not how the deck fares in a game. Pool read: " + esc(JSON.stringify(m.notes)) + "</p></div></div>";
    $("out").innerHTML = html;
    const base = commander.split(",")[0].replace(/[^\w]+/g, "_");
    $("dl1").onclick = () => download(base + ".dck", m.forge); $("dl2").onclick = () => download(base + ".txt", m.moxfield);
    $("cp").onclick = () => navigator.clipboard.writeText(m.moxfield).then(() => { $("cp").textContent = "Copied"; });
  }
})();
