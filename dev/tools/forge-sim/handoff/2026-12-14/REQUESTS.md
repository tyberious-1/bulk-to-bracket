# Test requests for the test-runner machine, 2026-12-14 (from the builder session)

Seth has about 8 hours of background time on this machine today. Do the requests in order. Judge nothing by wins: the numbers
we need are play stats (trig/g, on@6, cmd turn, dead, removal targets). Rules: no TMNT deck, no Rosheen, no Ivy; friend decks
stay on this machine (never commit them or their logs); commit only the text files in `results/`.

## Setup (once, from the repo root, branch `exp/loop-builder`)
```bash
git fetch origin && git checkout exp/loop-builder && git pull
cp dev/tools/forge-sim/handoff/2026-12-14/decks/*.dck dev/tools/forge-sim/work/decks/
# card data for removal_targets.js (Scryfall fetch, needs every deck incl. your friend decks):
node dev/tools/forge-sim/fetch_deck_cards.js dev/tools/forge-sim/work/precon_cards.json dev/tools/forge-sim/work/decks/*.dck
# job files; pass YOUR friend deck file names (Picard, FFX, Tellah):
bash dev/tools/forge-sim/handoff/2026-12-14/make_jobs.sh Friend_Picard.dck Friend_FFX.dck Friend_Tellah.dck 4
```
Decks: `ALOOP_*` = the 30 test commanders built by the Loop (what main builds now), `AMAIN_*` = the same 30 by the old builder.
The list and what each deck should do: `testset30.txt`.

## R1 (start now): Loop decks in real pods, 30 decks x 4 games vs Picard + FFX + Tellah
```bash
H=dev/tools/forge-sim/handoff/2026-12-14
setsid bash $H/pool.sh $H/jobs_ALOOP.txt 4 $H/prog_ALOOP.txt &    # slots: 4 at 2560m heap; lower it if RAM < 16 GB
```
**Why:** today I judge builder changes with fast games against a lands-only dummy (30 s a game). That measure has only been
checked against goldfish, never against real pods. This asks: do the decks that look good against 99 lands also play their plan
in a real pod?
**My prediction:** across the 30 decks, pod cmd turn ranks with lands-only cmd turn at r >= 0.7; on@6 and trig/g at r >= 0.4
(pods slow everything down, so values drop, but the order should hold).
**Stop rule (mine to apply, not yours):** below r 0.4 on on@6 and trig/g, the lands-only scorecard does not predict pod play
and I go back to pods for judging changes.

When done: `bash $H/summarize.sh ALOOP`, then push the results (see "Sending results").

## R2 (only if `GO_R2` below says GO): a builder change, same 30 commanders, same pods
I am testing one change on my machine first (goldfish + lands-only). If it passes, I push 30 `CLOOP_*` decks into `decks/`
and change the line below to `GO_R2: GO`. Pull before you start each request.
```bash
git pull && cp $H/decks/CLOOP_*.dck dev/tools/forge-sim/work/decks/ && bash $H/make_jobs.sh <same 3 friend decks> 4
setsid bash $H/pool.sh $H/jobs_CLOOP.txt 4 $H/prog_CLOOP.txt &
```
then `bash $H/summarize.sh CLOOP`.

GO_R2: GO (2026-12-14 08:05, Seth's new goal: judge this change in pods; the 30 CLOOP_ decks are in decks/)

## R2 runs right after R1 (or alongside it if you have free slots).

## R4 (only if `GO_R4` says GO): a second change, flexible removal; same steps as R2 with prefix FLOOP
GO_R4: NO (step 3 skipped before building: the Loop already has the flexible removal; run R3 after R2)

## R3 (last, only if time is left after R1, R2 and R4): old-builder decks in the same pods
```bash
setsid bash $H/pool.sh $H/jobs_AMAIN.txt 4 $H/prog_AMAIN.txt &
```
then `bash $H/summarize.sh AMAIN`. **Why:** the Loop vs the old builder in real pods, in play stats: does the Loop's lower
interaction (13 vs 16 removal and the like in goldfish; 3x fewer hits on enchantments vs the dummy) show up as fewer opposing
engine pieces removed in pods (removal_targets.js), and does its faster engine (on@6 63% vs 58% lands-only) hold?

## Sending results
Commit only `dev/tools/forge-sim/handoff/2026-12-14/results/*.txt` to a branch `tester/2026-12-14` and push it:
```bash
git checkout -B tester/2026-12-14 && git add dev/tools/forge-sim/handoff/2026-12-14/results/*.txt
git commit -m "Tester results 2026-12-14: <sets>" && git push -u origin tester/2026-12-14 && git checkout exp/loop-builder
```
Push after each request finishes, not only at the end. If something looks off (a deck that never casts its commander, games
that all time out, a stall), write one line about it in `results/NOTES.txt`; do not rerun with different settings.

## Timing guide
On the builder machine a duel takes about 2 minutes with these settings; a 4-player pod is slower (guess 4-8 min). 120 pod
games at 4 slots is about 2-4 hours. If R1 runs long, it still comes first; R3 is the one to cut.
