// page_test.js <ManaBox.csv> "<commander>" [effort e.g. 30,2] [out.dck]: drives the real page (index.html + worker) in headless Firefox: load the CSV, pick the commander, build, and write the .dck the page produced.
const fs = require("fs"), path = require("path"), http = require("http"), os = require("os"), { spawn } = require("child_process");
const [csv, commander, effort = "30,2", out] = process.argv.slice(2);
const ROOT = path.join(__dirname, ".."), types = { ".js": "text/javascript", ".html": "text/html", ".txt": "text/plain", ".json": "application/json" };
let browser; const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lbff-"));
const server = http.createServer((q, r) => {
  if (q.method === "POST" && q.url === "/__result") { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { r.end("ok"); const res = JSON.parse(b); if (res.ok) { if (out) fs.writeFileSync(out, res.forge); console.log("PAGE OK in", res.secs, "s |", res.names.length, "spells\n" + res.loop + "\n" + res.names.join("; ")); } else console.log("PAGE ERROR:", res.error); finish(res.ok ? 0 : 1); }); return; }
  const u = decodeURIComponent(q.url.split("?")[0]);
  if (u === "/mycsv") { r.end(fs.readFileSync(csv)); return; }
  const f = path.join(ROOT, u === "/" ? "index.html" : u);
  if (!f.startsWith(ROOT)) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "Content-Type": types[path.extname(f)] || "text/plain" }); r.end(d); });
});
function finish(code) { try { browser.kill(); } catch (e) {} server.close(); fs.rmSync(profile, { recursive: true, force: true }); process.exit(code); }
server.listen(0, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${server.address().port}/index.html?csv=/mycsv&cmd=${encodeURIComponent(commander)}&effort=${effort}&report=1`;
  browser = spawn("firefox", ["--headless", "--no-remote", "--profile", profile, url], { stdio: "ignore" });
  setTimeout(() => { console.log("PAGE TIMEOUT"); finish(2); }, Number(process.env.PAGE_TIMEOUT_MS || 1500000));
});
