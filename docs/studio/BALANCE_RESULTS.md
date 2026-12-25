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

One gap remains. A company that spends its money before it owns an earning train has no income and cannot buy one. Undo, a sale or a starter credit would close it.

## Performance limit found while measuring

Each moving train posts a ledger entry on nearly every tick, about 35,000 in 30 days, and `snapshotState` copies and freezes the whole ledger every tick. Measured on this Mac:

| Ledger entries | Approximate play time with one train | Snapshot time per tick |
|---|---|---|
| 1,000 | 1 day | 2.4 ms |
| 9,000 | 8 days | 22 ms |
| 36,000 | 30 days | 85 ms |

At 1x a tick may take 50 ms, and at 8x only 6 ms. The game therefore falls behind at 8x after about 2 days and at 1x after about 18 days, long before the first railway has paid for itself. This existed before the balance change and is not fixed here.

## Not covered

Rhine and Tyne use the same fare table and opening demand, but I did not simulate their lines. No human has playtested the new balance.

The runs used `artifacts/studio/sim/balance.ts`, which is ignored by Git.
