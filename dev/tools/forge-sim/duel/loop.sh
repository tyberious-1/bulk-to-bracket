#!/bin/bash
# loop.sh [deck]: YOU play Seth_Saheeli (or the deck named, e.g. Seth_Inspirit) against Picard, Tellah and Squirrels (Forge AI, Hardest), game after
# game, in a terminal. Run it in a real terminal (it reads your keyboard), from the repo root:
#   bash dev/tools/forge-sim/duel/loop.sh            play until you type quit
#   LOOP_ANSWERS=file bash .../loop.sh               read answers from a file instead of the keyboard (tests)
# Answer with one key: a number picks that option; p pass, e end turn, a attack with all, n none/no, y yes, ? shows all keys.
# (duel.sh answers such as "c <name>", "t island,mountain", "r <name>" also work.)
# Each finished game is saved for me to read: dev/tools/forge-sim/work/duel/games/loop_<time>.log and .replay.txt, plus one
# line in work/duel/games/loop_results.txt (game, winner, seed).
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; DUEL="$HERE/duel.sh"; PLAY="$HERE/play.sh"; G="$HERE/../work/duel/games"
OPPS=${LOOP_OPPS:-Friend_Picard,Friend_Tellah,Friend_Squirrels}; MINE=${1:-${LOOP_DECK:-Seth_Saheeli}}
IO="$HERE/../work/duel/io"; mkdir -p "$G"; n=0
menu() { echo "  [number] pick that option   p pass priority   P pass even with a castable card   e end turn   a attack with all"
         echo "  n none / no   y yes   r <card> read a card   s state   g graveyards   ai let Forge choose   quit"; }
menu_hint() { case "$1" in *"YOUR MOVE"*) echo "  (number = play it, p = pass, e = end turn, ? = all keys)";; *"ATTACK"*) echo "  (numbers = attackers, a = all, n = none)";; *"BLOCK"*) echo "  (blocker>attacker e.g. 2>1, n = none)";; esac; }
[ -n "$LOOP_ANSWERS" ] && exec 3< "$LOOP_ANSWERS" || exec 3<&0
readline() { IFS= read -r -u 3 -p "> " line || { echo; line=quit; }; }
bash "$DUEL" stop >/dev/null 2>&1
while true; do
  n=$((n+1)); seed=$(( $(date +%s) % 100000 )); stamp=$(date +%m%d_%H%M%S)
  echo "=== Game $n: $MINE vs $OPPS (seed $seed) ==="
  out=$(bash "$DUEL" start "$MINE" "$OPPS" "$seed"); echo "$out" | tail -25; menu
  while true; do
    echo "$out" | grep -qE "@@OVER|game ended or crashed" && break
    docker ps -q --no-trunc | grep -q "$(cat "$HERE/../work/duel/io/cid")" || { echo "(game container stopped)"; break; }
    readline
    case "$line" in
      quit|q) bash "$DUEL" stop >/dev/null 2>&1; echo "stopped. Saved games are in $G"; exit 0;;
      "") continue;;
    esac
    prompt=$(grep -E "^\?\?" "$IO/out.txt" | tail -1)
    turn=$(grep -oE "^-- T[0-9]+" "$IO/out.txt" | tail -1 | grep -oE "[0-9]+")
    case "$line" in   # one-key answers; a plain number always picks that numbered option
      p) case "$prompt" in *"YOUR MOVE"*) out=$(bash "$PLAY" next);; *) echo "p only works at YOUR MOVE"; continue;; esac;;
      P) out=$(bash "$PLAY" next!);;
      e) case "$prompt" in *"YOUR MOVE"*) out=$(bash "$PLAY" "e$turn");; *) echo "e only works at YOUR MOVE"; continue;; esac;;
      a) out=$(bash "$PLAY" all);;
      n) case "$prompt" in *"[y/n"*) out=$(bash "$PLAY" n);; *) out=$(bash "$PLAY" -);; esac;;
      h|help|\?) menu; continue;;
      *) out=$(bash "$PLAY" "$line");;
    esac
    echo "$out"; menu_hint "$prompt"
  done
  bash "$DUEL" save "loop_$stamp" >/dev/null
  w=$(grep -oE "@@OVER.*" "$G/loop_$stamp.log" | tail -1); echo "$stamp game $n seed $seed $w" >> "$G/loop_results.txt"
  echo "=== Game $n over: ${w:-no result} (saved loop_$stamp). Enter = next game, quit = stop ==="
  readline; case "$line" in quit|q) exit 0;; esac
done
