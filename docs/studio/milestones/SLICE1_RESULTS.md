# Career slice 1 on Norway: measured results

Date: 2027-01-02. Branch `studio/career-slice-1`. All money in NOK. Every figure comes from `tools/probe-career.ts` (600 economic days, both levels) on the final code of the branch.

## What the bot does

`tools/career-bot.ts` plays a career the way a competent player with the adviser open would. It builds halts at Sundvik and Granli, the suggested line and the recommended train on day 0. Every 30 days it makes one purchase the adviser names and can be paid from cash, keeping 200,000 back. Each round it signs the offer with the smallest deposit plus penalty among those it judges within reach: a first flow sized by the catalogue, or at most 1.35 times what it delivers today. It takes the wager only when the sawmill's store holds 400 loads. While a delivery commission runs behind its pace, it adds a wagon or coach to a train that carries the cargo, or buys a second goods train. For a line commission it plans with the gradient limit and builds only inside the cost ceiling.

It is a middling player. It never builds a goods shed and never reroutes a train.

## The unit

The opening alone (two halts, suggested line, recommended train) earned 33,072 in its first 30 days and 39,642 per 30 days over days 30 to 150. `firstLineProfit30` in `src/content/career.ts` is 33,000, the figure all studio papers use. Against the steady figure the gates below are 1.25 and 1.75 first lines.

## Gates as shipped

| Rank | Profit per 30 days, average of the last three periods | Experience | Other |
|---|---|---|---|
| R1 | none | 1 | an earning train, two towns joined, one full period in profit |
| R2 | 1.5 first lines = 49,500 | 3 | granted at once |
| R3 | 2.1 first lines = 69,300 | 7 | a year the board graded B or better; conferred when the board meets (every 180 days) |

## Result, both levels

The two levels gave the same run day for day. They differ in cash (Level Line starts 2.0 M higher) and in the penalty of the one failed commission.

| | Day | Gate | Average of three periods | Last 30 days | Gate as share of last 30 days |
|---|---|---|---|---|---|
| R1 | 92 | none | 27,284 | 27,284 | |
| R2 | 150 | 49,500 | 53,299 | 75,204 | 66 % |
| R3 | 540 | 69,300 | 108,035 | 88,932 | 78 % |

Targets: R1 between day 40 and 120, met. R3 between day 400 and 600 on Rolling Line, met. No gate above 80 % of what the bot earns that day, met on the last 30 days and on the three-period average.

Day 600: cash 2,074,219 on Rolling Line and 4,091,519 on Level Line, experience 12, five trains, operating profit about 111,000 per 30 days (3.4 first lines). Board at day 360: grade A, profit 86,502 per 30 days against 69,300, three commissions kept and none failed, trains waiting 17 % of their time, target "waiting no more than 10 %".

Commissions: 3 kept, 1 failed, 0 given back, out of 9 rounds with offers in 10.

| Commission | Signed | Closed | Result |
|---|---|---|---|
| N01 timber for the schoolhouse (B), 300 lumber in 120 days | day 60 | day 125 | kept, 313 delivered, 28,500 paid |
| N08 summer visitors (C), connect Fjellhavn and 300 travellers | day 125 | day 160 | kept, 66,500 paid |
| N01 (B), 800 lumber in 120 days against 632 today | day 240 | day 334 | kept, 71,100 paid |
| N01 (B), 1,000 lumber in 120 days against 821 today | day 420 | day 540 | failed at 829 |

Service record at day 600: first goods train (92), N01 (125), region opened (126), N08 (160, counts 2), town market (222), crossing place (266), N01 (334), a year in the black (360), yield step 1 (360), yield step 2 (450), below the estimate (510).

## Rolling Line, every 30 days

| day | rank | cash | experience | profit/30 d | next gate | trains | kept | not kept | running |
|---|---|---|---|---|---|---|---|---|---|
| 30 | R0 | 2150958 | 0 | 33072 | 33000 | 1 | 0 | 0 |  |
| 60 | R0 | 1996748 | 0 | 40481 | 33000 | 2 | 0 | 0 | N01 |
| 90 | R0 | 1896397 | 0 | 36082 | 33000 | 2 | 0 | 0 | N01 |
| 120 | R1 | 1873815 | 1 | 44194 | 49500 | 2 | 0 | 0 | N01 |
| 150 | R2 | 1104341 | 3 | 53299 | 69300 | 3 | 1 | 0 | N08 |
| 180 | R2 | 1231520 | 5 | 71097 | 69300 | 3 | 2 | 0 |  |
| 210 | R2 | 1226612 | 5 | 85340 | 69300 | 3 | 2 | 0 |  |
| 240 | R2 | 1284650 | 6 | 101539 | 69300 | 3 | 2 | 0 | N01 |
| 270 | R2 | 1117655 | 7 | 117347 | 69300 | 4 | 2 | 0 | N01 |
| 300 | R2 | 1171755 | 7 | 120617 | 69300 | 4 | 2 | 0 | N01 |
| 330 | R2 | 1212943 | 7 | 120330 | 69300 | 4 | 2 | 0 | N01 |
| 360 | R2 | 1245795 | 10 | 121480 | 69300 | 5 | 3 | 0 |  |
| 390 | R2 | 1342987 | 10 | 117229 | 69300 | 5 | 3 | 0 |  |
| 420 | R2 | 1423779 | 10 | 115012 | 69300 | 5 | 3 | 0 | N01 |
| 450 | R2 | 1522592 | 11 | 114099 | 69300 | 5 | 3 | 0 | N01 |
| 480 | R2 | 1625797 | 11 | 116103 | 69300 | 5 | 3 | 0 | N01 |
| 510 | R2 | 1757766 | 12 | 121329 | 69300 | 5 | 3 | 0 | N01 |
| 540 | R3 | 1829398 | 12 | 108035 | 132000 | 5 | 3 | 1 |  |
| 570 | R3 | 1952414 | 12 | 114639 | 132000 | 5 | 3 | 1 |  |
| 600 | R3 | 2074219 | 12 | 111251 | 132000 | 5 | 3 | 1 |  |


"profit/30 d" is the average of the last three full periods. "next gate" is the profit gate of the next rank, at R0 one first line, at R3 the figure the board holds the top rank against (4 first lines).

## What the run shows

- R1 comes from the first goods train. Without freight the first entry would be the first kept commission, around day 125.
- R3 is bound by the calendar. Gates and experience were met by day 270, the first graded year (an A) came at day 360, and the board confers at its next meeting, day 540. A player who misses a B in year one waits until day 900.
- Rolling Line was never short of money for this bot. The lowest cash was 1.10 M at day 150, after the line to Fjellhavn. Level and Rolling played the same game.
- Deposits of class B were 3,400 to 12,900, about 1 % of liquid means. The exposure limit of 35 % was never near.
- Eight of the ten templates were offered in 600 days. N10 and N27 were not: they need N03 or N15 kept first, and the bot never signed those.
- Passenger offers (N02, N07) came six times and always asked for more than 1.35 times the bot's traffic, so it left them. The wager was offered twice and left both times.
- "Below the estimate" fell to the bot for following the planner: the second line cost 613,662 against an adviser's estimate of 1,200,000. On that pair the commendation asks for nothing.
- The 2.25 per cent line (N06) was offered in round 1 with a ceiling of 1,174,000. The bot took the cheaper N01, so no run has shown that a line within those terms can be planned.

## Not measured

- A player who ignores freight, and one who plays badly. No bot lost money.
- The wager, the year-long contracts N10 and N27, and N06 being kept.
- Busy single line: the bot never ran four trains on one route.
- The first loan repaid: the bot never borrowed.
- The 60-day calendar. All rules count economic days, and only the unit tests cover them there.
- Rhine and Tyne. They have no templates and no Rolling Line capital; a career cannot be founded there.

## How to repeat

Take the heavy lock, then `node_modules/.bin/tsx tools/probe-career.ts 600 both`. It takes about 100 seconds per level.
