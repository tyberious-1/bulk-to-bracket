#!/bin/bash
# Writes the pod job files (run from the repo root). Opponents: your three friend decks, names as in work/decks.
# Usage: bash .../make_jobs.sh <Picard.dck> <FFX.dck> <Tellah.dck> [games per deck, default 4]
H=dev/tools/forge-sim/handoff/2026-12-14; W=dev/tools/forge-sim/work
P="$1"; F="$2"; T="$3"; G="${4:-4}"
for set in ALOOP AMAIN CLOOP FLOOP; do
  : > $H/jobs_$set.txt
  for d in $(ls $W/decks | grep "^${set}_"); do b=${d%.dck}; echo "$G $W/pod14_${b}.txt $d $P $F $T" >> $H/jobs_$set.txt; done
  echo "$set: $(wc -l < $H/jobs_$set.txt) jobs"
done
