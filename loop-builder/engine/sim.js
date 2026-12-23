// Goldfish simulator over hand-read card records (loop-builder, 2026-12-21).
// Plays one deck alone (no opponent board) turn by turn and counts what its loop does: spells cast, cards drawn, tokens made, damage dealt.
// Records come from records.js (parse of data/records_*.txt). Nothing here knows card names; every effect is data.
(function (root) {
  "use strict";

  // ---- records ----
  const TYPE_LETTERS = { C: "creature", A: "artifact", E: "enchantment", W: "planeswalker", I: "instant", S: "sorcery" };

  function parseOut(s) {
    const [body, cond] = s.split("@");
    const p = body.split(":");
    const o = { kind: p[0], args: p.slice(1), cond: cond || "" };
    return o;
  }
  function parseOuts(s) { return s.split(",").filter(Boolean).map(parseOut); }

  function parseLine(line) {
    const parts = line.split("|");
    if (parts.length < 3) return null;
    const rec = { name: parts[0].trim(), mv: Number(parts[1]), types: new Set([...(parts[2] || "")].map((c) => TYPE_LETTERS[c]).filter(Boolean)),
      power: 0, on: [], upk: [], cmb: [], etb: [], res: [], hit: [], tapMana: 0, red: {}, hasteAll: false, stay: false, cost: null, listed: true, pips: {} };
    for (const item of (parts[3] || "").split(";").map((x) => x.trim()).filter(Boolean)) {
      const i = item.indexOf(":");
      const key = i < 0 ? item : item.slice(0, i), val = i < 0 ? "" : item.slice(i + 1);
      if (key === "p") rec.power = Number(val);
      else if (key === "on") { const [ev, outs] = val.split(">"); rec.on.push({ ev, outs: parseOuts(outs) }); }
      else if (key === "upk" || key === "cmb" || key === "etb" || key === "res") rec[key].push(...parseOuts(val));
      else if (key === "hit") { const [kind, outs] = val.split(">"); rec.hit.push({ kind, outs: parseOuts(outs) }); }
      else if (key === "tap") rec.tapMana = Number(val.split(":")[1]);
      else if (key === "red") { const [kind, n] = val.split(":"); rec.red[kind] = Number(n); rec.hasRed = true; }
      else if (key === "haste") { if (val === "self") rec.hasteSelf = true; else rec.hasteAll = true; }
      else if (key === "act") { const k = val.indexOf(":"); rec.act = rec.act || []; rec.act.push({ cost: Number(val.slice(0, k).replace(/f/g, "")), food: /f/.test(val.slice(0, k)), outs: parseOuts(val.slice(k + 1)) }); }
      else if (key === "stay") rec.stay = true;
      else if (key === "cost") rec.cost = Number(val);
      else if (key === "dbl") { if (val === "art") rec.dblArt = true; else if (val === "enter") rec.dblEnter = true; else if (val === "cast.is") rec.dblCastIs = true; else if (val === "cast.cre") rec.dblCastCre = true; }
      else if (key === "pa") rec.pa = Number(val);
      else if (key === "anth") rec.anth = Number(val);
      else if (key === "anthT") rec.anthT = Number(val);
    }
    return rec;
  }

  function parseRecords(text) {
    const out = new Map();
    for (const line of text.split("\n")) {
      if (!line.trim() || line.startsWith("#")) continue;
      const r = parseLine(line);
      if (r) out.set(r.name, r);
    }
    return out;
  }

  // a plain record for a card nobody has read: its type and mana value only
  function pipsOf(manaCost) {
    const p = {};
    for (const m of String(manaCost || "").matchAll(/\{([^}]+)\}/g)) {
      const s = m[1];
      if (/^[WUBRG]$/.test(s)) p[s] = (p[s] || 0) + 1;
      else if (/^[WUBRG]\/[WUBRG]$/.test(s)) { const k = "h" + s; p[k] = (p[k] || 0) + 1; }
    }
    return p;
  }
  function plainRecord(name, mv, typeLine, power, extra) {
    extra = extra || {};
    const t = String(typeLine || "");
    const types = new Set();
    for (const [w, n] of [["Creature", "creature"], ["Artifact", "artifact"], ["Enchantment", "enchantment"], ["Planeswalker", "planeswalker"], ["Instant", "instant"], ["Sorcery", "sorcery"], ["Land", "land"]]) if (t.split("—")[0].includes(w)) types.add(n);
    const oracle = String(extra.oracle || "").replace(/\([^)]*\)/g, "");
    const rec = { name, mv: Number(mv) || 0, types, power: types.has("creature") ? Number(power) || 0 : 0, on: [], upk: [], cmb: [], etb: [], res: [], hit: [], tapMana: 0, red: {}, hasteAll: false, stay: false, cost: null, listed: false, pips: pipsOf(extra.mana_cost) };
    if (types.has("land")) {
      // read the land's own mana lines: only an ability whose whole cost is {T} (or {T} plus life) counts; filter lands ({1},{T}) and energy lands make no new colour
      const got = new Set(); let any = false;
      for (const line of oracle.split("\n")) {
        const m = line.match(/^(.*?):\s*Add (.*)$/); if (!m) continue;
        if (!/^\{T\}(?:, Pay \d+ life)?$/i.test(m[1].trim()) || /Activate only|Spend this mana only|among/i.test(m[2])) continue;
        const add = m[2].split(/\.\s/)[0];
        if (/any (?:one )?(?:color|type)|commander's color identity|could produce/i.test(add)) any = true;
        for (const x of add.matchAll(/\{([WUBRGC])\}/g)) got.add(x[1]);
      }
      const fromScry = (extra.produced_mana && extra.produced_mana.length ? extra.produced_mana : ["C"]).filter((c) => /^[WUBRGC]$/.test(c));
      const parsed = any ? ["W", "U", "B", "R", "G"] : [...got];
      const fetch = /Search your library for (?:a|up to one) (?:basic land|land card)/i.test(oracle);
      rec.produces = parsed.length ? parsed : (/:\s*Add /.test(oracle) ? ["C"] : fetch ? ["W", "U", "B", "R", "G"] : fromScry);
      const condTapped = /enters (?:the battlefield )?tapped/i.test(oracle) && !/unless|if you control|you may pay|if you have/i.test(oracle);
      rec.tappedLand = condTapped || (fetch && !/four or more/i.test(oracle));
    }
    return rec;
  }

  // ---- random numbers (seeded, so two decks can be compared on the same shuffles) ----
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shuffle(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---- one game ----
  // deck: array of records, lands included as { types: Set(["land"]) }. Returns per-turn stats.
  function playGame(deck, seed, opts = {}) {
    const R = rng(seed), TURNS = opts.turns || 8;
    const lib = shuffle(deck.slice(), R);
    const hand = lib.splice(0, 7);
    const bf = []; // permanents: { rec, power, sick, token }
    let turnNow = 0; const landRecs = []; let cmdTrigs = 0, trigs = 0, ncCast = 0, cmdrTurn = 0, lands = 0, oppLife = 40, drawn = 0, cast = 0, tokensMade = 0, dmgTotal = 0, freeCasts = 0;
    const cmdr = opts.commander || null, cmdr2 = opts.commander2 || null; let cmdrOut = false, cmdr2Out = false; const isCmdr = (r) => r === cmdr || r === cmdr2;
    const byTurn = [];
    let castIsThisTurn = false, drawsThisTurn = 0, freeThisTurn = 0;

    const draw = (n) => { for (let i = 0; i < n; i++) { if (lib.length && drawsThisTurn < 10) { /* no real turn draws more than about ten */ hand.push(lib.shift()); drawn++; drawsThisTurn++; } } };
    const isLand = (r) => r.types.has("land");
    const controlsArtifact = () => bf.some((p) => p.rec.types.has("artifact") || p.art);
    const manaRocks = () => bf.reduce((s, p) => s + (p.rec.tapMana ? (p.rec.name === "Vivi Ornitier" ? Math.max(1, p.power) : p.rec.tapMana) : 0), 0);
    const redList = [];   // permanents that cut costs (tokens never do), so the sum never walks a board of hundreds of tokens
    const reduce = (r, kind) => { let v = 0; for (const p of redList) v += p.rec.red[kind] || 0; return v; };
    // can the coloured sources pay each pip? greedy match, scarce colours first (a land makes one colour)
    const colorOk = (r, pool) => {
      if (!pool.srcs) return true;
      const need = []; for (const k in r.pips || {}) { if (k.length === 1) for (let i = 0; i < r.pips[k]; i++) need.push([k]); else { const [a, b] = k.slice(1).split("/"); for (let i = 0; i < r.pips[k]; i++) need.push([a, b]); } }
      if (!need.length) return true;
      const used = new Array(pool.srcs.length).fill(false);
      need.sort((x, y) => x.length - y.length);
      for (const opt of need) { let ok = false; for (let i = 0; i < pool.srcs.length && !ok; i++) if (!used[i] && opt.some((k) => pool.srcs[i].includes(k))) { used[i] = true; ok = true; } if (!ok) return false; }
      return true;
    };
    const costOf = (r) => {
      let c = r.cost != null ? r.cost : r.mv;
      if (c <= 0) return c;
      if (r.types.has("instant") || r.types.has("sorcery")) c -= reduce(r, "is");
      if (!r.types.has("creature")) c -= reduce(r, "nc");
      if (r.types.has("artifact")) c -= reduce(r, "art");
      return Math.max(1, c);
    };

    const condOk = (cond, ctx) => {
      if (!cond) return true;
      if (cond === "art") return controlsArtifact();
      if (cond === "is") return castIsThisTurn;
      const m = /^([sm])(\d+)$/.exec(cond);
      if (m) return (m[1] === "s" ? ctx.spent : ctx.mv) >= Number(m[2]);
      return true;
    };
    const artCount = () => bf.filter((p) => p.art || p.rec.types.has("artifact")).length;
    const num = (v, ctx) => (v === "X" ? ctx.spent : v === "M" ? ctx.mv : v === "A" ? artCount() : Number(v));
    const fireEnter = (kind, n, pool, depth) => {
      depth = (depth || 0) + 1; if (depth > 4) return;   // a trigger that makes what it triggers on would never stop
      for (const p of bf.slice()) for (const tr of p.rec.on) if (tr.ev === "enter." + kind) for (let k = 0; k < n; k++) run(tr.outs, { src: p, spent: 0, mv: 0, pool, depth });
    };

    const fireSac = (n, pool, depth) => {
      depth = (depth || 0) + 1; if (depth > 4) return;
      for (const p of bf.slice()) for (const tr of p.rec.on) if (tr.ev === "sac.food") for (let k = 0; k < n; k++) { trigs++; if (isCmdr(p.rec)) cmdTrigs++; run(tr.outs, { src: p, spent: 0, mv: 0, pool, depth }); }
    };
    function run(outs, ctx) {
      for (const o of outs) {
        if (!condOk(o.cond, ctx)) continue;
        const a = o.args;
        switch (o.kind) {
          case "tok": {
            const n = Math.max(0, Math.min(num(a[0], ctx), 160 - bf.length)), pw = num(a[1], ctx), fl = a[2] || "";   // a board has limits: 160 permanents

            const mkTok = () => bf.push({ rec: TOKEN, power: pw, sick: !(fl.includes("h") || bf.some((p) => p.rec.hasteAll)), token: true, art: fl.includes("a"), temp: fl.includes("e") });
            for (let i = 0; i < n; i++) mkTok();
            let made = n;
            if (fl.includes("a") && n > 0 && bf.some((p) => p.rec.dblArt)) { mkTok(); made++; }
            tokensMade += made;
            if (made > 0) fireEnter("tok", 1, ctx.pool, ctx.depth);
            if (fl.includes("a")) fireEnter("art", made, ctx.pool, ctx.depth);
            break;
          }
          case "food": { const n = num(a[0], ctx); foods += n; if (n > 0) { fireEnter("tok", 1, ctx.pool, ctx.depth); fireEnter("art", n, ctx.pool, ctx.depth); } break; }
          case "draw": draw(num(a[0], ctx)); break;
          case "drawnet": draw(Math.max(0, num(a[0], ctx) - Number(a[1]))); break;
          case "mana": ctx.pool.mana += num(a[0], ctx); break;
          case "dmg": oppLife -= num(a[0], ctx); dmgTotal += num(a[0], ctx); break;
          case "grow": if (ctx.src) ctx.src.power += num(a[0], ctx); break;
          case "selfpump": if (ctx.src) ctx.src.tmp = (ctx.src.tmp || 0) + num(a[0], ctx); break;
          case "team": teamPump += num(a[0], ctx); break;
          case "free": {
            // cast n random nonland cards from the top of the library for free (cascade, Capstone, Plargg)
            const n = Number(a[0]), max = Number(a[1]);
            for (let k = 0; k < n && ctx.depth < 3 && freeThisTurn < 6; k++) { freeThisTurn++;
              const i = lib.findIndex((c) => !isLand(c) && c.mv <= max);
              if (i < 0) break;
              const [c] = lib.splice(i, 1);
              freeCasts++;
              castSpell(c, 0, ctx.pool, ctx.depth + 1);
            }
            break;
          }
        }
      }
    }

    let teamPump = 0, foods = 0;
    const TOKEN = { name: "token", mv: 0, types: new Set(["creature"]), on: [], upk: [], cmb: [], etb: [], res: [], hit: [], tapMana: 0, red: {}, hasteAll: false };

    function fireCast(r, spent, pool, depth) {
      const nc = !r.types.has("creature"), is = r.types.has("instant") || r.types.has("sorcery"), art = r.types.has("artifact");
      if (is) castIsThisTurn = true;
      const ctx0 = { spent, mv: r.mv, pool, depth };
      for (const p of bf.slice()) {
        for (const t of p.rec.on) {
          const ok = t.ev === "cast.any" || (t.ev === "cast.nc" && nc) || (t.ev === "cast.is" && is) || (t.ev === "cast.art" && art);
          if (ok) {
            const times = 1 + (is && bf.some((q) => q.rec.dblCastIs) ? 1 : 0) + (p.rec.types.has("creature") && bf.some((q) => q.rec.dblCastCre) ? 1 : 0);
            for (let k = 0; k < times; k++) { trigs++; if (isCmdr(p.rec)) cmdTrigs++; run(t.outs, Object.assign({ src: p }, ctx0)); }
          }
        }
      }
    }

    function castSpell(r, spent, pool, depth) {
      cast++; if (!r.types.has("creature")) ncCast++; if (isCmdr(r) && !cmdrTurn) cmdrTurn = turnNow;
      fireCast(r, spent, pool, depth);
      const ctx = { spent, mv: r.mv, pool, depth, src: null };
      if (r.types.has("creature") || r.types.has("artifact") || r.types.has("enchantment") || r.types.has("planeswalker") || r.stay) {
        const perm = { rec: r, power: r.power, sick: !r.hasteAll && !r.hasteSelf && !bf.some((p) => p.rec.hasteAll), token: false };
        bf.push(perm); if (r.hasRed) redList.push(perm);
        ctx.src = perm;
        for (let k = 0, times = bf.some((p) => p.rec.dblEnter) && (r.types.has("artifact") || r.types.has("creature")) ? 2 : 1; k < times; k++) run(r.etb, ctx);
        if (r.types.has("artifact")) fireEnter("art", 1, pool, depth);
        run(r.res, ctx);
      } else {
        run(r.res, ctx);
      }
    }

    for (let turn = 1; turn <= TURNS; turn++) { turnNow = turn;
      teamPump = 0; castIsThisTurn = false; drawsThisTurn = 0; freeThisTurn = 0;
      // upkeep
      const pool = { mana: 0 };
      for (const p of bf.slice()) if (p.rec.upk.length) run(p.rec.upk, { spent: 0, mv: 0, pool, depth: 0, src: p });
      draw(1);
      // land drop: with colours on, play the land that fixes a colour the hand needs, else an untapped one; tapped lands add no mana this turn
      let li = -1, newTapped = 0;
      if (opts.colors) {
        const need = {}; for (const c of hand) for (const k in c.pips || {}) need[k] = Math.max(need[k] || 0, c.pips[k]);
        const have = (k) => landRecs.filter((l) => l.produces.includes(k)).length;
        let best = -Infinity;
        hand.forEach((c, i) => { if (!isLand(c)) return; const gap = Object.keys(need).filter((k) => c.produces.includes(k) && have(k) < need[k]).length; const s = gap * 10 + (c.tappedLand ? -4 : 0) + c.produces.length; if (s > best) { best = s; li = i; } });
      } else li = hand.findIndex(isLand);
      if (li >= 0) { const l = hand.splice(li, 1)[0]; lands++; if (opts.colors) { landRecs.push(l); if (l.tappedLand) newTapped = 1; } }
      pool.mana += lands - newTapped + manaRocks();
      pool.srcs = opts.colors ? landRecs.filter((l, i) => !(newTapped && i === landRecs.length - 1)).map((l) => l.produces).concat(Array.from({ length: bf.filter((p) => p.rec.tapMana).length }, () => ["W", "U", "B", "R", "G"])) : null;
      // main phase: rocks first, then engines, then draw and free spells, then the rest by cost
      const prio = (r) => (r.tapMana ? 0 : r.on.length || r.upk.length || r.cmb.length || r.hasteAll ? 1 : r.res.some((o) => o.kind === "draw" || o.kind === "free" || o.kind === "mana") ? 2 : 3);
      let progress = true;
      while (progress) {
        progress = false;
        const options = [...hand.filter((c) => !isLand(c)), ...(cmdr && !cmdrOut ? [cmdr] : []), ...(cmdr2 && !cmdr2Out ? [cmdr2] : [])].filter((c) => costOf(c) <= pool.mana && colorOk(c, pool)).sort((x, y) => prio(x) - prio(y) || costOf(x) - costOf(y));
        if (options.length) {
          const c = options[0];
          if (c === cmdr) cmdrOut = true; else if (c === cmdr2) cmdr2Out = true; else hand.splice(hand.indexOf(c), 1);
          const cost = costOf(c);
          pool.mana -= cost;
          castSpell(c, cost, pool, 0);
          progress = true;
        }
      }
      // activated abilities that cost mana (Foundry, Whirlermaker): once each, with what is left
      for (const p of bf.slice()) for (const a of p.rec.act || []) if (pool.mana >= a.cost && (!a.food || foods > 0)) { pool.mana -= a.cost; if (a.food) { foods--; fireSac(1, pool, 0); } run(a.outs, { spent: a.cost, mv: 0, pool, depth: 0, src: p }); }
      // every Food can be sacrificed for {2}: do it with leftover mana when a permanent cares
      if (bf.some((p) => p.rec.on.some((t) => t.ev === "sac.food"))) while (foods > 0 && pool.mana >= 2) { pool.mana -= 2; foods--; fireSac(1, pool, 0); }
      // combat
      for (const p of bf.slice()) if (p.rec.cmb.length) run(p.rec.cmb, { spent: 0, mv: 0, pool, depth: 0, src: p });
      let dmg = 0, hitTok = 0, hitArt = 0, hitCre = 0;
      for (const p of bf) {
        if (p.sick || (p.rec.types && !p.rec.types.has("creature") && !p.token)) continue;
        if (p.rec !== TOKEN && !p.rec.types.has("creature")) continue;
        const others = bf.filter((q) => q !== p);
        const bonus = others.reduce((s, q) => s + (q.rec.anth || 0) + (p.token && p.art ? q.rec.anthT || 0 : 0), 0) + (p.rec.pa ? p.rec.pa * others.filter((q) => q.art || q.rec.types.has("artifact")).length : 0);
        const d = Math.max(0, p.power + (p.tmp || 0) + teamPump + bonus);
        if (d <= 0) continue;
        dmg += d; hitCre++;
        if (p.token) hitTok++;
        if (p.token ? p.art : p.rec.types.has("artifact")) hitArt++;
      }
      oppLife -= dmg; dmgTotal += dmg;
      for (const p of bf.slice()) {
        for (const h of p.rec.hit) {
          const times = h.kind === "tok" ? hitTok : h.kind === "cre" ? hitCre : (hitArt > 0 ? 1 : 0);
          for (let k = 0; k < times; k++) run(h.outs, { spent: 0, mv: 0, pool, depth: 0, src: p });
        }
      }
      // end of turn
      for (let i = bf.length - 1; i >= 0; i--) { if (bf[i].temp) bf.splice(i, 1); else { bf[i].sick = false; bf[i].tmp = 0; } }
      byTurn.push({ turn, dmg: dmgTotal, drawn, cast, tokens: tokensMade, lands, free: freeCasts, trig: trigs, ctrig: cmdTrigs, nc: ncCast, cmdr: cmdrTurn ? 1 : 0, board: bf.filter((p) => p.token || p.rec.types.has("creature")).length });
    }
    return byTurn;
  }

  function evaluate(deck, games, seed0, opts) {
    const turns = (opts && opts.turns) || 8;
    const sum = Array.from({ length: turns }, () => ({ dmg: 0, drawn: 0, cast: 0, tokens: 0, free: 0, board: 0, trig: 0, ctrig: 0, nc: 0, cmdr: 0 }));
    for (let g = 0; g < games; g++) {
      const t = playGame(deck, (seed0 || 1) * 1000003 + g, opts);
      t.forEach((x, i) => { for (const k of Object.keys(sum[i])) sum[i][k] += x[k]; });
    }
    return sum.map((s, i) => { const o = { turn: i + 1 }; for (const k of Object.keys(s)) o[k] = +(s[k] / games).toFixed(2); return o; });
  }

  const api = { parseRecords, plainRecord, pipsOf, playGame, evaluate };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LoopSim = api;
})(typeof window !== "undefined" ? window : globalThis);
