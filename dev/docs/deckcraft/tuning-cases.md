# Tuning casebook

Graded tuning decisions, for the `btb-deck-tuning` skill. One case each. `pred` is my grade written before Seth's;
seed cases C1-C6 came before the casebook, so they have no prediction and do not count toward the learning score.

| id | date | deck | swap or trade | pred | Seth | his reason | supports |
|---|---|---|---|---|---|---|---|
| C1 | 2026-12-20 | Iron Man (job-budget branch) | draw 15 -> 13, ramp 16 -> 13 for more interaction | - | yes | "13 draw is probably fine for Iron Man" | interaction may cost draw when the web still draws |
| C2 | 2026-12-20 | Eutropia (job-budget branch) | 7 enchantments out, Cancel / Disdainful Stroke in; 7 owned green-blue enchantment answers unused | - | ungraded | my reading: answers replaced the constellation fuel | answers should feed the commander |
| C3 | 2026-12-10 | Depala | cut Haliya, Hotshot Mechanic, Interface Ace, Astor -> Dwarves | - | yes (his cuts) | off-filter cards are wasted reveals | filtered dig = hit density |
| C4 | 2026-12-10 | Hakoda | Ally plan as commander | - | no | only adds small bodies; best in the 99 | could lead != should lead |
| C5 | 2026-12-17 | Saheeli (real deck) | cut Chain Reaction as anti-synergy | - | no | it was his only out when behind | never cut a wipe for hurting our board |
| C7 | 2026-12-20 | Sisay | my batch-1 reading kept all 13 Shrines as "the best ladder rungs" | (implied yes) | no | "Sisay is not a shrine commander" | the commander's engine, not a card cluster, sets the plan |
| C6 | 2026-12-18 | Tetsuko | glass cannons as "Toughness Matters" | - | no | Tetsuko wants toughness 1 power 2+; never Toughness Matters | glass cannon term |

## Learning score

No graded predictions yet. First batch: the 2026-12-17 swaps for Seth's six real decks
(`dev/tools/forge-sim/work/deck_tuning_2026-12-17.md`, local only), predictions to be written before he grades.

## Batch 1: Sisay, Weatherlight Captain (2026-12-20)

Start: the app's live build of 2026-12-20 (card lookups served from the owned json because Scryfall was rate-limiting; one tag
search failed), `dev/tools/forge-sim/work/sisay/sisay_local.dck`. forge_fit GREEN (Sisay's search ability has no AI flag).

**The machine.** Sisay gets +1/+1 per color among other legends; {W}{U}{B}{R}{G} puts a legend with mana value below her power
onto the battlefield. A ladder: each fetched legend can add a color, so the next fetch is bigger. About once a turn from turn 6
if the lands make all five colors. The list already holds all 13 owned Shrines (legendary, mono-colored, mana value 1-4, each
scales with the others), the best ladder rungs: Sisay fetches a Shrine every turn and every Shrine grows. The rest of the web:
46 legends of 60 nonland, every color at 10+ (R 16, U 14, W 13, B 11, G 10), color sources 14-15 each.

**Shortfall.** Draw 8.5 of a 13 target; 0 wipes; a handful of legends whose text the deck cannot use. Compromise for THIS
deck: the fuel is "any legend", so answers and draw can come as legends and cost no fuel (rule candidate "answers should
feed the commander"); lands may take a tapped tri-land because WUBRG is the engine's cost.

| # | OUT -> IN | feeds | costs | trade | pred | Seth | his reason |
|---|---|---|---|---|---|---|---|
| S1 | Koloth, Tribble Hunter -> Killmonger, Scourge of Wakanda | B+G legend (the two thinnest colors); enters: sacrifice a Shrine Spirit token, destroy a nonland permanent | a red legend (red has 16) | an answer that is also fuel; Koloth gives every opponent two tokens a turn | yes | | |
| S2 | Narfi, Betrayer King -> Arcanis the Omnipotent | blue legend; tap: draw three; Sisay fetches it at power 7 | 6 mana vs 5 | Narfi's anthem is for snow and Zombies: the deck has none | yes | | |
| S3 | Mechtitan Core -> Shorikai, Genesis Engine | W+U legend; {1}: draw two, discard one, make a Pilot | none for the web | Mechtitan needs four other artifact creatures; the deck has about two | yes | | |
| S4 | Gadrak, the Crown-Scourge -> The Fire Nation Drill | black legend; enters: destroy a creature with power 4 or less | red legend again | Gadrak can't attack without four artifacts | yes | | |
| S5 | Valor of the Worthy -> She-Hulk, Jade Defender | green legend; repeatable artifact/enchantment removal | 4 mana vs 1; power-up costs 6 | a filler aura out, a breaker of opposing webs in | yes | | |
| S6 | Benalish Honor Guard -> Tatyova, Benthic Druid | G+U legend; a card per land drop | the cheap legends payoff | draw in the color that has the fewest legends | unsure | | |
| S7 | Deep Space 9 -> Farewell | the deck's first wipe; choose modes (creatures only keeps noncreature Shrines) | a 9-mana colorless legend (no color for Sisay) | the way back when behind; DS9 is too slow and adds no color | yes | | |
| S8 | Island -> Jungle Shrine | R+G+W from one land toward WUBRG | enters tapped | the land rule allows tapped lands for the plan; WUBRG is the plan | unsure | | |

**Seth on the batch (2026-12-20): "Sisay is not a shrine commander."** My machine statement was wrong. Sisay counts COLORS among
legends, not legends: a mono-colored Shrine adds one color per card, a two- or three-color legend adds two or three, and Shrine
text scales with Shrine count, a second engine that competes with Sisay for slots. A Shrine fetched by Sisay alone is weak
(Sanctum of Tranquil Light: {5}{W} tap a creature). Builder cause (Measured, trace): Sanctum of Shattered Heights was pick 3,
four more Shrines followed by pick 7; the loop's "enter (shrine)" need ended 13 fed of 4 wanted, so it kept pulling Shrines
after the need was full (builder-gaps N8). Batch 1 to be redone with Shrines out.

**Full read of Sisay (Seth asked, same day).** {2}{W}, 2/2, her own color is white only; the five colors come from the ability's cost.
- Counts COLORS of other legendary permanents (planeswalkers, colored legendary artifacts and enchantments too). Colorless legends
  add nothing; the bonus stops at +5 (7/7), so past five colors more legends add no power. Coverage, not count.
- The ability has no {T} and no timing limit: it works at instant speed and more than once a turn (10 mana = two fetches).
- It puts the card onto the battlefield, so an enters-the-battlefield answer (Shocker, Koh, Lagrella, Fire Nation Drill) becomes
  an instant-speed answer from the library. 26 owned legends of mana value 6 or less have one.
- The cap is her POWER, not her colors: anthems and pumps raise it (Arvad: other legendary creatures +2/+2, so up to mana value 8;
  Captain Picard, Maja, The Circle of Loyalty +1/+1). I under-rated the anthems already in the list.
- She is cheap and white: castable on turn 3 off one white source; only the fetch needs all five colors.

Predicted: 6 yes, 2 unsure. After grading: score = matches / 8 (an "unsure" counts as a miss either way).

### Game 22: I played Sisay (2026-12-20, 4 players vs Picard, Tellah, Squirrels, seed 2020): lost on turn 18, Picard at 5

Log: `dev/tools/forge-sim/work/duel/games/sisay_g22.log`. Measured from the game:
- **Mana was the wall.** First white source on turn 4 (Canopy Vista, tapped); one source of white AND green (the same land)
  until turn 12; Maja (GWW) never castable, discarded. First WUBRG fetch on turn 13. The build runs 20 basics in a deck whose
  engine costs WUBRG.
- **Her toughness rides on other legends.** Fire Magic (3 to each creature) killed a 5/5 Sisay: Ratadrabik died in the same
  sweep, she lost two colors, became 3/3 with 3 damage. Opponents cast 4 wipes (Fire Magic, Chain Reaction, Promise of
  Loyalty, Fade from History) plus Enterprise-E; Sisay died twice and was bounced once.
- **Once the mana was there, the engine rebuilt fast.** 9 fetches over turns 13-18, two a turn from turn 14 (instant-speed,
  repeatable): Kirk -> Nog + Southern Air Temple (9/9) -> Locutus + Arvad -> Omnath + Circle of Loyalty (11/10) -> Cerritos +
  Hidden Cruelty. The fetches don't use the hand, so I discarded to hand size twice.
- **Shrines, honestly:** Oasis + Calm Waters drew about one extra card a turn for four turns, and Southern Air Temple (+3
  counters on each creature) was the best fetch at power 5. The value came from 3 Shrines, not 13.
- **No answer to wide boards:** Squirrels' 9 Pests and Picard's Borgs chump-blocked big attackers; the deck has 0 wipes. A
  sweeper that kills small creatures while big legends survive is the missing piece.
- **My misplays decided it:** a wrong attack syntax wasted a turn's attack; the last turn I attacked with all 11 creatures,
  had no blocker, and Picard swung back with 13 for 30 (22 -> -8) while at 5 life.
