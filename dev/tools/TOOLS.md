# Tool index (generated)

One line per script, from its header comment. Regenerate with `node dev/tools/tools_index.js`.
Look here before writing a new tool; scratchpad tools are lost on reboot, so move one here if it is worth keeping.

## dev/tools/

- `make-app-zip.sh`: Zips just the app: index.html, pauper.html, style.css, js/ and README.md (about 0.6 MB). Leaves out tools/ (fixtures, one of them a friend's collection), tests/, docs/, .git and any personal CSV, so nothing private or heavy goes along.
- `make_combo_data.js`: Builds js/analysis/combo-data.js: every two-card combo in Commander Spellbook's bulk file, with how the bracket rules treat it. Usage (from the repo root): node dev/tools/make_combo_data.js [variants.json.gz] With no file it downloads th...

## dev/tools/forge-sim

- `app_build.js`: app_build.js "<commander>" <owned json> <out.dck> ["<partner or Background>"]: build a deck through the real app (index.html) in headless Firefox and write it as a Forge .dck. Run from the repo root. <owned json>: a Scryfall card array o...
- `board.js`: Usage: node dev/tools/forge-sim/board.js <log> [<log>...] [--deck <fragment[,fragment]>] [--per-game] [--pool <label>] Answers "how much damage was still sitting on the board when the deck died?" - the unused potential that `win_cards.js...
- `builder_eval.sh`: builder_eval.sh [tree]: build Saheeli (Seth's list) and Tellah (the friend's list) through the app in <tree> (default: this repo), with EDHREC on and off (pauper has no EDHREC, so off is the number that must work), and print overlap with...
- `calib.js`: calib.js <log>... [--cards "A/B"]: compare Forge builds (2026-12-20: 2.0.16 vs daily snapshot) on the same pods. Per log: games, minutes per game, turns per game, winners, attack spread (per attacking player per combat, the share of
- `color_set.sh`: Build the color reference set (color_set.txt) with the current builder and goldfish it next to the friend decks. Usage: FORGE_CARDS=<cardsfolder> bash dev/tools/forge-sim/color_set.sh <owned json under work/> [out folder] [games]
- `common.js`: Shared by parse.js, gamesum.js, howwon.js, timeline.js and plan_check.js. Commander decks are named after their commander (the .dck `Name=` line, which to_dck.js sets and the precon copies must set), and Forge prints that name as the pla...
- `compare_decks.js`: compare_decks.js <builder.dck> <reference.dck> <owned json> [<card json>...]: the builder's deck against a reference list for the same commander, on paper. Prints type and rough role counts (text patterns, not the app's role reader), shared
- `cost_turn.js`: cost_turn.js [--games N] [--cost WUBRG] [--owned file] <deck.dck>...: the turn a deck can first pay a colored activation cost (default WUBRG) with its commander already on the battlefield (Sisay, 2026-12-20: in a played game her first fetch
- `cut_check.js`: cut_check.js <deck.dck> [<owned json>]: which cards in a built deck "just don't make sense" (Seth 2026-12-10), read from the cards' own text against the commander's text and the rest of the deck. For finding edits, not for the app.
- `dead_cards.js`: dead_cards.js <log>... --deck <fragment> [--cards <card json>[,<card json>]] [--min <own turns>=2] [--list] Which permanents a deck CAST and then never used (Seth 2026-12-19: "note dead cards in play and determine why they are dead").
- `deaths.js`: Usage: node deaths.js <log> [deck fragment] -- for each elimination: whose turn, the attackers assigned that turn, whether the victim blocked, the victim's life going into that turn, and creatures the killer had cast so far (casts only; ...
- `deck_overlap.js`: deck_overlap.js <reference.dck> <built.dck> [--basics]: how many of a hand-built deck's cards a built deck also holds. The hand-built list is the answer key (Seth 2026-12-21: his Saheeli list made the most Thopters; the app's build share...
- `fetch_deck_cards.js`: Fetch Scryfall type, power and rules text for every card in the given Forge .dck files that the owned collection dump lacks (the Forge precons), so board.js and removal_targets.js can read them. Replaces fetch_deck_cards.py (2026-11-26: ...
- `fetch_manapool.js`: fetch_manapool.js <manapool list url> "<commander>" <out.dck>: a public Mana Pool deck list as a Forge .dck. Reads the "Nx Card Name" rows the page renders; the commander row is matched by name. Name= is the commander's name.
- `forge_fit.js`: Can Forge judge this deck? Flags what Forge's AI plays badly, read from the card scripts, before a pod is spent on it. Usage (repo root): FORGE_CARDS=<unzipped cardsfolder> node dev/tools/forge-sim/forge_fit.js <deck.dck> [...]
- `gamesum.js`: Triggered draws ("When X enters, draw a card") name no player on the Resolve line: attribute them to the controller on the preceding "triggered" line.
- `gf_parse.js`: Read Forge goldfish logs (a deck vs work/decks/Goldfish.dck: Emrakul + 99 Wastes, which only plays lands) and report how the deck's own game goes under Forge's rules and AI, turn by turn of its own. Usage: node dev/tools/forge-sim/gf_par...
- `gf_run.sh`: Forge goldfish: each deck plays <games> 1-on-1 games against work/decks/Goldfish.dck (Emrakul + 99 Wastes: it only plays lands), Hardest AI, real Forge rules. About 10 s a game plus 30 s start-up per deck, one small container (1200m heap).
- `goldfish.js`: Goldfish a Forge .dck: the deck plays alone against three 40-life opponents who do nothing, many games, in seconds. It answers "does the deck's plan happen?" before a Forge pod (5 minutes a game) is spent on it. Usage (repo root): node d...
- `howwon.js`: Usage: node howwon.js <forge sim log> -- how each player was eliminated, and what dealt the final blow. Reads only what the log states: "Damage:" lines (source card, combat or non-combat, target player) and "Life:" lines.
- `landsread.js`: landsread.js <log> [<log> ...]: read Forge games of one test deck (seat 1) against 3 land-only decks (LANDS_*.dck: an uncastable commander and 99 Wastes). Seth's baseline (2026-12-09): nobody interacts, so the games show how fast Forge
- `pace.js`: Usage: node pace.js <log> [<log> ...] -- per deck, per own turn 1..8: average spells cast that turn (own casts only, no triggers or activations), the share of turns with no spell, and how many games reached that turn. Pools the logs given.
- `parse.js`: Usage: node parse.js <forge sim log> -- per deck: does it function? (not "does it win")
- `plan_check.js`: plan_check.js <log> <card json>...: did each deck play its commander's plan? Per deck, averaged per game. Universal: any duel or pod log. The plan events per commander live in plan_rules.js; a commander with no entry gets the
- `plan_rules.js`: Commander plan rules for plan_check.js. One entry per commander (full card name): the game events that show its plan running. Add a commander here; plan_check.js itself does not change. A commander with no entry still gets the generic
- `plan_turns.js`: node plan_turns.js <log> -- per deck, per own turn: spells, attackers, cards drawn, commander triggers, named token creations, energy events (Saheeli only)
- `play_quality.js`: play_quality.js <log>... [--by <regex with a group, on the file name>] [--skip <regex on deck names>] : how well a deck PLAYS, turn by turn, not who won (Seth 2026-12-13: "I dont care about wins or losses at the moment just consider how ...
- `playprof.js`: Play profile from Forge pod logs: how each seat's deck played, per game. Seats 1-3 are the friend decks (the bar). Usage (repo root): node dev/tools/forge-sim/playprof.js <work/long_X.txt> <X.dck> [<log> <deck> ...] (deck names in work/d...
- `podread.js`: Usage: node podread.js <log> [<log> ...] -- four-player pods: per deck, wins split by how they were won, near-wins and elimination order. Pools the logs given (each log's games are read on their own, so lanes can be passed together).
- `random_goldfish.sh`: Build N random commanders through the app's Random button, then goldfish them beside the friend decks. Usage (repo root): bash dev/tools/forge-sim/random_goldfish.sh <N> <owned json> [games=2000] Decks go to dev/tools/forge-sim/work/deck...
- `removal_targets.js`: Usage: node dev/tools/forge-sim/removal_targets.js <log> [<log>...] [--deck <fragment>] [--list] Answers "does a deck's removal hit the right threats?" (2026-11-26). For every spell or ability a player casts that targets another player's...
- `run_sim.sh`: Usage (repo root): bash dev/tools/forge-sim/run_sim.sh <games> <log out> <deck.dck> <deck.dck> [more decks...] 2 decks = a duel; 4 decks = a four-player Commander pod. Decks live in dev/tools/forge-sim/work/decks (git-ignored).
- `synergy.js`: synergy.js <log>... : how much a deck's cards set each other off in pod games, and how REPEATABLY, not who won (Seth 2026-12-11: "winning isn't the only metric; how good a deck performs repeatably is also a good measure").
- `timeline.js`: Usage: node timeline.js <log> <deck name fragment> [maxOwnTurns=7] -- per game: what that deck did on each of its own turns (land played, spells cast; triggers and activations left out), plus when it died and whose turn that was.
- `to_dck.js`: Usage: node to_dck.js <deck.json from the harness dump> <outdir> -- writes a Forge Commander .dck per commander.
- `weak_commanders.js`: weak_commanders.js <owned json>: mark owned commanders that can lead a deck but likely should not (Seth 2026-12-10, "could is not should"). For picking test commanders, not for the app. A commander is marked weak when nothing in its text...
- `win_cards.js`: node win_cards.js <log> -- per deck: for games it won vs lost, which cards cast, which damaged the opponent player, what its plan triggers did
- `wipes.js`: wipes.js <log> [<log> ...]: what happens in Forge pod games when a board wipe resolves (Seth 2026-12-10: "I don't like wipes but other people do; test what happens when a wipe is played"). A wipe = a resolving spell or ability whose text

## dev/tools/forge-sim/duel

- `duel.sh`: Play a seat in a real Forge game against its AI, one answer at a time (opponent: AI profile Hardest, hand never shown). duel.sh setup / start <mine> <opp>[,<opp2>,<opp3>] <seed> [replay file] / say "<answer;answer>" / save <name> / stop
- `events.js`: events.js: turn the duel log lines on stdin (" [type] message") into a short plain-words recap. Used by play.sh so a player sees what the opponents did, without reading raw log lines. Groups: a run of death lines becomes one "DIED" line;...
- `loop.sh`: loop.sh [deck]: YOU play Seth_Saheeli (or the deck named, e.g. Seth_Inspirit) against Picard, Tellah and Squirrels (Forge AI, Hardest), game after game, in a terminal. Run it in a real terminal (it reads your keyboard), from the repo root:
- `options.js`: options.js: read the numbered option lines (" 12) text") on stdin and print them grouped: identical options (eight "Thopter Token ... gain 3 life") become one line "12, 15-17, 20) text (x6)".
- `play.sh`: play.sh: drive a duel.sh game with short output and a safe pass (2026-12-18). play.sh "<answer>" send one answer (same syntax as duel.sh say), print life totals, my board, hand and the prompt play.sh next pass priority with the turn numb...
- `review.js`: review.js <duel log>: per own turn of the human seat ("Claude"), what the game looked like and what was done. Reads the log of a duel.sh / loop.sh game (state blocks "-- T<n> <player> <phase>" and " [type] message" lines).

## dev/tools/jxa-harness

- `ability_eval.js`: Measures the ability labels over the owned collection and prints how single cards read. Usage: node dev/tools/jxa-harness/ability_eval.js coverage node dev/tools/jxa-harness/ability_eval.js vocab [n] node dev/tools/jxa-harness/ability_ev...
- `analytics_smoke.js`: Browser check of the Collection Analytics tab: real clicks in headless Firefox, network served from owned_raw.json. Usage: node dev/tools/jxa-harness/analytics_smoke.js [index.html/pauper.html] Nothing leaves this machine except that Scr...
- `bottom_up_audit.js`: Bottom-up audit (not part of the committed dev/tests/jxa suite): builds the bottom-up deck for each sample strategy at each archetype and checks it against the reference ranges in plan_targets.json (measured from EDHREC average decks and...
- `bottom_up_compare.js`: Measure 3: bottom-up midrange vs the commander-first baseline for the same tribe and colors. Overlap is the share of the baseline's nonland cards that the bottom-up deck also picked.
- `bottom_up_measure.js`: Ad-hoc driver (not part of the committed suites): archetype separation (measure 1) and collection coverage on thinner collections (measure 2) for a few subtype/color picks. Usage: see the top of dump_decks.js; this file runs after combin...
- `bottom_up_smoke.py`: Browser smoke test for the Bottom-Up Build tab: loads index.html in headless Firefox with a stand-in
- `browser_smoke.py`: Browser smoke test: builds one deck through the real page (index.html or pauper.html) in headless
- `build_catalogs.js`: Writes js/analysis/catalog-data.js from Scryfall's official catalogs (creature types, keyword abilities, ability words). Run from the repo root after a set release: node dev/tools/jxa-harness/build_catalogs.js
- `build_harness.sh`: Usage: dev/tools/jxa-harness/build_harness.sh <output.js> Concatenates prelude.js + the project's <script> files (index.html's order) into one runnable JXA script.
- `build_mechanics.py`: Collect one rules-reminder text per Scryfall keyword ability (not keyword actions: those are verbs inside spell text) and write js/analysis/mechanics-data.js.
- `build_report.py`: Build report: a one-screen scorecard of how a deck is likely to play, read from card text.
- `combined.js`: Stubs so the project's browser-scoped code runs unmodified under osascript -l JavaScript. setTimeout runs its callback immediately, which is enough for the project's async/await code to resolve correctly.
- `compare.js`: jxaPrint isn't defined by combined.js (it only lives in dev/tests/jxa/helpers.js, which isn't part of this harness's concatenation). Defined here, verbatim from dev/tests/jxa/helpers.js, so this file's printed output actually reaches
- `compare_curve_first.js`: Ad-hoc driver (not part of the committed test suite) to sanity-check Curve First mode's directional effect on a real commander build: ramp and wipe counts should drop (capped at 4 and 1), draw and removal counts should rise, and average ...
- `compare_type_mix.js`: Ad-hoc driver (not part of the committed dev/tests/jxa suite) that builds every commander in prefetch_data.json and reports, per build, how far each card type sits from EDHREC's own average deck, plus the total support-role
- `connections.js`: Connection report (not part of the committed dev/tests/jxa suite): reads each card's words as outputs ("gives") and inputs ("wants") on named channels, then checks how a build's cards connect. A synergy is one card's output meeting anoth...
- `deck_lint.js`: deck_lint.js <deck.dck / folder>... [--owned <owned json>] [--list] Yes/no checks on many built decks at once, so builder problems are ranked by how many decks show them (Seth 2026-12-20: "going deck by deck is pretty darn slow"). Reads ...
- `dump_decks.js`: Ad-hoc driver (not part of the committed dev/tests/jxa suite): builds every commander in prefetch_data.json and prints their nonland card names as JSON, ready for synergy_measure.py. Usage: bash dev/tools/jxa-harness/build_harness.sh dev...
- `engine_compare.py`: Compare two dump_decks.js outputs (baseline vs after) for the engine-enablers work.
- `engine_matches.js`: Prints which owned cards fall into each engine class for a commander, so the patterns in js/analysis/engines.js can be tuned by reading the matches. Usage: node dev/tools/jxa-harness/engine_matches.js "Greasefang, Okiba Boss"
- `event_producers.js`: Prints, for a commander, the events its own abilities run on and the owned in-color cards that produce each event, so a person can read the lists. A trailing * marks a weak producer (expensive per use); "flawed" lists what costs a card p...
- `expert_recall.js`: Expert-list recall: for each commander in a decks file, read the commander with the repo's own center reader and report which of the expert's non-land picks the reader links to the commander and which it does not (2026-11-17).
- `fetch_comp_rules.sh`: Fetch the current Magic Comprehensive Rules (plain text) from Wizards. Usage (from the repo root): bash dev/tools/jxa-harness/fetch_comp_rules.sh [OUT_DIR] Default OUT_DIR is dev/tools/jxa-harness/rules/ (git-ignored, about 1 MB). Writes...
- `fetch_otags.py`: (no header comment: add one)
- `fetch_owned.py`: Fetch Scryfall data for every card in the owned-collection CSV.
- `fetch_precons.js`: Fetches the Commander precon decklists (2022 onward, Collector editions dropped) from MTGJSON and writes dev/tools/jxa-harness/precon_full.json, the reference decks shared_terms.js measures the floor from. The file is git-ignored (severa...
- `machine_needs.js`: machine_needs.js <card array json> [<name start>.../--names <json array file>] [--json]: what machine.js reads each card as needing (getMachineProfile().consumes; the builder's dead-text swaps use it), beside what the center reader reads...
- `plan_audit.js`: Plan audit (not part of the committed dev/tests/jxa suite): builds a commander with the real builder, then reports how well the deck carries the commander's plan. For each engine class it lists the owned legal cards, which were picked, a...
- `plan_coverage.py`: Plan coverage: how much of each candidate plan the collection can fill.
- `prefetch.py`: Fetch EDHREC commander pages and Scryfall commander-card data for a fixed
- `prelude.js`: Stubs so the project's browser-scoped code runs unmodified under osascript -l JavaScript. setTimeout runs its callback immediately, which is enough for the project's async/await code to resolve correctly.
- `role_vs_otags.js`: Compares a role reader with Scryfall's role tags (otags) over the owned collection. Usage: python3 -I dev/tools/jxa-harness/fetch_otags.py dev/tools/jxa-harness/otags.json (once; about 100 requests) node dev/tools/jxa-harness/role_vs_ota...
- `shared_terms.js`: Shared-term audit: the scoreboard for theme-plan roles (spec: dev/docs/superpowers/specs/2026-10-29-theme-plan-roles-design.md). Not part of the committed dev/tests/jxa suite. Reads every card's words as terms it MAKES (types, subtypes, ...
- `smoke_browser.py`: Shared runner for browser_smoke.py and bottom_up_smoke.py (stdlib only).
- `synergy_measure.py`: Synergy density: how much of a build concentrates the commander's own engine.
- `theme_support.js`: Ad-hoc measure: how many owned, color-legal nonland cards each theme name matches through the builder's own local counter (findLocalThemeMatches), the same count deriveCommanderThemes uses to keep or drop a candidate theme.

## dev/tools/jxa-harness/precon_research

- `center_links.js`: Which owned cards link into a commander's center, and how. Usage: node dev/tools/jxa-harness/precon_research/center_links.js PREFETCH_DIR "Commander" COLORS [limit] COLORS like "U" or "BG": only owned cards inside those colors are listed...
- `center_report.js`: Usage: node dev/tools/jxa-harness/precon_research/center_report.js DIR "Commander" ... (DIR holds prefetch.json with commanderCards)
- `fetch_average_decks.py`: Fetch EDHREC average decks and the Scryfall card data they need, for goldfish.js.
- `fetch_fixtures.py`: Fetch the data the precon research builds need, into an output directory (not committed).
- `goldfish.js`: Goldfish simulator and link score for whole decks (solo games, no opponents). Measures how fast a deck gets its commander and its linked cards into play, plus how many of its cards link into the commander's web. Usage (from the repo root):
- `make_drivers.py`: Generate the JXA drivers for the precon research builds. No tracked file is modified.
- `owned_commanders.py`: Build owned commanders through the real builder, with quota switches (the 2026-11-04 owned-commander tests).
- `report.py`: Compare the default and oracle builds with each precon.
- `web_ledger.py`: Ledger for one owned commander's web: for each web class (a regex over oracle text), which owned cards in the

## dev/tools/jxa-harness/spike-shared-terms

- `fetchpre.js`: (no header comment: add one)
- `qual.js`: normalise any source card to {name,type_line,oracle_text,subs[]}
- `resv.js`: prototype copy of the builder with a payoff reservation after the role loop, before the creature fill
- `setup.js`: (no header comment: add one)
- `spike.js`: THROWAWAY SPIKE: find synergy from shared terms. Needs come from conditions (never effect targets, never opponent-scoped); makes come from types, keywords and effects. A link = one card's make is another's need.
- `spike2.js`: (no header comment: add one)
- `tribepay.js`: (no header comment: add one)
- `why.js`: (no header comment: add one)
