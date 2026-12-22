#!/bin/bash
# play.sh: drive a duel.sh game with short output and a safe pass (2026-12-18).
#   play.sh "<answer>"  send one answer (same syntax as duel.sh say), print life totals, my board, hand and the prompt
#   play.sh next        pass priority with the turn number read from the current prompt. Refuses on my own first main
#                       phase while a card in hand can be cast (cast first, or "next!" to pass anyway)
#   play.sh next!       pass even then
# Why: re-sending a pass with the turn number from a "must name the turn" error passes whatever decision is open now. In
# game 12 that skipped my first main phase twice (no Greataxe equip, no Meteor Golem) and an auto-discard threw away the
# Golem. Never loop passes and never answer a discard without reading it.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; DUEL="$HERE/duel.sh"
cd "$HERE/../work/duel" || exit 1
OUT=${PLAY_OUT:-io/out.txt}
events() { # the game log since your last answer, in plain words (newest last)
  echo "$1" | grep -E "^  \[(turn|land|stack_add|stack_resolve|zone_change|damage|life|combat|attack|block|mulligan|trigger|game)[a-z_]*\]" | sed -E '
    s/^  \[turn\] Turn ([0-9]+) \((.*)\)/\n== Turn \1: \2 ==/
    s/^  \[land\] (.*) played (.*) \([0-9]+\)/  \1 played the land \2/
    s/^  \[stack_add\] (.*) cast (.*) targeting \[(.*)\]/  \1 CAST \2, aiming at \3/
    s/^  \[stack_add\] (.*) cast (.*)/  \1 CAST \2/
    s/^  \[stack_resolve\] (.*)/      resolves: \1/
    s/^  \[zone_change\] Send countered spell to Graveyard/      -> the spell was COUNTERED/
    s/^  \[zone_change\] (.*) \([0-9]+\) was put into Graveyard from Battlefield\./  \1 died or was destroyed/
    s/^  \[zone_change\] /  /
    s/^  \[([a-z_]+)\] /  (\1) /' | sed -E 's/\([0-9]{2,3}\)//g' | cut -c1-170 | tail -30
  echo
}
show() {
  if ! echo "$1" | grep -qE "^-- T"; then  # a reply with no board: card text from "r <card>", or an error
    echo "$1" | grep -vE "^(@@WAIT|  \[)" | sed -E '/^ *$/d' | fold -s -w 110 | sed -E 's/^([^ ])/   \1/'
    echo "   (type s to see the board again)"; return
  fi
  events "$1"
  echo "$1" | grep -E "^-- T" | tail -1
  if echo "$1" | grep -qE "^-- incoming"; then echo; echo "!!! ATTACKERS COMING AT YOU !!!"; echo "$1" | grep -E "^   attacker [0-9]+\)" | sed -E 's/^   //; s/\([0-9]+\)//' | cut -c1-200; echo; fi
  # one player per line; "up [..]" lists that player's UNTAPPED lands (a land missing from it is tapped)
  echo "$1" | grep -E "^   [A-Za-z0-9_]+: life -?[0-9]+, hand [0-9]+, lands" | tail -4 | sed -E 's/^   //; s/lands ([0-9]+)\/([0-9]+) up \[(.*)\]/lands untapped \1 of \2: \3/; s/, *$//' | cut -c1-200
  echo
  echo "BOARDS (creatures and other permanents, lands are above):"
  echo "$1" | awk '/^   [A-Za-z0-9_]+: life/{split($1,a,":"); who=a[1]} /^     board:/{sub(/^ *board: */,""); printf "  %s:\n", who; n=split($0,c,";"); k=0; for(i=1;i<=n;i++){gsub(/^ +| +$/,"",c[i]); if(c[i]!=""){printf "      %s\n", c[i]; k++}} if(k==0) print "      (nothing)"}' | tail -40
  echo "MY HAND:"
  echo "$1" | grep "MY HAND" | tail -1 | sed -E 's/^ *MY HAND: *//' | tr ';' '\n' | sed -E '/^ *$/d; s/^ */   /'
  echo
  stack=$(echo "$1" | grep -E "^   STACK:" | sed -E 's/^   STACK: //; s/\([0-9]+\)//')
  if [ -n "$stack" ]; then
    echo ">>> ON THE STACK (not resolved yet) <<<"; echo "$stack" | sed 's/^/   /'
    echo "    You may respond with a numbered option below (a counterspell or instant), or p = let it resolve."; echo
  fi
  echo "$1" | grep -E "^(\?\?|!!|@@OVER)" | tail -1 | cut -c1-220
  echo "$1" | grep -E "^   BLOCKERS" | sed -E 's/^   BLOCKERS /   can block: /'
  if echo "$1" | grep -qE "^\?\? ATTACK"; then echo "   >>> n = NO ATTACKS     a = attack with everything     number = attack with that creature (1>2 = creature 1 at defender 2)"; fi
  if echo "$1" | grep -qE "^\?\? BLOCK"; then echo "   >>> n = NO BLOCKS     2>1 = your blocker 2 blocks attacker 1"; fi
  echo "$1" | awk '/^\?\?/{f=1;next} f&&/^   /{print} f&&!/^   /{f=0}' | tail -16 | cut -c1-110
}
a="$1"
case "$a" in read\ *|Read\ *) a="r ${a#* }";; esac
# t<N> at the attack prompt: every Thopter attacks defender N (e.g. t3 = all Thopters at the third defender)
if [[ "$a" =~ ^t([0-9])$ ]]; then
  d="${BASH_REMATCH[1]}"; last=$(awk '/^\?\?/{p=NR} END{print p}' "$OUT"); prompt=$(sed -n "${last}p" "$OUT")
  case "$prompt" in *ATTACK*) ;; *) echo "t<N> only works at the attack prompt"; exit 1;; esac
  list=$(tail -n +"$last" "$OUT" | grep -E "^   [0-9]+\) Thopter" | sed -E 's/^   ([0-9]+)\).*/\1>'"$d"'/' | paste -sd,)
  [ -z "$list" ] && { echo "no Thopters can attack"; exit 1; }
  a="$list"; echo "attacking with: $a"
  [ -n "$PLAY_DRY" ] && exit 0
fi
if [ "$a" = "next" ] || [ "$a" = "next!" ]; then
  [ -f "$OUT" ] || { echo "no game output at $PWD/$OUT"; exit 1; }
  last=$(awk '/^\?\?/{p=NR} END{print p}' "$OUT")
  prompt=$(sed -n "${last}p" "$OUT")
  case "$prompt" in *"YOUR MOVE"*) ;; *) echo "!! open question is not a priority stop, answer it: $prompt" | cut -c1-200; exit 1;; esac
  head=$(head -n "$last" "$OUT" | grep -E "^-- T[0-9]+ " | tail -1)
  turn=$(echo "$head" | grep -oE "^-- T[0-9]+" | grep -oE "[0-9]+")
  if [ "$a" = "next" ] && echo "$head" | grep -qE "^-- T[0-9]+ Claude MAIN1"; then
    plays=$(tail -n +"$last" "$OUT" | awk 'NR>1&&/^   [0-9]+\)/{print} NR>1&&!/^   /{exit}' | grep -v "\[ability\]")
    if [ -n "$plays" ]; then echo "!! my first main phase with castable cards; cast first or use next!"; echo "$plays" | cut -c1-90; exit 1; fi
  fi
  a="p$turn"
fi
show "$(bash "$DUEL" say "$a")"
