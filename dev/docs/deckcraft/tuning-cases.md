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

## Batch 2: Sisay redone after game 22 and the pods (2026-12-20)

Seth: "try the tuning you want; I have an idea but would like you to struggle with it a bit more", then "also think about
the types of legendary permanents we have available". Start: the live build (`work/sisay/sisay_local.dck`). Result list:
`work/sisay/b3.dck` (b2 = before the type pass). Batch 1 is withdrawn (it kept the Shrine core).

**Baseline in plan terms (Measured, 12 pod games on Forge 2.0.16, 3 pods vs Picard or FFX + Tellah + Squirrels):** Sisay
won 6/12 but fetched in only 7/12 games; first fetch on her own turn 6, 9, 9, 9, 11, 12, 12; five games never fetched.
`cost_turn.js` (new, 20000 shuffles): WUBRG payable with Sisay out by turn 8 in 45% of games, median turn 9.

**What the deck must do, as one:** (1) pay WUBRG early; (2) put legends of several colors next to her so her power climbs;
(3) keep that power through a creature wipe; (4) make each fetch count: an answer on an opponent's turn, a threat on mine;
(5) close with anthems on a legend board. The live build fails (1) and (3), and (4) because the library is Shrines and filler.

**The type pass (Seth's hint).** Owned legendary permanents by type (Measured): 706 creatures, 42 noncreature enchantments
(22 are Backgrounds), 35 artifact creatures, 23 planeswalkers, 21 other artifacts, 21 vehicles/spacecraft, 13 enchantment
creatures, 5 lands. What it means for Sisay (Inferred):
- A creature legend is lost in every creature wipe, and Sisay loses its color with it (game 22: Fire Magic killed her that way).
  A NONCREATURE legend (Background, Shrine-Sanctum, planeswalker, vehicle) keeps her power through the wipe.
- Backgrounds say "commander creatures you own have ...": in the 99 they still work, and Sisay is the commander. Each is a
  2-3 mana mono-colored legend: +1 color AND a buff to her, and a fetch target at power 3-4. The Shrines' job (cheap
  mono-colored noncreature legends) done without needing other Shrines.
- Legendary lands make one color and add no color to her (lands are colorless) but replace a basic for free: Otawara,
  Takenuma, Sokenzan channel cheaper per legendary creature.
- Vehicles with an enters trigger are instant-speed answers from the library: Enterprise-E (destroy all tapped creatures:
  fetched after attackers are declared, it hits only theirs; Seth's pod used it on me).

**Changes (37 cards, grouped; predicted Seth grade per group):**
| group | out | in | why | pred |
|---|---|---|---|---|
| M1 lands (11) | 8 basics, + Island, Swamp, Mountain | Arcane Sanctum, Crumbling Necropolis, Seaside Citadel, Nomad Outpost, Savage Lands, Jungle Shrine, Path of Ancestry, Vivid Meadow; Otawara, Takenuma, Sokenzan | WUBRG is the engine's cost; tapped tri-lands are plan lands here | yes |
| M2 mana makers (6) | Sanctum of Tranquil Light, Sanctum of Stone Fangs, 3 Go-Shintai (Boundless Vigor, Lost Wisdom, Ancient Wars) and Sanctum of Shattered Heights | Arcane Signet, Commander's Sphere, Paradise Druid, Great Forest Druid, Torgal (legend, fetchable at power 3), David and Carol Marcus (legend, makes an any-color land) | M1+M2: WUBRG by turn 8 45% -> 78%, median turn 9 -> 6 | yes |
| S Shrines (keep 3) | The Spirit Oasis, Kyoshi Island Plaza, Crescent Island Temple, Go-Shintai of Shared Purpose, Weaver of Harmony | Lagrella, Killmonger, Red Guardian, Sigrid, Venser | keep Calm Waters (draw), Hidden Cruelty (removal), Southern Air Temple (mass pump when fetched); Seth's C7 | yes |
| A answers as fetch targets | Valor of the Worthy, Mechtitan Core, Koloth, Narfi, Gadrak, Toggo | Kyodai (flash, makes Sisay indestructible), Fire Nation Drill, Khan (1 to each opposing creature: tokens), Koh, Shocker, Enterprise-E | interaction 10 -> 17 (goldfish count); all legends, so no fuel lost | yes |
| D draw | Ultros, Benalish Honor Guard, Irenicus's Vile Duplication | Arcanis, Shorikai, Tatyova | draw that is also a rung | unsure (Tatyova vs a 6th Background) |
| B Backgrounds | Stensia Uprising, Sidequest: Raise a Chocobo, Shark Typhoon, Nyota Uhura, Gray and Adira | Candlekeep Sage, Flaming Fist, Master Chef, Criminal Past, Tavern Brawler | one per color (U W G B R); survive creature wipes; buff her | yes |
| W wipe | Deep Space 9 | Farewell | the way back when behind | yes |

Costs I accept (Inferred): goldfish damage by turn 10 falls 86 -> 79 (answers don't hit faces); Wedding Announcement, Data and
a few weak legends stay because the slots ran out. Forge limit: its AI fetches in main phases, so the instant-speed answer
use will not show in pods; judge that from a hand-played game.

**Stop rule, written before the b3 pods (8 games, same opponents, Forge 2.0.16):** batch 2 holds if Sisay fetches in 6+ of 8
games AND the median first fetch is on her own turn 8 or earlier AND wins are not under 3/8. A miss: stop, read why.

**b4: the Way cycle (Seth: "some legendary enchantments in Reality Fracture").** 10 owned "Way of the ..." legendary
enchantments (Measured, all scripted in Forge with no AI flag). Each enters and empowers Jace N: loyalty on a blue Jace
planeswalker token (created if missing) with -1 surveil 1 and -3 draw a card. For Sisay (Inferred): a cheap mono-colored
NONCREATURE legend (survives creature wipes, +1 color) that also draws: 5 loyalty is one card plus a surveil, and the next Way
stacks on the same Jace. Draw was the deck's short role (8.5 of 13). The Backgrounds buff her; the Ways refill the hand.
b4 = b3 with Tatyova -> Way of the Paradox, Old Flitterfang -> Way of the Necromancer, Will Riker -> Way of the Warlord,
Wedding Announcement -> Way of the Pyromancer. Same stop rule as b3; b4 vs b3 is judged on cards drawn and fetches, not wins.

### Game 23: I played b4 (2026-12-20, same pod and seed as game 22): WON on my 15th turn, at 23 life

Log: `dev/tools/forge-sim/work/duel/games/sisay_g23.log`. Measured from the game:
- **Mana worked.** All five colors on my 8th turn (Watery Grave was the first blue); W was still thin (Nomad Outpost alone
  until Jungle Shrine on turn 13), two Panoramas/Hideout fetched basics. Five fetches: own turns 10 (Lagrella), 13 (Khan),
  14 (Way of the Paradox), 15 (Arvad, Southern Air Temple). Game 22: first fetch turn 13.
- **What delayed the first fetch was Sisay dying, not colors.** Prismari Command killed her at 2/2 on turn 3 (cast alone into
  open mana), Supreme Verdict on turn 7, Putrefy on turn 10 while I was tapped out. Tax reached 9.
- **Noncreature legends did their job.** Tavern Brawler and Sarcophagus survived Supreme Verdict; when Sisay came back she was
  bigger at once. Tavern Brawler gave +3 power and a free card twice (Sarcophagus, an Island).
- **The fetches decided the game.** Lagrella exiled Tellah's Hellkite and Camellia -> my swing killed Picard. Khan killed seven
  0/1 Plant chump-blockers (but Cauldron of Essence drained me 7: read their board before a mass kill). Way of the Paradox
  re-filled the Jace token for Way of the Warlord's -4 (2 to the face). Last turn: Arvad (+2/+2 legends) then Southern Air
  Temple (X = 2 Shrines: two counters on everything) -> eight hasty attackers into six blockers, Khan trampled for 10.
- **Non-Sisay cards that carried:** Ajani Unrelenting -3 (4 to each creature but my tokens) killed six of theirs; Shocker's
  enter damage set up the Tellah kill.
- **My misplays:** an option number shifted and I sacrificed Locutus to Zahur; auto-pay picked the wrong color from Savage Lands
  (Saheeli uncastable); I never held WUBRG open on an opponent's turn, so the instant-speed toolbox was never used.
Lesson for the deck (Inferred): the mana fix and the noncreature legends showed up as predicted; protecting Sisay did not
(Kyodai never drawn or fetched). A rule candidate: don't cast her on turn 3 with nothing beside her.

**b3 pods: MISS (Measured, 8 games on Forge 2.0.16, same opponents as the baseline).** Sisay fetched in 5/8 games (rule: 6+);
first fetch on her own turns 6, 6, 7, 8, 10 (median 7: rule met, baseline 9-12); won 1/8 (rule: 3+; baseline 6/12). The mana
fix shows: earlier fetches. The wins fell. Stopped per the rule; reading the logs for why before any more swaps (b4 pods
still running). Seth, same day: "this is why I like spacecraft and vehicle commanders" (noncreature threats survive wipes).
Seth also: "the god legendaries that don't turn into a creature until certain criteria are met are good for this as well."
Owned (Measured): Klothys, God of Destiny ({1}{R}{G}: indestructible; each first main phase exile a graveyard card for mana or
2 drain) and Iroas, God of Victory ({2}{R}{W}: indestructible; your creatures have menace; damage to your attackers is
prevented). For Sisay each is a two-color rung that survives creature wipes AND destroy removal (only exile reaches it);
Iroas also makes her attacks safe. Candidates for b5 (not tested; the b3 miss is read first): Klothys for Ember Island
Production, Iroas for Bag End Porter.
Seth also: "sometimes you don't have to recast the commander if the cost is too high." In game 23 the recast at 7 (own turn 9)
died to Putrefy while I was tapped out; the recast at 9 (turn 14) used the whole turn but set up the win. Lesson (Inferred):
recast when she can act at once or be protected; otherwise the 99 plays, so the 99 must win alone.

**b4 pods: MISS (Measured, 8 games).** Fetched in 6/8 (rule met), median first fetch own turn 8 (met), won 0/8 (rule: 3+).
Games were short: Sisay's last own turn 9-12 in b4, 7-19 in b3, 8-18 in the live baseline (which won 6/12, several in long
games). Lead to check first (Inferred): b3/b4 swapped early bodies and token makers (Stensia Uprising, Koloth, the Go-Shintai
creatures, Sidequest) for mana rocks, Backgrounds and Ways, so the deck has fewer blockers early and dies before the engine
pays. Second lead: Forge's AI pilots answer legends as plain creatures.
Seth: "I feel like we are slowly rebuilding the original builder." Agreed (Inferred from the results above): batch 2 changed
37 cards at once, so the gain (mana: earlier fetches) and the loss (early bodies) can't be told apart, and putting the bodies
back walks toward the live list. Next: ablation from the live build, one group at a time, the mana fix alone first.

**Parked (Seth, 2026-12-20 night):** Sisay tuning stops here; the work moves to the builder. The lessons above become builder
rules judged on ~30 commanders. Open if Sisay is picked up again: one-group ablation from the live build (mana fix first).
