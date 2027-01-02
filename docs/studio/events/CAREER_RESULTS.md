# Event careers: results

Layer A of the proof in `DIRECTOR.md` 5.1: the director, the risk model, the weather and the event plans are the game's own code, and the company around them is invented from a seed (`tools/events/career-model.ts`). Run it with `node_modules/.bin/tsx tools/event-careers.ts 100 50 all --write`. The CI form (30 seeds, three sizes, 20 years, three bots) is `tests/event-director.test.ts`.

Layer B is `tools/event-layer-b.ts`: full careers in the real simulation on the beginner's network. Its table is in section 4.

This page was rewritten after the review in `CORE_REVIEW.md`. Section 1 says what the review changed and what the figures were before and after. Section 2 lists what still fails.

## The company model

A career has one, four or ten lines of 8 km, or grows from one to eight. Each line is 20 edges with hazards drawn from the seed and weighted by region, and each edge has its own ground cost between 0.3 and 3 times the usual. Line k carries a share of 1/(k+1) of the traffic. A closed day loses revenue, taken as 1.5 times the operating profit. Half of the companies with four or more trains have a works; it stands on the trunk and its gang reaches the first two lines.

Three bots. The absent bot answers nothing and keeps nothing up. The ordinary bot overhauls a train in the orange band, renews track in the red band, buys no measure and takes the defaults. The prudent bot overhauls at 70, renews at 50, buys a measure when a badge reads high and takes the cheapest course by estimate.

## 1. What the review changed

### Fees and impact (gate 1)

Before, the director committed an impact as a share of P30 and the plans fitted the fee to it. The reviewer measured what that did: one tree cost 2,489, 13,699 or 50,377 by company size.

Now a fee is a share of an asset price. A gang day is 3.5 % of what an engine shed costs (2,100, or 3,150 from a contractor), claims and rails are shares of what the stretch cost to build, repairs are shares of the engine's price. Clearing a tree costs the same at every company. The impact is a result: the fee plus the revenue the company's own traffic loses at that place, with the stated risk come true. The director admits a candidate only where that lies between 0.03 P30 and the cap of its class. Where it lies above, the event is made milder in two steps (a lighter stated risk, then no full closure); where it still does not fit, or lies below 0.03, the site is no candidate.

The consequence the reviewer predicted is in the tables: a company of ten lines and thirty trains has almost no events in wave 1 (0.23 a year with ordinary care against 2.74 before). A tree on one of its branches is upkeep. Its events would have to come from bigger structures and busier sections, and wave 1 has none of those.

### No reflex answer (gate 2, check P9b)

P9b: of the pairs of career and type with five or more struck events, how many have one response that is best more than 80 % of the time. The reviewer measured 78.6 % on the old plans. After the change, on normal over 50 years:

| Type | Pairs with a reflex answer | Share |
|---|---|---|
| tree | 224 of 814 | 27.5 % |
| snowdrift | 113 of 350 | 32.3 % |
| flood | 249 of 853 | 29.2 % |
| grass fire | 77 of 294 | 26.2 % |
| failed in section | 90 of 308 | 29.2 % |
| broken rail | 83 of 365 | 22.7 % |
| all | 836 of 2,984 | 28.0 % |
| companies without a works | 606 of 1,968 | 30.8 % |

The limit is 40 %. Gentle has 32.7 % (37.0 % without a works), harsh 27.9 % (30.0 %).

What makes the answer vary inside one company now: how likely the warning is (read from the weather of the onset day, so a severe gale is "likely" and an ordinary one "possible"), how much of the line a speed order covers, how big the tree is (a small one is cleared the same day, a big one shuts the line), what the stretch cost to build, how far the gang is, how much of the line's traffic is passengers, and how far the nearest train of one's own is from a failed one.

### The other gate items

- Speed orders start two days before the onset (gate 3). The price on the button is for those two days.
- A measure multiplies the selection weight of its site and nothing else; badge and acceptance read the exposure (gate 6). Care lowers the rate through the company's risk index.
- A warning counts as the last type whether it strikes or not and starts the type's cooldown; a false alarm rests its places for 60 days; every place of a storm rests for 180 (gate 7).
- Repeat rule as rewritten by the reviewer: the same type never within 180 days, never while the day offers another type, never a third time running once the company has had another type on offer. A repeat the rule allows is taken only three times in ten by a company that has another type.
- The soft ramp after the type cooldown multiplies the acceptance chance too (review 1.5).
- The whole of what a course books is capped by the class's share of liquid means; a committed failure waits for an engine that is merely out of traffic (gate 10).

### Constants measured again

`MEAN_STRIKE` 0.65 became 0.42, because most warnings now say "possible". `MEAN_FOUND` 0.62 became 0.30, because admission by cost leaves fewer candidates. Both are constants and stay constants (review 1.2). Base rates: tree 0.21, snowdrift 8, flood 0.35, grass fire 6, failed in section 0.12, broken rail 1.5.

### Thresholds corrected by the reviewer

P2: lags 1 and 2 between -0.20 and +0.12, later lags within ±0.12; machine events alone at most +0.10 at every lag. P9: the absolute floor is a fifth of the setting's cap for a minor event. P14: repeats at most 12 % of consecutive pairs per size, none within 180 days, none three running. P20: bands for the ordinary bot, and at least one card a year on a small company. New in `tools/events/checks.ts`: P9b, P6, P10 and the gap-bin half of P4.

One change of measurement is mine. P1 is now taken per company size and bot, and judged on the ordinary and the prudent bot. Pooled over the bots of one size it measures the mixture of three rates, which exceeds 1.35 even for pure chance, and the absent bot's rate climbs over a career as its railway rots.

### Before and after, normal, 50 years

| Measure | Before the review (200 seeds, two bots) | After (100 seeds, three bots) |
|---|---|---|
| Gap variation | 1.06 to 1.21 pooled per size | small 1.27 and 1.35, medium 1.10 and 1.33, large 1.36 and 1.75 (ordinary, prudent) |
| Largest autocorrelation | -0.116 at lag 1 | -0.078 at lag 1 |
| Warned at the lead of the class | 100 % | 100 % |
| Pile-ons | 0 | 0 |
| Worst 30 days | 0.66 P30 | 0.48 P30 |
| Worst year, 95th percentile | 10.0 % | 6.5 % |
| Wide choice, serious and minor events | 93.0 % and 56.6 % | 92.3 % and 28.0 % |
| Reflex answer inside one company (P9b) | 78.6 % (reviewer's run) | 28.0 % |
| Prudent against absent, yearly loss (P10) | 63 to 75 % lower (reviewer's run) | 43 to 85 % lower |
| Struck events a year, small, medium, large | absent 1.57, 2.47, 3.08 | ordinary 0.82, 1.06, 0.23; absent 1.15, 2.48, 0.34 |
| Same type twice running | 11,831 cases | 4.2 to 21.0 % of pairs by size, none within 180 days, none three running |

## 2. What does not pass

- P1 on large and growing companies: 1.36 (ordinary) and 1.75 (prudent) on ten lines, 1.61 for the prudent growing company. A large company has one or two types it can meet at all, and they come in their season or not for years. Small and medium companies pass.
- P9, minor events: 28.0 % have a choice that differs by 30 % of the impact and by 0.02 P30, and 50 % are required. With fees from asset prices most admitted minor events cost between 0.03 and 0.05 P30, so a difference of 0.02 P30 is half the event. The pooled half of P9 and all of P9b pass.
- P14: repeats on large companies are 21.0 % of consecutive pairs against a limit of 12 %, for the same reason as P1. The type shares, the 180 days and the three in a row pass.
- P20: the ordinary bot gets 0.82, 1.06 and 0.23 struck events a year against bands of 0.6 to 1.3, 1.5 to 2.5 and 2.1 to 3.4. The small company is inside. The medium one is short and the large one has almost none, which follows from gate 1. A small company sees 2.84 cards a year.
- P1 and P10 on the other settings: on harsh the prudent small company has a gap variation of 1.45, and its yearly loss is 37.2 % below the absent bot's where 40 % is the floor. On gentle the figures are 1.24 and 42.5 %, and the large company's prudent bot is 85.9 % below the absent one, just over the ceiling of 85 %.
- P6: the longest gap lies between 2.5 and 8 mean gaps in 86.8 % of careers (90 % required). P4: the fullest gap bin holds 28.8 % (22 % allowed).
- P17 (share of opportunities) cannot be met with one opportunity type. P3, P16 and the calendar-month half of P4 are not computed.
- Layer B (section 4): booked costs equal the card in all 35 events. Measured lost revenue is within 15 % of the card in none, rates are 0.2 to 0.6 a year, and five of twelve careers exceed the 30-day limit once the measured revenue loss is counted.

## 3. Five years on the beginner's network

Two lines, two trains, nobody overhauling anything. `node_modules/.bin/tsx tools/probe-five-years.ts <region> 2 5 <setting>`.

| Region | Setting | Cash after five years | Result of year 5 |
|---|---|---|---|
| Norway | before the events branch | 7,531,148 | 859,729 |
| Norway | off | 7,531,148 | 859,729 |
| Norway | normal, before the review | 7,431,045 | 785,489 |
| Norway | normal, after | 7,429,871 | 785,486 |
| Middle Rhine | off | 17,146,493 | 2,285,514 |
| Middle Rhine | normal, before the review | 16,784,953 | 2,051,141 |
| Middle Rhine | normal, after | 16,906,069 | 2,050,262 |
| Tyne | off | 10,030,025 | 1,007,675 |
| Tyne | normal, before the review | 9,928,948 | 914,611 |
| Tyne | normal, after | 9,925,160 | 911,278 |

The "off" rows for the Rhine and the Tyne were measured before the review and not run again; nothing on that path changed, and Norway on "off" was run again and matches to the unit. The fall in year 5 is wear: both engines are in the poor band by then.

## 4. Layer B: twelve careers in the full simulation

Ten years each on the beginner's network of two lines with three trains, in the three regions. The results are in `tools/events/layer-b-results.jsonl`; `node_modules/.bin/tsx tools/event-layer-b.ts report tools/events/layer-b-results.jsonl` prints this table. The careers were run before the 30-day limit got its margin of a tenth.

| Region | Bot | Setting | Trains | Struck per year | Cards per year | Booked cost within 15 % of the card | Card total / ledger total | Lost revenue within 15 % | Card lost / measured lost | Worst 30 days | Worst year |
|---|---|---|---|---|---|---|---|---|---|---|---|
| norway | absent | normal | 3 | 0.21 (2) | 1.20 | 2 of 2 | 14,719 / 14,719 | 0 of 2 | 3,381 / 1,695 | 0.32 P30 | 2.7 % |
| norway | ordinary | normal | 3 | 0.21 (2) | 1.20 | 2 of 2 | 14,719 / 14,719 | 0 of 2 | 3,381 / 1,695 | 0.25 P30 | 2.1 % |
| tyne | absent | normal | 3 | 0.42 (4) | 1.30 | 4 of 4 | 23,922 / 23,922 | 0 of 4 | 7,923 / 23,324 | 0.47 P30 | 5.3 % |
| rhine | absent | normal | 3 | 0.21 (2) | 1.20 | 2 of 2 | 5,510 / 5,510 | 0 of 2 | 6,801 / 60,478 | 0.71 P30 | 5.9 % |
| norway | ordinary | harsh | 3 | 0.21 (2) | 1.40 | 2 of 2 | 14,748 / 14,748 | 0 of 2 | 3,551 / 1,695 | 0.27 P30 | 2.3 % |
| tyne | ordinary | normal | 3 | 0.42 (4) | 0.90 | 4 of 4 | 17,593 / 17,593 | 0 of 4 | 6,979 / 21,932 | 0.33 P30 | 3.8 % |
| rhine | ordinary | harsh | 3 | 0.52 (5) | 1.80 | 5 of 5 | 23,135 / 23,135 | 0 of 5 | 24,145 / 109,731 | 0.34 P30 | 2.8 % |
| rhine | ordinary | normal | 3 | 0.32 (3) | 1.60 | 3 of 3 | 8,912 / 8,912 | 0 of 3 | 11,705 / 105,923 | 0.49 P30 | 4.1 % |
| norway | absent | gentle | 3 | 0.22 (2) | 0.80 | 2 of 2 | 13,426 / 13,426 | 0 of 2 | 1,762 / 7,182 | 0.46 P30 | 3.8 % |
| rhine | absent | gentle | 3 | 0.56 (5) | 1.60 | 5 of 5 | 21,962 / 21,962 | 0 of 5 | 20,972 / 135,750 | 0.50 P30 | 4.1 % |
| tyne | absent | gentle | 3 | 0.00 (0) | 0.60 | 0 of 0 | 0 / 0 | 0 of 0 | 0 / 0 | 0.11 P30 | 0.9 % |
| tyne | ordinary | harsh | 3 | 0.41 (4) | 1.00 | 4 of 4 | 17,593 / 17,593 | 0 of 4 | 6,979 / 21,932 | 0.33 P30 | 3.8 % |

All 12 careers: 35 struck events (failed 10, grassfire 8, tree 17). Booked cost within 15 % of the card: 35 of 35. Measured lost revenue within 15 % of the card: 0 of 35.

What the twelve careers show.

The card keeps its word on cost. In all 35 struck events the ledger booked exactly what the default course on the card said.

The card does not keep its word on lost revenue, or the measurement cannot tell. The measured figure is the revenue missing against the 60 days before the warning, from the warning to ten days after the end. With three trains, fares arrive in lumps every few days and the figure swings by more than the events are worth, so no event lands within 15 %. On the Rhine the measured loss is five to ten times the card. Part of that is noise and part is what the reviewer expected: a closure on single track stops more than the share of traffic the formula counts. The formula needs a comparison on a network with more trains, or a run of the same seed without the event to compare with, before P19 can be called met.

Rates are far below the model's: 0.2 to 0.6 struck events a year against a band of 0.6 to 1.3 for a small company. The real first lines have little that qualifies, and seven warnings in ten pass without a strike. The company sees 0.6 to 1.8 cards a year. `MEAN_FOUND` and `MEAN_STRIKE` were measured on the model and are too high for these networks.

The worst 30 days on the ledger, with the measured revenue loss included, lie between 0.11 and 0.71 P30. The limit for a company of this size is 0.45. Five of the twelve careers are above it, all through the measured revenue figure. The dearest single event booked 0.28 P30.

Gate 8 is therefore not met: the cost half of P19 holds, the revenue half, the rates and P13 on the ledger do not.

<!-- tables below are written by tools/event-careers.ts -->

## gentle: 100 seeds × 4 sizes × 3 bots × 50 years (1200 careers, 39670 struck events, 48117 false alarms, 4300 opportunities)

| Check | Result | Figure | What is measured |
|---|---|---|---|
| P1 | FAIL | small absent 1.33 (4100); small ordinary 1.29 (2860); small prudent 1.24 (2174); medium absent 1.19 (10382); medium ordinary 1.11 (4268); medium prudent 1.29 (3153); large absent 1.66 (1521); large ordinary 1.33 (962); large prudent 1.60 (341); growing absent 1.23 (3622); growing ordinary 1.14 (2936); growing prudent 1.49 (2256) | coefficient of variation of gaps between struck negative events, per company size and bot (groups with 100 gaps or more): 0.75 to 1.35 for the ordinary and the prudent bot; the absent bot is shown and not judged, because its railway rots and its rate climbs over the career |
| P2 | pass | largest -0.072 at lag 1 | autocorrelation of events per 30 days, all categories pooled: lags 1 and 2 between -0.20 and +0.12 (a pause after an event is spacing, not a beat), lags 3 to 36 within ±0.12 |
| P5 | pass | 0.0 % of 951440 (limits 2.5 %, no candidate 74.0 %, lapsed 14.3 %) | share of opening rolls vetoed by the trouble budget: at most 20 % |
| P8 | pass | warned 100.0 % of 39670, of 17449 serious 100.0 %; badge 100.0 % | forecast at the lead of the class: 100 % of class 2 and higher, 90 % of all; badge raised 30 days before (P7): 95 %, 100 % of class 2 and higher |
| P9 | FAIL | serious 95.7 %, minor 34.4 %; brokenrail: re-rail 58.2 %, failed: hire 61.7 %, flood: ballast 40.5 %, grassfire: gang 60.0 %, snowdrift: hold 43.2 %, tree: caution 70.2 % | best and worst response differ by 30 % of the impact and a fifth of the minor cap: 80 % of class 2 and higher, 50 % of class 1; pooled over all companies no response best in more than 70 % of a type |
| P9b | pass | 32.7 % of 2857 pairs; brokenrail 163/313, failed 89/315, flood 246/823, grassfire 54/247, snowdrift 110/356, tree 273/803; companies without a works 37.0 % of 1878 | no reflex answer inside one company: of the pairs of career and type with five or more events, at most 40 % have one response that is best more than 80 % of the time |
| P11 | pass | 0 in grace, 0 careers with a wrong first event, 0 too early | nothing in grace, first event minor with five days of warning, nothing serious too early: 0 |
| P12 | pass | 0 | more than two active, three onsets in 60 days, two of class 2 or higher within 45 days, onsets under 5 days apart: 0 |
| P13 | pass | worst 30 days 0.48 P30, 0 careers over their limit; worst year p95 6.0 % | worst 30 days of event loss inside the stage limit (0.45 P30 small, 1.0 otherwise), duties included; worst year at the 95th percentile under 12 % of a year's operating profit |
| P18 | pass | longest 1 d over 9769 events, 0 over the limit | days without any service on a section that carries over 60 % of revenue: never more than 3 (1 on gentle) |
| P14 | FAIL | brokenrail 16.2 %, failed 16.6 %, flood 20.4 %, grassfire 7.4 %, snowdrift 15.3 %, tree 24.0 %; repeats small 12.7 %, medium 3.7 %, large 19.2 %, growing 11.3 %; within 180 days 0; three running 0 | variety, wave 1: no type above 30 % of struck events; the same type twice running in at most 12 % of consecutive pairs per company size, never within 180 days, never three running once a company has had a second type on offer |
| P6 | FAIL | 92.2 % of 949 careers; under 30 days 2.5 %; warnings of the same type back to back 6.3 % | longest gap of a career between 2.5 and 8 mean gaps (10 on gentle) in 90 % of careers; gaps under 30 days 3 to 15 % |
| P4 | FAIL | largest bin 29.5 % | gap histogram in bins of a fifth of the mean gap: no bin above 22 % (the calendar-month half of P4 is not computed) |
| P10 | FAIL | small 42.5 %, medium 79.9 %, large 85.9 %, growing 62.9 % | yearly event loss of the prudent bot against the absent bot on the same seeds: 40 to 85 % lower |
| P20 | pass | small 0.60, medium 0.89, large 0.21; cards on a small company 2.37 a year | struck events per 360 days with ordinary care on normal: small 0.6 to 1.3, medium 1.5 to 2.5, large 2.1 to 3.4; a small company sees at least 1.0 cards a year (warnings, duties, offers) |

Struck negative events per 360 days after grace: small absent 0.86, ordinary 0.60, prudent 0.46; medium absent 2.14, ordinary 0.89, prudent 0.66; large absent 0.32, ordinary 0.21, prudent 0.08; growing absent 0.76, ordinary 0.62, prudent 0.48.

## normal: 100 seeds × 4 sizes × 3 bots × 50 years (1200 careers, 47667 struck events, 57905 false alarms, 4295 opportunities)

| Check | Result | Figure | What is measured |
|---|---|---|---|
| P1 | FAIL | small absent 1.40 (5615); small ordinary 1.27 (3962); small prudent 1.35 (3009); medium absent 1.24 (12177); medium ordinary 1.10 (5129); medium prudent 1.33 (3848); large absent 2.03 (1634); large ordinary 1.36 (1090); large prudent 1.75 (350); growing absent 1.26 (3473); growing ordinary 1.18 (3580); growing prudent 1.61 (2693) | coefficient of variation of gaps between struck negative events, per company size and bot (groups with 100 gaps or more): 0.75 to 1.35 for the ordinary and the prudent bot; the absent bot is shown and not judged, because its railway rots and its rate climbs over the career |
| P2 | pass | largest -0.078 at lag 1 | autocorrelation of events per 30 days, all categories pooled: lags 1 and 2 between -0.20 and +0.12 (a pause after an event is spacing, not a beat), lags 3 to 36 within ±0.12 |
| P5 | pass | 0.0 % of 1563531 (limits 2.8 %, no candidate 77.5 %, lapsed 13.0 %) | share of opening rolls vetoed by the trouble budget: at most 20 % |
| P8 | pass | warned 100.0 % of 47667, of 19689 serious 100.0 %; badge 100.0 % | forecast at the lead of the class: 100 % of class 2 and higher, 90 % of all; badge raised 30 days before (P7): 95 %, 100 % of class 2 and higher |
| P9 | FAIL | serious 92.3 %, minor 28.0 %; brokenrail: plate 66.7 %, failed: hire 60.9 %, flood: ballast 39.8 %, grassfire: gang 58.4 %, snowdrift: hold 41.9 %, tree: caution 71.0 % | best and worst response differ by 30 % of the impact and a fifth of the minor cap: 80 % of class 2 and higher, 50 % of class 1; pooled over all companies no response best in more than 70 % of a type |
| P9b | pass | 28.0 % of 2984 pairs; brokenrail 83/365, failed 90/308, flood 249/853, grassfire 77/294, snowdrift 113/350, tree 224/814; companies without a works 30.8 % of 1968 | no reflex answer inside one company: of the pairs of career and type with five or more events, at most 40 % have one response that is best more than 80 % of the time |
| P11 | pass | 0 in grace, 0 careers with a wrong first event, 0 too early | nothing in grace, first event minor with five days of warning, nothing serious too early: 0 |
| P12 | pass | 0 | more than two active, three onsets in 60 days, two of class 2 or higher within 45 days, onsets under 5 days apart: 0 |
| P13 | pass | worst 30 days 0.48 P30, 0 careers over their limit; worst year p95 6.5 % | worst 30 days of event loss inside the stage limit (0.45 P30 small, 1.0 otherwise), duties included; worst year at the 95th percentile under 12 % of a year's operating profit |
| P18 | pass | longest 3 d over 13485 events, 0 over the limit | days without any service on a section that carries over 60 % of revenue: never more than 3 (1 on gentle) |
| P14 | FAIL | brokenrail 16.5 %, failed 15.1 %, flood 20.2 %, grassfire 7.4 %, snowdrift 15.1 %, tree 25.7 %; repeats small 10.9 %, medium 4.2 %, large 21.0 %, growing 11.0 %; within 180 days 0; three running 0 | variety, wave 1: no type above 30 % of struck events; the same type twice running in at most 12 % of consecutive pairs per company size, never within 180 days, never three running once a company has had a second type on offer |
| P6 | FAIL | 86.8 % of 949 careers; under 30 days 3.6 %; warnings of the same type back to back 5.5 % | longest gap of a career between 2.5 and 8 mean gaps (10 on gentle) in 90 % of careers; gaps under 30 days 3 to 15 % |
| P4 | FAIL | largest bin 28.8 % | gap histogram in bins of a fifth of the mean gap: no bin above 22 % (the calendar-month half of P4 is not computed) |
| P10 | pass | small 43.1 %, medium 79.4 %, large 84.9 %, growing 53.7 % | yearly event loss of the prudent bot against the absent bot on the same seeds: 40 to 85 % lower |
| P20 | FAIL | small 0.82, medium 1.06, large 0.23; cards on a small company 2.84 a year | struck events per 360 days with ordinary care on normal: small 0.6 to 1.3, medium 1.5 to 2.5, large 2.1 to 3.4; a small company sees at least 1.0 cards a year (warnings, duties, offers) |

Struck negative events per 360 days after grace: small absent 1.15, ordinary 0.82, prudent 0.63; medium absent 2.48, ordinary 1.06, prudent 0.80; large absent 0.34, ordinary 0.23, prudent 0.08; growing absent 0.72, ordinary 0.74, prudent 0.56.

## harsh: 100 seeds × 4 sizes × 3 bots × 50 years (1200 careers, 51315 struck events, 63233 false alarms, 4289 opportunities)

| Check | Result | Figure | What is measured |
|---|---|---|---|
| P1 | FAIL | small absent 1.49 (5886); small ordinary 1.34 (4418); small prudent 1.45 (3422); medium absent 1.32 (12920); medium ordinary 1.08 (5598); medium prudent 1.30 (4176); large absent 2.20 (1670); large ordinary 1.38 (1112); large prudent 1.79 (339); growing absent 1.46 (3665); growing ordinary 1.16 (3963); growing prudent 1.82 (3033) | coefficient of variation of gaps between struck negative events, per company size and bot (groups with 100 gaps or more): 0.75 to 1.35 for the ordinary and the prudent bot; the absent bot is shown and not judged, because its railway rots and its rate climbs over the career |
| P2 | pass | largest -0.084 at lag 1 | autocorrelation of events per 30 days, all categories pooled: lags 1 and 2 between -0.20 and +0.12 (a pause after an event is spacing, not a beat), lags 3 to 36 within ±0.12 |
| P5 | pass | 0.0 % of 2148129 (limits 3.1 %, no candidate 79.6 %, lapsed 12.0 %) | share of opening rolls vetoed by the trouble budget: at most 20 % |
| P8 | pass | warned 100.0 % of 51315, of 21000 serious 100.0 %; badge 100.0 % | forecast at the lead of the class: 100 % of class 2 and higher, 90 % of all; badge raised 30 days before (P7): 95 %, 100 % of class 2 and higher |
| P9 | FAIL | serious 92.3 %, minor 28.4 %; brokenrail: plate 65.4 %, failed: hire 60.1 %, flood: ballast 40.2 %, grassfire: gang 57.7 %, snowdrift: hold 42.2 %, tree: caution 70.7 % | best and worst response differ by 30 % of the impact and a fifth of the minor cap: 80 % of class 2 and higher, 50 % of class 1; pooled over all companies no response best in more than 70 % of a type |
| P9b | pass | 27.9 % of 3030 pairs; brokenrail 80/367, failed 89/322, flood 258/877, grassfire 90/289, snowdrift 111/352, tree 216/823; companies without a works 30.0 % of 2004 | no reflex answer inside one company: of the pairs of career and type with five or more events, at most 40 % have one response that is best more than 80 % of the time |
| P11 | pass | 0 in grace, 0 careers with a wrong first event, 0 too early | nothing in grace, first event minor with five days of warning, nothing serious too early: 0 |
| P12 | pass | 0 | more than two active, three onsets in 60 days, two of class 2 or higher within 45 days, onsets under 5 days apart: 0 |
| P13 | pass | worst 30 days 0.47 P30, 0 careers over their limit; worst year p95 6.8 % | worst 30 days of event loss inside the stage limit (0.45 P30 small, 1.0 otherwise), duties included; worst year at the 95th percentile under 12 % of a year's operating profit |
| P18 | pass | longest 3 d over 14725 events, 0 over the limit | days without any service on a section that carries over 60 % of revenue: never more than 3 (1 on gentle) |
| P14 | FAIL | brokenrail 16.1 %, failed 14.9 %, flood 20.2 %, grassfire 7.2 %, snowdrift 14.7 %, tree 26.9 %; repeats small 10.9 %, medium 4.4 %, large 21.1 %, growing 11.5 %; within 180 days 0; three running 0 | variety, wave 1: no type above 30 % of struck events; the same type twice running in at most 12 % of consecutive pairs per company size, never within 180 days, never three running once a company has had a second type on offer |
| P6 | FAIL | 85.7 % of 960 careers; under 30 days 4.0 %; warnings of the same type back to back 5.4 % | longest gap of a career between 2.5 and 8 mean gaps (10 on gentle) in 90 % of careers; gaps under 30 days 3 to 15 % |
| P4 | FAIL | largest bin 26.3 % | gap histogram in bins of a fifth of the mean gap: no bin above 22 % (the calendar-month half of P4 is not computed) |
| P10 | FAIL | small 37.2 %, medium 78.9 %, large 84.9 %, growing 49.2 % | yearly event loss of the prudent bot against the absent bot on the same seeds: 40 to 85 % lower |
| P20 | pass | small 0.91, medium 1.15, large 0.24; cards on a small company 3.05 a year | struck events per 360 days with ordinary care on normal: small 0.6 to 1.3, medium 1.5 to 2.5, large 2.1 to 3.4; a small company sees at least 1.0 cards a year (warnings, duties, offers) |

Struck negative events per 360 days after grace: small absent 1.21, ordinary 0.91, prudent 0.71; medium absent 2.62, ordinary 1.15, prudent 0.86; large absent 0.35, ordinary 0.24, prudent 0.08; growing absent 0.76, ordinary 0.82, prudent 0.63.
