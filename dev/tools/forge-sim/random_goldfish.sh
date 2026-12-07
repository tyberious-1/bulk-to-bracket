#!/bin/bash
# Build N random commanders through the app's Random button, then goldfish them beside the friend decks.
# Usage (repo root): bash dev/tools/forge-sim/random_goldfish.sh <N> <owned json> [games=2000]
#   Decks go to dev/tools/forge-sim/work/decks/rand/<Commander>.dck (a commander picked twice is rebuilt once).
#   Needs FORGE_CARDS (or work/cardsfolder) for goldfish.js, as goldfish.js itself does.
N="${1:?N}"; OWNED="${2:?owned json}"; GAMES="${3:-2000}"
cd "$(dirname "$0")/../../.." || exit 1
OUT=dev/tools/forge-sim/work/decks/rand
mkdir -p "$OUT"
built=()
for i in $(seq 1 "$N"); do
  line=$(node dev/tools/forge-sim/app_build.js RANDOM "$OWNED" "$OUT/" 2>&1 | grep -E "^wrote|build failed" | head -1)
  echo "$i: ${line:0:220}"
  f=$(echo "$line" | sed -n 's/^wrote \([^:]*\.dck\):.*/\1/p')
  [ -n "$f" ] && built+=("$f")
done
D=dev/tools/forge-sim/work/decks
mapfile -t uniq < <(printf '%s\n' "${built[@]}" | sort -u)
node dev/tools/forge-sim/goldfish.js --games "$GAMES" "${uniq[@]}" "$D/Friend_Picard.dck" "$D/Friend_TMNT.dck" "$D/Friend_FFX.dck"
