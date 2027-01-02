# Shunting as a pure puzzle: the wagon works yard

Status: design, 2027-01-02. Nothing here is built. Direction A of three: the owner's example taken literally. Directions B (shunting in live operations) and C (challenges and career content) are separate papers.

What was checked: every par in section 6 comes from a throwaway breadth-first solver written for this paper (about 40 lines, run in Node, not in the repo). The timings in section 3 come from the same script. Money, delivery days and experience figures are tuning targets and were not measured.

## 1. Rules

### The yard

The yard is a ladder: one lead (the head shunt) on the left, a fan of turnouts, and two to six sidings running to the right. Each siding ends at a buffer stop and holds a fixed number of wagons (its capacity). One siding is the departure road D. The shunting engine always stands on the lead, at the left end of whatever it holds.

```
 lead, hook limit K         sidings, throat on the left, buffer on the right
                      /---- A [cap 3]   1 x V |
 ENG =================+---- B [cap 3]   2 x x |
                      +---- P [cap 1]   .     |
                      \---- D [cap 3]   . . . |   departure road
```

Wagons are written throat first. `1 2 3` are the player's wagons in the order they were bought for the train, `V` is the player's brake van, `F` a fragile wagon, `x` a foreign wagon (another customer's, all alike), `.` an empty place.

### The hook

The wagons the engine currently holds on the lead are called the hook. The hook limit K is the smaller of two numbers: how many wagons fit on the lead clear of the turnouts, and how many the works shunter can pull. K is 2 or 3 in most levels and is printed on the lead.

### One move

A move is one entry of the engine into one siding. In that entry the engine does one of two things.

- Take n: it couples onto the n wagons nearest the throat and draws them onto the lead. They join the far end of the hook in the order they stood. The hook may not exceed K.
- Leave m: it sets back the m wagons at the far end of the hook onto the siding and uncouples. They arrive in front of whatever stands there, in the same order. The siding may not exceed its capacity.

So a cut travels as a block and is never reversed, and the hook is itself a small stack: what was taken last is left first. Taking from A and then from B without putting anything down is legal and is often the point of a level.

Coupling and uncoupling are free and happen only at the throat of the siding just entered. There is no loose shunting, no gravity and no second engine.

### Goal

The level is solved when the departure road holds exactly the player's wagons in bought order, wagon 1 at the throat and the last wagon (the brake van, where there is one) at the buffer, and the hook is empty. The engine then couples to wagon 1 and the train leaves over the lead to the main line, engine first. That last run is free and is not bound by K.

Foreign wagons may end on any open siding except D. None may be left on the lead.

### Constraints, introduced one at a time

- Brake van: it is the last wagon of the goal order, so it has to go onto D first.
- Fragile wagon (glass, wine in cask, instruments): it may only move coupled directly to the engine. It can be taken only when the hook is empty and it stands at the throat. Other wagons may then be taken behind it.
- Siding under repair: wagons may be taken out of it, nothing may be left on it.
- Spur: a siding with capacity 1.
- Loop road (late levels only): a siding joined to a run-round line at its far end. With an empty hook the engine may run round and take up to K wagons from the far end. They arrive on the hook in the order they stood. This costs two moves.

There is no hidden information. Every wagon, capacity, K and the goal order are visible from the first second, and nothing is random after the level starts.

### Why stacks and not through sidings

Sidings are last in, first out. Three reasons. A wagon works stores finished stock on dead-end roads against buffer stops, so the picture is right. A stack gives a rule the player can hold in the head ("what is behind is blocked"), and every pattern in section 2 follows from it. And through sidings with free access from both ends make most small yards trivial: level 9 takes 9 moves with one loop road and 16 without it. The loop road is therefore a single special track that costs two moves to use, not the default.

## 2. Why it is fun

The thinking is planning backwards. The train is built from the tail, so the player asks what must be on D first, what stands on top of it, and where that can go without burying something needed sooner. It is the same kind of thinking as planning a loading order, and it has no reflex component.

The patterns a player discovers, in roughly this order:

1. The far end leaves first. Take a blocker and the wanted wagon together, leave the wanted one on D, put the blocker back. Two trips become one (level 1).
2. Build from the tail (level 2).
3. The spur swallows a blocker. A one-wagon spur is worth more than a long empty siding when the other roads are full (level 3: 6 moves with the spur, 11 without).
4. The foreign wagon rides along. A blocker can stay on the hook, next to the engine, while own wagons are collected and left behind it (level 4).
5. Splitting a cut: take three, leave one here and two there.
6. The departure road is also a buffer. Put a wagon on D early to get it out of the way and take it off again later (level 7). Players resist this because it looks like undoing progress.
7. Peel and keep: take a pair, leave only the blocker, keep the other on the hook and go straight on to the next pickup (level 6).
8. Run round instead of digging (level 9).

Difficulty grows on separate axes that can be turned one at a time: number of wagons (4 to 10), share of foreign wagons, K (3 is generous, 2 is tight), free places (the fewer, the harder), number of sidings, then the constraints above. Measured on the ten levels, block moves are powerful: pars sit between 3 and 11 even for the hard ones. Difficulty here comes from finding the short solution, not from the length of the move list. That keeps a level to two or three minutes.

## 3. Level generation

Recommendation: hand-made levels for the tutorial and the puzzle book (about 30), generated levels for works orders and the daily yard, with the generator also used as an authoring aid.

### Algorithm

1. Inputs: seed, band (see below), region and era (dressing only).
2. A seeded PRNG (mulberry32 or the simulation's own) picks the yard shape from the band: sidings, capacities, K, constraints.
3. Build the solved state: the train on D, foreign wagons dealt onto the other sidings.
4. Scramble backwards: 40 random legal moves from the solved state. Take and leave are each other's inverse, so every scrambled state is solvable. Moves that a constraint would forbid in the forward direction are excluded. Then clear D and the hook onto the sidings by legal moves.
5. Solve the result exactly (breadth-first search over take and leave, cost 2 for a run-round). This gives the true par. The scramble length is only an upper bound and usually far above par.
6. Measure: par, states visited, number of different optimal first moves, and the gap between par and a greedy solver that always digs for the next wagon the tail needs.
7. Accept if the level fits the band. Otherwise repeat from step 2 with attempt number plus one. The result is a pure function of (seed, band).

The accepted level is stored as data in the save at the moment it is offered, so a later change to the generator never alters an open order.

### Bands

A band is a fixed shape plus acceptance limits. Four are enough:

| Band | Wagons | Sidings + D | K | Par | Greedy gap | Constraints |
|---|---|---|---|---|---|---|
| Apprentice | 4 to 5 | 2 + D | 2 | 4 to 6 | any | none |
| Shunter | 6 to 7 | 2 + D | 2 | 7 to 9 | 1 or more | brake van or spur |
| Foreman | 8 | 2 to 3 + D | 2 or 3 | 8 to 10 | 2 or more | two of: van, spur, fragile, repair |
| Yardmaster | 9 to 10 | 3 + D | 2 | 10 or more | 3 or more | three, may include the loop road |

The greedy gap is what keeps a band honest. A level whose par equals the greedy result needs no idea, whatever its par is. Rejecting those is how the generator avoids long but dull yards.

### State space and solver speed

An upper bound for n wagons of which f are identical foreign ones, on t tracks plus the hook, is n!/f! orderings times C(n+t, t) ways to cut the sequence into tracks. Capacities remove most of it.

| Yard | Bound | Visited before the goal | Naive solver |
|---|---|---|---|
| Level 6: 5 wagons, 3 tracks, K 2 | 3,360 | 1,354 | 4 ms |
| Level 7: 8 wagons, 3 tracks, K 3 | 277,200 | 32,530 | 0.17 s |
| Level 10: 9 wagons, 5 tracks, K 2 | 30 million | 208,107 | 1.4 s |
| 30 generated yards, 6 wagons, K 2 | | at most 2,902 | 2 ms average |
| 30 generated yards, 8 wagons, K 3 | | at most 67,316 | 68 ms average, 243 ms worst |
| 30 generated yards, 9 wagons, 4 tracks | | at most 262,640 | 0.76 s average, 2.4 s worst |

The naive solver uses string keys in a JavaScript Map and reaches about 100,000 to 150,000 states per second. A 13-wagon, 6-track yard ran out of 4 GB of memory after 100 seconds. So the answer to "within a second in a web worker" is: yes up to 8 wagons as written; yes for 9 to 10 wagons only with packed integer keys and A* (lower bound: own wagons not yet in place, plus blockers above them), which I expect to give the needed factor of five to ten but have not measured; no for anything larger. Yards above 10 wagons are out of scope. The generator runs in a worker when an order is offered, never while the player waits, and hand-made levels carry their par as data.

## 4. Scoring and stakes

Moves are the only score. The main simulation is paused while the yard is open and there is no clock on screen.

- Three stars: par. Two stars: par plus 2. One star: solved.
- Undo is free and unlimited and takes the move off the count. A thinking puzzle that punishes trying things out teaches players to stop trying.
- Hint: the solver shows the next move of a shortest solution from the current position. One hint caps the result at two stars, three hints at one star.
- After solving or giving up, the par solution can be watched as a replay.

### What it is worth in the main game

Today a wagon bought in the train form is there at once (or coupled at the train's next stop). Adding a puzzle to that would only add friction. The puzzle therefore belongs to a new kind of purchase, the works lot: four or more wagons ordered together from the wagon works at 8% under list, delivered by the works after 40 economic days for a delivery fee of 3% of list. Single wagons stay instant at list price.

When the lot is ready the player may collect it in person:

| Result | Delivery fee | Wagons available | Other |
|---|---|---|---|
| Not played | 3% | day 40 | |
| One star | waived | day 40 | |
| Two stars | waived | day 30 | |
| Three stars | waived | day 20 | first par in each region: commendation "Yard foreman", one entry of weight 1 |

All windows stay at 20 economic days or more, as the build plan requires. Experience from the yard is one entry per region and one per puzzle-book chapter, and nothing per repeat, so it cannot be farmed.

For players who want something at risk there is the foreman's wager, chosen before the first move: "I will do it at par." Under the wager there are no hints and an undone move still counts. Won, the lot costs a further 4% less. Lost, the fee doubles to 6%. Nothing else in the company is touched, and the wagons always arrive.

### Not playing

The yard is never a blocker. "Let the works deliver" is the default button and costs exactly the standard terms above. A started puzzle can be left at any moment with the same result. Accessibility: no time pressure, every action possible by click or key without dragging, wagons marked by number and shape as well as colour, a reduced-motion setting that places wagons without animation, and a schematic top view for screen magnifiers.

## 5. Controls and presentation

### Mouse and touch

- Take: click a wagon on a siding. The engine takes that wagon and everything between it and the throat. Wagons that would exceed K are greyed.
- Leave: click the buffer end or an empty place of a siding. By default the whole hook goes. To leave fewer, first click between two wagons on the hook, or drag the coupling marker along it; the wagons beyond the marker are the ones that will go.
- Illegal targets do not react and show why in one line ("under repair", "full", "fragile wagon needs an empty hook").
- Keyboard: letters select the siding, digits the number of wagons, Z undo, H hint.
- Touch uses the same taps. Wagon hit areas are at least 44 px; the coupling marker has a handle below the track so a finger does not cover it.

The camera is fixed at three quarters from above, with a second low view along the lead and a limited orbit; the puzzle never requires moving it. Animation speed has three settings (walking pace, brisk, instant) and a click during a move finishes it. The replay runs the stored move list at brisk speed with a scrub bar.

The move the player makes is sent as data (level id and move list). The rules engine replays it to confirm the result, which keeps the simulation deterministic and the save honest.

### Look

The yard is its own small scene, and the map is not rendered while it is open, so its cost replaces the map's instead of adding to it. Target, not measured: under 150 draw calls and 300,000 triangles, at most 14 wagons and one engine, a ground plate of about 250 by 90 m and a painted or low-detail backdrop. Track, ballast and turnouts come from the existing track and turnout meshes; wagons are the models of the vehicles the player bought; the buffer stop, lumber stacks, labourers and yard porter are already in the works catalogue.

- Norway: a wagon works on a fjord shelf. Sawmill and timber yard buildings behind the fan, a boathouse, log piles between the roads, the water surface on the long side with a timber jetty built from the existing pier pieces. Low sun, snow on the far slope in winter months.
- Middle Rhine: the works under the terraces. The Rhine factory building as erecting shop, the vineyard slope as backdrop, the river on the far side, slate roofs. Autumn haze.
- Tyne: the works beside the staithes. The staithe and harbour crane models behind the departure road, the Tyne factory as shop, coal stock piles, brick and soot. Overcast with smoke from the existing smoke effect.

Time of day follows the month of the game date through the existing atmosphere settings. Rain and snowfall do not exist in the renderer as far as I could see and would be new work; I would not add them for this. I found no audio code in `src`, so sound is also new: buffers meeting, a coupling chain, three engine samples and a point lever are enough, and the game must remain fully playable muted.

## 6. Ten levels

Notation in solutions: `+A2` take 2 from A, `-D1` leave 1 on D, `~A2` run round and take 2 from the far end of A (two moves). Pars are solver results.

Level 1, "First pull". K 2, par 3.
```
      /-- A [3]  x 1 . |
ENG --+-- B [3]  . . . |
      \-- D [3]  . . . |     goal D: 1
```
`+A2 -D1 -A1`. Trick: take the blocker and the wagon together; the far end leaves first.

Level 2, "Tail first". K 2, par 5.
```
      /-- A [4]  2 x 1 . |
ENG --+-- B [3]  . . .   |
      \-- D [3]  . . .   |   goal D: 1 2
```
`+A1 -D1 +A2 -D1 -A1`. Trick: wagon 2 goes down first although wagon 1 leads the train.

Level 3, "The spur". K 2, par 6 (11 without the spur).
```
      /-- A [3]  1 x V |
ENG --+-- B [3]  2 x x |
      +-- P [1]  .     |
      \-- D [3]  . . . |     goal D: 1 2 V
```
`+A2 -P1 +A1 -D1 +B1 -D2`. Trick: the blocker goes into the spur while wagon 1 stays on the hook through two further moves.

Level 4, "Passenger". K 3, par 7.
```
      /-- A [5]  x 3 x 1 . |
ENG --+-- B [4]  2 x x .   |
      \-- D [3]  . . .     |  goal D: 1 2 3
```
`+A1 +B1 +A1 -D2 +A2 -D1 -A2`. Trick: the first foreign wagon is never put down until the end. It rides next to the engine and is joined by the second.

Level 5, "Handle with care". K 3, par 7.
```
      /-- A [4]  x F x . |
ENG --+-- B [4]  2 1 x . |
      +-- C [2]  . .     |
      \-- D [3]  . . .   |   goal D: 1 F 2
```
`+A1 -C1 +A1 +B1 -D2 +B1 -D1`. Trick: the fragile wagon needs an empty hook, so the blocker must be put down first; wagon 2 is then collected behind it and both go to D together.

Level 6, "Peel and keep". K 2, par 9.
```
      /-- A [4]  1 x 3 . |
ENG --+-- B [4]  x 2 . . |
      \-- D [3]  . . .   |   goal D: 1 2 3
```
`+A1 -B1 +A2 -D1 -A1 +B2 -A1 +B1 -D2`. Trick: wagon 1 is parked on top of B, later taken together with the blocker under it, the blocker is peeled off and wagon 1 stays on the hook to fetch wagon 2.

Level 7, "Backwards to go forwards". K 3, par 9.
```
      /-- A [5]  x 1 V x . |
ENG --+-- B [5]  3 x x 2 . |
      \-- D [4]  . . . .   |  goal D: 1 2 3 V
```
`+A3 -D1 +B1 -D2 +B2 -A3 +D1 +B1 -D2`. Trick: wagon 1 goes onto the departure road early and comes off again to let wagon 2 in behind it.

Level 8, "Road closed". K 3, par 9. R is under repair.
```
      /-- A [5]  2 x V x . |
      +-- B [4]  x 3 x .   |
ENG --+-- R [3]  x 1 .     |  closed: take only
      +-- P [1]  .         |
      \-- D [4]  . . . .   |  goal D: 1 2 3 V
```
`+A3 -D1 +B1 -A2 +B1 -D2 +R2 -D1 -A1`. Trick: R can only be emptied, so its wagons are fetched last and in one pull; wagon 2 waits on the hook across five moves.

Level 9, "Run round". K 2, par 9 (16 if A is a plain siding). A is a loop road.
```
      /-- A [5]  x x 1 x 3 =  loop, far end open
ENG --+-- B [3]  x 2 .     |
      \-- D [3]  . . .     |  goal D: 1 2 3
```
`~A2 -D1 +B1 -A2 ~A1 +B1 -D2`. Trick: wagon 3 stands at the far end; running round twice is cheaper than digging once, and the foreign wagons are tidied onto the near end in between.

Level 10, "Works outing". K 2, par 11. R is under repair, F is fragile.
```
      /-- A [5]  3 x F x . |
      +-- B [4]  V 2 x .   |
ENG --+-- R [3]  x 1 .     |  closed: take only
      +-- P [1]  .         |
      \-- D [5]  . . . . . |  goal D: 1 2 F 3 V
```
`+A2 -P1 +B1 -D2 +A1 +R1 -A1 -D1 +R1 +B1 -D2`. Trick: wagon 3 keeps the hook while the van is fetched; the fragile wagon then carries a foreign wagon out of the closed road on its way to D.

The three I would show first are 3, 7 and 10.

## 7. Build cost

In days of one programmer, each slice with its own tests and playable on its own.

| Slice | Content | Days |
|---|---|---|
| 1 | Rules engine and solver as pure TypeScript in `src/shunting`, no Three.js, no DOM. Tests: every level's par, inverse-move property, constraint cases. | 3 |
| 2 | Level format, the ten levels, 20 more written with the generator as aid | 2 |
| 3 | Schematic 2D board in the DOM, fully playable with undo and hint | 2 |
| 4 | 3D scene from the yard graph, wagon movement, camera, Norway dressing | 5 |
| 5 | HUD, stars, replay, keyboard, touch, accessibility settings | 3 |
| 6 | Generator with bands, worker, daily yard, packed keys and A* | 3 |
| 7 | Works lot in the purchase flow, delivery delay, command and save schema, outcome card | 3 |
| 8 | Rhine and Tyne dressing | 3 |
| 9 | Sound | 2 |

Total about 26 days. The smallest version worth showing is slices 1 to 3 (7 days): a puzzle book on a schematic board from the main menu. A blind playtest belongs there, before any 3D work, because it answers the only question that matters at that point: do fresh players want a second level.

Risks:

- It competes with the build plan. All four reviews there say the base game must carry the career, and slices 0 and 1 of that plan are not done. This puzzle fixes none of the problems those reviews name on the map.
- Slice 7 needs a place to live. The veteran verdict notes that six dropdowns stand in for a depot. Without the depot screen the works lot is a seventh dropdown.
- The take and leave model has to be learned. If the first three levels do not teach "far end leaves first", players will experience the rule as a bug.
- In 3D, wagons on the near sidings hide those behind. The schematic board must stay available as an overlay.
- Hints on 9 and 10 wagon yards depend on the faster solver, which is unmeasured.

What I would cut, in this order: sound beyond four samples, rain and snow, the loop road (one extra rule for two levels), Rhine and Tyne dressing until those regions are open in the career, the generator (ship 30 hand-made levels), any connection of the yard to the map's track.

## 8. Weaknesses

It becomes a chore quickly if tied to every purchase. The tenth collection offers the same yard shapes for a fee of 3%, and a player who has found the eight patterns has found them. That is why it is limited to works lots and should be offered at most once per 60 economic days, the rhythm of the order book.

The reward has no good size. Small enough to skip without regret means small enough to ignore; larger, and skipping feels like a fine, which makes the puzzle compulsory in practice. The wager is the only part with real stakes, and it is stakes about a puzzle, not about the railway.

It does not make anyone a better railway manager. Skill in the yard transfers to nothing on the map, and the map is where the reviews found the game thin. A player who dislikes puzzles gains nothing; a player who likes them may prefer the puzzle book to the game around it.

Generated levels lack authorship. The bands guarantee that a level is not trivial, not that it has an idea. The levels in section 6 have one each because they were chosen from many; the daily yard will often be "dig, park, rebuild" with different letters.

The model is abstract. The engine is always at one end, wagons never roll on their own, and the loop road is a bookkeeping rule. Railway enthusiasts will notice. Direction B is the answer for them.

Pars are short. Eleven moves is the hardest of the ten. Harder levels need more wagons, and more wagons run into the solver limit and into readability on a phone.

How to keep it optional and fresh: the puzzle book in the main menu (30 levels in chapters by region, each chapter ending in one commendation); a daily yard seeded from the calendar date so that every player gets the same one without a server; works lots only for special orders; new wagon models and constraints arriving with eras so that the yard of 1950 does not look like the yard of 1905. My own recommendation is to build slices 1 to 3, test, and decide on the rest with the result in hand.
