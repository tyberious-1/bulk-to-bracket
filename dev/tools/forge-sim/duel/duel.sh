#!/bin/bash
# Play a seat in a real Forge game against its AI, one answer at a time (opponent: AI profile Hardest, hand never shown).
# duel.sh setup | start <mine> <opp>[,<opp2>,<opp3>] <seed> [replay file] | say "<answer;answer>" | save <name> | stop
# Decks are work/duel/decks/*.dck; saved games go to work/duel/games (git-ignored). Java is only needed inside Docker.
# Answers: a number; "c <name>" cast or activate; "t island,mountain" tap those lands yourself FIRST (auto-pay wastes colors);
# "p<turn>" pass / "e<turn>" end turn (the number is required: an unnumbered pass once skipped a whole turn); "r <name>" read a
# card; "s" state; "g" graveyards; "-" none; "all" attack; "2>1" blocker 2 blocks attacker 1; "ai" let Forge choose.
# Same decks + seed + replay file = the same game (checked 2026-12-17), so a game can be resumed or a tool fix tested.
# Known limits: crew, convoke and automatic mana choices are still made by the AI (discard and sacrifice costs ask you); leave Monte Carlo AI off.
HERE="$(cd "$(dirname "$0")" && pwd)"; W="$HERE/../work/duel"; mkdir -p "$W"/{io,cls,decks,games}; cd "$W" || exit 1
setup() {
  docker image inspect btb-forge >/dev/null 2>&1 || { echo "build the image first: docker build -t btb-forge dev/tools/forge-sim"; exit 1; }
  [ -f forge.jar ] || docker run --rm -v "$PWD":/o btb-forge -c 'cp /forge/forge-gui-desktop-*-jar-with-dependencies.jar /o/forge.jar; chmod a+r /o/forge.jar'
  docker run --rm -v "$PWD":/w -v "$HERE":/src:ro eclipse-temurin:17-jdk bash -c 'javac -nowarn -cp /w/forge.jar -d /w/cls /src/Duel.java 2>&1 | grep -v "^Note"; chmod -R a+rwX /w/cls /w/io'
}
brief() { # log lines in short, then only the last board and question (FULL=1 prints everything)
  if [ -n "$FULL" ]; then grep -v '^@@WAIT' | cut -c1-420; return; fi
  awk '/^-- /{b=""; inb=1} {if(/^  \[/){inb=0; if($0!~/effect_replaced|stack_resolve|match_results|\[turn\].*Claude|Duration/) print substr($0,1,150)} else if(/^@@WAIT/||/^  > /){} else if(/^(!!|@@|\?\?|   reveal|   you see)/||!inb&&b==""){b=b substr($0,1,260) "\n"} else {sub(/ :: .*/,""); b=b substr($0,1,420) "\n"}} END{printf "%s",b}'
}
show() { # print everything new up to the next question
  local pos n; pos=$(cat io/pos 2>/dev/null || echo 0)
  for _ in $(seq 1 900); do
    [ -f io/out.txt ] && tail -c +$((pos+1)) io/out.txt | grep -qE '^@@(WAIT|OVER)' && break
    docker ps -q --no-trunc | grep -q "$(cat io/cid)" || { echo "game ended or crashed"; tail -20 io/err.txt; break; }
    sleep 0.3
  done
  [ -f io/out.txt ] && { n=$(stat -c %s io/out.txt); tail -c +$((pos+1)) io/out.txt | head -c $((n-pos)) | brief; echo "$n" > io/pos; }
}
case "$1" in
  setup) setup;;
  start) [ -f io/cid ] && docker ps -q --no-trunc | grep -q "$(cat io/cid)" && { echo "a game is running: duel.sh stop"; exit 1; }
    [ -f cls/Duel.class ] || setup
    rm -f io/*; rm -f replay.txt; [ -n "$5" ] && cp "$5" replay.txt; echo 0 > io/pos
    # <opp> may be a comma list (a,b,c) for a multiplayer game: one Hardest AI per deck, named for its file
    opps=""; IFS=, read -ra OL <<< "$3"; for o in "${OL[@]}"; do opps="${opps:+$opps,}/w/decks/$o.dck"; done
    docker run -d --rm --name "btb-duel-$$" -v "$PWD":/w btb-forge -c "cd /forge && java -Xmx3072m -Djava.awt.headless=true -cp /w/cls:/w/forge.jar Duel /w/decks/$2.dck $opps $4 > /w/io/err.txt 2>&1" > io/cid
    show;;
  say) printf '%s\n' "$2" > io/.t; mv io/.t io/in.txt; show;;
  save) cp io/out.txt "games/$2.log"; grep '^  > ' io/out.txt | sed 's/^  > //' > "games/$2.replay.txt"; echo "saved games/$2";;
  stop) docker stop "$(cat io/cid)";;
  *) sed -n 2,10p "$HERE/duel.sh";;
esac
