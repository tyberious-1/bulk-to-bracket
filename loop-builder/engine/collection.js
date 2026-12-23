// collection.js: read a ManaBox CSV export (browser and node). parseCsv(text, opts) -> [{ name, qty, rarity, binder, binderType }]
// Rows count when their Binder Type is "binder" (or the column is missing); deck rows only with opts.decks; wish lists never.
// Binders named in opts.skipBinders (default: "temp out") are left out.
(function (root) {
  function splitCsv(text) {
    const rows = []; let row = [], cur = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === ",") { row.push(cur); cur = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.length > 1 || row[0] !== "") rows.push(row); row = []; }
      else cur += ch;
    }
    if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }
  function parseCsv(text, opts) {
    opts = opts || {}; const skip = (opts.skipBinders || ["temp out"]).map((s) => s.toLowerCase());
    const rows = splitCsv(text); const head = rows.shift().map((h) => h.trim().toLowerCase());
    const ix = (n) => head.indexOf(n), iName = ix("name"), iQty = ix("quantity"), iRar = ix("rarity"), iB = ix("binder name"), iT = ix("binder type");
    if (iName < 0) throw new Error("This does not look like a ManaBox export (no Name column).");
    const out = [];
    for (const r of rows) {
      const type = iT >= 0 ? (r[iT] || "").trim().toLowerCase() : "binder", binder = iB >= 0 ? (r[iB] || "").trim() : "";
      if (type === "list" && !opts.keepLists) continue; if (type === "deck" && !opts.decks) continue; if (skip.includes(binder.toLowerCase())) continue;
      out.push({ name: r[iName].split(" // ")[0].trim(), fullName: r[iName].trim(), qty: Number(r[iQty]) || 1, rarity: (r[iRar] || "").toLowerCase(), binder, binderType: type });
    }
    return out;
  }
  // every row, unfiltered, so the page can list binders and let the player choose; then pick rows with filterRows
  function parseAll(text) { return parseCsv(text, { decks: true, skipBinders: [], keepLists: true }); }
  function filterRows(rows, o) { o = o || {}; const off = new Set((o.offBinders || []).map((x) => x.toLowerCase())); return rows.filter((r) => r.binderType !== "list" && (r.binderType !== "deck" || o.decks) && !off.has((r.binder || "").toLowerCase())); }
  const api = { parseCsv, parseAll, filterRows };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LoopCollection = api;
})(typeof window !== "undefined" ? window : globalThis);
