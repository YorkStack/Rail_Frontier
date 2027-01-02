# Career, commendations and order book: the lead's build plan

Date: 2027-01-02. Status: proposal to the owner, not yet approved.

This plan settles what is built from the eight design papers (`RANKS.md`,
`OPERATIONS.md`, `ECONOMY_AND_DIFFICULTY.md`, `quests/*.md`) after four reviews
(`BALANCE_REVIEW.md`, `BUILD_PLAN_REVIEW.md`, `redteam/career-fun-verdict.md`,
`redteam/career-veteran-verdict.md`). Where the reviews disagree, the decision
and its reason are given here.

## What the owner has decided

- Selectable difficulty levels for the whole game; tight money with a contract
  board.
- A rank system from rookie manager to railway and industry magnate, with
  commendations unlocked by milestones.
- Optional side commissions per region, possibly risky, that raise the player's
  experience and feed the rank system.
- In career mode regions 2 and 3 open at rank 3 and rank 5; free play stays
  open.
- Parallel project loans start at one and return with rank.
- On the hardest level the board may dismiss the player after three bad reviews
  on probation.

## What all four reviews agree on

1. The ladder above R3/R4 is written for a map that does not exist. Today's maps
   earn three to four times a first line; the papers ask for up to thirty.
2. One clock. A train covers at most 1.33 km per economic day. Nothing may be
   worded per day, per hour or "on one day". Every duration is in economic
   days, no window under 20 days.
3. One promotion currency, not four.
4. The base game carries the career, not the other way round: hand-drawn track
   that works, money that is tight and measured, the Rhine/Tyne freight fix,
   more places per map.
5. Stakes must arrive in the first half hour, not after two to five hours.

## Decisions where the reviews disagree

| Question | Decision | Reason |
|---|---|---|
| Ladder first (producer) or order book first (fun critic)? | Both in the first slice, small. | A ladder alone scored 4 and 3. The order book is what creates stakes; the title and the board give it a frame. |
| Points (balance, producer) or no points (fun critic)? | One visible figure called experience. Each commendation and each kept commission is an entry in the service record; commissions weigh 1 (B), 2 (C), 3 (wager). Promotion is gates plus experience plus the board's grade. No XP table, no service marks, no caps by category. | The owner asked for experience that commissions raise. One counter that the player can read meets that and stays tunable. |
| Cut wagers, dilemmas and chains (producer) or build them first (fun critic)? | One small wager and the constrained-line subsidy are in slice 1. Dilemmas and chains come with the second region. Class A is cut. | These are the entries both critics named as the ones that give stories. |
| Round every 60 economic days or once per calendar year? | Every 60 economic days on both calendars; the first round at day 60, also at R0. | Once per calendar year would be one offer per 60 to 90 minutes of play on the long calendar. |
| How often does the board sit? | It grades the trailing 360 economic days, once per 360 days. | A 60-day sample is two to five train round trips. |
| Career only on the 60-day calendar (producer)? | No. Everything runs on economic days, so either calendar works. | Avoids a second code path and keeps the owner's calendar option. |
| Separate contract lane? | Not at first. One order book with commissions; plain transport contracts are added when money is measured. | Scope. |
| Old saves | Continue as free play without rank or locks. A region where the player already has a save stays open. | No player loses anything. |
| Second loan | At R1, third at R3, fourth at R5. | Under tight money a single loan for two hours reads as punishment. |
| Region lock | Ships together with rank carry-over: a new company in region 2 starts at the rank earned, less one. | Otherwise promotion is rewarded with a restart. |
| Dismissal | A board ultimatum: one figure, one date, shown in the HUD. Three missed ultimatums on the hardest level end the career; the company continues as free play. | Three overlapping failure ladders were written; this is the one that stays. |

## Slices

Each slice is playable, merged only after the full checks, and followed by a
blind playtest with fresh players.

### Slice 0, in flight
Fix round two (`studio/after-blind2`) to `main`: freight from the player's own
station, Enter does not buy, hand-drawn track with ground colours and "adapt to
terrain", station siting aids. The events branches continue with one programmer.

### Slice 1, "something at stake" (Norway)
- Difficulty: two levels. Level Line (today's capital, today's help) and
  Rolling Line (3.0 M NOK, adviser without buy buttons once the first train
  earns). New careers default to Rolling Line.
- Order book: a round of three offers every 60 economic days from day 60. One
  accepted, one running. About ten Norway templates on three objective types
  (deliver to a destination counted from acceptance, connect a place, build a
  line under a gradient and cost limit): N01, N03, N06, N09 as the small wager,
  N10 shortened to one service year, plus five more from `NORWAY.md` rewritten
  to windows. Deposit, penalty, exposure limit, honest risk band. The accept
  dialog shows the gap and the hazard, not a shopping list.
- Year report with the board's grade A to D over the trailing 360 days and one
  target for the next sitting.
- Ranks R0 to R3 with a certificate card and a HUD seal. Unlocks: town station
  and goods shed (R1), second loan (R1), regional track (R2), city station and
  third loan (R3).
- Ten commendations that work on today's counters: first year in the black,
  yield steps 1 and 2, first loan repaid without a missed instalment, town
  market, region opened, first goods train, the crossing place, busy single
  line (bronze), below the estimate (bronze).
- Save: one `career` block and one `orders` block in the next schema step.
- Check: bot career on both levels reaches R3 between day 400 and 600 and never
  faces a gate above 80 % of what the bot earns. Blind question: "Did you have
  something to lose in the first half hour, and what do you want to do next?"

### Slice 2, money measured (Rhine and Tyne)
Bot career harness as a permanent tool, freight rebalance, Tyne harbour takes
steel without oil, house coal as a town demand, cost shares measured. Then the
career opens on Rhine and Tyne with eight templates each that are specific to
the region (Forty Heats, the Argo, the works siding, dry feet to Bacharach,
the big wager), not renamed copies.

### Slice 3, events meet the order book
Events to `main` after their own gate and blind round. Then event commissions
(mail through the drift, relief trains), deadline extension for blocked days,
and the safety commendations. Wear and the depot.

### Slice 4, a bigger map
Eight to twelve places per map opened in rings, one map-edge connection,
player-placed loops and trains following each other between them. Then R4 and
R5, the region locks with rank carry-over, the hard level with the board
ultimatum, dilemmas and the first chain.

### Slice 5, the second leg
Stakes in works (sawmill first), "served" at 60 % of output on the player's own
trains, R6 to R8, the industry commendations.

## Cut
XP tables, service marks, category caps, class A commissions, locks on colours
and names, rim metals and gold seals as goals, House Rules, adviser modes per
level beyond the one switch, decade-of-waiting badges, double or nothing, seat
on the board, multi-year "keep doing what you do" pledges, objectives tied to
an hour or a single day.

## Numbers that are starting values only
All gates, rewards, deposits and capitals. None is frozen before the bot
career harness of slice 2 has measured it. `BALANCE_REVIEW.md` holds the
corrected gate table (1.5 / 2.5 / 4 / 6 / 8 / 11 / 15 times a first line's
profit) and the experiments to run.

## Addendum, 2027-01-02: maps, shunting, blind round 3

**Maps (see `docs/studio/maps/`).** Denser, not larger. Seven to eight places per map; terrain sizes stay.
Before any new place: demand splits only over places a station reaches; fares stop paying for detours;
served growth gets a cap. First step is Norway with six playable places (today's three, a hamlet moved out
of Granli's catchment, Øvredal, the mine at the valley head) and the capital visible but grey. Growth without
a railway in its cheapest form: one step per place per year on staggered days, up to 1.25 times the start.
This is slice 4a; the capital, the saddle and the capacity mechanic are 4b; then Rhine, then Tyne.

**Shunting (see `docs/studio/shunting/`).** Never on every purchase, never a gate, no experience for solving.
After slice 1: a schematic yard book of about sixteen hand-made yards with the veteran's rule repairs and the
rookie's five-step introduction (5 to 7 days), then a blind test. Slice 2: the freight-yard build command with
a rating in one sentence. Slice 3: the owner's works collection as an order-book card, night goods, timber
pairs, the breakdown train; one Norwegian diorama if the blind test was positive. Slice 4: the player's own
yard worked by hand, solution kept as the yard's working instruction, records and a chronicle line.

**Blind round 3 on `main` 9ae6071.** Player E (Tyne, goods, by hand): 123 actions, two years, built 13 km by
hand, found the goods train from his own station; lost money both years. Player F (Norway, guided, cautious):
66 actions, three years, never gave up, 5.0 M to 6.3 M NOK; nothing left to do after the first year.
The three findings of round 2 are closed. Open for fix round three:
1. "Adapt to the ground" estimated 1.996 M £, cost 3.09 M £.
2. The recommended goods train promised a profit the adviser later denied; a pure industry railway on the
   Tyne loses money and says so late.
3. A third station near a works already served: every site warns; existing stations and their rings are
   not shown while siting.
4. Works labels at wide zoom sit beside the works ("nothing in reach").
5. No junction onto existing track offered; the planner wants a parallel line.
6. Three wagons at most by hand, six in the recommended train.
7. The level-crossing box for Granli appears before anything is built, and in England.
8. Two advisers' offers for the same timber with different prices; forecast changes right after purchase;
   "trains wait 678 hours" after buying the second track.
9. Camera inside a tree; town card says "build a station" without a build button; raw `town:0–town:0`;
   "Bahnhof–Bahnhof"; "Fahrgäste" for coal; wheel zooms to the centre; clipped and repeated texts.
