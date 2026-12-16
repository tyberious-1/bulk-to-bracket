// loop_needs.js <card array json> [<name start>...|--names <json array file>] [--json]: what the Loop Build reads each card as
// needing (getMachineProfile().consumes, plus commander-only needs when the builder has them), beside what the center reader
// reads. The two readers are separate: a commander the center reader knows can still give the Loop nothing to fill. Also
// counts how many cards of the array feed each need at strength 1 or more. BTB_ROOT=<worktree> reads that tree's js/.
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = process.env.BTB_ROOT || path.resolve(__dirname, "../../..");
const harness = fs.readFileSync(path.join(root, "dev/tools/jxa-harness/build_harness.sh"), "utf8");
// the file list comes from build_harness.sh, never by hand (leaving out catalog-data.js silently unreads tribe lines)
const files = [...new Set(harness.match(/js\/[\w\/-]+\.js/g))].filter((f) => !/js\/(main|ui\/|state|dom)/.test(f));
const el = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => "" : el()), apply: () => el(), set: () => true });
const ctx = vm.createContext({ console, setTimeout, URL, URLSearchParams, document: el(), localStorage: { getItem: () => null, setItem() {} }, fetch: () => Promise.reject(new Error("offline")) });
ctx.window = ctx;
for (const f of files) { try { vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f }); } catch (e) { console.error("load " + f + ": " + e.message); } }
const R = vm.runInContext("({ getMachineProfile, machineFeeds, sanitizeCard, getCommanderCenter, getCardText, getCardAbilities, commanderNeeds: typeof loopCommanderNeeds === 'function' ? loopCommanderNeeds : null })", ctx);
function toCard(c) {
  const f = c.card_faces || [];
  return R.sanitizeCard({ name: c.name, type_line: c.type_line || (f[0] && f[0].type_line) || "", oracle_text: c.oracle_text || f.map((x) => x.oracle_text).filter(Boolean).join("\n"), cmc: c.cmc,
    power: c.power ?? (f[0] && f[0].power), toughness: c.toughness ?? (f[0] && f[0].toughness), raw: c });
}
const needsOf = (card) => (R.commanderNeeds ? R.commanderNeeds(card) : R.getMachineProfile(card).consumes);
const needLabel = (n) => (n.label || n.event + (n.filter && n.filter.length ? "(" + n.filter.join(" ") + ")" : "")) + (n.weight !== 1 ? "*" + (+n.weight).toFixed(2) : "");
function centerOf(c) {
  const texts = (c.oracle_text || (c.card_faces || []).map((f) => f.oracle_text).join("\n")).split("\n").filter(Boolean);
  return R.getCommanderCenter(texts).map((x) => [x.kind, x.measure, x.kw, x.type].filter(Boolean).join("/"));
}
module.exports = { R, ctx, toCard, needsOf, needLabel, centerOf };
if (require.main === module) {
  const args = process.argv.slice(2), json = args.includes("--json");
  const ni = args.indexOf("--names");
  const starts = ni >= 0 ? JSON.parse(fs.readFileSync(args[ni + 1], "utf8")) : args.slice(1).filter((a) => a !== "--json");
  const raw = JSON.parse(fs.readFileSync(args[0], "utf8"));
  const cards = raw.map(toCard);
  const pick = starts.length ? starts.map((s) => raw.findIndex((c) => c.name.startsWith(s))).filter((i) => i >= 0) : raw.map((_, i) => i);
  for (const i of pick) {
    const needs = needsOf(cards[i]).map((n) => ({ need: needLabel(n), feeders: cards.filter((p) => p !== cards[i] && (n.fit ? n.fit(p) : R.machineFeeds(p, n)) >= 1).length }));
    if (json) console.log(JSON.stringify({ name: raw[i].name, needs, center: centerOf(raw[i]) }));
    else console.log(raw[i].name + "\n  loop:   " + (needs.map((n) => n.need + " [" + n.feeders + " feeders]").join(", ") || "(nothing)") + "\n  center: " + (centerOf(raw[i]).join(", ") || "(nothing)"));
  }
}
