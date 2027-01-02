# Career layer: the veteran's verdict

Written 2027-01-02 from the design papers only: `milestones/RANKS.md`, `OPERATIONS.md`, `ECONOMY_AND_DIFFICULTY.md`, the five papers in `quests/`, `EXPANSION_DESIGN.md`, and my own two logs in this folder. `milestones/BALANCE_REVIEW.md` did not exist when I wrote this. I ran nothing and played nothing new, so every judgment about the base game rests on the session in `veteran-notes.md`, and every judgment about the career layer rests on paper.

## The short answer

The career layer is good design for a bigger game than the one I played. It gives the player a title, a next step, a year that is judged and a way to lose something, and those were the four things missing. It does not make the game long. The ladder measures a railway, and the railway underneath is three towns joined by whole-line blocks with loops bought by one click. My estimate is that the layer turns a 20-minute game into a 3 to 4 hour game on the maps as they are. The 14 hours in `RANKS.md` 5.1 need the places, the capacity mechanics and the freight of the expansion paper, and the upper ranks cannot even be reached without them (section 3).

So: it helps, it is not boring on paper, and it is not yet comparable with the established games of the genre, because those are long for reasons this design only partly has.

## 1. Where 50 hours come from in this genre, and what is here

| Pillar in the established games | What it does for retention | In this design |
|---|---|---|
| Scenario goals with medals | A dated target per map, graded, replayed for the better grade | Present, and strong. The rank ladder is one long scenario, commissions are small ones, the board grade is the medal |
| Sandbox growth | The map is bigger than any one plan, so there is always a next town | Missing today (three towns). Promised by the expansion paper as six to eight extra places per map |
| Competitors and share dealing | Someone else takes what you leave; you can be bought out | Absent by decision. Replaced on paper by bank, board, deadlines, and later the road |
| Network complexity | Junctions, signals, double track, station throats: the puzzle that never runs out | Missing. No signals, no double track, no player-laid junctions, no track removal |
| Cargo chains | Several chains of two or three steps that cross each other on the same track | Thin. Norway has one chain with two works. Rhine and Tyne share one set of six works, and coal has a single buyer |
| Eras and technology | New engines change what is possible every few years | On paper only. One steam class per region until 1906 (Norway 1922); I never saw an era in play |
| Map variety | Dozens of maps or a generator | Three fixed maps, two of which played the same |
| Scenario and mod supply | Other people's content keeps the game alive for years | None, and a browser game of this size should not count on it |

The design uses one pillar fully (goals and medals), two in part (money tension through the bank, eras through the calendar), and lacks five. A rank ladder with commendations cannot stand in for the missing ones, because it is a layer of judgment about play and those pillars are the play. A commendation for eight trains on a single line is only as interesting as the act of fitting eight trains on a single line. In the established games that act takes an evening of signal placement. Here it is three loop purchases.

What the ladder can replace, and does, is the opponent's role as a reason to hurry and the scenario medal's role as a reason to finish. That is worth having. It is one pillar.

## 2. Where it is better than the norm, and where it is a weaker copy

Better than the norm:

- The board review. A yearly grade from A to D on four figures, which can be bad, which feeds promotion and probation. Most games in the genre give a year-end table and nothing hangs on it. This one has consequences and a face.
- Commendations tied to traffic and profit. "A bridge of 300 m on a line that earned an operating profit in its first 360 days" (B09) and "built for 70% of the estimate, then a year in the black" (B08) reward a decision and its result. The genre norm rewards the purchase. The "in traffic" rule throughout `OPERATIONS.md` is the best single idea in the set.
- The triad O02, O03, O04 with O05 on top. No waiting, nobody left behind and well-filled trains pull against each other. That is a real optimisation target stated in one line.
- Honest risk classes. The expected value is in the table, class D is declared a coin toss in money, there is no roll after acceptance, and the accept dialog shows what the player probably needs with prices. I know no game in the genre that tells the player this much before a contract. It fits the adviser and the bank, which were already the game's strengths.
- Difficulty as the metal of the rim, with no score multiplier, and the rule that a badge takes the lowest level in force since its counter began. Clean, and it closes the obvious trick.
- Stakes that earn only on what leaves by the owner's trains, with a praised band of 10 to 25% of railway profit. Owned industry in this genre usually becomes the real business and the trains become a chore. This rule prevents it.
- The partial result at 70% and the 30% holdback for 90 days. Both are small and both remove a familiar frustration.

Weaker copies of familiar patterns:

- Equipment locked by rank. Town station at R1, regional track at R2, city station at R3 is the progression gate of any free-to-play builder. It works in the first hour and reads as artificial by the third. The early-order right at R4 is the only unlock with a railway reason.
- XP. The framework itself argues that a second currency is a mistake and then keeps it, converted at 400 to one point and capped at a quarter. If it has to be capped that hard, show service marks and drop the number.
- The sheer count. 47 railway commendations, 39 economic ones, 86 regional commissions and 30 special ones, for a game with three towns per map. The three regional catalogues also repeat each other: coal before the frost, bricks for the school, the night mail, the festival crowd, the state visit and the three-year works contract appear in all of them with the nouns changed. My earlier note on the regions was "the same economy with the nouns swapped". The commission pools would confirm it.
- Cosmetic liveries and seals as rewards at R1, R4, R5. Harmless, and nobody will work for them.
- G5 "double or nothing". The paper that proposes it also lists it first for cutting. Agreed.

## 3. Depth check

### The clock the catalogues do not agree on

`RHINE.md` states the fact plainly: a goods engine needs about 12 economic days for a 12 km leg, a ten-wagon coal train makes roughly one round trip a month, and so "festival day" and "trains per day" mean nothing. The other papers then ask for four trains a day (B04), no wait longer than three hours (O02), a court train within ten minutes of eleven o'clock (P1), 800 travellers out and 700 home on match day (TY-12), and a run under nine minutes (N17). Either trains move in minutes and a leg takes a fraction of a day, or they take twelve days and the hour-based conditions are noise. I could not tell from play which is true, since my first 15 km trip took about 95 days. This has to be settled before any condition is tuned, because half the catalogue is written in one clock and half in the other.

The career calendar makes it sharper. A year of 60 economic days is two to five train round trips on the Rhine. The board would grade "the year" on a sample that small, a single 20-day blockage is a third of it, and R11's yearly targets shrink to 500 coal. Grade the trailing 360 economic days at each New Year sitting and the noise goes away while the 15-minute rhythm stays.

### Year 15

In the 60-day calendar, year 15 is about day 900: three hours in, between R3 and R4. On a map of three towns the track is finished by then (two lines, or a triangle). What is left to optimise is how many loops each single line has, how many wagons of which kind go on which train, and which two contracts to hold. That is a real problem for about an hour. It is a one-dimensional one: more loops, more trains, until demand is met, and town demand is `population × 0.025` whatever the service.

Clear Road is interesting once, when the player first learns that a fourth train needs a second loop. After that it is a maintenance state. Busy Single Line (4, 6, 8 trains) is a counting exercise without block sections: each train reserves the path to the next loop, so the answer is n loops for n+1 trains, bought from the adviser at about 52,000 each. The freight commissions are better, because recipes and stores give them arithmetic (Forty Heats, the Argo, the Big Wager are the three best entries in all five catalogues). They stay fresh for perhaps two rounds each on a map with one chain.

### The ladder runs past the map

The R-gates are multiples of P₀, the 30-day profit of one sound first line (about 33,000 NOK). The fun critic, with loose money and the whole Norwegian valley built, reached about 1.9 million a year in 1902, which is under 5 P₀. Norway's sawmill tops out at 14 lumber a day, roughly one more P₀ in freight. Town growth adds something and is capped at 60 buildings. R5 asks for 10 P₀, R6 for 15, R8 for 30. On today's map the ladder ends around R3 or R4 from arithmetic alone, and the gates do not scale with difficulty, so on Ruling Grade (profit factor 0.5) the same rank needs twice the railway. `RANKS.md` says thresholds will be calibrated by a reference bot. The bot should be run on gate reachability before nine ranks are announced anywhere.

### The minimum this career needs to be worth 14 hours

- Places: 8 to 12 per map (towns, villages, works with their own sidings), arranged so that there are at least two ways to join most pairs and a loop in the network is a sensible thing to build. Plus one or two map-edge points, so that traffic is not bounded by what three towns generate.
- Capacity: trains following each other between loops (block sections, which the expansion paper files under "telegraph, later"), double track as a purchase per section, and loops and junctions the player places by hand. Without the first, none of the operating commendations has a second solution.
- Cargo: per region at least three chains of two steps, with every raw material having two buyers, so that a wagon of coal is a choice. Six to eight cargo kinds in all. The Tyne deepening in the expansion paper is the cheapest route there.
- Vehicles: two engines to choose between in every era from the first, one fast and one strong.
- Track removal and realignment, since the best late commendations (rebuilt under traffic, the original line) and the 1960s shrinking game depend on it.

Below that minimum, ship six ranks and call it a five-hour career. That would be honest and still a large step.

## 4. Replayability

I would start a second career, once, under two conditions: the second region plays differently (the Tyne as a dense coalfield against Norway as a gradient problem would do it), and the letter of recommendation really skips the first hour. Today the second region was "the same twelve clicks", and R0 to R2 on a second map would be the tutorial again.

A third career, no. The maps are fixed, offers are a deterministic hash, and the towns and works stand where they stood. A second run at a higher difficulty on the same map is the same build order with less slack. Nine gold seals mean something over a hundred hours on three maps, and I do not believe anyone will collect them.

The per-station-pair fastest run (E03) is the one record with real pull, because every new engine and every eased curve reopens it. The hall of fame is a private list with nobody to show it to. A one-line export (region, level, rank, year, value) that can be pasted to a friend costs a day and gives it an audience.

Region locks interact badly with "a career is per company and per region". Reaching R3 does not carry the player into region 2. It grants the right to found a new company at R0 there. As written, the prize for promotion is permission to start over.

What would bring me back a third time is variation per career: works sites drawn from the three candidate sites the siting code already produces, a different charter each decade, a different opening commission pool. The charters' "sign three of five" is the best replay idea in the whole plan, and the roadmap has it in the second wave.

## 5. The missing opponent

Today's antagonists on paper are the bank (instalments), the board (review, probation), deadlines (contracts, commissions) and later the terrain through events. The bank was good in play. The board is good on paper. Together they are an examiner, and an examiner is weaker than an opponent because it never takes anything the player wanted. Deadlines on optional work are pressure the player can decline, and class D stakes are capped at 35% of liquid means, so even the wagers cannot hurt.

It is enough for the first five hours. For the rest, these fit the game and need no rival company:

1. Rail share that falls. The road from 1930 is already designed and is the right antagonist: it takes traffic where the train is slow or rare, and it never sleeps. I would bring a mild form forward to 1900 (carts and river barges keep short hauls unless the service is frequent), so that the number can fall from year one.
2. Customers who leave. A works that is badly served for a year signs with the carter or the barge for five. Reversible, visible on the works card, and it turns "freight left behind" from a statistic into a loss.
3. A dividend. The board demands a payout each New Year in proportion to profit. Cash leaves the company every year, so money stays tight in year 20 without touching fares, and a skipped dividend is a stated review item. It suits the fiction already chosen.
4. A par company. The balance harness will have a reference bot career per region and level. Print its curve in the year report: "a sound company of this age carries X and earns Y". That is a rival with no track-laying code, and it is honest about what it is.
5. A concession with an expiry. The right to serve an unserved place lapses if not used by a date, and the scripted promoter of expansion item 25 takes it and exchanges traffic at a junction. One deadline with a face per decade.
6. External timetables. Ships that sail on a day and through trains at map edges that need a path. They are clocks the player does not own, which a game without a timetable badly needs.
7. Capacity itself. With block sections, congestion becomes the daily opponent, as it is in every established game of the genre.

## 6. Specific judgments

Rank gates in profit multiples. The right kind of unit: neutral across currencies and calendars, and it cannot be bought with a loan. Two faults. The multiples outrun the map, as shown above. And a profit rate is reached partly by waiting for towns to grow, so the upper gates reward patience more than the paper admits. Keep P30 for R1 to R4; above that, gate on things built and run (places served, share carried, a stake served).

Locking regions 2 and 3. Decided, so only the execution. It is tolerable because free play stays open. It is only a carrot if the locked region is visibly different, and it needs the letter of recommendation from the first release, or unlocking feels like a sentence.

Commissions every 60 economic days or once per calendar year. Sixty economic days. Make the career calendar 60 days only, and the two coincide. One round per 360-day year would mean one optional decision per three hours.

Class D wagers. Keep G1 to G4. The honesty about odds is the attraction. Two corrections: the stake is 1.5 months of profit under an exposure cap, so on the two lower levels "risky" is a word on a card and the paper should say so; and `NORWAY.md` N09 expects the player to fill the store before signing while `FRAMEWORK.md` E7 forbids counting that cargo on class D. Pick one. I prefer N09's version, since preparing is play.

Chains with recurring characters. Yes, and few: three or four per region, ageing with the company. Brandvold the inspector is the best figure in the papers. He is also in the `any` pool with a Norwegian name, so he would turn up on the Tyne. Characters need a region.

Dismissal. Right for the top level only, and the soft landing (the company carries on as free play) is well judged. But there are now three overlapping failure ladders written by three authors: probation in `RANKS.md`, rescue plan to receivership to liquidation in `ECONOMY_AND_DIFFICULTY.md`, and dismissal. A player on Ruling Grade could be in receivership, on probation and facing dismissal under three sets of triggers. Merge them into one ladder with one card. Also note the two papers disagree on loans: three in parallel on Rolling Line in one, one at R0 in the other.

## 7. Comparison

Scores for this game assume the career layer ships as designed and the base game stays as I played it. "Genre" is what I expect from an established professional game of this kind.

| # | Criterion | This game | Genre | Reason |
|---|---|---|---|---|
| 1 | Long-term goals and progression | 7 | 7 | Ranks, graded years and commissions match scenario medals, and the review has more teeth than most |
| 2 | Map size and number of places | 3 | 9 | Three towns and two to six works; I connected everything in fifteen minutes |
| 3 | Network building and capacity depth | 2 | 9 | Station-to-station routing, whole-line blocks, purchased loops, planner refusals without reasons |
| 4 | Cargo chains and economy | 3 | 8 | One chain per map, single buyers, demand blind to service |
| 5 | Pressure and opposition | 5 | 7 | Board, bank and deadlines are an examiner; nothing takes traffic away until the road ships |
| 6 | Money tension and finance | 7 | 6 | The bank with counter-offers and payback figures is better than the norm, once capital is cut |
| 7 | Eras, technology, vehicle choice | 3 | 8 | Ninety years of dates in content, one engine on sale for the first decades |
| 8 | Replay value and map variety | 3 | 9 | Three fixed maps, deterministic offers, no generator, no outside content |
| 9 | Advice, feedback and honest information | 8 | 6 | Adviser, revenue preview, risk classes with stated odds, "needs" estimates |
| 10 | Presentation and controls | 5 | 8 | Close-ups are lovely; far zoom is flat, labels collide, six native dropdowns stand in for a depot |
| | Mean | 4.6 | 7.7 | |

Overall position. The build I played is a hobby project with one professional-grade subsystem (adviser, bank and cost feedback). The career design, if built on top unchanged, would make it a hobby project with a very good report card. With the first five demands below met, it becomes a promising niche game: a small, honest railway with a board and a bank, ten to fifteen hours, in a browser. It is not competitive with the established games on breadth and should not try to be. Its route is to be the game in the genre that tells the player the truth about every number and judges them fairly for what they did with it.

## 8. Ten demands, in order

1. Base game. The planner says why it refuses (which spot, grade or curve), the player can lay track and junctions by hand, every works opens a card from the map, and a station can be built at a works. Three planner dead ends in one session ended my interest faster than any missing goal.
2. Base game. A capacity mechanic worth the name: trains following each other between loops, double track per section, loops placed by the player and not sold by a button. Every operating commendation depends on it.
3. Base game. Eight to twelve places per map and at least one map-edge connection, before any rank above R3 is built. Verify with the reference bot that each gate can be reached on each map and level.
4. Base game. Money tight and measured: freight rebalanced on Rhine and Tyne, largest cash balance under three times the dearest item. In the same pass, settle the clock so that "per day", "hours" and "minutes" mean one thing in every catalogue.
5. Career system. The first slice only: R0 to R3, the board review graded over the trailing 360 economic days, the certificate, the year report, a fixed 60-day career calendar. Then blind play before anything else is added.
6. Career system. The order book in one region: the contract lane plus class A to C commissions with the "needs" estimate, about twelve templates. Measure whether anyone builds something they would not have built.
7. Base game. On the standard level the adviser stops ranking purchases with buy buttons once the player holds R1, and the train builder becomes a real depot screen. Decisions the game makes for me are not mine to be commended for.
8. Base game. Something that takes traffic away: service-sensitive demand with a mild road or barge from the start, customers who leave, and a second buyer for each raw material.
9. Career system. Cut and reconcile. About 25 commendations in the first release, regional commission pools that do not repeat each other, one failure ladder, one money unit (E and P₀ are two), no visible XP, one set of rank names across all papers, and six ranks until the map carries nine.
10. Career system. Reasons for a second career: variation per company (works sites, charter pledges, opening pool), the letter of recommendation from day one, the par company in the year report, an exportable hall-of-fame line. Drop the nine gold seals as a stated goal.
