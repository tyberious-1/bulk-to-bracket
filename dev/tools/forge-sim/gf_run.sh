#!/bin/bash
# Forge goldfish: each deck plays <games> 1-on-1 games against work/decks/Goldfish.dck (Emrakul + 99 Wastes: it only plays
# lands), Hardest AI, real Forge rules. About 10 s a game plus 30 s start-up per deck, one small container (1200m heap).
# Usage (repo root): bash dev/tools/forge-sim/gf_run.sh <games> <deck.dck> [<deck.dck> ...]
# Logs: work/gf_<deck>.txt; then: node dev/tools/forge-sim/gf_parse.js dev/tools/forge-sim/work/gf_*.txt
N="$1"; shift
for d in "$@"; do
  b=$(basename "$d" .dck)
  FORGE_OPTS="-a Hardest Hardest -c 600" FORGE_XMX=1200m FORGE_STALL=300 FORGE_POLL=10 \
    bash dev/tools/forge-sim/run_sim.sh "$N" "dev/tools/forge-sim/work/gf_$b.txt" "$b.dck" Goldfish.dck > /dev/null 2>&1
done
node dev/tools/forge-sim/gf_parse.js $(for d in "$@"; do echo "dev/tools/forge-sim/work/gf_$(basename "$d" .dck).txt"; done)
