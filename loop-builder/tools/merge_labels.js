// merge_labels.js <labels dir>: for every out_NNN.txt (in the dir and its b/ subdir) check it against its in_NNN.txt (same count, same card names, parses),
// then write all_records.txt (the good records) and redo.txt (names of cards in bad batches). Prints one line per batch.
const fs = require("fs"), path = require("path"), Sim = require("../engine/sim.js");
const dir = process.argv[2], good = [], redo = [];
for (const sub of [".", "b"]) {
  const d = path.join(dir, sub); if (!fs.existsSync(d)) continue;
  for (const f of fs.readdirSync(d).filter((x) => /^out_\d+\.txt$/.test(x)).sort()) {
    const inp = fs.readFileSync(path.join(d, f.replace("out_", "in_")), "utf8").split("\n").filter(Boolean).map((l) => l.split(" | ")[0].trim());
    const out = fs.readFileSync(path.join(d, f), "utf8").split("\n").filter((l) => l.trim() && l[0] !== "#");
    const byName = new Map(out.map((l) => [l.split("|")[0].trim(), l]));
    let ok = 0, bad = 0;
    for (const n of inp) {
      const l = byName.get(n);
      let fine = !!l && l.split("|").length === 4;
      if (fine) { try { Sim.parseRecords(l); } catch (e) { fine = false; } }
      if (fine) { good.push(l); ok++; } else { redo.push(n); bad++; }
    }
    console.log(`${sub}/${f}: in ${inp.length} out ${out.length} good ${ok} bad ${bad}`);
  }
}
fs.writeFileSync(path.join(dir, "all_records.txt"), good.join("\n") + "\n"); fs.writeFileSync(path.join(dir, "redo.txt"), redo.join("\n") + "\n");
console.log("good records", good.length, "to redo", redo.length);
