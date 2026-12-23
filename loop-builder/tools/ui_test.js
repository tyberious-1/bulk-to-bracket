// ui_test.js <ManaBox.csv> "<commander>" [--partner "<name>"] [--effort 30,2] [--format pauper] [--fun "A|B"] [--out <dir>]
// Drives the real page in headless Chromium over the DevTools protocol: upload the CSV through the file input, type the commander, click its entry, (pick a partner), press Generate,
// wait for the report, take screenshots (plan options and the finished report) and print what the page shows. Exit 1 if a step fails.
const fs = require("fs"), path = require("path"), http = require("http"), os = require("os"), { spawn } = require("child_process");
const args = process.argv.slice(2), csv = path.resolve(args[0]), commander = args[1];
const opt = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : d; };
const partner = opt("partner"), effort = opt("effort", "30,2"), format = opt("format", ""), fun = opt("fun", ""), outDir = path.resolve(opt("out", fs.mkdtempSync(path.join(os.tmpdir(), "ui-"))));
fs.mkdirSync(outDir, { recursive: true });
const ROOT = path.join(__dirname, ".."), types = { ".js": "text/javascript", ".html": "text/html", ".txt": "text/plain", ".css": "text/css" };
const server = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]); const f = path.join(ROOT, u === "/" ? "index.html" : u); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "Content-Type": types[path.extname(f)] || "text/plain", "Cache-Control": "no-store" }); r.end(d); }); });
const chrome = path.join(os.homedir(), ".cache/ms-playwright/chromium-1148/chrome-linux/chrome");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let proc, ws, id = 0; const pending = new Map(), logs = [];
const send = (method, params) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error("page error: " + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text)); return r.result.value; };
const until = async (expr, what, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(expr)) return; await sleep(500); } throw new Error("timed out waiting for " + what); };
const shot = async (name) => { const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }); fs.writeFileSync(path.join(outDir, name + ".png"), Buffer.from(r.data, "base64")); console.log("screenshot", path.join(outDir, name + ".png")); };
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r)); const port = server.address().port, dbg = 9300 + Math.floor(Math.random() * 500);
  proc = spawn(chrome, ["--headless", "--no-sandbox", "--disable-gpu", "--window-size=1300,1000", "--remote-debugging-port=" + dbg, "--user-data-dir=" + fs.mkdtempSync(path.join(os.tmpdir(), "chr-")), "about:blank"], { stdio: "ignore" });
  let tabs; for (let i = 0; i < 40; i++) { try { tabs = await (await fetch("http://127.0.0.1:" + dbg + "/json")).json(); if (tabs.length) break; } catch (e) { /* not up yet */ } await sleep(250); }
  ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); } else if (d.method === "Runtime.exceptionThrown") logs.push("EXCEPTION " + JSON.stringify(d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description || d.params.exceptionDetails.text)); else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") logs.push("console.error " + d.params.args.map((a) => a.value || a.description).join(" ")); };
  await send("Runtime.enable"); await send("Page.enable"); await send("DOM.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1300, height: 1000, deviceScaleFactor: 1, mobile: false });
  const urlFormat = opt("urlformat", "");
  await send("Page.navigate", { url: "http://127.0.0.1:" + port + "/index.html" + (urlFormat ? "?format=" + urlFormat : "") });
  await until("document.readyState === 'complete' && !!document.getElementById('csvFile')", "the page", 20000);
  console.log("page loaded; tabs:", await ev("[...document.querySelectorAll('.tab-btn')].map((b) => b.textContent).join(' | ')"));
  if (urlFormat) { const got = await ev("JSON.stringify({select: document.getElementById('formatSelect').value, h1: document.querySelector('h1').textContent})"); console.log("URL ?format=" + urlFormat + " ->", got); if (!got.includes('"select":"' + urlFormat + '"')) { console.log("FAIL: format not preselected"); finish(1); return; } }
  // 1. upload through the real file input
  const doc = await send("DOM.getDocument"); const q = await send("DOM.querySelector", { nodeId: doc.root.nodeId, selector: "#csvFile" });
  await send("DOM.setFileInputFiles", { files: [csv], nodeId: q.nodeId });
  await until("!document.getElementById('commanderInput').disabled", "the collection to load (Scryfall reads can take a minute)", 600000);
  console.log("status:", await ev("document.getElementById('statusText').textContent + ' | ' + document.getElementById('subStatusText').textContent"));
  console.log("binder options:", await ev("document.getElementById('binderOptions').innerText.replace(/\\n+/g, ' / ').slice(0, 300)"));
  if (opt("analytics")) {
    await ev("document.querySelector('.tab-btn[data-tab=analytics]').click()"); await sleep(2500);
    console.log("analytics:", await ev("(() => ({ tiles: [...document.querySelectorAll('#analyticsPanel .stat-card')].map((c) => c.innerText.replace(/\\s+/g, ' ')).join(' | '), tribes: document.querySelectorAll('#analyticsPanel .subtype-row').length, roleRows: document.querySelectorAll('#analyticsPanel .role-row').length, canvases: document.querySelectorAll('#analyticsPanel canvas').length, collapsibles: document.querySelectorAll('#analyticsPanel .collapsible-btn').length }))()").then(JSON.stringify));
    await ev("document.querySelector('#analyticsPanel .collapsible-btn').click()"); await sleep(500);
    await shot("analytics");
    console.log(logs.length ? "PAGE ERRORS:\n" + logs.join("\n") : "no page errors"); finish(logs.length ? 1 : 0); return;
  }
  if (format) { await ev("(() => { const s = document.getElementById('formatSelect'); s.value = '" + format + "'; s.onchange(); })()"); }
  if (opt("viatab")) {
    await ev("document.querySelector('.tab-btn[data-tab=commanders]').click()"); await sleep(1500);
    await ev("(() => { const i = document.getElementById('cmdrFilter'); i.value = " + JSON.stringify(commander) + "; i.oninput && i.oninput(); i.dispatchEvent(new Event('input')); })()"); await sleep(1000);
    const ok = await ev("(() => { const b = document.querySelector('#commandersPanel button[data-i]'); if (!b) return false; b.click(); return true; })()");
    if (!ok) throw new Error("no Build this button for " + commander);
    await until("!document.getElementById('planOptionsPanel').classList.contains('hidden')", "plan options after Build this", 20000);
    console.log("via Your Commanders tab: commander box now shows", await ev("document.getElementById('commanderInput').value")); await shot("0_via_tab");
  } else {
  // 2. type the commander and click its entry
  await ev("(() => { const i = document.getElementById('commanderInput'); i.focus(); i.value = " + JSON.stringify(commander) + "; i.oninput(); })()");
  await until("document.querySelectorAll('#autocompleteList .autocomplete-item').length > 0", "autocomplete", 10000);
  console.log("autocomplete shows:", await ev("[...document.querySelectorAll('#autocompleteList .autocomplete-item')].slice(0, 4).map((d) => d.innerText.replace(/\\s+/g, ' ')).join(' ; ')"));
  const clicked = await ev("(() => { const el = [...document.querySelectorAll('#autocompleteList .autocomplete-item')].find((d) => d.innerText.trim().toLowerCase().startsWith(" + JSON.stringify(commander.toLowerCase()) + ")); if (!el) return false; el.click(); return true; })()");
  if (!clicked) throw new Error("commander not in the autocomplete list: " + commander);
  await until("!document.getElementById('planOptionsPanel').classList.contains('hidden')", "plan options", 20000);
  }
  if (partner) {
    console.log("partner row visible:", await ev("!document.getElementById('partnerRow').classList.contains('hidden')"), "| partner label:", await ev("document.getElementById('partnerLabel').textContent"));
    await ev("(() => { const i = document.getElementById('partnerInput'); i.focus(); i.value = " + JSON.stringify(partner) + "; i.oninput(); })()");
    await until("document.querySelectorAll('#partnerAutocompleteList .autocomplete-item').length > 0", "partner autocomplete", 10000);
    const pc = await ev("(() => { const el = [...document.querySelectorAll('#partnerAutocompleteList .autocomplete-item')].find((d) => d.innerText.trim().toLowerCase().startsWith(" + JSON.stringify(partner.toLowerCase()) + ")); if (!el) return false; el.click(); return true; })()");
    if (!pc) throw new Error("partner not offered: " + partner); await sleep(1500);
  }
  console.log("plan options:", await ev("document.getElementById('planIntro').innerText.replace(/\\s+/g, ' ') + ' || ' + document.getElementById('planOptions').innerText.replace(/\\s+/g, ' ')"));
  if (fun) await ev("document.getElementById('funPicksInput').value = " + JSON.stringify(fun.replace(/\|/g, "\n")));
  await ev("document.getElementById('effortSelect').value = " + JSON.stringify(effort)); if (!(await ev("document.getElementById('effortSelect').value"))) throw new Error("effort must be one of 30,2 | 60,3 | 100,3");
  await shot("1_plan_options");
  // 3. generate
  await ev("document.getElementById('generateBtn').click()");
  const t0 = Date.now();
  await until("!document.getElementById('results').classList.contains('hidden') || /stopped/.test(document.getElementById('statusText').textContent)", "the report", 1500000);
  const status = await ev("document.getElementById('statusText').textContent + ' | ' + document.getElementById('subStatusText').textContent"); if (/stopped/.test(status)) throw new Error("build failed: " + status);
  await sleep(2500);
  console.log("built in", Math.round((Date.now() - t0) / 1000), "s;", status);
  const info = await ev(`(() => ({ plan: document.getElementById('deckSummary').innerText.slice(0, 300), stats: document.getElementById('deckStats').innerText.replace(/\\s+/g, ' '), warnings: document.getElementById('warningsPanel').innerText, charts: document.querySelectorAll('canvas').length + ' canvases, chart lib ' + (typeof Chart), links: document.querySelectorAll('#exportPreview a').length, cmdrImg: [...document.querySelectorAll('.commander-image')].map((i) => i.className.includes('hidden') ? 'hidden' : (i.complete && i.naturalWidth ? 'loaded ' + i.naturalWidth : 'not loaded')).join(','), breakdown: document.getElementById('buildBreakdown').innerText.replace(/\\s+/g, ' '), grid: document.getElementById('gridLinks').querySelectorAll('a').length, export: document.getElementById('moxfieldExport').value.split('\\n').length, forgeBtn: !!document.getElementById('dlForgeBtn') }))()`);
  console.log(JSON.stringify(info, null, 1));
  await shot("2_report");
  fs.writeFileSync(path.join(outDir, "moxfield.txt"), await ev("document.getElementById('moxfieldExport').value"));
  const regen = opt("regen");
  if (regen) {
    const before = await ev("document.getElementById('deckStats').innerText.replace(/\\s+/g, ' ')");
    await ev("document.querySelector('#priorityButtons [data-k=" + regen + "]').click()");
    await ev("document.getElementById('regenBtn').click()"); await sleep(3000);
    await until("/Done|Built in/.test(document.getElementById('statusText').textContent + document.getElementById('subStatusText').textContent) && !document.getElementById('generateBtn').disabled", "the regenerate", 1500000); await sleep(2500);
    const after = await ev("document.getElementById('deckStats').innerText.replace(/\\s+/g, ' ')");
    console.log("regenerate (" + regen + ") before:", before, "| after:", after);
    await shot("2b_regenerated");
  }
  // 4. the commanders tab
  await ev("document.querySelector('.tab-btn[data-tab=commanders]').click()"); await sleep(3000);
  console.log("commanders tab:", await ev("document.querySelector('#commandersPanel > p').innerText + ' | rows ' + document.querySelectorAll('.cmdr-row').length"));
  await shot("3_commanders_tab");
  console.log(logs.length ? "PAGE ERRORS:\n" + logs.join("\n") : "no page errors");
  finish(logs.length ? 1 : 0);
})().catch((e) => { console.log("UI TEST FAILED:", e.message); if (logs.length) console.log(logs.join("\n")); finish(1); });
function finish(code) { try { proc.kill(); } catch (e) { /* gone */ } server.close(); setTimeout(() => process.exit(code), 200); }
