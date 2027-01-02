# Shunting: the veteran's verdict

Date: 2027-01-02. Red team, genre veteran. Read in full: `PUZZLE.md` (A), `OPERATIONS.md` (B), `CHALLENGES.md` (C), the build plan, my own two earlier papers. Nothing was run, built or changed. Levels 3, 7 and 10 were replayed by hand on paper. Day figures that are not in the three papers are my estimates and are marked.

## Short answer

Shunting is a good idea sitting on the wrong layer. As written, A is a tidy small puzzle with about an hour of content, B is a goods shed with more settings, and C is eighteen different games without a price. None of the three moves my 2 out of 10 for network and capacity depth. Shunting is not among my ten demands and ranks behind all of them.

Two pieces are cheap enough to do anyway: a schematic yard book in the menu (five days, after slice 1) and the freight-yard build command with a plain rating (slice 2). The rest waits for a blind test and the bigger map.

## 1. The puzzle as a puzzle

### Hand check

All three stated solutions are legal under the written rules.

Level 3. `+A2` hook 1 x, `-P1` x to the spur, `+A1` hook 1 V, `-D1` V down, `+B1` hook 1 2, `-D2`. Six moves, D reads 1 2 V. Par 6 is right, and I can prove it without a solver: three takes are forced (the pair off A, the van, wagon 2) and three leaves are forced (the blocker, the van, the pair). I did not check the "11 without the spur" figure.

Level 7. Replayed move by move, D ends 1 2 3 V, all four foreign wagons on A (4 of 5), hook empty, K never exceeded. Nine moves. The count of forced takes and leaves gives 8, and the ninth comes from the one real idea in the set: wagon 1 sits on the hook outside a foreign wagon, so it has to be put down and fetched again. I found no 8 and believe the par.

Level 10. Replayed, legal, eleven moves, D reads 1 2 F 3 V. Two complaints. The forced count is already 11 (six takes, five leaves), so the hardest level in the paper has no detour in it at all. And the advertised trick is not one: `+A1 -D1 +R1 -A1 +R1 +B1 -D2` finishes the second half in the same seven moves without the fragile wagon carrying anything out of the closed road. What is left of level 10 is level 3's idea (blocker into the spur, wagon stays on the hook) with more bookkeeping.

Of the three showpieces, one contains a move a player would not find by counting.

### Rule holes

1. The loop road is geometrically wrong. An engine that runs round and draws wagons off the far end comes back to the lead with the far-end wagon next to it. The cut is reversed. The paper says the wagons arrive "in the order they stood", and level 9 depends on that. Either the order reverses or the move cannot happen, and reversal is the interesting operation the paper has defined away.
2. K is two things at once. It is "how many fit on the lead" and "how many the shunter can pull", and then the finished train of five leaves "over the lead, engine first, not bound by K". Pick one meaning: K is the length of the headshunt.
3. Fragile is arbitrary and self-contradicting. The wagon may only move next to the engine, yet the engine may buffer it up against other wagons to take them "behind it", and it then leaves in the middle of the train (levels 5 and 10).
4. The wager has no floor. "A started puzzle can be left at any moment with the same result" as not playing. Unless the wager is committed by command at the first move, a player who goes over par walks away at the 3 % fee and never pays the 6 %.
5. Foreign wagons are all alike and may end anywhere. That is the single largest loss of depth in the rule set. It collapses the state space (the paper's own bound divides by f!) and removes every "where does this one have to go back to" decision.

"Take n from the throat" and "leave m from the far end of the hook" are coherent. The hook as a stack that can dip into several roads is the good part of the design.

### Is the ceiling enough?

No. Someone who solves these for pleasure will clear ten levels at pars of 3 to 11 in twenty minutes and thirty in about an hour. Length is not the measure, though. The classic three-road puzzle that every modeller knows runs on eight wagons too, and stays hard because all eight are distinct and the drawn order changes every time. Here half the wagons are interchangeable and the par equals the forced count.

### The one rule to add

A run-round loop of limited length on the lead, with the reversal kept. One rule and one number (the loop holds L wagons). It lets the engine get to the other end of its cut, which turns the hook from a stack into something the player can reverse at a price, and it is the move real shunting is built around. It also makes sidings that face the other way meaningful, which gives the strip layout of C's pick-up goods for free.

Two engines multiply the state space and the interface for little new thinking. A turntable only matters once facing matters. Through sidings make small yards trivial. A weight limit is a second K.

The cheapest depth of all needs no new move: give foreign wagons owners and home roads, or score a second star for "yard left as found".

### The generator

Backward scramble guarantees solvability and nothing else. Forty random moves mostly stay near the solved state. With state spaces of a few hundred thousand, search backwards from every solved position of a yard and take starting positions from the far end.

"Gap to greedy" is sound as a filter against trivial levels and unsound as a measure of interest. It measures how bad the chosen greedy is. Better and just as cheap: par minus the forced count of takes and leaves (level 7 scores 1; levels 3 and 10 score 0), the number of moves in an optimal line that take an own wagon off D or bury a needed one, and the share of first moves that still allow par.

## 2. Authenticity

Dead-end roads against buffer stops are real, and so is an engine working a fan of sidings from a headshunt, always at the same end. Enthusiasts will accept both.

What they will not accept:

- the train leaving over a two-wagon headshunt (hole 2)
- a works shunter that can pull two wagons
- an order that means nothing. "In the order they were bought" is no railway reason. Real reasons are station order for a pick-up goods, brake van last, braked wagons next to the engine, a barrier wagon between the engine and a dangerous load
- the fragile rule, which is close to the opposite of practice. Delicate loads were kept from rough shunting. They were not chained to the engine
- the loop road that does not reverse

The cheapest repair changes no rule. Draw the lead as a headshunt that ends at the works gate, give the departure road its own connection to the main line with the train engine waiting on it, call K "headshunt holds K", and state the goal as station order plus van. Replace "fragile" with a barrier-wagon condition on the finished train, which is a goal constraint and costs nothing in the engine. C already has the right fiction (night goods in station order).

## 3. Consequence

A changes nothing in the railway, and its author says so. C pays out buffs: "fewer held days on that train", a harbour that takes more for a season, a through-coach demand bonus. None of these follows from anything the simulation does. A train is a unit and a stop lasts 60 ticks whatever order the wagons are in. So C is a machine that exchanges solved puzzles for modifiers.

B is the only paper with a link, so it deserves the harder look.

What is real in B: the reception road as a waiting place in `buildBlockMap`. That frees a platform track while goods are worked, and it is capacity in the sense I asked for. The observation that the lever in this game is quantity per call and never minutes is correct and important. At 1.33 km a day, fifteen moves are under 3 % of a leg, so shunting can never be a time mechanic here.

What is a number with an animation: the rest of slice one. The player sets roads, lengths, a lead and a reception road. Each is monotone: more costs more and rates higher. A solver that plays a fixed greedy over reference trains to rate a four-parameter, monotone layout is a lookup table with extra steps, and the player cannot check it in the head. B admits that slice one "will read as a larger goods shed". On a short line the store never holds more than a halt can load (B's own measurement), so the binding constraint is how often a train calls, and that is line capacity. The yard caps the node while the edge is the bottleneck.

The hand mode is where skill would transfer, and its own fairness rules bound it to almost nothing: one play per yard and pattern, worth one or two wagons a call, and the yard master catches up in 360 days unaided.

Does it answer my demand 2? No. Demand 2 is trains following each other between loops, double track per section, and loops the player places. B touches none of the three. The yard block and waiting place would survive their arrival, but if the yard is built first the studio will tell itself that capacity has been dealt with.

The place where shunting and capacity truly meet is layout design: a yard the player draws, judged by a shunting solver, so that a good plan is one that is easy to shunt. That needs hand-placed track at stations, which B declines for good reasons today. It belongs with the player-placed loops of slice 4.

## 4. Opportunity cost

Open base-game debts, from my ten demands: hand-drawn track with reasons for refusal (1), capacity (2), eight to twelve places (3), tight measured money and the freight rebalance (4), the depot screen and an adviser that stops buying for me (7), demand that answers to service (8). Slice 0 is not merged.

Shunting is number eleven of ten. It attaches to demand 7 (the works lot needs a depot screen or it is a seventh dropdown, as A says) and at a distance to demand 2.

The stated prices are optimistic. A's 26 days include a 3D scene in five days and sound from nothing in two; I would plan 35 to 40. B's 10 to 14 is believable. C has no price at all. Its first release (four scenarios, two new mechanics, diorama by day and night, a foreman with forty lines, replay film, a new objective type) is 20 to 25 days on top of A's core by my estimate.

Cheap enough to be worth doing:

- The schematic yard book. A prices it at seven days; cap it at five (rules engine with tests two, sixteen levels one, DOM board two). No 3D, no money, no career hook. Its purpose is A's own test: do fresh players ask for a second level. Build it after slice 1 is merged.
- The freight-yard build command. The kind is in the model, the schema and the content at 400 a stop and 600 of buffer, and the owner has asked for it. A command, a card, the reception road as a waiting place and a rating the player can compute in the head (road length in wagons, capped by headshunt length times a fixed number of pulls): four to six days by my estimate, with no solver and no pilot scenery. In slice 2, after the freight rebalance, as B itself insists.

## 5. Long-term value

A lists eight patterns and says a player who has found them has found them. After twenty yards there is nothing left in A, and generated levels draw on the same eight.

The established puzzle and logistics games keep such modes alive in four ways: mechanics that multiply each other, authored level packs with a curve, levels made and passed on by players, and more than one score per level with a board to measure against.

The project can afford three of these without a server. A yard is a short string, so a share code and a plain editor cost perhaps two days once the book exists (my estimate). A second score (wagon-moves beside engine moves) extends every authored level for almost nothing. The daily yard with a copyable result line stands in for a board. All three belong after the blind test.

C wants combining mechanics and gets the execution wrong. Gravity, turning, two engines, a strip view, a ferry deck and a move budget are each a new rules engine, a new solver state and a new picture. Two mechanics that combine with the base (run-round, couples) are worth more than ten that each carry one scenario.

## 6. Placement

On every purchase: no. All three papers agree.

As `marshal` commissions: the best of the in-career placements, because the player opts in. But my demand 6 asked whether a commission makes anyone build something they would not have built. A shunting commission builds nothing and takes no game time. It must never occupy the one running slot, and it should carry a line in the service record and no experience. With free undo, par is reached by patience.

C's outcome bands also break C's own rule 3. On the upper levels a player who tries and does worse than the gang loses a wagon for 20 days, while a player who presses "leave it to the gang" loses nothing. The rational veteran skips every yard they are not sure of.

As a menu yard book: the right home for the pure puzzle, open to a profile without a career. As rank content or an examination: no.

The wager. Apart from hole 4, the stake is too small to feel. My log has a wagon at 21,000 and the first ticket at 59,531 (both before the rebalance). A lot of four is about 84,000, so the wager moves about 3,400 in a company holding millions. And a local save can be reloaded, so a wager on a fully visible puzzle is free to anyone who wants it to be.

The works lot. "Lots of four forever" is less an exploit than a trap. The 8 % is about 6,700 on four wagons. Forty days without those wagons is several round trips of lost loads, which on the figures in my log is far more than the discount. So the delivery days are the real reward, the stars buy twenty of them, and the puzzle becomes compulsory in practice for anyone who orders a lot. Two checks before anything ships: the resale price of a wagon must sit below the lot price, and the adviser's one-click "attach a wagon" must not turn into the dear way to buy.

## 7. My version

Name: the yard book, and later the goods yard.

Rules. A's take and leave, unchanged, with four repairs. K is the length of the headshunt and is drawn that way. The goal is a train in station order with the van last, and the departure road has its own exit. Foreign wagons have owners, and a second star is given for leaving each on its owner's road. From the second chapter there is a run-round loop on the lead that holds L wagons and reverses the cut. Fragile goes; a barrier-wagon condition on the finished train replaces it. No gravity, turning, second engine or move budget.

Levels. Sixteen by hand for the first test, picked from the far end of a full backward search and kept only if par exceeds the forced count. Two scores per level: engine moves and wagon-moves.

Where it sits. In the main menu, schematic, paused, with no money, rank or experience attached. Inside a career it appears in two places only, both optional, both after the systems they need exist: collecting a works lot at the depot screen (reward in days, not in a discount), and one "take the lever" button on the breakdown-train event.

What it changes in the railway. Nothing in its first form. The railway gets its own piece: the freight yard as a build command with a rating the player can work out (loading road length, headshunt length, reception road yes or no), and the reception road as a waiting place. The two meet in slice 4, when the player places yard roads with the same tool as loops. Then the book's solver rates the drawn yard, the hand mode plays the player's own yard, and a layout that is easy to shunt is worth wagons per call. That is the only form in which shunting skill teaches railway skill.

Cost and slice. Yard book: 5 days, directly after slice 1, then the blind test. Freight-yard command: 4 to 6 days in slice 2 after the rebalance. Share code, editor and daily yard: about 4 days, only if the test says yes. One Norway diorama: 8 to 10 days, only then, and never three regions before the regions are open. Works lot and event button: slice 3 with the depot. Drawn yards with solver rating and hand mode: slice 4, 15 to 20 days. All of these are my estimates.

## 8. Scores and priority

| | A puzzle | B operations | C challenges |
|---|---|---|---|
| Depth | 4 | 3 (5 with hand mode) | 6 on paper |
| Authenticity | 5 | 7 | 8 |
| Consequence for the main game | 1 | 6 | 3 |
| Replay value | 3 | 3 | 6 |
| Value for cost | 3 at 26 days, 6 for the schematic book | 6 | 2, unpriced |

Build first
1. Slice 0 and slice 1 of the build plan. Nothing here goes ahead of them.
2. The schematic yard book with the four rule repairs, 5 days, then the blind test.
3. The freight-yard build command with a plain rating and the reception road, in slice 2 after the rebalance.

Later, and only on evidence
4. Share code, level editor, daily yard, second score.
5. Works-lot collection at the depot screen and the breakdown-train button, slice 3.
6. Works siding layouts (B's variant C) once the freight yard exists.
7. One regional diorama.
8. Drawn yards rated by the solver, with the hand mode and working instruction, slice 4 beside player-placed loops.
9. From C: night goods as the book's fiction, timber pairs, pick-up goods as a strip level once the run-round exists.

Never
- A puzzle on every purchase, or any puzzle a rank, region or piece of equipment depends on.
- The foreman's wager and the lot discount as written.
- Shunting commissions in the single running slot, or experience for solved yards.
- The solver-computed rating for a parametric yard (use a formula until yards are drawn).
- Three regional dioramas, sound and a generator with bands before a blind test.
- Staithes by gravity, ferry deck, plough formation, shed roster and flood yard as separate rule engines.
- Damaged wagons as a penalty for trying.
- Everything on B's own never-build list, which is correct as it stands.
