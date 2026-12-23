// analytics.js: the Collection Analytics tab. Reads what you own through the same lens the builder uses (creature types, themes, support roles),
// so it says what the collection can build before a commander is picked. Needs: Chart (CDN), LoopThemes, LoopPipeline (engine/themes.js, engine/pipeline.js).
(function (root) {
  "use strict";
  const COLORS = [["W", "White", "#fef3c7", "#1f2937"], ["U", "Blue", "#7dd3fc", "#1f2937"], ["B", "Black", "#6d28d9", "#ffffff"], ["R", "Red", "#fb7185", "#1f2937"], ["G", "Green", "#86efac", "#1f2937"], ["C", "Colorless", "#9ca3af", "#1f2937"], ["M", "Multicolor", "#f59e0b", "#1f2937"]];
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const sfPage = (n) => "https://scryfall.com/search?q=" + encodeURIComponent('!"' + n + '"');
  const charts = [];
  const bucket = (c) => (c.color_identity.length === 0 ? "C" : c.color_identity.length > 1 ? "M" : c.color_identity[0]);
  const text = (c) => String(c.oracle_text || "");
  const isLand = (c) => /\bLand\b/.test(String(c.type_line || "").split("//")[0]);
  const status = (n, deep, ok, thin) => (n >= deep ? "deep" : n >= ok ? "ok" : n >= thin ? "thin" : "missing");
  const STATUS_TEXT = { missing: "Missing", thin: "Thin", ok: "Enough", deep: "Plenty" };
  const legend = () => '<div class="color-legend">' + COLORS.map(([, l, bg]) => '<span class="legend-item"><span class="legend-swatch" style="background:' + bg + ';"></span>' + l + "</span>").join("") + "</div>";
  const colorBar = (by, total) => '<div class="color-breakdown">' + COLORS.map(([k, l, bg, fg]) => { const n = by[k] || 0; return n ? '<span class="color-bar" style="width:' + (n / total * 100).toFixed(1) + "%;background:" + bg + ";color:" + fg + '" title="' + l + ": " + n + '">' + (n / total > 0.08 ? n : "") + "</span>" : ""; }).join("") + "</div>";
  const collapsible = (id, title, body) => '<div class="analytics-section"><div class="collapsible-section"><button class="collapsible-btn" type="button" data-toggle="' + id + '"><span class="toggle-icon">▶</span> ' + title + '</button><div id="' + id + '" class="collapsible-content hidden">' + body + "</div></div></div>";
  const cardLinks = (names) => "<ul class='card-list'>" + names.map((n) => '<li><a class="preview-card-link" href="' + sfPage(n) + '" target="_blank" rel="noopener" data-card="' + esc(n) + '">' + esc(n) + "</a></li>").join("") + "</ul>";

  function render(S, panel) {
    charts.splice(0).forEach((c) => c.destroy());
    if (!S.cards.length) { panel.innerHTML = '<p class="build-mode-copy">Upload a ManaBox CSV on the Build tab first.</p>'; return; }
    const Pipe = root.LoopPipeline, Themes = root.LoopThemes, qty = S.qty || new Map();
    const copies = (c) => qty.get(c.name) || 1;
    const cards = S.cards.filter((c, i, a) => a.findIndex((x) => x.name === c.name) === i);
    const spells = cards.filter((c) => !isLand(c) && c.legal);
    const total = cards.reduce((s, c) => s + copies(c), 0);

    // overview
    const commons = cards.filter((c) => c.legal && c.rarity === "common").length, partnerCmdrs = S.commanders.filter((n) => { const c = cards.find((x) => x.name === n); return c && /Partner|Friends forever|Choose a Background|Doctor's companion/.test(text(c)); }).length;
    const readCount = cards.filter((c) => S.labels && S.labels.has(c.name)).length;
    const tile = (l, v, t) => '<div class="stat-card" title="' + esc(t || "") + '"><div class="stat-label">' + l + '</div><div class="stat-value">' + v + "</div></div>";
    let html = '<div class="collection-summary"><h3>What your collection is good for</h3><div class="stat-grid">' + tile("Copies", total) + tile("Different cards", cards.length) + tile("Commander-legal spells", spells.length) + tile("Commanders you own", S.commanders.length, "Legendary creatures and other cards that can lead a deck") + tile("With partners or Backgrounds", partnerCmdrs) + tile("Commons (Pauper)", commons) + tile("Cards the builder can simulate", readCount, "Cards that have a read record; every other card is a plain body or spell") + "</div>";

    // strongest creature types
    const types = new Map();
    for (const c of cards) { const first = c.type_line.split("//")[0]; if (!/Creature|Kindred|Tribal/.test(first) || !first.includes("—")) continue; for (const w of first.split("—")[1].trim().split(/\s+/)) { if (!w || w === "Token") continue; const e = types.get(w) || { name: w, count: 0, legendary: 0, colors: {} }; e.count++; if (/Legendary/.test(first)) e.legendary++; e.colors[bucket(c)] = (e.colors[bucket(c)] || 0) + 1; types.set(w, e); } }
    const tribes = [...types.values()].filter((t) => t.count >= 4).sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1)).slice(0, 15);
    html += '<div class="summary-block"><h4>Strongest creature types</h4>' + (tribes.length ? legend() + tribes.map((t, i) => '<div class="subtype-row"><span class="tribe-rank">' + (i + 1) + '</span><span class="subtype-name">' + esc(t.name) + '</span><span class="subtype-count">' + t.count + '</span><span class="subtype-legendary" title="Legendary cards">' + (t.legendary ? "★ " + t.legendary : "") + "</span>" + colorBar(t.colors, t.count) + "</div>").join("") : '<p class="detail-note">No creature type has four or more cards yet.</p>') + '<p class="detail-note">Different cards, real members of the type (Changelings and cards that only mention it are not counted).</p></div>';

    // themes the collection supports (what a commander's text can ask for)
    const th = Themes.TOPICS.map(([name, , uses]) => { const own = spells.filter((c) => { try { return uses(c); } catch (e) { return false; } }); const by = {}; own.forEach((c) => { by[bucket(c)] = (by[bucket(c)] || 0) + 1; }); return { name, n: own.length, by, names: own.map((c) => c.name) }; }).filter((t) => t.n > 0).sort((a, b) => b.n - a.n);
    html += '<div class="summary-block"><h4>Themes your collection supports</h4>' + legend() + th.map((t) => '<div class="role-row"><span class="role-name">' + esc(t.name) + '</span><span class="role-count">' + t.n + ' cards</span><span class="status-chip ' + status(t.n, 60, 20, 8) + '">' + STATUS_TEXT[status(t.n, 60, 20, 8)] + "</span>" + colorBar(t.by, t.n) + "</div>").join("") + '<p class="detail-note">These are the topics a commander\'s text can name (tokens, counters, Food, Vehicles, Spacecraft, sacrifice...). A commander that names one gets that many cards to draw on. Plenty means 60 or more, Enough 20 or more, Thin 8 or more.</p></div>';

    // support roles against a typical deck
    const ROLE = Pipe.ROLE, wipe = (c) => /Sorcery|Instant|Enchantment|Artifact/.test(c.type_line) && /(destroy|exile) all (?:creatures|nonland permanents|permanents)|each creature gets -\d+\/-\d+|all creatures get -\d+\/-\d+|deals? \d+ damage to each creature/i.test(text(c));
    const draw = (c) => !/Creature/.test(c.type_line) && c.cmc <= 5 && /\bdraw (?:a|an|one|two|three|x|that many|\d+) cards?\b|\bdraws? (?:two|three|x) cards\b/i.test(text(c)) && !/each player|target opponent draws/i.test(text(c));
    const roles = [["Ramp", 10, (c) => ROLE.ramp(c) != null], ["Card draw", 10, draw], ["Removal", 8, (c) => ROLE.removal(c) != null], ["Board wipes", 3, wipe], ["Counterspells", 3, (c) => ROLE.counter(c) != null]];
    const roleLists = [];
    html += '<div class="summary-block"><h4>Support roles against a typical deck</h4>';
    for (const [label, target, test] of roles) {
      const own = spells.filter(test), per = {}; for (const k of "WUBRG") per[k] = own.filter((c) => c.color_identity.every((x) => x === k)).length;
      roleLists.push([label, own]);
      html += '<div class="role-row"><span class="role-name">' + label + '</span><span class="role-count" title="Different cards you own">' + own.length + " of ~" + target + '</span><span class="status-chip ' + status(own.length, target * 3, target * 1.5, target) + '">' + STATUS_TEXT[status(own.length, target * 3, target * 1.5, target)] + '</span><span class="role-colors" title="Cards you could play in a deck of only that colour (that colour plus colourless)">' + COLORS.slice(0, 5).map(([k, , bg]) => '<span class="role-color"><span class="legend-swatch" style="background:' + bg + ';"></span>' + per[k] + "</span>").join("") + "</span></div>";
    }
    html += '<p class="detail-note">Targets are typical Commander averages (ramp 10, draw 10, removal 8, wipes 3, counterspells 3). The five coloured numbers say how many of those cards a deck of only that colour could use. Same card-text rules the builder uses to pick support.</p></div></div>';

    // colour charts
    html += '<div class="analytics-section"><h3>Colour</h3><div class="color-charts-wrapper"><div class="color-chart-group"><h4>Mono-colour and colourless cards</h4><div class="color-distribution-chart-container"><canvas id="aMono"></canvas></div></div><div class="color-chart-group"><h4>Multicolour combinations</h4><div class="color-distribution-chart-container"><canvas id="aMulti"></canvas></div></div><div class="color-chart-group"><h4>Commanders by colour identity</h4><div class="color-distribution-chart-container"><canvas id="aCmdr"></canvas></div></div><div class="color-chart-group"><h4>Mana value of your spells</h4><div class="color-distribution-chart-container"><canvas id="aMv"></canvas></div></div></div></div>';

    // type table and support lists
    const typeCount = {}; for (const c of cards) { const t = Pipe.firstType ? Pipe.firstType(c) : (c.type_line.match(/Creature|Planeswalker|Instant|Sorcery|Artifact|Enchantment|Battle|Land/) || ["Other"])[0]; typeCount[t] = (typeCount[t] || 0) + 1; }
    html += collapsible("aTypes", "Card types", '<table class="job-table">' + Object.keys(typeCount).sort((a, b) => typeCount[b] - typeCount[a]).map((k) => "<tr><td>" + k + '</td><td class="n">' + typeCount[k] + "</td></tr>").join("") + "</table>");
    roleLists.forEach(([label, own], i) => { html += collapsible("aRole" + i, label + " you own (" + own.length + ")", own.length ? cardLinks(own.map((c) => c.name).sort()) : '<p class="detail-note">No cards found.</p>'); });
    th.slice(0, 12).forEach((t, i) => { html += collapsible("aTheme" + i, "Theme: " + esc(t.name) + " (" + t.n + ")", cardLinks(t.names.sort())); });
    panel.innerHTML = html;

    panel.onclick = (e) => { const b = e.target.closest(".collapsible-btn"); if (!b) return; const el = document.getElementById(b.dataset.toggle); el.classList.toggle("hidden"); b.querySelector(".toggle-icon").textContent = el.classList.contains("hidden") ? "▶" : "▼"; };

    if (!root.Chart) return;
    const tick = { color: "#cbd5e1" }, grid = { color: "rgba(255,255,255,0.05)" };
    const mono = {}; spells.forEach((c) => { const b = bucket(c); if (b !== "M") mono[b] = (mono[b] || 0) + 1; });
    const monoK = COLORS.filter(([k]) => mono[k]);
    charts.push(new Chart($("aMono"), { type: "doughnut", data: { labels: monoK.map(([k, l]) => l + ": " + mono[k]), datasets: [{ data: monoK.map(([k]) => mono[k]), backgroundColor: monoK.map((x) => x[2]), borderColor: "#1f2937", borderWidth: 2 }] }, options: { animation: false, maintainAspectRatio: false, plugins: { legend: { position: "right", labels: { color: "#f3f4f6", usePointStyle: true } } } } }));
    const multi = {}; spells.forEach((c) => { if (c.color_identity.length > 1) { const k = c.color_identity.join(""); multi[k] = (multi[k] || 0) + 1; } });
    const multiK = Object.keys(multi).sort((a, b) => multi[b] - multi[a]).slice(0, 12);
    charts.push(new Chart($("aMulti"), { type: "bar", data: { labels: multiK, datasets: [{ data: multiK.map((k) => multi[k]), backgroundColor: "#f59e0b", borderRadius: 6 }] }, options: { animation: false, maintainAspectRatio: false, indexAxis: "y", plugins: { legend: { display: false } }, scales: { x: { ticks: tick, grid }, y: { ticks: tick, grid } } } }));
    const cm = {}; S.commanders.forEach((n) => { const c = cards.find((x) => x.name === n); if (c) { const k = c.color_identity.join("") || "C"; cm[k] = (cm[k] || 0) + 1; } });
    const cmK = Object.keys(cm).sort((a, b) => cm[b] - cm[a]).slice(0, 14);
    charts.push(new Chart($("aCmdr"), { type: "bar", data: { labels: cmK, datasets: [{ data: cmK.map((k) => cm[k]), backgroundColor: "#3b82f6", borderRadius: 6 }] }, options: { animation: false, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ticks: tick, grid }, y: { beginAtZero: true, ticks: Object.assign({ precision: 0 }, tick), grid } } } }));
    const mv = Array(8).fill(0); spells.forEach((c) => { mv[Math.min(7, Math.floor(c.cmc || 0))]++; });
    charts.push(new Chart($("aMv"), { type: "bar", data: { labels: ["0", "1", "2", "3", "4", "5", "6", "7+"], datasets: [{ data: mv, backgroundColor: "#22c55e", borderRadius: 6 }] }, options: { animation: false, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ticks: tick, grid }, y: { beginAtZero: true, ticks: Object.assign({ precision: 0 }, tick), grid } } } }));
  }
  const $ = (id) => document.getElementById(id);
  root.LBAnalytics = { render };
})(window);
