// serve.js [port]: a tiny static server for this folder (the page needs http for its worker): node tools/serve.js, then open http://127.0.0.1:8765/
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), types = { ".js": "text/javascript", ".html": "text/html", ".txt": "text/plain", ".json": "application/json", ".css": "text/css" };
const port = Number(process.argv[2] || 8765);
http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split("?")[0]), f = path.join(root, u === "/" ? "index.html" : u);
  if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end("not found"); return; } r.writeHead(200, { "Content-Type": types[path.extname(f)] || "text/plain", "Cache-Control": "no-store" }); r.end(d); });
}).listen(port, "127.0.0.1", () => console.log("Loop Builder: http://127.0.0.1:" + port + "/"));
