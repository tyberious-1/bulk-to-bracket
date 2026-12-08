#!/bin/bash
# Build the color reference set (color_set.txt) with the current builder and goldfish it next to the friend decks.
# Usage: FORGE_CARDS=<cardsfolder> bash dev/tools/forge-sim/color_set.sh <owned json under work/> [out folder] [games]
# Decks go to work/decks/<out folder> (default color_set); existing decks are kept, delete the folder to rebuild.
cd "$(dirname "$0")/../../.." || exit 1
OWNED="$1"; OUTN="${2:-color_set}"; GAMES="${3:-2000}"
[ -z "$OWNED" ] && { echo "usage: color_set.sh <owned json> [out folder] [games]"; exit 1; }
D=dev/tools/forge-sim/work/decks; OUT="$D/$OUTN"; mkdir -p "$OUT"; L=()
while IFS='|' read -r id c; do
  [ -z "$id" ] || [ "${id#\#}" != "$id" ] && continue
  f="$OUT/${id}_$(echo "${c%%,*}" | sed 's/[^A-Za-z0-9]\+/_/g').dck"; L+=("$f")
  [ -s "$f" ] || echo "$id $(node dev/tools/forge-sim/app_build.js "$c" "$OWNED" "$f" 2>&1 | grep -E '^wrote|fail|rror' | head -1 | cut -c1-150)"
done < dev/tools/forge-sim/color_set.txt
node dev/tools/forge-sim/goldfish.js --games "$GAMES" $D/Friend_Picard.dck $D/Friend_FFX.dck $D/Friend_Tellah.dck "${L[@]}"
