// deck_lint.js <deck.dck | folder>... [--owned <owned json>] [--list]
// Yes/no checks on many built decks at once, so builder problems are ranked by how many decks show them (Seth 2026-12-20:
// "going deck by deck is pretty darn slow"). Reads each .dck and, when present, the build log beside it (same name, .log:
// app_build loop report lines "loop SHORT <part>: fed / target"). Card text and types come from the owned Scryfall json.
// Each check is a text-pattern reading: a flag says "look here", not "this is wrong". Calibrate a check by hand-reading a
// few flagged decks before trusting its count (2026-12-20: a "type the deck lacks" read flagged Thrumming Hivepool, which
// makes its own Slivers; the typal check below skips cards that make the type themselves).
// Prints: per check, decks flagged out of decks read (bar chart), then with --list the flagged decks and the cards behind it.
const fs = require("fs");
const path = require("path");
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const ownedFile = opt("--owned", path.join(__dirname, "../forge-sim/work/owned_dec16.json"));
const list = args.includes("--list"); if (list) args.splice(args.indexOf("--list"), 1);
if (!args.length) { console.error("usage: node deck_lint.js <deck.dck | folder>... [--owned file] [--list]"); process.exit(1); }

const owned = JSON.parse(fs.readFileSync(ownedFile, "utf8"));
const byName = new Map();
for (const c of owned) { if (!byName.has(c.name)) byName.set(c.name, c); const f = c.name.split(" // ")[0]; if (!byName.has(f)) byName.set(f, c); }
const textOf = (c) => (c.oracle_text || (c.card_faces || []).map((f) => f.oracle_text).join("\n") || "").replace(/\([^)]*\)/g, "");
const typeOf = (c) => (c.type_line || (c.card_faces || [])[0]?.type_line || "");
const isLand = (c) => /\bLand\b/.test(typeOf(c).split("//")[0]) && !/Creature/.test(typeOf(c));
const inColors = (c, cols) => (c.color_identity || []).every((x) => cols.includes(x));

const WIPE = /(?:destroy|exile) all (?:other )?(?:nonland permanents|creatures|nontoken creatures|non[a-z]+ creatures)|all creatures get -\d|deals? \d+ damage to each creature|each player sacrifices (?:all|[a-z]+) creatures|return all (?:nonland permanents|creatures) to/i;
const ANSWER = /(?:destroy|exile) (?:up to (?:one|two|three) )?(?:another )?target (?:attacking |blocking |tapped |nonland |non\w+ )*(?:creature|permanent|nonland permanent)|deals? (?:\d+|x|damage equal to [^.]*) damage to (?:any target|target creature|up to one target creature|another target creature)|target creature (?:an opponent controls )?gets -\d|fights? (?:target|up to one target|another target)|return target (?:creature|nonland permanent)[^.]*to (?:its|their) owner's hand|each opponent sacrifices|target (?:player|opponent) sacrifices a creature|counter target (?:spell|creature)|put target (?:creature|nonland permanent)[^.]* on (?:the )?(?:top|bottom)|enchanted creature can't attack or block/i;

const decks = [];
for (const a of args) {
  const st = fs.statSync(a);
  const files = st.isDirectory() ? fs.readdirSync(a).filter((f) => f.endsWith(".dck")).map((f) => path.join(a, f)) : [a];
  for (const f of files) decks.push(f);
}

const CHECKS = {
  "no wipe, colors own one": (d) => d.wipes.length ? null : d.ownedWipes ? `0 wipes; owned in colors: ${d.ownedWipes}` : null,
  "under 5 creature answers": (d) => d.answers.length < 5 ? `${d.answers.length}: ${d.answers.join(", ")}` : null,
  "draw 3+ under the Loop target": (d) => d.loop.draw && d.loop.draw.target - d.loop.draw.fed >= 3 ? `${d.loop.draw.fed} / ${d.loop.draw.target}` : null,
  "ramp under the Loop target": (d) => d.loop.ramp && d.loop.ramp.fed < d.loop.ramp.target - 0.5 ? `${d.loop.ramp.fed} / ${d.loop.ramp.target}` : null,
  "commander need short": (d) => d.loop.cmd.length ? d.loop.cmd.join("; ") : null,
  "text that names other cards": (d) => { const x = d.cards.filter((c) => /\b(?:card|creature|land|permanent)s? named (?!~)/i.test(c.t.replace(new RegExp(esc(c.name), "g"), "~"))).map((c) => c.name); return x.length ? x.join(", ") : null; },
  "dungeon payoff, little venture": (d) => { const pay = d.cards.filter((c) => /room abilities|complete(?:d)? a dungeon|dungeons? you own/i.test(c.t)).map((c) => c.name); const ven = d.cards.filter((c) => /venture into the dungeon|take the initiative|the initiative/i.test(c.t)).length; return pay.length && ven < 3 ? `${pay.join(", ")} (venture cards: ${ven})` : null; },
  "typal payoff, type under 3": (d) => { const x = []; for (const c of d.cards) { for (const m of c.t.matchAll(/\b(?:other|another) ([A-Z][a-z]+?)s? (?:creatures )?you control (?:get|have|enters?|dies|attacks)/g)) { const ty = m[1]; if (["Creature", "Nontoken", "Token", "Legendary", "Artifact", "Enchantment", "Tapped", "Attacking"].includes(ty)) continue; if (new RegExp("create[^.]*\\b" + ty, "i").test(c.t)) continue; const n = d.cards.filter((y) => y !== c && (new RegExp("\\b" + ty).test(y.type) || new RegExp("create[^.]*\\b" + ty, "i").test(y.t))).length; if (n < 3) x.push(`${c.name} (${ty}: ${n})`); } } return x.length ? x.join(", ") : null; },
  "same static on 4+ cards": (d) => { const g = {}; for (const c of d.cards) for (const l of c.t.split("\n")) { const k = l.replace(new RegExp(esc(c.name), "g"), "~").trim().toLowerCase(); if (/^(?:each |other |creatures |)[a-z ]*you control[^.]*(?:have|has|get|gets) [^.]*\.$/.test(k) && k.length < 90) (g[k] = g[k] || []).push(c.name); } const x = Object.entries(g).filter(([, v]) => v.length >= 4); return x.length ? x.map(([k, v]) => `${v.length}x "${k}"`).join("; ") : null; },
  "attack payoffs, few bodies": (d) => { const pay = d.cards.filter((c) => !c.cmd && /whenever [^.]*(?:attacks|deals combat damage to a player)/i.test(c.t) && !/whenever (?:~|this creature|enchanted|equipped)/i.test(c.t.replace(new RegExp(esc(c.name), "g"), "~"))).map((c) => c.name); return pay.length >= 4 && d.bodies < 18 ? `${pay.length} payoffs, ${d.bodies} creatures/token makers: ${pay.slice(0, 6).join(", ")}` : null; },
  "own forced-attack drawbacks 2+": (d) => { const x = d.cards.filter((c) => /(?:this creature|~) attacks each (?:combat|turn) if able/i.test(c.t.replace(new RegExp(esc(c.name), "g"), "~"))).map((c) => c.name); return x.length >= 2 ? x.join(", ") : null; },
  "top-heavy (9+ cards at 6+ MV)": (d) => { const x = d.cards.filter((c) => !c.cmd && c.mv >= 6); return x.length >= 9 ? `${x.length}: ${x.map((c) => c.name).slice(0, 8).join(", ")}` : null; },
  "under 36 lands": (d) => d.lands < 36 ? `${d.lands}` : null,
};
const esc = (s) => s.split(" // ")[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const results = [];
for (const f of decks) {
  const txt = fs.readFileSync(f, "utf8").split("\n");
  let section = "", name = path.basename(f, ".dck");
  const cards = []; let lands = 0, missing = 0;
  for (const raw of txt) {
    const line = raw.trim();
    const s = line.match(/^\[(.*)\]$/); if (s) { section = s[1].toLowerCase(); continue; }
    if (/^Name=/.test(line)) { name = line.slice(5); continue; }
    const m = line.match(/^(\d+)\s+(.+)$/); if (!m) continue;
    const c = byName.get(m[2].split("|")[0].trim()); if (!c) { missing++; continue; }
    if (isLand(c)) { lands += +m[1]; continue; }
    cards.push({ name: c.name, t: textOf(c), type: typeOf(c), mv: c.cmc || 0, cmd: section === "commander", ci: c.color_identity || [] });
  }
  const cmd = cards.find((c) => c.cmd);
  const cols = cmd ? cmd.ci : [];
  const d = { file: f, name, cards, lands, missing };
  d.wipes = cards.filter((c) => WIPE.test(c.t)).map((c) => c.name);
  d.answers = cards.filter((c) => !c.cmd && ANSWER.test(c.t)).map((c) => c.name);
  d.bodies = cards.filter((c) => !c.cmd && (/Creature/.test(c.type) || /create[^.]*creature token/i.test(c.t))).length;
  d.ownedWipes = new Set(owned.filter((c) => !isLand(c) && (c.cmc || 0) <= 6 && inColors(c, cols) && WIPE.test(textOf(c))).map((c) => c.name)).size;
  d.loop = { cmd: [] };
  const log = f.replace(/\.dck$/, ".log");
  if (fs.existsSync(log)) for (const l of fs.readFileSync(log, "utf8").split("\n")) {
    const m = l.match(/loop (?:SHORT|ok)\s+(.+?): ([\d.]+) \/ ([\d.]+)/); if (!m) continue;
    const row = { fed: +m[2], target: +m[3] };
    if (m[1] === "card draw") d.loop.draw = row; else if (m[1] === "ramp") d.loop.ramp = row;
    else if (/ needs /.test(m[1]) && !/^feeders/.test(m[1]) && row.fed < row.target) d.loop.cmd.push(`${m[1]} ${row.fed}/${row.target}`);
  }
  d.flags = {};
  for (const [k, fn] of Object.entries(CHECKS)) { const r = fn(d); if (r) d.flags[k] = r; }
  results.push(d);
}

const N = results.length;
console.log(`deck_lint: ${N} decks (${results.filter((d) => d.missing).length} with cards missing from the owned json)`);
const rows = Object.keys(CHECKS).map((k) => [k, results.filter((d) => d.flags[k]).length]).sort((a, b) => b[1] - a[1]);
const w = Math.max(...rows.map(([k]) => k.length));
for (const [k, n] of rows) console.log(`${k.padEnd(w)} ${String(n).padStart(3)}/${N} |${"#".repeat(Math.round((n / Math.max(1, N)) * 40))}`);
if (list) for (const [k] of rows) {
  const hit = results.filter((d) => d.flags[k]); if (!hit.length) continue;
  console.log(`\n== ${k}`);
  for (const d of hit) console.log(`  ${d.name.split(",")[0]}: ${String(d.flags[k]).slice(0, 220)}`);
}
