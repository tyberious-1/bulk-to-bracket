#!/bin/bash
# Writes the text summaries to commit back (run from the repo root): no logs, no friend deck lists.
# Usage: bash .../summarize.sh <SET>   (ALOOP, AMAIN or CLOOP)
H=dev/tools/forge-sim/handoff/2026-12-14; W=dev/tools/forge-sim/work; F=dev/tools/forge-sim; SET="$1"
mkdir -p $H/results; OUT=$H/results/$SET.txt
logs=$(ls $W/pod14_${SET}_*.txt 2>/dev/null); [ -z "$logs" ] && { echo "no logs for $SET"; exit 1; }
{ echo "# $SET pods vs friend decks, $(date '+%Y-%m-%d %H:%M'), $(echo $logs | wc -w) logs, FORGE_OPTS=${FORGE_OPTS:-default}"
  echo "## synergy.js (per log; one row per deck)"
  for l in $logs; do echo "### $(basename $l)"; node $F/synergy.js $l; done
  echo "## parse.js (per log)"
  for l in $logs; do echo "### $(basename $l)"; node $F/parse.js $l; done
  echo "## removal_targets.js (pooled)"
  node $F/removal_targets.js $logs
} > $OUT 2>&1
echo "wrote $OUT ($(wc -l < $OUT) lines)"
