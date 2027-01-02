# Event careers: results

Layer A of the proof in `DIRECTOR.md` 5.1: the director, the risk model, the weather and the event plans are the game's own code, and the company around them is invented from a seed (`tools/events/career-model.ts`). Run it with `node_modules/.bin/tsx tools/event-careers.ts 200 50 all --write`. The CI form (40 seeds, three sizes, 20 years, two bots) is `tests/event-director.test.ts` and takes about 50 seconds.

Layer B, twelve full careers in the real simulation, has not been run. What the full simulation covers today is `tests/events.test.ts`: each event type placed by hand on the first Norwegian line, with the card figure checked against the ledger.

## What the company model assumes

A career has one, four or ten lines of 8 km, or grows from one to eight. Each line is 20 edges with hazards drawn from the seed and weighted by region. Line k carries a share of 1/(k+1) of the traffic, so there are trunks and branches. Trains lose 13 points a year and track half a point plus traffic. The absent bot answers nothing and overhauls nothing. The prudent bot overhauls at 70, renews at 50, buys a measure when a badge reads high and takes the cheapest course by estimate. Half of the companies with four or more trains have a works, whatever the bot. Boiler duties fall due every eight years, and every two after an extension.

## What failed with the starting numbers, and what changed

The first run used the formula of `DIRECTOR.md` 2.3 as written. On 80 careers of 20 years it gave 0.10 struck events per year on a one-line company against a target of 1.2, and 81.5 % of the opening rolls found no candidate. P1 had too few gaps to measure, P9 failed (one response was the right one in 90 to 100 % of cases for five types) and P14 failed (failures in section at 30.6 %).

The cause is that four of the six negative types need weather that occurs on a few days a year, and the roll falls on any day. These are the changes, in the order they were made.

1. Forecast horizon. An incident that opens today is committed to the first day within the next 14 that has the weather its type needs, and the warning goes out at once. This replaces the weather multiplier Wt. The risk index R now counts standing risk only, so weather is not counted twice. A multiplier scaled to the company's own mean hazard was tried first and dropped: it delivered each season's quota inside its few enabled days, and gap variation fell to 0.47.
2. Open rate. It is divided by the measured share of rolls that find a lawful candidate (`MEAN_FOUND` 0.62) as well as by the strike chance, which moved from 0.55 to the measured 0.65.
3. A hazard below 1 is a chance. A weakly exposed site does not always take the incident. Without this a base rate b only mattered when two types competed on the same day, and no tuning could bring the tree below 30 %.
4. Refractory ramp. 10 and 40 days became 5 and 5, which is the hard five-day gap and no ramp. `DIRECTOR.md` 2.11 lists the ramp among the values to tune. At 10 and 40 the first lag of the autocorrelation stood at -0.15.
5. Type cooldown. The hard part went from 360 to 90 days. This value is not on the tuning list of 2.11, so it is a change to the design. With six types, of which a small company can meet two or three, 360 days set the rhythm alone: gap variation was 0.48 on one line. The soft ramp over the following 360 days is unchanged. It should go back to 360 when wave 2 is in.
6. Repeat rules. "Never the same type twice running" and "never a third event from one category" now hold only on days that offer another type or category. Applied without exception they ended all events for a company whose risks are of one kind after its second event. The cost is that the second half of P14 fails: see below.
7. Base rates: tree 0.22, snowdrift 8, flood 0.2, grass fire 6, failed in section 0.08, broken rail 1.5.
8. Responses. Every fee became a share of the event's damage, and the course that sends a gang costs a fifth to a third of the damage from a works in reach and all of it from a contractor, while the patient course costs about 0.6. That is what makes the answer depend on the railway and pass P9. The flood card gained a fourth course, the ballast train.
9. The 90 days between two machine incidents of `SELECTION.md` 4.5 were added after the first CI run.

## Thresholds that were weakened

One. `DIRECTOR.md` P2 asks machine events alone to stay within ±0.10 at every lag. Rule 4.5 of `SELECTION.md` keeps two machine incidents 90 days apart, which empties the three months after each one. The test holds machine events to ±0.10 from lag 4 on and to between -0.20 and +0.10 at lags 1 to 3. The pooled check of the ten, ±0.12 at every lag, is unchanged and passes.

## What does not pass

- P14, second half: the same type twice running occurs (see the repeat counts in the tables), because of change 6. The first half, no type above 30 %, passes on normal.
- P2 on harsh in the 50-year run: the first lag is -0.142 against a bound of ±0.12. All other lags pass, and gentle (-0.081) and normal (-0.116) pass. The month after an event is emptier than chance because the rules against pile-ons make it so (five days after any onset, 45 after a serious one, a second event within 60 days only if minor), and harsh has the most events for those rules to act on.
- P9 on gentle in the 50-year run: 46.8 % of minor events have a wide enough choice, and 50 % are required. Gentle caps a minor event at 0.08 P30, and the check asks for a difference of 0.02 P30 between responses whatever the cap.
- P20 (rates within 15 % of the table, absent bot, normal): over 20 years the absent bot gets 0.78, 1.99 and 2.62 struck events per year on a small, medium and large company against targets of 1.2, 2.0 and 2.8. The small company is short because its first event must be minor, and a new line on the Tyne or the Rhine can usually meet only one of the minor types. Over 50 years the same bot gets 1.57, 2.47 and 3.08: it never overhauls or renews, its risk index climbs toward the clamp, and broken rails and failures add up. The prudent bot stays at about half the table. The stage rates themselves were not retuned.
- P17: one opportunity type cannot supply 25 to 35 % of all cards.
- Not computed: P3, P4, P6, P10, P16, and P19 beyond the sample in `tests/events.test.ts`.

## One deviation from the difficulty table

`DIRECTOR.md` 3.4 keeps wear and good events on when difficulty is "off". Here "off" stops wear and every event, because the task required that a company on "off" earns what it earned before, and worn stock costs more to run. The beginner's Norwegian network (two lines, two trains, nobody overhauling anything) over five years:

| Setting | Cash after five years | Result of year 5 | Events |
|---|---|---|---|
| before this branch | 7,531,148 | 859,729 | none |
| off | 7,531,148 | 859,729 | none |
| gentle | 7,430,568 | 785,489 | exhibition, two trees, two fire warnings that passed |
| normal | 7,431,045 | 785,489 | the same |

The same run on the other two regions, off against normal: Middle Rhine 17,146,493 against 16,784,953 in cash after five years (year 5: 2,285,514 against 2,051,141), Tyne 10,030,025 against 9,928,948 (year 5: 1,007,675 against 914,611).

The fall in year 5 is wear: both engines were in the poor band by then and nobody had ordered an overhaul. Run it with `node_modules/.bin/tsx tools/probe-five-years.ts norway 2 5 normal`.

<!-- tables below are written by tools/event-careers.ts -->

## gentle: 200 seeds × 4 sizes × 2 bots × 50 years (1600 careers, 95226 struck events, 55002 false alarms, 5746 opportunities)

| Check | Result | Figure | What is measured |
|---|---|---|---|
| P1 | pass | small 1.24 (13699 gaps, mean 469 d); medium 1.19 (22610 gaps, mean 294 d); large 1.18 (29409 gaps, mean 230 d); growing 1.16 (27908 gaps, mean 237 d) | coefficient of variation of gaps between struck negative events, pooled per company size: 0.75 to 1.35 |
| P2 | pass | largest -0.081 at lag 1 | autocorrelation of events per 30 days, lags 1 to 36, all categories pooled: every lag within ±0.12 |
| P5 | pass | 0.0 % of 380690 (limits 5.3 %, no candidate 28.3 %, lapsed 26.9 %) | share of opening rolls vetoed by the trouble budget: at most 20 % |
| P8 | pass | warned 100.0 % of 95226, of 28994 serious 100.0 %; badge 100.0 % | forecast at the lead of the class: 100 % of class 2 and higher, 90 % of all; badge raised 30 days before (P7): 95 %, 100 % of class 2 and higher |
| P9 | FAIL | serious 90.3 %, minor 46.8 %; tree: caution 59.1 %, flood: ballast 49.9 %, brokenrail: plate 56.2 %, failed: fetch 50.3 %, snowdrift: hold 57.7 %, grassfire: gang 56.7 % | best and worst response differ by 30 % of the impact and 0.02 P30: 80 % of class 2 and higher, 50 % of class 1; no response best in more than 70 % of a type |
| P11 | pass | 0 in grace, 0 careers with a wrong first event, 0 too early | nothing in grace, first event minor with five days of warning, nothing serious too early: 0 |
| P12 | pass | 0 | more than two active, three onsets in 60 days, two of class 2 or higher within 45 days, onsets under 5 days apart: 0 |
| P13 | pass | worst 30 days 0.57 P30, 0 careers over their limit; worst year p95 8.2 % | worst 30 days of event loss inside the stage limit (0.45 P30 small, 1.0 otherwise), duties included; worst year at the 95th percentile under 12 % of a year's operating profit |
| P18 | pass | longest 1 d over 14463 events, 0 over the limit | days without any service on a section that carries over 60 % of revenue: never more than 3 (1 on gentle) |
| P14 | FAIL | tree 22.1 %, flood 14.3 %, brokenrail 29.7 %, failed 13.9 %, snowdrift 12.0 %, grassfire 8.1 %; repeats 8085 | variety, wave-1 ceiling: no type above 30 % of struck events; same type twice running: 0 |

Struck negative events per 360 days after grace: small absent 1.06, prudent 0.38; medium absent 1.74, prudent 0.61; large absent 2.24, prudent 0.81; growing absent 2.11, prudent 0.78.

## normal: 200 seeds × 4 sizes × 2 bots × 50 years (1600 careers, 137731 struck events, 80935 false alarms, 5733 opportunities)

| Check | Result | Figure | What is measured |
|---|---|---|---|
| P1 | pass | small 1.21 (21046 gaps, mean 321 d); medium 1.12 (33299 gaps, mean 207 d); large 1.06 (42004 gaps, mean 166 d); growing 1.08 (39782 gaps, mean 172 d) | coefficient of variation of gaps between struck negative events, pooled per company size: 0.75 to 1.35 |
| P2 | pass | largest -0.116 at lag 1 | autocorrelation of events per 30 days, lags 1 to 36, all categories pooled: every lag within ±0.12 |
| P5 | pass | 0.0 % of 619536 (limits 7.5 %, no candidate 31.8 %, lapsed 25.3 %) | share of opening rolls vetoed by the trouble budget: at most 20 % |
| P8 | pass | warned 100.0 % of 137731, of 40586 serious 100.0 %; badge 100.0 % | forecast at the lead of the class: 100 % of class 2 and higher, 90 % of all; badge raised 30 days before (P7): 95 %, 100 % of class 2 and higher |
| P9 | pass | serious 93.0 %, minor 56.6 %; tree: caution 58.5 %, flood: ballast 44.8 %, brokenrail: re-rail 51.0 %, snowdrift: hold 57.8 %, failed: fetch 58.6 %, grassfire: gang 55.9 % | best and worst response differ by 30 % of the impact and 0.02 P30: 80 % of class 2 and higher, 50 % of class 1; no response best in more than 70 % of a type |
| P11 | pass | 0 in grace, 0 careers with a wrong first event, 0 too early | nothing in grace, first event minor with five days of warning, nothing serious too early: 0 |
| P12 | pass | 0 | more than two active, three onsets in 60 days, two of class 2 or higher within 45 days, onsets under 5 days apart: 0 |
| P13 | pass | worst 30 days 0.66 P30, 0 careers over their limit; worst year p95 10.0 % | worst 30 days of event loss inside the stage limit (0.45 P30 small, 1.0 otherwise), duties included; worst year at the 95th percentile under 12 % of a year's operating profit |
| P18 | pass | longest 3 d over 22171 events, 0 over the limit | days without any service on a section that carries over 60 % of revenue: never more than 3 (1 on gentle) |
| P14 | FAIL | tree 23.8 %, flood 15.0 %, brokenrail 28.6 %, snowdrift 11.8 %, failed 12.5 %, grassfire 8.4 %; repeats 11831 | variety, wave-1 ceiling: no type above 30 % of struck events; same type twice running: 0 |

Struck negative events per 360 days after grace: small absent 1.57, prudent 0.60; medium absent 2.47, prudent 0.93; large absent 3.08, prudent 1.21; growing absent 2.91, prudent 1.15.

## harsh: 200 seeds × 4 sizes × 2 bots × 50 years (1600 careers, 169539 struck events, 99624 false alarms, 5729 opportunities)

| Check | Result | Figure | What is measured |
|---|---|---|---|
| P1 | pass | small 1.16 (27182 gaps, mean 252 d); medium 1.06 (41619 gaps, mean 167 d); large 0.99 (50870 gaps, mean 138 d); growing 1.01 (48268 gaps, mean 143 d) | coefficient of variation of gaps between struck negative events, pooled per company size: 0.75 to 1.35 |
| P2 | FAIL | largest -0.142 at lag 1 | autocorrelation of events per 30 days, lags 1 to 36, all categories pooled: every lag within ±0.12 |
| P5 | pass | 0.0 % of 847726 (limits 9.8 %, no candidate 34.8 %, lapsed 23.6 %) | share of opening rolls vetoed by the trouble budget: at most 20 % |
| P8 | pass | warned 100.0 % of 169539, of 49054 serious 100.0 %; badge 100.0 % | forecast at the lead of the class: 100 % of class 2 and higher, 90 % of all; badge raised 30 days before (P7): 95 %, 100 % of class 2 and higher |
| P9 | pass | serious 94.2 %, minor 57.1 %; tree: caution 58.8 %, flood: ballast 42.2 %, brokenrail: re-rail 50.3 %, snowdrift: hold 57.4 %, failed: fetch 62.5 %, grassfire: gang 56.4 % | best and worst response differ by 30 % of the impact and 0.02 P30: 80 % of class 2 and higher, 50 % of class 1; no response best in more than 70 % of a type |
| P11 | pass | 0 in grace, 0 careers with a wrong first event, 0 too early | nothing in grace, first event minor with five days of warning, nothing serious too early: 0 |
| P12 | pass | 0 | more than two active, three onsets in 60 days, two of class 2 or higher within 45 days, onsets under 5 days apart: 0 |
| P13 | pass | worst 30 days 0.74 P30, 0 careers over their limit; worst year p95 11.8 % | worst 30 days of event loss inside the stage limit (0.45 P30 small, 1.0 otherwise), duties included; worst year at the 95th percentile under 12 % of a year's operating profit |
| P18 | pass | longest 3 d over 28574 events, 0 over the limit | days without any service on a section that carries over 60 % of revenue: never more than 3 (1 on gentle) |
| P14 | FAIL | tree 24.9 %, flood 15.5 %, brokenrail 27.7 %, snowdrift 11.7 %, failed 11.6 %, grassfire 8.5 %; repeats 14507 | variety, wave-1 ceiling: no type above 30 % of struck events; same type twice running: 0 |

Struck negative events per 360 days after grace: small absent 1.98, prudent 0.80; medium absent 3.02, prudent 1.21; large absent 3.64, prudent 1.52; growing absent 3.44, prudent 1.46.
