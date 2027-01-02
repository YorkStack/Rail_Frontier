# Balance review: ranks, commendations, difficulty levels

Written 2027-01-02. Read: `RANKS.md`, `OPERATIONS.md`, `ECONOMY_AND_DIFFICULTY.md`, `quests/FRAMEWORK.md` in full; `quests/NORWAY.md`, `TYNE.md`, `SPECIAL.md` by table and rules; `EXPANSION_DESIGN.md`, `BALANCE_RESULTS.md`, both red team logs, `events/DIRECTOR.md`, `HANDOFF.md`; `content/bank.ts`, `content/vehicles.ts`, `content/stations.ts`, `simulation/bank.ts`, `bank-credit-line.ts`, `accounting.ts`, `calendar.ts`, `objectives.ts`. `quests/RHINE.md` did not exist when I started and appeared while I was reading; it is not reviewed here. `CORE_REVIEW_2.md` does not exist (only `events/CORE_REVIEW.md`). Nothing was run. Figures marked "measured" come from `BALANCE_RESULTS.md` or the red team logs; the rest is arithmetic on them.

Three owner decisions are taken as fixed: regions 2 and 3 open at R3 and R5 in career mode, project loans start at one and return with rank, and the hardest level can dismiss the player.

## 1. The facts the papers did not use

1. A train moves at most 1.33 km per economic day. The steam engine's top speed is 22.22 m/s and an economic day is 60 simulated seconds. The 3 km Norwegian first line takes about three days one way, a 12 km goods leg about 12 days, Boppard to Bacharach about 26. Every condition written as "trains a day", "within 24 hours", "same day" or "longer than 3 hours" mixes two clocks.
2. Today's maps top out near 3 to 4 P₀. The fun critic built the whole Norwegian valley with four trains and earned 1.21 M NOK in year one, then 0.73 M in 180 idle days and 1.18 M in the next year. That is 100,000 to 125,000 per 30 days, or 3.0 to 3.8 P₀. On the Tyne two lines and two trains gave about 113,000 £ per 30 days, 2.7 P₀. Nobody has measured a Rhine or Tyne network with full freight.
3. The cost share is not 50 %. Norway year one: revenue 1,711,216, result 1,214,036, so costs were 29 % of revenue. The Tyne report shows 45 %. The 50 % in the difficulty paper comes from a first partial month.
4. Norway has about 8 km of railway in total when every town is joined, all on the valley floor.

## 2. Do the papers fit together?

They do not. Four promotion systems were written in one morning.

| Point | RANKS | OPERATIONS | ECONOMY | FRAMEWORK | Resolution |
|---|---|---|---|---|---|
| Promotion currency | points, 48 for the top | tiers, no points | none | XP, 28,000 for the top | Points. Drop the XP ladder |
| Rank count | 9 (R0 to R8) | n/a | n/a | 8 (1 to 8) | 9; quest `minRank` 1 to 8 reads as R1 to R8 |
| Money unit | P₀, one train, 30 days | n/a | E, "starter network", one year | P30 with P₀ floor | P₀. E divided by P₀ is 15.2, 13.6 and 14.2 in the three regions, so no fixed factor converts the tables, and "starter network" has no definition a test can check |
| Tiers | 1, 2, 3 = points | B/S/G, "one-off", "yearly" | I to IV as time bands, ladders of 3 and 4 steps | four tiers, 100 to 1,500 XP | Every commendation has one tier, 1 to 3. A ladder pays its highest step reached, never the sum |
| Categories | bau, betrieb, technik, sicherheit, finanzen, staedte, industrie | building, engineering, operating, safety, regional, hidden | money, contracts, industry, towns, region | operations, economy, industry | Contracts count as betrieb. Regional and hidden take the category of what they measure. Region entries are neutral |
| Passive flag | one third cap | not marked | not marked | n/a | Mark them. Passive by my reading: `eco.house-grown`, `eco.handshake`, `town.roofs`, `town.built-by-rail`, `town.old-stones`, O08, S09, H01, H05 |
| Difficulty and score | ignores level | n/a | "no score multiplier" | XP × 0.8 to 1.5 | No multiplier. Level shows as the rim |
| Loan slots | 1, 2, 3, 4 by rank | n/a | 3, 3, 2, 2 by level | n/a | By rank (decided). The level adds no second cap |
| Served stake | 70 % by rail | n/a | 60 % | n/a | 60 % |
| Stakes below the top | R6 and R7 need one | n/a | "all ranks below the top reachable without owning anything" | rank 8 only | RANKS stands; the owner's title asks for it |
| Required milestone | "none is ever required" | n/a | top rank should need `ind.second-leg` | n/a | None required |
| Failed contract | probation if half fail | n/a | up to 150 % of premium and a credit grade step | contract penalty at most 0.15 P30, grade never moves | Penalty in P30 terms, grade never moves |
| Contract slots | 1, 2, 3 at R0, R1, R3 | n/a | n/a | 2, then 3 from rank 4 | RANKS |
| Stake limits | half the works at R8 | n/a | `ind.rail-and-chimney` wants every kind | n/a | The expansion paper allows one works per town. The Tyne has six kinds and three towns, so that badge cannot be won. Rewrite it as "the most the limits allow" |

Point count, with a ladder worth its top step and a one-off worth 1:

| Category | On paper | Earnable today, no contracts, wear, events or stakes | Earnable on today's Norway map |
|---|---|---|---|
| bau | 24 | 21 | about 8 |
| technik | 8 | 7 | 1 |
| betrieb | 12 | 9 | about 5 |
| sicherheit | 20 | 0 | 0 |
| regional and hidden | 6 to 9 | 1 | 0 |
| Railway total | about 70 | about 38 | 12 to 16 |
| finanzen | 23 | 20 | about 12 |
| staedte | 13 | 13 | about 7 |
| region | 14 | 8 | 2 |
| contracts | 19 | 0 | 0 |
| industrie | 22 | 0 | 0 |

The ladder asks for 26 railway points at R8 and 14 at R5. On paper that is comfortable. On the Norwegian map it fails at R5, because B03 (15 km in traffic), E01 (a 120 m climb), E03 and O07 (stations 10 and 20 km apart) and B04 cannot be met there at all. Industry in Norway offers exactly the 10 points R8 needs, with one sawmill to buy. FRAMEWORK asks the catalogues for 35,000 XP; by its own tier values they hold about 30,000 on paper and under half of that with what exists.

Gated on features that do not exist: every contract entry, every industry entry, the whole safety group, rail share, charters, the era calendar, punctuality (no timetable), and R4's "five places" on a three-town map.

## 3. Pacing

Where it is too fast. R1 needs two towns, 200 passengers and one positive 30-day period. The critic's first partial month was already positive, so R1 falls on day 30 to 40, against a target of 80 to 120. R2 needs 1.5 P₀, two trains and 100 freight units; the critic had three trains on day 10 and 3.9 P₀ by day 121. R3's gates were all met by day 129, and on the 60-day calendar the one good review comes on day 60, 120 or 180. A beginner on Level Line holds R3 after about an hour, by pressing adviser buttons. That is the old 5/5 box with a seal on it.

Where the wall is. R4 asks for 6 P₀, six trains and five places. The measured ceiling is 3 to 4 P₀ with four trains, and a second train on the same single line lowers profit. R5 to R8 ask for 10, 15, 22 and 30 P₀. In Norway 30 P₀ is 990,000 per 30 days, 11.9 M NOK a year, eight to ten times what the full map earns. `eco.yield` step four (30 E) is 15 M NOK a year. Town growth might double the ceiling over a decade; nothing on the page supports more.

By level. The gates are fixed in P₀ while profit is scaled by level. With the paper's multipliers a Ruling Grade company needs twice the traffic of a Rolling Line one for the same rank, so its wall is R3. With the measured 29 % cost share the multipliers are 1.18, 1.00, 0.85 and 0.71, and the wall is still one rank earlier.

By calendar. The ladder needs 12 good reviews in total. On the 60-day calendar that is 720 days and restrains nothing. On the 360-day calendar it is 4,320 days (2,160 with the mid-year sitting), more than the whole 4,000-day plan.

Region locks. R5 opens the third region and R5 cannot be reached on any map today. Ship the lock at R5 only together with gates that a bot has reached.

Corrected gates. P₀ is measured per region and per level (the recommended first train on the suggested first line, which `tests/region-first-line.test.ts` already pins). The board sits every 180 economic days in both calendars.

| To reach | Hard gates | Points total / railway / industry | Good sittings | Target day |
|---|---|---|---|---|
| R1 | 2 towns; 200 passengers; one full 30-day period positive; 10 round trips | 0 | 0 | 40 to 60 |
| R2 | P30 ≥ 1.5 P₀ over three full periods; 2 trains; 100 freight units | 3 / 2 / 0 | 0 | 150 to 250 |
| R3 | all first towns in one network; P30 ≥ 2.5 P₀; 500 freight units or 3 contracts | 7 / 5 / 0 | 1 | 400 to 600 |
| R4 | all towns and 2 works sidings; 5 trains; P30 ≥ 4 P₀; 2,500 freight units or 10 contracts at 70 % | 12 / 8 / 0 | 1 | 900 to 1,100 |
| R5 | P30 ≥ 6 P₀; debt under 50 % of company value as a 90-day average; one town up a phase; one line at regional class | 18 / 12 / 0 | 2 | 1,500 |
| R6 | P30 ≥ 8 P₀; one stake served (60 %) for 360 days | 25 / 16 / 3 | 2 | 2,200 |
| R7 | P30 ≥ 11 P₀; two stakes or one at level 2; two towns at phase 3 | 33 / 20 / 5 | 3 | 3,000 |
| R8 | P30 ≥ 15 P₀; the stakes the limits allow, at least 2; every town served; no probation for 720 days | 42 / 24 / 8 | 3 | 4,000 |

Three rules go with the table. A gate may not exceed 80 % of what the reference bot earns on that region at the target day; R5 and above cannot be set until the four extra places per region exist. The points asked may not exceed half of what that region can offer with shipped features, checked by a test. The credit grade gates are dropped: a new company is B by default and any company with twelve profitable periods is A, so they test nothing.

Punctuality leaves the gates until it has a definition in economic days.

## 4. Dominant strategies and exploits

1. The cheapest path to R3 is the adviser. No gate before R4 needs a decision. The fix is the later target days above plus railway points that need a loop, a goods train or a hand survey.
2. Sawtooth growth. The board grades "profit against the year before", O02 and `eco.frugal-hand` want "not below last year", O09 wants 10 % above the best year. The best play is to hold wagons back and add one a year. Grade against the trailing two-year average and give O09 no points.
3. Honour farming. Seven yearly honours on the 60-day calendar come six times per 360 days. RANKS excludes them from promotion; FRAMEWORK gives every milestone XP. If honours ever carry value, a 2 E loan kept open (about 60,000 NOK interest a year) buys "Prompt Payer" six times a year. Honours and records must be worth nothing for rank, in writing.
4. Loan badges reward debt the player does not need. `eco.last-farthing` and `eco.clear-of-bank` are bought with interest by a company that is rich on Level Line. Keep one of them, at tier 1.
5. Debt gate. Repay before the sitting, borrow after. The 90-day average closes it.
6. Industry does not out-earn the railway as designed (15 to 20 % on top, 25 % cap, three-year payback). The real ranking today is wagons (five months) far ahead of stakes (three years) and lines (four to five years). Until freight is fixed, the dominant strategy on Rhine and Tyne is to hang wagons and ignore everything else.
7. Contract premiums. ECONOMY sets 0.05 to 0.3 E each, which is 0.8 to 4.5 P₀. With a rolling board and three slots a player clears far more than "two to three a year", and on the short calendar "a year" is 60 days. Use FRAMEWORK's scale: premium 0.1 to 0.4 of P30 at signing, with the exposure limit.
8. Commission XP by level (× 1.5 on the hardest) against "no multiplier". One currency removes it. Commissions feed points: a kept class C is 1 point, a kept class D is 2, a unique one adds 1, A and B pay money and standing only. At most a quarter of the points counted for a promotion come from commissions.
9. `companyValue` counts assets at purchase cost for ever. `eco.house-grown` steps two and three (40 and 150 E) are reached by sleeping for 15 and 50 years at today's income. They are passive and should say so.

## 5. Difficulty levels

Level Line. A Norwegian beginner with 5.0 M who builds the first line (0.75 M), two dear stations (0.5 M) and one useless line cannot afford the 3.78 M cliff line as well; the bank refuses it on income. With a useless valley line (0.83 M plus a train) 2.7 M remains and the first line earns about 0.45 M a year. Year 5 closes in profit. The same holds on Rhine and Tyne. It is safe, and money still piles up: 151, 195 and 236 P₀ of capital against a first line of 23, 56 and 57 P₀. Cut it to 80 %.

Ruling Grade, Norway, 0.3 M. Two halts leave 250,000. The first line with train costs 754,331, so the loan is about 484,000 and the own share 35.8 % against a required 35 %. The margin is about 6,000 NOK; one sloped station site breaks it. The paper's own example (36 months, 0.19 M a year against 0.25 M) gives a cover of 1.3 where the level demands 1.5, so the bank refuses the loan the paper describes. Sixty months pass (about 118,000 a year, cover 1.7 or better). It is an opening with one legal move.

Ruling Grade, Rhine and Tyne. The Rhine opening costs 5.72 M. With 3.0 M the player needs about 2.8 M; on today's terms the bank's limit over 60 months is 3.26 M, and with cover 1.5, two more points of interest and the lower profit it falls to roughly 1.3 to 1.9 M. No opening. Tyne: 1.5 M against 2.41 M needs about 1.0 M; the limit falls from 1.42 M to roughly 0.6 to 0.8 M. No opening. First values that should pass: 4.5 M Mark and 2.0 M £.

One loan slot. On levels with a founder loan the first line does not use the slot. Ruling Grade has no founder loan, so the first line holds the only slot for up to 60 periods and the second train (180,000) must come from 0.1 to 0.2 M of free profit a year. R2 then takes 500 to 800 days. The opening loan should not count against the slot on any level.

Levels 3 and 4. They share harsh events and loan slots. Profit differs by 0.74 against 0.50 on paper and by 0.85 against 0.71 with the measured cost share. After the opening the player feels the same game with slower money. Set Mountain Line to normal events and let Ruling Grade be the one level with arrears, dismissal and the single save.

Death spiral on Ruling Grade. Cover 1.5 leaves a third of income free. A harsh S2 takes up to 0.45 P30 in its month, which is more than that third, so the instalment is missed. The second failed contract in a year lowers the grade. Two missed instalments bring receivership: no building and no contracts, so income cannot recover. Grade D puts the manager on probation, which takes back a loan slot. Three failed reviews end the career, and on the 60-day calendar three reviews are 180 days. Each step is defensible alone; together one bad season can end a company in under an hour. Breaks: contract failures never move the grade; receivership after three missed instalments on every level; sittings 180 days apart, so dismissal needs at least 540 days; events capped at the free share of income while a loan runs.

| | Level Line | Rolling Line | Mountain Line | Ruling Grade |
|---|---|---|---|---|
| Capital N / R / T (M) | 4.0 / 16.0 / 8.0 | 3.0 / 12.0 / 6.0 | 1.5 / 8.0 / 3.5 | 0.35 / 4.5 / 2.0 |
| Fares | × 1.10 | × 1.00 | × 0.95 | × 0.88 |
| Operating costs | × 0.90 | × 1.00 | × 1.15 | × 1.35 |
| Own share, cover | 20 %, 1.2 | 30 %, 1.3 | 30 %, 1.4 | 33 %, 1.4 |
| Rate | minus 0.5 | today | plus 1 | plus 2 |
| Founder loan | 2 %, 12 free | today | 4 %, 6 free | none; opening loan exempt from the slot count |
| Events | gentle | normal | normal | harsh |
| Missed instalments to receivership | never | 3, then 24 months of rescue | 3 | 3 |
| Contract penalty, share of premium | 0 | 50 % | 100 % | 150 %, grade untouched |
| End of company | never | by choice | liquidation | liquidation, dismissal after 3 failed sittings on probation |

The fare and cost rows are chosen to give profit factors of about 1.18, 1.00, 0.80 and 0.60 at a 30 % cost share. They need the measurement in section 9.

## 6. Unlocks that change tested systems

- Loans from three to one. Safe on Level and Rolling Line in Norway, where the whole valley costs 2.4 M. On the Rhine the second line needs the slot at once, so R2 must stay early. Loans running in an old save stay; the new limit applies to new applications only.
- Region locks. There is no profile today, so every existing player would lose two regions on update. On first run, open every region in which a save exists, and give the profile the highest rank any save earns (capped at R3).
- Electrification moves from 1900 to R5 and the era date, regional track to R2, town station to R1. Old saves keep what is built and may extend it. Tests that build these on day 0 need a career flag that defaults to off, or most of the 556 tests change meaning.
- First hour. With R1 on day 40 and R2 near day 200, the town station and the second loan arrive before they are missed. Main line class at R4 sits behind the wall, which blocks B11 for everyone.

## 7. Randomness

Cannot be earned with events off: S01 to S09, R01, R04, R06, H03, H04, and on Level Line the four the economy paper lists. That is 20 of the 70 railway points. On gentle, S3 events come only in stage 3, so S03 and S08 mostly wait for luck. R01 needs a winter with a drift warning, R04 a flood year, S04 gold needs 25 different sites struck where a map has perhaps ten, S07 and H03 pay for suffering or for a dice roll.

Rule: event-dependent entries never count towards the railway minimum of a promotion. They count towards the total only. A yearly honour that needs an event is awarded per occurrence, and if 720 days pass without a qualifying event the director schedules one with a warning. S04 gold drops to 10 sites.

## 8. Calendar

Use three clocks, all in economic days, the same in both calendars:

- Round, 60 days: year note, commission offers.
- Sitting, 180 days: board grade, promotion, probation. On the short calendar this is every third New Year.
- Service year, 360 days: every honour, record, streak and "yearly" threshold. Drop the `daysPerYear / 360` scaling; a 60-day profit figure swings by a third with one train arrival more or less on a 26-day run.

Only era conditions stay on the calendar. S09, H05 and H01 become 2,400, 3,600 and 1,200 days. O08 cannot stand: an engine runs at most about 480 km in 360 days, so 10,000 km is 21 service years. Set it to 500, 1,500 and 4,000 km.

Conditions to rewrite in trips or days: B04 and B06 (four and three trains a day need over twenty trains on a line that holds two; use round trips per 30 days), O02 and O06 (waiting in hours), O07 and the night mail quests (24 hours for 20 km against 15 days of running), R05 (20,000 t of coal needs 33 wagons on every one of 15 trips a year), E03 (gold at 80 km/h equals the steam engine's top speed), and every `service` objective in the quest catalogues.

## 9. What must be simulated before release

1. P₀ and cost share per region and level. Recommended train on the suggested line, 360 days. Pass: profit factors within 0.05 of 1.18, 1.00, 0.80, 0.60.
2. Ceiling. Adviser bot, each region, Rolling Line, 3,600 days, both calendars. Record P30 every 180 days. The gates in section 3 are then set at 80 % of this curve.
3. Rank days. Same bot with the career on. Pass: each rank within 20 % of its target day on Rolling Line, R1 never before day 35, R3 never before day 350.
4. Level Line with mistakes. Bot buys two city stations and one line with payback over 20 years, then follows the adviser. Pass: operating profit after interest above zero in service year 5, all regions.
5. Ruling Grade opening. Scripted player, 10 seeds per region. Pass: the bank grants the opening loan at 60 months with the station on its default site and on a site 50,000 dearer; 7 of 10 survive 3,600 days; an idle company reaches receivership before day 1,440.
6. Spiral. Ruling Grade, negligent bot, 200 seeds. Pass: no dismissal before day 540; under 1 % of careers lose the company within 360 days of a single S2 or S3.
7. Freight after the fix. Wagon payback on Rhine and Tyne between 3 and 6 years; then repeat experiments 1 to 3.
8. Point pool. A test counts, per region and shipped feature set, the points a bot can reach in 4,000 days. Pass: at least twice the requirement of the highest rank shipped, event entries excluded.
9. Sawtooth. A bot that adds one wagon per service year against one that buys all at once. Pass: the second has the better or equal review history.
10. Commissions. The 200-seed harness in FRAMEWORK 5.5, plus: points from commissions stay under a quarter of any promotion.

## 10. Verdicts

RANKS: keep the structure (gates, points, sittings, probation, unlock table), change the numbers. The P₀ multiples, the R1 to R3 pace, the review count by calendar and the grade gates are wrong as written. R6 to R8 cannot be tuned before the map grows.

OPERATIONS: keep the top 20 as a list, change about half of its conditions. Everything "per day" or "in hours" must be rewritten, every entry needs a tier and a passive flag, and each region needs at least 20 railway points that its map can deliver. Cut B11, O08 and S07 from the first wave. The safety group ships only with wear and events and never carries a promotion.

ECONOMY_AND_DIFFICULTY: keep the four levels, the "what losing means" steps and the rim idea. Change the unit to P₀, the Ruling Grade capital on all three regions, the cost share, the contract premium size and the grade penalty. Cut the `daysPerYear` scaling, `eco.yield` and `eco.house-grown` above their second step until a bot has reached them, and one of the two loan badges.

FRAMEWORK (quests): keep the order book, the four classes and the exploit table. Cut the XP ladder, the eight-rank table and the level multiplier.

## 11. Top ten risks

1. The wall at R4. Three ranks in an hour, then gates at two to ten times what the map can earn.
2. Four promotion currencies. If two ship, neither can be balanced.
3. The day clock. Conditions written for trains that run several times a day, in a game where a train covers 1.3 km a day.
4. No opening on Ruling Grade for Rhine and Tyne, and a 6,000 NOK margin in Norway.
5. The short calendar. Reviews, honours and dismissal run six times as fast, and 60-day figures are noise.
6. Rhine and Tyne freight. Every P₀, E, premium and stake figure there changes after the fix.
7. The Ruling Grade spiral from one event to dismissal.
8. The point pool on real maps. Norway offers 12 to 16 railway points against 26 asked, and industry has no slack.
9. Region and loan locks landing on existing saves and on a test suite that assumes everything is open.
10. Commendations that need events, on levels and settings where events are rare or off.
