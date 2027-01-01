#!/usr/bin/env node
// Browser check of the Collection Analytics tab: real clicks in headless Firefox, network served from owned_raw.json.
// Usage: node dev/tools/jxa-harness/analytics_smoke.js [index.html|pauper.html]
// Nothing leaves this machine except that Scryfall, EDHREC and the chart CDN are answered by a stub. Prints one line per
// check and exits 1 when any fails. Needs firefox on PATH.
const fs = require("fs"), path = require("path"), http = require("http"), os = require("os");
const { spawn } = require("child_process");
const ROOT = path.resolve(__dirname, "../../..");
const PAGE = process.argv[2] || "index.html";
if (!["index.html", "pauper.html"].includes(PAGE)) { console.error("page must be index.html or pauper.html"); process.exit(2); }

async function inPage() {
  const checks = [], errors = [];
  const post = window.fetch.bind(window);
  const ok = (name, pass, seen) => checks.push({ name, pass: Boolean(pass), seen: String(seen === undefined ? "" : seen).slice(0, 200) });
  const done = (extra) => post("/__result", { method: "POST", body: JSON.stringify({ checks, errors, ...extra }) });
  window.addEventListener("error", (e) => errors.push(String(e.message)));
  window.addEventListener("unhandledrejection", (e) => errors.push("rejection: " + String(e.reason)));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await wait(50); } return false; };
  try {
    const owned = (await (await post("/owned_raw.json")).json()).slice(0, 1500);
    const byName = new Map();
    for (const r of owned) { byName.set(r.name.toLowerCase(), r); byName.set(r.name.split(" // ")[0].toLowerCase(), r); }
    let mode = "ok";
    window.fetch = async (url, opts) => {
      if (!String(url).includes("/cards/collection")) return { ok: false, status: 404, json: async () => ({}) };
      const ids = JSON.parse(opts.body).identifiers;
      if (mode === "fail") throw new Error("offline");
      return { ok: true, status: 200, json: async () => ({ data: ids.map((i) => byName.get(i.name.toLowerCase())).filter(Boolean) }) };
    };
    const charts = [];
    window.Chart = class { constructor(c, cfg) { charts.push(cfg); } destroy() {} };
    const q = (s) => '"' + s.replace(/"/g, '""') + '"';
    const names = [...new Set(owned.map((r) => r.name))];
    const rows = names.map((n, i) => `${i < 1000 ? "Main" : "Second"},binder,${q(n)},2`);
    rows.push('Main,binder,"Zzz Not A Card",1');
    const dt = new DataTransfer();
    dt.items.add(new File([["Binder Name,Binder Type,Name,Quantity", ...rows].join("\n")], "c.csv"));
    const panel = document.getElementById("analyticsPanel");
    const tab = (t) => document.querySelector(`.tab-btn[data-tab="${t}"]`).click();
    const btn = () => document.getElementById("fetchCardDataBtn");

    tab("analytics");
    ok("no collection: asks for an upload", /Upload a ManaBox CSV/.test(panel.innerText), panel.innerText);
    csvFileInput.files = dt.files;
    csvFileInput.dispatchEvent(new Event("change", { bubbles: true }));
    await until(() => getOwnedCollection(), 5000);
    tab("analytics");
    ok("fresh upload: offers the fetch button", btn(), panel.innerText);

    await fetchCardDataBatchWithProgress(names.slice(0, 12));
    tab("analytics");
    ok("12 cards known: says 12 of all", panel.innerText.includes(`12 of ${names.length + 1}`), panel.innerText);

    mode = "fail"; btn().click();
    ok("while fetching: button is disabled", btn().disabled, btn().textContent);
    await until(() => btn() && !btn().disabled, 30000);
    ok("failed fetch: says so, button is back", /did not load/.test(document.getElementById("statusText").textContent) && btn(), document.getElementById("statusText").textContent);

    mode = "ok"; btn().click();
    await until(() => !btn(), 60000);
    ok("retry loads everything", !btn() && !/Only \d+ of/.test(panel.innerText), panel.innerText);
    ok("unknown name is listed", panel.innerText.includes("Zzz Not A Card"), panel.innerText);

    const head = [...panel.querySelectorAll(".type-card .type-count")].reduce((s, e) => s + Number(e.textContent), 0);
    const typed = names.filter((n) => classifyPrimaryType(getCardType(cardCache.get(normalizeCardName(n))))).length;
    ok("type cards add up to the collection", head === typed, `${head} vs ${typed}`);
    const shares = charts.slice(-2).map((c) => c.data.datasets[0].data.reduce((a, b) => a + b, 0));
    ok("the two color charts add up to all copies", shares[0] + shares[1] === names.length * 2, shares.join("+"));

    let bad = 0;
    for (const b of panel.querySelectorAll(".collapsible-btn")) {
      const c = document.getElementById(b.dataset.toggle);
      b.click(); if (c.classList.contains("hidden")) bad += 1;
      b.click(); if (!c.classList.contains("hidden")) bad += 1;
    }
    ok("every section opens and closes", bad === 0, bad + " stuck");
    const ids = [...panel.querySelectorAll("[id]")].map((e) => e.id);
    ok("no repeated ids", new Set(ids).size === ids.length);

    panel.querySelector('[data-toggle="type-breakdown"]').click();
    for (const card of panel.querySelectorAll(".type-card")) {
      card.click();
      const open = panel.querySelector(".type-detail-panel.open");
      if (!open || open.dataset.type !== card.dataset.type || panel.querySelectorAll(".type-card.active").length !== 1) ok("type panel " + card.dataset.type, false);
    }
    panel.querySelector('.type-card[data-type="creature"]').click();
    const shown = () => [...panel.querySelectorAll(".subtype-row")].filter((r) => r.closest(".type-detail-panel") && r.offsetParent).length;
    const before = shown(); panel.querySelector(".show-all-btn").click(); const after = shown();
    ok("creature panel: top 30, then all", before === 30 && after > 30, `${before} -> ${after}`);
    panel.querySelector(".close-btn").click();
    ok("close button closes the panel", !panel.querySelector(".type-detail-panel.open") && !panel.querySelector(".type-card.active"));

    const roleHead = () => [...panel.querySelectorAll(".role-count")].slice(0, 4).map((e) => e.textContent).join(" | ");
    const all = roleHead();
    const second = () => document.querySelector('[data-binder="Second"]');
    second().click(); tab("analytics");
    ok("unticking a binder lowers the numbers", roleHead() !== all, all + " => " + roleHead());
    document.querySelector('[data-binder="Main"]').click(); second().checked && second().click(); tab("analytics");
    ok("no binder ticked: says so", /Tick at least one binder/.test(panel.innerText), panel.innerText);
    document.querySelector('[data-binder="Main"]').click(); second().click(); tab("analytics");
    ok("ticking them again brings the numbers back", roleHead() === all, roleHead());
    await done({ roles: all });
  } catch (e) { await done({ crash: String(e && e.stack || e) }); }
}

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  const send = (body, type) => { res.writeHead(200, { "Content-Type": type }); res.end(body); };
  if (req.method === "POST" && url === "/__result") {
    let body = ""; req.on("data", (d) => body += d); req.on("end", () => { res.end(); finish(JSON.parse(body)); });
    return;
  }
  if (url === "/") {
    // Outside scripts (the chart library) are dropped; the check uses a stand-in Chart.
    const html = fs.readFileSync(path.join(ROOT, PAGE), "utf8").replace(/<script src="https?:[^>]*><\/script>/g, "");
    return send(html.replace("</body>", () => `<script>(${inPage})()</script></body>`), "text/html; charset=utf-8");
  }
  if (url === "/owned_raw.json") return send(fs.readFileSync(path.join(__dirname, "owned_raw.json")), "application/json");
  const rel = path.posix.normalize(url).slice(1);
  if (rel === "style.css") return send(fs.readFileSync(path.join(ROOT, rel)), "text/css");
  if (/^js\/[\w/-]+\.js$/.test(rel) && fs.existsSync(path.join(ROOT, rel))) return send(fs.readFileSync(path.join(ROOT, rel)), "text/javascript; charset=utf-8");
  res.writeHead(404); res.end();
});
let browser, profile, timer;
function finish(r) {
  clearTimeout(timer);
  for (const c of r.checks || []) console.log(`${c.pass ? "PASS" : "FAIL"} ${c.name}${c.pass ? "" : ": " + c.seen}`);
  if (r.roles) console.log("roles shown:", r.roles);
  if (r.crash) console.log("CRASH", r.crash);
  console.log("JavaScript errors:", JSON.stringify(r.errors || []));
  const good = !r.crash && (r.checks || []).length > 0 && r.checks.every((c) => c.pass) && !(r.errors || []).length;
  console.log(good ? "ALL OK" : "FAILED");
  browser.on("exit", () => { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); process.exit(good ? 0 : 1); });
  browser.kill();
}
server.listen(0, "127.0.0.1", () => {
  profile = fs.mkdtempSync(path.join(os.tmpdir(), "btb-analytics-"));
  browser = spawn("firefox", ["--headless", "--no-remote", "--profile", profile, `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
  timer = setTimeout(() => finish({ crash: "no result in 180 s" }), 180000);
});
