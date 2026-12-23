// app.js: the Loop Builder page, laid out like the live Bulk to Bracket builder.
// CSV -> binder choices -> card data (Scryfall, names only, cached in this browser) -> commander (+ partner) -> plan options -> worker builds -> report and export.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const Pipe = window.LoopPipeline, Coll = window.LoopCollection;
  const qp = new URLSearchParams(location.search);
  const COLORS = ["W", "U", "B", "R", "G"];
  const BASIC = /^(Plains|Island|Swamp|Mountain|Forest|Wastes)$/;
  const S = { rows: null, offBinders: new Set(["temp out"]), decksOn: false, cards: [], commanders: [], labels: new Map(), labelLines: [], engineSet: new Set(), commander: null, partner: null, partnerOptions: [], analysis: null, offThemes: new Set(), offTypal: new Set(), prio: {}, last: null, worker: null, cmdrShown: 50, cmdrColors: new Set() };

  // ---------- small helpers ----------
  const front = (n) => String(n).split(" // ")[0];
  const sfPage = (n) => "https://scryfall.com/search?q=" + encodeURIComponent('!"' + front(n) + '"');
  const sfImg = (n, v) => "https://api.scryfall.com/cards/named?format=image&version=" + (v || "normal") + "&exact=" + encodeURIComponent(front(n));
  const sfGrid = (names) => "https://scryfall.com/search?as=grid&order=name&q=" + encodeURIComponent(names.map((n) => '!"' + front(n) + '"').join(" or "));
  const pips = (ident) => (ident.length ? ident : ["C"]).map((c) => '<span class="color-pip pip-' + c + '">' + c + "</span>").join("");
  const cardOf = (n) => S.cards.find((x) => x.name === n);
  function setStatus(text, sub, frac) { $("statusText").textContent = text; $("subStatusText").textContent = sub || ""; if (frac != null) $("progressBar").style.width = Math.round(frac * 100) + "%"; }
  function toast(msg) { const t = $("toast"); t.textContent = msg; t.classList.remove("hidden"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add("hidden"), 1800); }
  function download(name, text) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" })); a.download = name; a.click(); }
  const copy = (text, msg) => navigator.clipboard.writeText(text).then(() => toast(msg || "Copied."), () => toast("Could not copy; select the text and copy it yourself."));

  // ---------- the card cache (IndexedDB) ----------
  const idb = () => new Promise((res, rej) => { const r = indexedDB.open("loop-builder", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const kvGet = async (k) => { try { const db = await idb(); return await new Promise((res) => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); } catch (e) { return undefined; } };
  const kvSet = async (k, v) => { try { const db = await idb(); await new Promise((res) => { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = res; t.onerror = res; }); } catch (e) { /* no cache: fine */ } };

  // ---------- card readings ----------
  // data/labels_pauper.txt covers the whole Pauper pool and is shipped; data/labels.txt (private, git-ignored) adds more and wins where both have a card
  const getText = (u) => fetch(u).then((r) => (r.ok ? r.text() : "")).catch(() => "");
  Promise.all([getText("data/labels_pauper.txt"), getText("data/labels.txt")]).then(([pt, t]) => {
    if (!pt && !t) throw new Error("data/labels_pauper.txt and data/labels.txt are both missing");
    S.labelLines = []; const seen = new Set();
    for (const l of (t + "\n" + pt).split("\n")) { if (!l.trim() || l[0] === "#") continue; const n = l.split("|")[0].trim(); if (seen.has(n)) continue; seen.add(n); S.labelLines.push(l); S.labels.set(n, l); if (/(on:|upk:|cmb:|etb:|res:|act:|hit:|tap:|dbl:|anth|pa:)/.test(l.split("|")[3] || "")) S.engineSet.add(n); }
    setStatus("Idle", "Card readings loaded: " + S.labelLines.length + " cards. Upload your ManaBox CSV to begin.", 0);
  }).catch((e) => setStatus("Card readings missing", e.message + ". Without them the builder reads no card text.", 0));

  // ---------- tabs ----------
  document.querySelectorAll(".tab-btn").forEach((b) => { b.onclick = () => showTab(b.dataset.tab); });
  function showTab(tab) {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("hidden", p.dataset.tab !== tab));
    if (tab === "commanders") renderCommanders();
    if (tab === "analytics" && window.LBAnalytics) window.LBAnalytics.render(S, $("analyticsPanel"));
  }

  // ---------- collection ----------
  $("csvFile").onchange = async (e) => { const f = e.target.files[0]; if (f) await loadCsvText(await f.text()); };
  async function loadCsvText(text) {
    try { S.rows = Coll.parseAll(text); } catch (err) { setStatus("Could not read the file", err.message, 0); return; }
    renderBinders(); await applyCollection();
  }
  function renderBinders() {
    const by = new Map();
    for (const r of S.rows) { const k = r.binderType + "|" + r.binder; by.set(k, (by.get(k) || 0) + 1); }
    const binders = [...by].map(([k, n]) => { const i = k.indexOf("|"); return { type: k.slice(0, i), name: k.slice(i + 1), n }; });
    const bs = binders.filter((b) => b.type === "binder"), decks = binders.filter((b) => b.type === "deck"), lists = binders.filter((b) => b.type === "list");
    const deckN = decks.reduce((s, d) => s + d.n, 0);
    let html = bs.length > 1 ? '<div class="binder-note">Binders to count:</div>' + bs.map((b) => '<label class="binder-option"><input type="checkbox" data-binder="' + esc(b.name) + '" ' + (S.offBinders.has(b.name.toLowerCase()) ? "" : "checked") + "> " + esc(b.name || "(no name)") + " (" + b.n + " rows)</label>").join("") : "";
    if (deckN) html += '<label class="binder-option"><input id="includeDecksToggle" type="checkbox" ' + (S.decksOn ? "checked" : "") + "> Also count the " + deckN + " cards that are in my ManaBox decks</label>";
    html += '<div class="binder-note">Wish lists and buy lists (' + lists.reduce((s, d) => s + d.n, 0) + " rows) are never counted.</div>";
    const el = $("binderOptions"); el.innerHTML = html; el.classList.remove("hidden");
    el.querySelectorAll("input[data-binder]").forEach((i) => { i.onchange = () => { const k = i.dataset.binder.toLowerCase(); i.checked ? S.offBinders.delete(k) : S.offBinders.add(k); applyCollection(); }; });
    const dt = $("includeDecksToggle"); if (dt) dt.onchange = () => { S.decksOn = dt.checked; applyCollection(); };
  }
  async function applyCollection() {
    const rows = Coll.filterRows(S.rows, { decks: S.decksOn, offBinders: [...S.offBinders] });
    const names = [...new Set(rows.map((r) => r.name))]; S.qty = new Map(); for (const r of rows) S.qty.set(r.name, (S.qty.get(r.name) || 0) + (r.qty || 1));
    const cache = (await kvGet("cards")) || {};
    const need = names.filter((n) => !cache[n]);
    for (let i = 0; i < need.length; i += 75) {
      setStatus("Reading card data from Scryfall", Math.min(i + 75, need.length) + " of " + need.length + " cards (card names only are sent; the result stays in this browser)", i / need.length);
      try {
        const res = await fetch("https://api.scryfall.com/cards/collection", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ identifiers: need.slice(i, i + 75).map((name) => ({ name })) }) });
        if (!res.ok) throw new Error("Scryfall answered " + res.status);
        const data = await res.json();
        for (const c of data.data || []) { const n = Pipe.normCard(c); cache[c.name.split(" // ")[0]] = n; cache[c.name] = n; }
      } catch (err) { setStatus("Could not reach Scryfall", err.message + ". Try again in a minute.", 0); return; }
      await new Promise((r) => setTimeout(r, 110));
    }
    if (need.length) await kvSet("cards", cache);
    const rar = new Map(); for (const r of rows) { const o = rar.get(r.name); if (!o || (o !== "common" && r.rarity === "common")) rar.set(r.name, r.rarity); }
    S.cards = names.map((n) => cache[n]).filter(Boolean).map((c) => Object.assign({}, c, { rarity: rar.get(front(c.name)) || c.rarity }));
    setStatus("Collection ready", rows.length + " cards in " + names.length + " different names; " + S.cards.length + " found. Pick a commander.", 1);
    $("commanderInput").disabled = false; $("commanderInput").placeholder = "Start typing a commander name...";
    refreshCommanders();
    if (S.commander && !S.commanders.some((c) => c.name === S.commander)) clearCommander();
    else if (S.commander) selectCommander(S.commander, true);
    if (!$("commandersPanel").closest(".tab-panel").classList.contains("hidden")) renderCommanders();
  }

  // ---------- commanders ----------
  const isCommander = (c, pauper) => c.legal && (pauper ? c.rarity === "uncommon" && /Creature/.test(c.type_line) : /Legendary (?:\w+ )*Creature/.test(c.type_line.split("//")[0]) || /can be your commander/i.test(c.oracle_text));
  const pauperOn = () => $("formatSelect").value === "pauper";
  function refreshCommanders() { S.commanders = S.cards.filter((c) => isCommander(c, pauperOn())).sort((a, b) => (a.name < b.name ? -1 : 1)); }
  function clearCommander() { S.commander = null; S.partner = null; $("commanderInput").value = ""; $("partnerInput").value = ""; $("partnerRow").classList.add("hidden"); $("planOptionsPanel").classList.add("hidden"); $("generateBtn").disabled = true; }
  $("formatSelect").onchange = () => { refreshCommanders(); if (S.commander && !S.commanders.some((c) => c.name === S.commander)) clearCommander(); else if (S.commander) selectCommander(S.commander, true); renderCommanders(); };

  // autocomplete (one for the commander, one for the partner)
  function wireAutocomplete(inputEl, listEl, source, onPick) {
    const render = () => {
      const q = inputEl.value.trim().toLowerCase(); listEl.innerHTML = "";
      const pool = source();
      const hits = pool.filter((c) => !q || c.name.toLowerCase().includes(q)).sort((a, b) => (a.name.toLowerCase().startsWith(q) ? 0 : 1) - (b.name.toLowerCase().startsWith(q) ? 0 : 1) || (a.name < b.name ? -1 : 1)).slice(0, 12);
      if (!hits.length) { listEl.innerHTML = '<div class="autocomplete-item">No match among the cards you own.</div>'; listEl.classList.remove("hidden"); return; }
      for (const c of hits) { const d = document.createElement("div"); d.className = "autocomplete-item"; d.innerHTML = esc(c.name) + " " + pips(c.color_identity) + (S.engineSet.has(c.name) ? ' <span class="sim-badge sim-on">trigger simulated</span>' : ""); d.onclick = () => { listEl.classList.add("hidden"); onPick(c.name); }; listEl.appendChild(d); }
      listEl.classList.remove("hidden");
    };
    inputEl.oninput = () => { if (!inputEl.value.trim() && inputEl.id === "commanderInput") { listEl.classList.add("hidden"); return; } render(); };
    inputEl.onfocus = () => { if (inputEl.id === "partnerInput") render(); };
    inputEl.onkeydown = (e) => { if (e.key === "Enter") { const f = listEl.querySelector(".autocomplete-item"); if (f && f.onclick) f.onclick(); } };
  }
  wireAutocomplete($("commanderInput"), $("autocompleteList"), () => S.commanders, (n) => selectCommander(n));
  wireAutocomplete($("partnerInput"), $("partnerAutocompleteList"), () => S.partnerOptions.map(cardOf).filter(Boolean), (n) => selectPartner(n));
  document.addEventListener("click", (e) => { if (!e.target.closest(".autocomplete-wrap")) document.querySelectorAll(".autocomplete-list").forEach((l) => l.classList.add("hidden")); });

  function selectCommander(name, keepToggles) {
    const c = cardOf(name); if (!c) return;
    const keepPartner = keepToggles && S.commander === name ? S.partner : null;
    if (!keepToggles) { S.offThemes = new Set(); S.offTypal = new Set(); S.prio = {}; }
    S.commander = name; $("commanderInput").value = name;
    S.partnerOptions = Pipe.partnersOf(c, S.cards).map((x) => x.name);
    S.partner = keepPartner && S.partnerOptions.includes(keepPartner) ? keepPartner : null;
    const row = $("partnerRow");
    if (S.partnerOptions.length) {
      row.classList.remove("hidden");
      const withM = /^Partner with /m.test(c.oracle_text.replace(/\([^)]*\)/g, ""));
      $("partnerLabel").textContent = withM ? "Partner (this commander names its partner)" : /Choose a Background/.test(c.oracle_text) ? "Background (optional)" : "Partner (optional)";
      if (!S.partner && withM && S.partnerOptions.length === 1) S.partner = S.partnerOptions[0];
      $("partnerInput").value = S.partner || "";
    } else { row.classList.add("hidden"); $("partnerInput").value = ""; }
    refreshAnalysis();
  }
  function selectPartner(name) { S.partner = name; $("partnerInput").value = name; refreshAnalysis(); }
  $("clearPartner").onclick = () => { S.partner = null; $("partnerInput").value = ""; refreshAnalysis(); };
  function refreshAnalysis() {
    const c = cardOf(S.commander); if (!c) return;
    S.analysis = Pipe.analyze(S.cards, S.labels, S.commander, { format: $("formatSelect").value, partner: S.partner });
    renderPlanOptions(c); $("generateBtn").disabled = false;
  }
  function renderPlanOptions(c) {
    const a = S.analysis, p = S.partner ? cardOf(S.partner) : null; $("planOptionsPanel").classList.remove("hidden");
    $("planIntro").innerHTML = "<strong>" + esc(c.name) + "</strong>" + (p ? " + <strong>" + esc(p.name) + "</strong>" : "") + " " + pips(a.identity) + (a.simulated ? ' <span class="sim-badge sim-on">trigger simulated</span>' : ' <span class="sim-badge sim-off">trigger not simulated</span>') + "<br>You own " + a.poolSize + " other cards in these colours. Click a chip to leave that plan out.";
    const chip = (kind, set, x) => '<label class="plan-chip ' + (set.has(x.name) ? "off" : "") + '"><input type="checkbox" data-kind="' + kind + '" data-name="' + esc(x.name) + '" ' + (set.has(x.name) ? "" : "checked") + " hidden> " + esc(kind === "typal" ? x.name + " (creature type)" : x.name) + " <small>" + x.owned + " owned</small></label>";
    const chips = a.typal.map((x) => chip("typal", S.offTypal, x)).concat(a.themes.map((x) => chip("theme", S.offThemes, x)));
    $("planOptions").innerHTML = chips.length ? '<div class="chip-row">' + chips.join("") + "</div>" : '<p class="build-mode-copy">Nothing in this commander\'s text names a creature type or a theme the builder knows, so the deck is built around the commander\'s body and the cards that do something on their own.</p>';
    $("planOptions").querySelectorAll("input").forEach((i) => { i.onchange = () => { const set = i.dataset.kind === "typal" ? S.offTypal : S.offThemes; i.checked ? set.delete(i.dataset.name) : set.add(i.dataset.name); i.parentElement.classList.toggle("off", !i.checked); }; });
  }

  // ---------- commanders tab ----------
  $("cmdrFilter").oninput = () => { S.cmdrShown = 50; renderCommanders(); };
  function renderCommanders() {
    const panel = $("commandersPanel");
    if (!S.cards.length) { panel.innerHTML = '<p class="build-mode-copy">Upload your CSV on the Build tab first.</p>'; return; }
    $("cmdrColors").innerHTML = COLORS.map((c) => '<span class="color-pip pip-' + c + " color-pip-btn " + (S.cmdrColors.has(c) ? "active" : "") + '" data-c="' + c + '">' + c + "</span>").join("");
    $("cmdrColors").querySelectorAll("[data-c]").forEach((b) => { b.onclick = () => { S.cmdrColors.has(b.dataset.c) ? S.cmdrColors.delete(b.dataset.c) : S.cmdrColors.add(b.dataset.c); S.cmdrShown = 50; renderCommanders(); }; });
    const q = $("cmdrFilter").value.trim().toLowerCase();
    const all = S.commanders.filter((c) => (!q || c.name.toLowerCase().includes(q)) && [...S.cmdrColors].every((k) => c.color_identity.includes(k)));
    all.sort((a, b) => (S.engineSet.has(b.name) ? 1 : 0) - (S.engineSet.has(a.name) ? 1 : 0) || (a.name < b.name ? -1 : 1));
    const shown = all.slice(0, S.cmdrShown);
    panel.innerHTML = '<p class="build-mode-copy">' + all.length + " commanders" + (all.length > shown.length ? ", showing " + shown.length : "") + ".</p>" + shown.map((c, i) => {
      const a = Pipe.analyze(S.cards, S.labels, c.name, { format: $("formatSelect").value });
      const tags = a.typal.map((x) => '<span class="tiny-chip">' + esc(x.name) + " " + x.owned + "</span>").concat(a.themes.map((x) => '<span class="tiny-chip">' + esc(x.name) + " " + x.owned + "</span>")).concat(a.partners.length ? ['<span class="tiny-chip">can pair with ' + a.partners.length + " you own</span>"] : []).join("");
      return '<div class="cmdr-row"><div><span class="cmdr-name">' + esc(c.name) + "</span> " + pips(c.color_identity) + (a.simulated ? ' <span class="sim-badge sim-on">trigger simulated</span>' : "") + '<div class="cmdr-tags">' + (tags || '<span class="tiny-chip">built around its body</span>') + '</div></div><div><button type="button" data-i="' + i + '">Build this</button></div></div>';
    }).join("") + (all.length > shown.length ? '<p><button type="button" id="moreCmdrs">Show 50 more</button></p>' : "");
    panel.querySelectorAll("button[data-i]").forEach((b) => { b.onclick = () => { selectCommander(shown[Number(b.dataset.i)].name); showTab("build"); window.scrollTo(0, 0); }; });
    const more = $("moreCmdrs"); if (more) more.onclick = () => { S.cmdrShown += 50; renderCommanders(); };
  }

  // ---------- priorities ----------
  const PRIOS = [["removal", "More removal", { support: { removal: 9 } }], ["ramp", "More ramp", { support: { ramp: 10 } }], ["creatures", "More creatures", { minCreatures: 24 }], ["fewer", "Fewer creatures", { minCreatures: 10 }]];
  function renderPrios() {
    $("priorityButtons").innerHTML = PRIOS.map(([k, label]) => '<button type="button" class="priority-btn ' + (S.prio[k] ? "active" : "") + '" data-k="' + k + '">' + label + "</button>").join("") + ' <button type="button" id="regenBtn">Regenerate</button>';
    $("priorityButtons").querySelectorAll("[data-k]").forEach((b) => { b.onclick = () => { const k = b.dataset.k; if (k === "creatures") delete S.prio.fewer; if (k === "fewer") delete S.prio.creatures; S.prio[k] = !S.prio[k]; renderPrios(); }; });
    $("regenBtn").onclick = () => generate();
  }

  // ---------- build ----------
  $("generateBtn").onclick = () => generate();
  function generate() {
    if (!S.commander) return;
    if (S.worker) S.worker.terminate();
    const [games, rounds] = $("effortSelect").value.split(",").map(Number);
    const fun = $("funPicksInput").value.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 5);
    const support = {}, extra = {}; for (const [k, , o] of PRIOS) if (S.prio[k]) { Object.assign(support, o.support || {}); if (o.minCreatures) extra.minCreatures = o.minCreatures; }
    $("generateBtn").disabled = true; setStatus("Building the deck", "Starting…", 0.02);
    const t0 = Date.now(), w = new Worker("worker.js"); S.worker = w;
    w.onmessage = (e) => {
      const m = e.data;
      if (m.type === "prep") setStatus("Building the deck", "Searching " + m.pool + " candidate cards…", 0.05);
      else if (m.type === "progress") { const p = m.p; setStatus("Building the deck", "Round " + p.round + " of up to " + p.rounds + ": " + p.swaps + " swaps so far (" + Math.round((Date.now() - t0) / 1000) + " s)", 0.05 + 0.85 * (((p.round - 1) + p.done / p.total) / p.rounds)); }
      else if (m.type === "stage") setStatus("Building the deck", m.text, 0.93);
      else if (m.type === "error") { setStatus("The build stopped", m.message, 0); $("generateBtn").disabled = false; w.terminate(); report({ ok: false, error: m.message }); }
      else if (m.type === "done") { show(m, Math.round((Date.now() - t0) / 1000)); $("generateBtn").disabled = false; w.terminate(); }
    };
    w.onerror = (e) => { setStatus("The builder stopped", (e.message || "worker error") + ". Serve this folder with node tools/serve.js; opening the file directly does not work.", 0); $("generateBtn").disabled = false; report({ ok: false, error: e.message }); };
    w.postMessage(Object.assign({ cards: S.cards, labelLines: S.labelLines, commander: S.commander, partner: S.partner, format: $("formatSelect").value, games, rounds, fun, themesOff: [...S.offThemes], typalOff: [...S.offTypal], support }, extra));
  }

  // ---------- the report ----------
  let charts = [];
  function show(m, secs) {
    S.last = m; const c = cardOf(S.commander), p = S.partner ? cardOf(S.partner) : null, r = m.report;
    $("emptyState").classList.add("hidden"); $("results").classList.remove("hidden"); $("postBuildControls").classList.remove("hidden"); renderPrios();
    setStatus("Done", "Built in " + secs + " s.", 1);
    $("commanderImage").src = sfImg(c.name); $("commanderImage").alt = c.name;
    const pi = $("partnerImage"); if (p) { pi.src = sfImg(p.name); pi.alt = p.name; pi.classList.remove("hidden"); } else pi.classList.add("hidden");
    $("commanderMeta").innerHTML = [c, p].filter(Boolean).map((x) => "<strong>" + esc(x.name) + "</strong><br>" + esc(x.mana_cost) + " &middot; " + esc(x.type_line) + '<div style="white-space:pre-wrap;margin:8px 0 12px;font-size:.9rem">' + esc(x.oracle_text) + "</div>").join("");
    $("colorPips").innerHTML = pips(S.analysis ? S.analysis.identity : c.color_identity);
    const chips = r.typal.map((t) => '<span class="theme-chip">' + esc(t) + " (creature type)</span>").concat(r.themes.map((t) => '<span class="theme-chip">' + esc(t) + "</span>"));
    chips.push(S.analysis && S.analysis.simulated ? '<span class="theme-chip">trigger simulated</span>' : '<span class="theme-chip theme-chip-muted">trigger not simulated</span>');
    $("themeChips").innerHTML = chips.join("");
    const sup = LoopBracket.roleLists(m.names.map((n) => cardOf(n)).filter(Boolean));
    const ncmd = p ? 2 : 1, total = m.names.length + m.landCounts.reduce((s, x) => s + x[1], 0) + ncmd;
    const stat = (l, v) => '<div class="stat-card"><div class="stat-label">' + l + '</div><div class="stat-value">' + v + "</div></div>";
    $("deckStats").innerHTML = '<div class="stat-panel-header"><div class="stat-panel-title">Deck Stats</div></div><div class="stat-grid">' + stat("Cards", total) + stat("Lands", r.typeCount.Land) + stat("Creatures", r.roles.creatures) + stat("Avg MV", r.avgMv) + stat("Removal", sup.removal.length) + stat("Ramp", sup.ramp.length) + stat("Draw", sup.draw.length) + "</div>";
    charts.forEach((x) => x.destroy()); charts = [];
    if (window.Chart) {
      charts.push(new Chart($("manaCurveChart"), { type: "bar", data: { labels: ["0", "1", "2", "3", "4", "5", "6", "7+"], datasets: [{ label: "Spells", data: r.curve, backgroundColor: "#3b82f6" }] }, options: { animation: false, plugins: { legend: { display: false } }, scales: { x: { ticks: { color: "#d1d5db" } }, y: { ticks: { color: "#d1d5db", precision: 0 } } } } }));
      const tk = Object.keys(r.typeCount);
      charts.push(new Chart($("typeBreakdownChart"), { type: "doughnut", data: { labels: tk, datasets: [{ data: tk.map((k) => r.typeCount[k]), backgroundColor: ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#a855f7", "#14b8a6", "#eab308", "#94a3b8", "#f472b6"] }] }, options: { animation: false, plugins: { legend: { labels: { color: "#d1d5db" } } } } }));
    }
    $("deckSummary").innerHTML = "<strong>The plan.</strong> " + esc(m.loop) + (m.notes.fun && m.notes.fun.length ? "<br>Fun picks kept: " + m.notes.fun.map(esc).join(", ") + "." : "") + (m.notes.funRejected && m.notes.funRejected.length ? "<br>Fun picks not used (not owned, not legal or outside the colours): " + m.notes.funRejected.map(esc).join(", ") + "." : "");
    const jobs = {}; for (const row of r.rows) if (row.job !== "Lands") jobs[row.job] = (jobs[row.job] || 0) + 1;
    $("buildBreakdown").innerHTML = '<div class="build-breakdown-grid">' + Object.keys(jobs).sort().map((j) => '<div class="build-breakdown-item"><span>' + esc(j) + "</span><strong>" + jobs[j] + "</strong></div>").join("") + '<div class="build-breakdown-item"><span>Lands</span><strong>' + r.typeCount.Land + "</strong></div></div>";
    $("warningsPanel").innerHTML = r.warnings.length ? r.warnings.map((w) => '<div class="warning-line">' + esc(w) + "</div>").join("") : '<div class="warn-ok">Checked against the commander\'s text: creature types, themes, removal, ramp and creature count all look covered.</div>';
    // bracket badge, Game Changers and the support lists (ramp, removal, wipes, counters, draw), read from each card's own text
    (function () {
      const deckCards = [c].concat(p ? [p] : [], m.names.map((n) => cardOf(n)).filter(Boolean), m.landCounts.map((x) => cardOf(x[0])).filter(Boolean));
      const e = LoopBracket.estimate(deckCards, [c.name], pauperOn() ? "pauper" : "");
      const link = (n) => '<a class="preview-card-link" href="' + sfPage(n) + '" target="_blank" rel="noopener" data-card="' + esc(n) + '">' + esc(n) + "</a>";
      const names = (l) => l.slice().sort().map(link).join(" &middot; ");
      let b = '<div class="power-card"><div class="power-card-copy"><div class="power-card-label">Deck Bracket</div><div class="power-card-subtitle">' + e.reasons.map(esc).join("; ") + (e.note ? ". " + esc(e.note) : "") + '</div></div><div class="badge badge-b' + e.bracket + '">' + esc(e.label) + "</div></div>";
      b += '<div class="info-card"><div class="info-card-title">Game Changers (' + e.gameChangers.length + ")</div><div class=\"info-card-copy\">" + (e.gameChangers.length ? names(e.gameChangers) : "None in this build.") + "</div></div>";
      const sec = (k) => { const l = e.lists[k]; return '<details class="support-list"><summary>' + esc(e.roleName[k]) + " <strong>" + l.length + "</strong></summary><div class=\"info-card-copy\">" + (l.length ? names(l) : "None.") + "</div></details>"; };
      b += '<div class="info-card"><div class="info-card-title">Support package (read from each card\'s text)</div>' + ["ramp", "removal", "wipes", "counters", "draw"].map(sec).join("") + "</div>";
      $("bracketPanel").innerHTML = b;
    })();
    const mx = Math.max(1, ...m.stats.map((x) => x.dmg));
    $("soloPanel").innerHTML = "<strong>Played alone, 400 games</strong> (no opponent: it shows how hard the plan runs, not how the deck does in a game)<table class='job-table'><tr><th></th><th>Damage</th><th>Cards drawn</th><th>Spells cast</th></tr>" + m.stats.filter((x) => x.turn >= 3).map((x) => "<tr><td>Turn " + x.turn + '</td><td class="n"><span class="bar" style="width:' + Math.round((x.dmg / mx) * 90) + 'px"></span> ' + x.dmg + '</td><td class="n">' + x.drawn + '</td><td class="n">' + x.cast + "</td></tr>").join("") + "</table>";
    const groups = {}; for (const row of r.rows) (groups[row.job] = groups[row.job] || []).push(row);
    const line = (n, label, tags) => '<div class="preview-row"><div class="preview-line"><span class="preview-qty">' + n + '</span> <a class="preview-card-link" href="' + sfPage(label) + '" target="_blank" rel="noopener" data-card="' + esc(label) + '">' + esc(label) + "</a></div>" + (tags && tags.length ? '<div class="reason-badges">' + tags.map((t) => '<span class="reason-badge">' + esc(t) + "</span>").join("") + "</div>" : "") + "</div>";
    let html = '<div class="preview-section"><div class="preview-section-title">' + (p ? "Commanders" : "Commander") + "</div>" + line(1, c.name, []) + (p ? line(1, p.name, []) : "") + "</div>";
    for (const g of Object.keys(groups).sort()) html += '<div class="preview-section"><div class="preview-section-title">' + esc(g) + ' <span class="preview-count">' + groups[g].length + "</span></div>" + groups[g].sort((a, b) => a.cmc - b.cmc || (a.name < b.name ? -1 : 1)).map((x) => line(1, x.name, x.fun ? ["fun pick"].concat(x.tags) : x.tags)).join("") + "</div>";
    html += '<div class="preview-section"><div class="preview-section-title">Lands <span class="preview-count">' + r.typeCount.Land + "</span></div>" + m.landCounts.map(([n, k]) => (BASIC.test(n) ? '<div class="preview-row"><div class="preview-line"><span class="preview-qty">' + k + "</span> " + esc(n) + "</div></div>" : line(k, n, []))).join("") + "</div>";
    $("exportPreview").innerHTML = html;
    const all = [c.name].concat(p ? [p.name] : [], m.names, m.landCounts.map((x) => x[0]).filter((n) => !BASIC.test(n)));
    let g = ""; for (let i = 0; i < all.length; i += 20) g += '<a href="' + sfGrid(all.slice(i, i + 20)) + '" target="_blank" rel="noopener">cards ' + (i + 1) + "-" + Math.min(all.length, i + 20) + "</a>";
    $("gridLinks").innerHTML = "Look at the cards on Scryfall, a page of images at a time (each name above also links to its card): " + g;
    $("moxfieldExport").value = m.moxfield;
    const base = (c.name.split(",")[0] + (p ? "_" + p.name.split(",")[0] : "")).replace(/[^\w]+/g, "_");
    $("dlForgeBtn").onclick = () => download(base + ".dck", m.forge);
    $("copyPreviewBtn").onclick = () => copy(m.moxfield, "List copied."); $("copyExportBtn").onclick = () => copy(m.moxfield, "Decklist copied.");
    $("results").scrollIntoView({ behavior: "smooth" });
    report({ ok: true, secs, names: m.names, forge: m.forge, loop: m.loop, warnings: r.warnings, linkCount: document.querySelectorAll("#exportPreview a").length, charts: charts.length, image: $("commanderImage").src, partner: S.partner });
  }
  // hover a card name to see the card
  const hover = $("hoverCard");
  document.addEventListener("mouseover", (e) => { const a = e.target.closest && e.target.closest("a.preview-card-link"); if (!a) return; hover.src = sfImg(a.dataset.card, "normal"); hover.style.display = "block"; });
  document.addEventListener("mousemove", (e) => { if (hover.style.display === "block") { hover.style.left = Math.min(innerWidth - 270, e.clientX + 18) + "px"; hover.style.top = Math.max(8, Math.min(innerHeight - 360, e.clientY - 120)) + "px"; } });
  document.addEventListener("mouseout", (e) => { if (e.target.closest && e.target.closest("a.preview-card-link")) hover.style.display = "none"; });

  // ---------- test hook: ?csv=<url>&cmd=<commander>[&partner=<name>][&format=pauper][&effort=30,2][&fun=A|B]&report=1 ----------
  function report(o) { if (qp.get("report")) fetch("/__result", { method: "POST", body: JSON.stringify(o) }); }
  // plain link from the Pauper page: ?format=pauper preselects Pauper Commander (no csv needed)
  if (!qp.get("csv") && qp.get("format") === "pauper") { $("formatSelect").value = "pauper"; const h = document.querySelector("h1"); if (h) h.textContent = "Loop Builder - Pauper Commander"; }
  if (qp.get("csv")) fetch(qp.get("csv")).then((r) => r.text()).then(async (t) => {
    await loadCsvText(t);
    if (qp.get("format")) { $("formatSelect").value = qp.get("format"); $("formatSelect").onchange(); }
    if (qp.get("cmd")) {
      selectCommander(qp.get("cmd")); if (!S.commander) return report({ ok: false, error: "commander not found: " + qp.get("cmd") });
      if (qp.get("partner")) selectPartner(qp.get("partner"));
      if (qp.get("effort")) $("effortSelect").value = qp.get("effort"); if (qp.get("fun")) $("funPicksInput").value = qp.get("fun").replace(/\|/g, "\n");
      generate();
    }
  });
})();
