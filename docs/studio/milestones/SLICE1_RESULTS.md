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

# Tuning, 2027-01-02

Branch `studio/career-tuning`, from main 1a4bcc9. All money in NOK. "Before" is the slice 1 bot on main 1a4bcc9, run again for this section (600 days, both levels). "After" is commit 53761f3. Every bot run is deterministic: two runs of the same profile on the same code gave the same log line for line.

The section above describes slice 1 as it was merged. Where the two disagree, this section is the current state.

## Before and after

What a commission puts at risk (deposit plus penalty) as a share of the liquid means on the day the offer is drawn:

| | Before, Level | Before, Rolling | After, Level | After, Rolling | Asked for on Rolling |
|---|---|---|---|---|---|
| Solid (B) | 0.1 to 0.3 % | 0.5 to 1.9 % | 5.0 to 5.5 % | 10 to 11 % | 8 to 12 % |
| Daring (C) | 0.3 to 1.5 % | 1.2 to 3.8 % | 7.5 to 10 % | 15 to 20 % | 15 to 25 % |
| Wager (W) | 1.5 to 2.4 % | 3.8 to 5.2 % | 15 % | 30 % | 25 to 35 % |

The "before" shares are worked out from the offers in the log and the cash of that day, so they are rounded. The "after" shares are measured by the bot on the day of the draw (30 offers per level). Level Line has no penalty: the whole amount is the deposit.

The competent bot, 600 days:

| | Before, Level | Before, Rolling | After, Level | After, Rolling |
|---|---|---|---|---|
| Starting capital | 5,000,000 | 3,000,000 | 5,000,000 | 1,600,000 |
| Lowest cash | 3,104,341 (day 150), 62 % | 1,104,341 (day 150), 37 % | 2,924,360 (day 125), 58 % | 100,660 (day 125), 6.3 % |
| Project loans | none | none | none | one, 430,000 on day 125 |
| Cash on day 600 | 4,170,199 | 2,152,799 | 4,079,076 | 335,313, with 260,154 still owed |
| R1 / R2 / R3 | 92 / 150 / 540 | 92 / 150 / 540 | 92 / 150 / 540 | 92 / 150 / 540 |
| R3 gate as a share of the last 30 days' profit | 51 % | 51 % | 57 % | 71 % |
| Commissions kept / failed | 3 / 1 | 3 / 1 | 4 / 0 | 4 / 1 |
| Board, day 360 | A | A | A | B |
| Offers per round, day 60 to 600 | 3 2 2 2 0 1 2 1 1 1 | 3 2 2 2 0 1 2 1 1 1 | 3 in all ten | 3 in all ten |

The "before" lowest cash is the lowest of the 30-day rows; the old bot did not record it day by day.

All seven bots after the change. Rolling Line unless the column says Level:

| Bot | R1 / R2 / R3 | Lowest cash | Loans | Kept / failed | Board, day 360 | Cash at the end |
|---|---|---|---|---|---|---|
| Competent, Level | 92 / 150 / 540 | 2,924,360 | none | 4 / 0 | A | 4,079,076 |
| Competent | 92 / 150 / 540 | 100,660 (6.3 %) | 430,000, day 125 | 4 / 1 | B | 335,313 |
| Signs everything, Level | 61 / 360 / none | 2,498,519 | none | 0 / 7 | C | 2,498,519 |
| Signs everything | 61 / 360 / none | 325,166 (20 %) | 331,000, day 60 | 0 / 7 | C | 499,659 |
| Wastes 549,165, Level | 92 / 150 / 540 | 2,378,395 | none | 4 / 0 | A | 3,368,211 |
| Wastes 549,165 | 130 / 181 / 540 | 63,642 (4.0 %) | 607,000, day 150 | 2 / 2 | B | 249,486 |
| Wager, prepared | 61 / 90 / 540 | 100,549 | 285,000, day 60 | 2 / 0 | B | 1,477,749 |
| Wager, signed at once | 61 / 90 / none | 74,359 | 285,000, day 60 | 2 / 2 | C | 659,391 |
| County line (N06) | 61 / 90 / none | 100,549 | 285,000, day 60 | 2 / 3 | C | 701,112 |
| Year contract (N10), 840 days | 89 / 202 / 540 | 45,773 (2.9 %) | 607,000, day 380 | 3 / 2 | A | 863,962 |

Every bot was offered three commissions in every round, except the year-contract bot on day 180, which was offered two.

## A. Stakes

Deposit and penalty are now shares of the company's liquid means on the day the offer is drawn, not fractions of its profit. On Rolling Line a solid commission takes 4 % as deposit and 6 % as penalty, a daring one 8 % and 12 %, and a wager 30 % as its stake. Level Line asks for half of the two together and takes it as a deposit alone. A template may move its figures by a quarter, which gives the ranges in the table.

The reward is a multiple of what is at risk: 0.8 for solid, 1.25 for daring, 1.5 for a wager. A commission therefore pays in the long run when it is kept more often than 56 %, 44 % and 40 % of the time. It never pays less than the old figure in profits of 30 days (0.7, 1.5, 1.5), so a company short of money is still offered work worth doing.

Measured on Rolling Line: the competent bot signed five commissions, was paid 324,300 for four and lost 51,500 on one. The bot that signs the first offer of every round and does nothing kept none of seven and lost 689,000, which is 43 % of its starting capital and about what its trains earned in thirteen months. On Level Line the same bot lost 1,829,100 and still held 2,498,519.

A failed wager cannot ruin a company by itself. The stake is paid on signing and there is no penalty. A daring commission's penalty is taken only as far as cash and the working-capital line reach, as before. `tests/orders.test.ts` fails a daring commission and a wager on day 60 and checks that exactly the amount in the dialog is gone and two thirds of the liquid means are left.

The accept dialog names the deposit, the penalty, their sum and the sum as a share of the liquid means, and below the terms it says what signing and changing nothing costs and what keeping it pays.

Three things changed with the stakes because they would not work otherwise:

- Liquid means no longer take a project loan of the last 30 days off. The command that draws such a loan spends it at once, so the old rule counted the company's own cash as borrowed and closed the order book for a month after every loan. No slice 1 bot ever borrowed, so nobody saw it. A founder loan is still taken off.
- The exposure limit on Rolling Line is 50 % of the liquid means, not 35 %. A wager's stake is fixed at 30 % on the day of the draw. A company that then buys sheds and a train has less money, and the same stake went over 35 %: the prepared bot could not sign. It signed at 41 %.
- A line commission counts as affordable when the company holds the bank's own share of the table rate (30 %) in liquid means. Before, it had to hold 60 % of the whole table rate, which no Rolling Line company does any more.

## B. Money on Rolling Line

Starting capital is 1,600,000 instead of 3,000,000. Level Line keeps 5,000,000. Founder loan terms and building costs are untouched.

The opening (two halts, the suggested line, the recommended train) costs 882,114 and leaves 717,886. No loan is needed for it, and a test checks that.

The competent bot builds the second line on day 125 with a loan of 430,000 and is down to 100,660 that day, 6.3 % of the capital. It could not have paid the line (613,662, plus station and train) from cash before day 600 at its rate of saving, so it needs the loan to open the region, and it reaches R3 on day 540 with 260,154 still owed and no instalment missed. Strictly, the R3 gates alone do not force the loan: rank, profit and experience for R3 can be had on two towns. The lowest point depends on the bot's own cushion when it borrows (100,000); the bank's minimum would leave about 65,000.

The bot that throws away 549,165 on the first day (three small stations on dear ground far from everything) has 168,721 left. It reaches R1 on day 130 instead of 92, borrows 607,000 for the second line on day 150, touches 63,642, and is R3 on day 540 with 249,486 in cash and 367,240 owed. It recovers. A useless branch between two such stations would have cost between one and five million on this map, so the waste is stations only.

## C. Below the estimate

The commendation is now measured against the planner. When a line of three kilometres or more is built between two stations in a career, the game first asks the planner what it would quote for its own suggestion between the same two stations, on the network as it stands, and writes that down as the line's estimate. The commendation needs a cost of at most 80 % of that quote, a year in profit and a train on the line, as before.

A player who builds what the planner suggests stands at 100 % and cannot earn it. The bot's second line is recorded as 613,662 against a quote of 613,662. In slice 1 the same line earned the commendation against an adviser's estimate of 1,200,000. The county-line bot's gentler line cost 634,983 against the same quote.

The quote is taken once per such line, and only while the career does not hold the commendation. It took 0.6 to 1.1 seconds in Node. In the browser the build button will stall for about that long on a long line. Nobody has yet shown a hand-drawn line that comes in at 80 % of the planner on this map.

## D. Thin rounds

Rounds were thin for three reasons, all measured. On a map with every town joined all templates are deliveries, and the rule "at most two of a kind" capped the round at two. A solid delivery may ask for at most 60 % of what the region yields, and one goods train or one passenger train soon carries more than that, so the template can never be offered again. And the two building commissions rested every other round.

What changed:

- Three new templates fill a round that would hold fewer than three: N31 (logs for the sawmill's yard, 60 days), N32 (a pledge of service: most of all travellers to Granli, 60 days) and N33 (lumber for Fjellhavn's builders, 90 days). They may ask for 95 % of what the region yields, a step of 5 % over today counts, and they do not rest.
- If the round is still thin, the ordinary solid deliveries are offered on the same terms, resting or not.
- N06 and N08 are offered every round while a town lies apart.
- No two offers of a round name the same cargo and town unless nothing else is left.
- A solid commission may need a first train worth 40 % of the liquid means instead of 25 %. On Rolling Line a company without a goods train was offered no freight at all.

The service pledge counts travellers carried, not waiting time, and no template lifts a town to its next phase. Both would need a new kind of objective in the save file, and this job was to do without a schema step. The save format is unchanged (schema 19).

## E. The hard ones

The wager, N09. It asked for 950 loads of lumber at Fjellhavn in 45 days, 21 a day from a sawmill that cuts 14 at best and in practice about 9, because it gets 13 of the 20 logs a day it could use. A bot that signed and bought a through goods train brought 29 loads. The wager is now for logs to the sawmill at Sundvik: 800 to 900 in 45 days, which is 57 to 64 % of what the forest fells in that time plus its store. The prepared bot builds goods sheds at Granli and Sundvik when the wager is first offered (day 180) and cannot yet pay the rest. When it is offered again on day 540 it buys two goods trains, signs on day 550 with 430,700 at stake, and has 880 of 800 logs on day 593. It is paid 646,100. The same bot told to sign at once on day 180 brings 80 logs and loses 139,000. Measured on the way: sheds and one goods train bring 560 logs in 45 days, sheds and two trains about 980.

The 2.25 per cent line, N06. Numbers unchanged. The county-line bot signs it on day 60, and the planner, held to 2.25 %, finds a line of 3,896 m for 634,983 under a ceiling of 1,174,000. The bot borrows 285,000, builds it, and the commission is kept on day 72 with the first paid load. The subsidy is 190,500. The planner used is the game's own (`suggestSketch`, `generateWishCandidates`, `evaluateCorridorAlternatives`), with the gradient limit lowered.

Lumber for a year, N10. It asked for 79 % of a year's lumber at Fjellhavn, 3,900 loads. With a goods shed at Fjellhavn and two through goods trains the bot brought 1,006 in a year, slowly at first. It now asks for 18 %, 900 loads. The year-contract bot keeps N03 first (1,927 of 1,900 logs in 82 days, with sheds and a second goods train), signs N10 on day 480 and has 916 of 900 loads on day 775. It is paid 275,200.

Also changed by measurement: N33 asks for 10 % of the region's lumber (100 to 150 loads in 90 days) instead of 25 %; through trains to Fjellhavn brought between 14 and 185 loads in 90 days.

A bug came out of these runs. A works behind a goods shed may store 200 more than its recipe says, and the simulation fills that room, but the save check still used the bare figure. A company whose forest or sawmill ran full behind a shed could no longer be saved or take a command. It is fixed in `src/persistence/save.ts`, with a test.

## F. Two bad players

They are the rows "signs everything" and "wastes 549,165" in the table.

The first builds the opening, follows the adviser for 60 days (which joins the third town, on Rolling Line with a loan), then signs the first offer of every round and never acts on it. It fails all seven. The board now grades a year no better than C when more commissions were broken than kept; before that rule this bot got a B. With a C it can never be made R3. On Level Line it loses 1,829,100 in deposits and keeps half its capital. On Rolling Line it loses 689,000, never has the money for a goods train, and ends with 499,659 in cash and 172,918 owed. It is not bankrupt: because a stake is a share of what the company has, each loss is smaller than the one before. Whether that is "real trouble" is for the owner to judge.

The second is described under B.

## G. Pace

R1 on day 92, R2 on day 150, R3 on day 540, on both levels, as before. The R3 profit gate is 1.9 first lines (62,700) instead of 2.1. At 2.1 the gate stood at 78 % of what the Rolling Line bot earned in the 30 days before its promotion, under the limit of 80 % but with no margin: in earlier runs of this job, with other trains bought, the same figure was 90 %. At 1.9 it is 71 %. R1 and R2 gates are unchanged. R3 is still set by the calendar: the board has to grade a year B or better on day 360 and confers on day 540.

Two profiles miss R3 by day 600, the county-line bot and the bot that signs the wager at once. Both got a C on day 360 for broken commissions.

## Not verified

- A hand-drawn line at 80 % of the planner's quote. The rule is tested with crafted records, not with a line.
- The stall of the build button while the quote is taken, in a browser.
- N27 (the year's cut) kept. N15 is kept in one run (752 of 700), so N27 can be offered, and it was, on day 600.
- Level Line for any profile but competent, signs everything and wasteful.
- The competent bot's weak spot: it signs passenger commissions it then fails (N32 at 1,870 of 2,980, N02 at 486 of 850 in the county-line run). The passenger figures may still be too high for a company with one train per line.
- Rhine and Tyne have no templates and no Rolling Line capital, as before.

## How to repeat

Take the heavy lock, then `node_modules/.bin/tsx tools/probe-career.ts 600 both competent`. The third argument is the profile: `competent`, `signs-all`, `wasteful`, `wager`, `county-line`, `year-contract` (run that one for 840 days). `--no-feed` makes the wager bot sign at once. `--save=file` and `--resume=file` write and continue a career. A 600-day run takes 70 to 170 seconds.
