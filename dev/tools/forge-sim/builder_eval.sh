#!/bin/bash
# builder_eval.sh [tree] [label]: build Saheeli (Seth's list) and Tellah (the friend's list) through the app in <tree>, with EDHREC
# on and off (pauper has no EDHREC, so off is the number that must work), and print overlap with the hand-built list.
# Needs work/owned_saheeli_clean.json and work/owned_tellah_clean.json (the "temp out" binder removed: Seth 2026-12-21, ignore it). Decks and logs go to work/builder_eval/<label>/.
T=${1:-$(cd "$(dirname "$0")/../../.." && pwd)}; W=$T/dev/tools/forge-sim/work; O=$W/builder_eval/${2:-run}; mkdir -p "$O"
run() { # name commander owned ref noedhrec
  ( [ "$5" = 1 ] && export APP_NO_EDHREC=1; cd "$T" && timeout 420 node dev/tools/forge-sim/app_build.js "$2" "dev/tools/forge-sim/work/$3" "$O/$1.dck" > "$O/$1.log" 2>&1 )
  echo "$1: $(node "$T/dev/tools/forge-sim/deck_overlap.js" "$W/decks/$4" "$O/$1.dck" --quiet 2>&1 | head -1)"; }
run saheeli_on "Saheeli, Jewel of Avishkar" owned_saheeli_clean.json Seth_Saheeli.dck 0 &
run saheeli_off "Saheeli, Jewel of Avishkar" owned_saheeli_clean.json Seth_Saheeli.dck 1 &
wait
run tellah_on "Tellah, Great Sage" owned_tellah_clean.json Friend_Tellah.dck 0 &
run tellah_off "Tellah, Great Sage" owned_tellah_clean.json Friend_Tellah.dck 1 &
wait
echo "eval done"
