Record: name|mana value|types|spec. Types: C creature, A artifact, E enchantment, W planeswalker, I instant, S sorcery (letters joined: CA artifact creature).
Spec items, ";"-separated:
 p:N        creature power
 on:EVENT>OUT,OUT   triggered when EVENT happens. EVENT: cast.nc (you cast a noncreature spell), cast.is (instant or sorcery), cast.art (artifact spell), cast.any (any spell), enter.art (an artifact enters under your control), enter.tok (a token enters), sac.food (you sacrifice a Food)
 upk:OUT    each upkeep           cmb:OUT   at beginning of combat / when it attacks        etb:OUT   when it enters       res:OUT   when the spell resolves
 hit:tok>OUT or hit:art>OUT or hit:cre>OUT   when tokens / artifacts / creatures deal combat damage to a player
 act:COST:OUT   activated ability that costs COST generic mana (once a turn); write the cost as 2f when it also sacrifices a Food (act:2f:OUT)
 tap:mana:N     taps for N mana (rocks, mana creatures)
 red:is:N / red:nc:N / red:art:N   makes instants+sorceries / noncreature / artifact spells cost N less
 haste:all (gives your creatures haste) | haste:self | stay (a spell that stays and keeps its upk) | cost:N (effective cost when the printed cost is cut) | dbl:art (artifact tokens come with an extra copy) | dbl:enter (enter triggers happen twice) | pa:N (power per other artifact) | anth:N (+N power to your other creatures) | anthT:N (+N to your artifact tokens)
OUT: tok:count:power:flags (flags: a artifact token, h haste, e removed at end of turn) | food:N (create N Food tokens; every Food can be sacrificed for {2}) | draw:N | drawnet:X:2 | mana:N | dmg:N | free:count:maxMV (cast spells free) | grow:N | selfpump:N, X (mana spent) or M (mana value) | team:N or X (your creatures get +N power this turn)
Optional condition after an OUT: @s4 (if 4+ mana was spent), @m5 (mana value 5+), @art (you control an artifact), @is (instant or sorcery).
Spec is empty when the card only does one plain thing (removal, counterspell, a vanilla body besides p:N).
