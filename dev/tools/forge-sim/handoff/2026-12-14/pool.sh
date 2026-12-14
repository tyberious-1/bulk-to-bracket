#!/bin/bash
# Job pool (run from the repo root): runs run_sim.sh jobs, at most SLOTS at once, the next one as soon as one ends.
# Job file lines: <games> <log> <deck> <deck> [<deck> <deck>]   Usage: bash .../pool.sh <jobs.txt> <slots> <progress file>
# Same AI settings as every 2026-12-13/14 run on Seth's main machine, so numbers are comparable.
export FORGE_OPTS="${FORGE_OPTS:--a Hardest Hardest Hardest Hardest -mc max -c 2400}" FORGE_XMX="${FORGE_XMX:-2560m}" FORGE_STALL="${FORGE_STALL:-1200}"
JOBS="$1"; SLOTS="${2:-4}"; PROG="$3"
while read -r g log decks; do
  [ -z "$g" ] && continue; case "$g" in \#*) continue;; esac
  [ -s "$log" ] && grep -q "Game Result" "$log" && continue   # finished earlier: lets you restart the pool
  while [ "$(jobs -rp | wc -l)" -ge "$SLOTS" ]; do sleep 20; done
  ( bash dev/tools/forge-sim/run_sim.sh "$g" "$log" $decks > /dev/null 2>&1; echo "done $(basename "$log") $(date +%H:%M)" >> "$PROG" ) &
done < "$JOBS"
wait; echo POOL_DONE >> "$PROG"
