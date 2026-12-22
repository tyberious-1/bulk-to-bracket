#!/bin/bash
# loop.sh: YOU play Seth_Inspirit ("Counter Intelligence") against Picard, Tellah and Squirrels (Forge AI, Hardest), game after
# game, in a terminal. Run it in a real terminal (it reads your keyboard), from the repo root:
#   bash dev/tools/forge-sim/duel/loop.sh            play until you type quit
#   LOOP_ANSWERS=file bash .../loop.sh               read answers from a file instead of the keyboard (tests)
# Type answers as duel.sh describes: a number, "c <name>" cast, "t island,mountain" tap, "p<turn>" pass, "e<turn>" end turn,
# "r <name>" read a card, "s" state, "g" graveyards, "all" attack, "2>1" block, "-" none, "ai" let Forge choose, "quit" stop.
# Each finished game is saved for me to read: dev/tools/forge-sim/work/duel/games/loop_<time>.log and .replay.txt, plus one
# line in work/duel/games/loop_results.txt (game, winner, seed).
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; DUEL="$HERE/duel.sh"; PLAY="$HERE/play.sh"; G="$HERE/../work/duel/games"
OPPS=${LOOP_OPPS:-Friend_Picard,Friend_Tellah,Friend_Squirrels}; MINE=${LOOP_DECK:-Seth_Inspirit}
mkdir -p "$G"; n=0
[ -n "$LOOP_ANSWERS" ] && exec 3< "$LOOP_ANSWERS" || exec 3<&0
readline() { IFS= read -r -u 3 -p "> " line || { echo; line=quit; }; }
bash "$DUEL" stop >/dev/null 2>&1
while true; do
  n=$((n+1)); seed=$(( $(date +%s) % 100000 )); stamp=$(date +%m%d_%H%M%S)
  echo "=== Game $n: $MINE vs $OPPS (seed $seed) ==="
  out=$(bash "$DUEL" start "$MINE" "$OPPS" "$seed"); echo "$out" | tail -25
  while true; do
    echo "$out" | grep -qE "@@OVER|game ended or crashed" && break
    docker ps -q --no-trunc | grep -q "$(cat "$HERE/../work/duel/io/cid")" || { echo "(game container stopped)"; break; }
    readline
    case "$line" in
      quit|q) bash "$DUEL" stop >/dev/null 2>&1; echo "stopped. Saved games are in $G"; exit 0;;
      "") continue;;
    esac
    out=$(bash "$PLAY" "$line"); echo "$out"
  done
  bash "$DUEL" save "loop_$stamp" >/dev/null
  w=$(grep -oE "@@OVER.*" "$G/loop_$stamp.log" | tail -1); echo "$stamp game $n seed $seed $w" >> "$G/loop_results.txt"
  echo "=== Game $n over: ${w:-no result} (saved loop_$stamp). Enter = next game, quit = stop ==="
  readline; case "$line" in quit|q) exit 0;; esac
done
