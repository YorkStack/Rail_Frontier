# Balance results: fares, opening demand and overdraft

Measured with the real construction, train, demand and accounting code on Norway V3. Amounts are whole NOK. One economic day is 60 s at 1x, and a game year is 360 days. Stations are rural halts at the town centres, trains are steam locomotives, and time runs without a pause after the service starts.

"Before" uses the original fares and no opening demand. "After" is the current code.

## Rules

| Cargo | Before (per unit) | After (per unit) |
|---|---|---|
| Passenger | max(15, 0.35/km) | 20 + 8/km |
| Mail | max(8, 0.18/km) | 10 + 4/km |
| Freight | 0.25/km | 30 + 4/km |

These fares are lower than the ones proposed in `GAME_DESIGN_REVIEW.md`. That proposal would have repaid the first railway in about 75 days, and the target set afterwards was roughly 2 to 4 game years. The goals of 10,000 (Norway), 15,000 (Rhine) and 20,000 (Tyne) operating profit are unchanged. In Norway the goal now takes 12 minutes at 1x.

## Before and after

| Setup | Capital | Before | After, 30 days |
|---|---|---|---|
| Sundvik to Granli, 1 train with 2 coaches | 754,331 | +2,930 in 30 days, payback about 21 years | +33,074, payback about 1.8 years |
| Same line, one mixed train (2 coaches, 2 freight wagons) | 802,331 | -2,456 in 20 days | +38,485 |
| Same line, second passenger train added | 934,331 | -5,593 in 20 days | +19,741 |
| Granli to Fjellhavn, 1 train with 2 coaches | 3,784,274 | -5,407 in 20 days | +27,467, payback about 11.5 years |
| First fare after the train starts, 1x | | 346 s | 175 s |

The payback of the first railway uses a separate 60-day run: 70,672 profit, or 1,178 per day, gives 640 days.

Two further runs had the new fares but not yet the opening demand. Sundvik to Fjellhavn made +13,357 in 30 days, and a separate timber train on the Sundvik line left a combined +3,582.

## Is there a sensible second step?

- Mail is profitable from the start. Every passenger coach carries it, and it adds no running cost.
- Freight wagons in the same train add about 180 per day for 48,000, which repays them in about 270 days. The purchase command accepts mixed trains, but the office cannot offer them yet, and an existing train cannot be changed.
- A second train on a new line covers its running costs. Granli to Fjellhavn repays its construction slowly because of its structures.
- A second train on the same single line still lowers the total profit. A train reserves the whole path to the next station, so two trains share the capacity of one. The fares do not change this. The UI should warn before the purchase.

## Overdraft

Operating costs may take cash down to -25,000. Costs beyond that are waived. Purchases need sufficient cash. Tests cover a save stranded at zero cash that recovers, the limit, a reload during recovery and a rejected purchase.

## Starter aid

A company without an earning train can claim aid once. With two connected towns, the aid raises cash to 150,000 in Norway, the price of a locomotive and one coach. Without a connected pair, it raises cash to 800,000 in Norway and 3,700,000 on the Rhine and Tyne.

The Norwegian target covers two halts, the measured Sundvik to Granli line and a small train. The Tyne target covers the cheapest line I found between town centres (Newcastle to North Shields, 3.23 million) with two halts and a small train. It does not cover a Rhine line: the cheapest one the planner returned there, Boppard to St. Goar, costs 23.9 million, more than the 10 million starting cash. I tried four platform directions at the town centres and no drawn detours, so a cheaper Rhine route may exist. This needs a balance check before players start there.

A company that spends the aid without building an earning line can still get stuck. The limit of one claim is deliberate.

Update after integration: the Middle Rhine now starts with 40 million and its aid target is 30 million. Played the way the interface offers it (halts at Boppard and St. Goar, the suggested line, the recommended train), the opening costs 28.87 million and leaves 27.8% of the cash. Tyne & Wear costs 3.60 million and leaves 64.0%; Norway costs 0.75 million and leaves 84.9%. `tests/region-first-line.test.ts` checks all three. A hand-drawn line along the river bank came out at about 12 million in one trial, so a cheaper Rhine opening exists for players who sketch it; the suggested line does not find it.

Update with the terrain-following suggestion: the Middle Rhine starts with 20 million and its aid target is 15 million. "Suggest a route" now draws its wish path along the river bank where the straight line would need a structure. Played the way the interface offers it, the Rhine opening costs 5.72 million (line 5.07 million: 15.0 km, 1,304 m of bridge, 152 m of tunnel) and leaves 71.4% of the cash. The straight line between the same halts is still 28.22 million. Tyne & Wear costs 2.41 million (line 1.94 million, no structure) and leaves 75.9%; its aid target of 3.7 million is unchanged. Norway is unchanged at 0.75 million and 84.9%. The suggested halts on Rhine and Tyne now turn toward their partner, which moves their earthwork by tens of thousands at most.

## Long sessions

Before, each moving train posted a ledger entry on nearly every tick, and every tick copied the whole ledger. Now each train has one running-cost entry per day, older months are merged, and snapshots share unchanged data. Measured in Node with the full game loop, three trains and three connected towns, on a machine that was also running other jobs:

| Day | Before: ms per tick | Before: ledger entries | After: ms per tick | After: ledger entries | After: save size |
|---|---|---|---|---|---|
| 5 | 19.5 | 11,864 | 0.30 | 194 | 0.39 MB |
| 10 | 55.1 | 23,645 | not recorded | not recorded | not recorded |
| 30 | not run | about 71,000 (projected) | 0.38 | 1,124 | 0.52 MB |
| 360 | not run | over the save limit | 0.52 | 1,193 | 0.54 MB |
| 720 | not run | over the save limit | 0.61 | 1,219 | 0.54 MB |

Times are averages since the previous measuring point. A tick may take 6 ms at 8x. Cash on day 5 is identical before and after. The longest single tick after the change was 287 ms. I did not investigate the cause.

The old rate of about 2,370 entries per day would have passed the 100,000-entry save limit after about 42 days with three trains. The game could still write such a save but not read it back.

`tests/ledger-growth.test.ts` repeats the 720 days on every `npm test` run, in about 18 to 60 seconds, and fails above 2 ms per tick or 1,500 ledger entries.

## Not covered

Rhine and Tyne use the same fare table and opening demand, but I did not simulate their lines. No human has playtested the new balance.

The runs used `artifacts/studio/sim/balance.ts`, which is ignored by Git.

## Town growth and regional fares

Measured with the finished rules in `simulation/town-development.ts` on the suggested first line of each region. The numbers replace the prototype figures in `TOWN_GROWTH_DESIGN.md`. A year here has 360 days.

### Profit effect, Sundvik to Granli, one train

| Train | Growth | Profit after 360 days | Profit after 720 days | Finished buildings after 720 days (Sundvik, Granli) |
|---|---|---|---|---|
| 3 coaches | Off (before this change) | 586,374 | not run | none |
| 2 coaches | On, no material by rail | 484,713 | 996,546 | 19 and 19 |
| 3 coaches | On, no material by rail | 620,621 | 1,349,055 | 19 and 21 |
| 3 coaches, 1 freight wagon | On, with timber and lumber | 741,488 | 1,546,579 | 23 and 43 |
| 2 coaches, 2 freight wagons | On, with timber and lumber | 594,336 | not run | not run |

One freight wagon costs 24,000 and brings about 121,000 more in the first year. The third coach costs 30,000 and brings about 136,000 more. `extendTrain` adds either to a running train.

### Pace

| | One hour at 1x (60 days) | One hour at 8x (480 days) |
|---|---|---|
| Supplied town (Granli) | 2 finished, 1 site | 29 finished, 1 site |
| Town with too little material (Sundvik) | 1 finished, 1 site | 15 finished, 1 site |
| Town without material by rail | 0 finished, 2 sites | 12 or 13 finished, 2 sites |

The first site opens on day 6 or 7 in Norway and on day 3 on the Rhine and Tyne, where the brickworks supplies its own town at once.

Sundvik grows more slowly than Granli because the train takes most of the lumber from Sundvik's own sawmill. A second timber wagon supplies both towns.

### Rhine and Tyne

| Line | Cost | Profit per month before | Profit per month now | Payback now |
|---|---|---|---|---|
| Boppard to St. Goar | 5,721,595 | about 8,500 | about 102,700 | 4.6 years |
| Newcastle to North Shields | 2,409,285 | about 19,700 | about 42,400 | 4.7 years |

The fares rose, not the towns. On these lines the train is already full or limited by its few trips, so more residents would not have changed the result. Passengers pay 20 + 42 per km on the Rhine and 20 + 18 per km on the Tyne. Mail pays half of that. Freight pays 30 + 14 and 30 + 8 per km. The profit goals rose from 15,000 to 100,000 and from 20,000 to 50,000, because the old ones would be reached within weeks.

`tests/region-first-line.test.ts` fails if the Rhine or Tyne payback leaves the range of three to five years, or Norway's the range of 1.4 to 2.2.

### Performance

The 720-day test with three trains now runs with growing towns in both calendars. It measured 0.18 ms per tick and at most 826 ledger entries in the 360-day year, and 0.19 ms and 550 entries in the 60-day year.

## Forecast, bank and adviser

Measured with `tests/forecast.test.ts`, `tests/bank.test.ts` and `tests/advisor.test.ts` on the fares of this document. Amounts are whole units per 30 days.

| Opening line | Project cost | Forecast | Simulated | Ratio | Payback |
|---|---|---|---|---|---|
| Norway, Sundvik to Granli | 754,331 | 34,541 | 39,897 (months 2 to 4) | 0.87 | 22 months |
| Tyne & Wear, Newcastle to North Shields | 2,409,285 | 35,595 | 42,362 (months 2 to 5) | 0.84 | 68 months |
| Middle Rhine, Boppard to St. Goar | 5,721,595 | 82,039 | 102,679 (months 2 to 5) | 0.80 | 70 months |

The test fails outside 0.5 to 1.1. With the regional fares the Rhine and Tyne openings now carry a loan; under the earlier fares the bank had to refuse the Rhine opening.

| Case | Request | Answer |
|---|---|---|
| Norway first line, 300,000 start (250,000 after two halts) | 479,000 over 36 (what is missing plus the reserve of 24,356) | Offer: 14,573 a month at 6 %, 45,593 interest, income covers it 2.37 times |
| Same, 528,000 (the 70 % limit) over 36 | | Offer: 16,063 a month, 50,259 interest, cover 2.15 |
| Same, 528,000 over 12 | | Counter-offer: 24 instalments of 23,402. Twelve carry 308,000 at most |
| Second line to Fjellhavn, 3,784,274, forecast 27,633, first line earning 37,600, grade A (5.5 %) | 2,600,000 over 36 | Counter-offer: 60 instalments of 49,664. Limits 1,661,000 over 36 and 2,627,000 over 60 |
| Same without the first line, grade B | | At most about 1,098,000 over 60 |
| Tunnel plan, 9,230,000, forecast 21,900 | 6,461,000 | Rejected (income): 871,000 at most. With the 754,331 ground route in the list: "Ohne den Tunnel kostet die Strecke nur 754.331. Dafür bekommst du Kredit." |
| Rhine opening with the normal 20 million start | 4,005,000 (70 %) | Counter-offer: 2,074,000 over 36 at 63,096; 3,264,000 at most over 60 |
| Tyne opening with the normal 10 million start | 1,686,000 (70 %) | Counter-offer: 900,000 over 36 at 27,380; 1,416,000 at most over 60 |
| Low-cash company with 60,000 | | Rejected (collateral): 330,000 at most; needs about 435,000 of its own. The founder loan is offered instead |

The low-cash start played headless: loan 479,000 over 24 instalments (the counter-offer to a 12-instalment request), line built and train bought, lowest cash 23,851 right after the purchase, loan repaid after 24 periods with 482,160 in cash; the ledger never exceeded 1,117 entries.

Adviser, fresh Norway company: Sundvik–Granli (about 827,000 estimated, 24 months), Granli–Fjellhavn (about 3.53 million, 130 months), Sundvik–Fjellhavn (about 4.16 million, 188 months). The map estimate gives 597,000 for the first line (certified 524,331) and 3.30 million for Granli–Fjellhavn (certified about 3.6 million). Norway preview company: "Wagen anhängen Sundvik–Fjellhavn: der Zug ist zu 100 % voll, 111 Fahrgäste bleiben täglich zurück · +11.100 im Monat".

Not measured: freight in the forecast (passengers and mail only), lines with more than two stops in the plan forecast, and how players feel about 36 instalments at 1x (18 hours).
