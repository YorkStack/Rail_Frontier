# Shunting challenges: the wider family and where it sits

Written 2027-01-02 from the studio papers only (`milestones/BUILD_PLAN.md`, `RANKS.md`, `quests/FRAMEWORK.md`, `SPECIAL.md`, both career verdicts in `redteam/`, `events/SELECTION.md`). Nothing was run. `shunting/PUZZLE.md` did not exist when I started, so I assume its rules: a yard of a few sidings and a lead, a shunting engine with limited pull, a score in moves against a par, no time pressure. All numbers are starting values.

This is part C. Part A owns the rules and the generator, part B owns shunting on the live map. This paper says which puzzles exist besides "fetch the wagons from the works", where they appear, and what hangs on them.

## 0. Three rules the family has to keep

1. **The puzzle stands outside the clock.** The build plan allows no condition per hour or per day and no window under 20 economic days. A shunting puzzle is played with the game paused and is scored in moves. Its result enters the simulation as one command (puzzle id, move list), which the step can replay and check. Deadlines belong to the commission around it and are written in economic days.
2. **Skill replaces dice.** The framework forbids a hidden roll after acceptance. A yard is the cleanest form of that: everything is on the table, and the layout is drawn from the save seed and the day, so reloading changes nothing.
3. **Leaving it to the gang is today's game.** Whoever never touches a lever gets exactly what the game gives now: list price, normal delivery, normal departure. The puzzle can only add to that, except where the player has put money down by choice.

## 1. The mechanics, as a vocabulary

Each scenario below is the base rule plus one or two of these. They are introduced one at a time (section 5).

| Code | Mechanic | What it changes |
|---|---|---|
| O | Order | The train must leave in a stated sequence |
| L | Length | A siding, lead or deck holds only so many wagons |
| P | Pull | The engine moves at most n wagons per draw |
| R | Run-round | The engine must end at the right end; one loop to get round |
| S | Stack | Some wagons must go in last and come out first |
| K | Couples | Certain wagons stay together as a pair or set |
| X | Spots | A wagon must stand at a named place (door, drop, ramp) |
| T | Turning | A vehicle must face a given way; table or wye of limited length |
| E | Two engines | Pilot and train engine, or banker, each with its own moves |
| F | Fragile | A wagon may be moved only so often, or not once loaded |
| G | Gravity | Wagons roll one way without an engine and cannot come back |
| B | Budget | The yard changes after a number of moves (water rises, ship sails) |

## 2. Eighteen scenarios

The owner's wagon works collection is scenario 0 and belongs to part A. "Gives" means in the main game.

**1. The night goods in station order (O, L).** The evening's wagons stand mixed on three roads. The train must leave with the wagons for the first station behind the engine and the last station at the tail, so each wayside stop needs one cut. Twist: the brake van must be last, and it starts buried. Suits every region, 1900 to 1960; on the Rhine it is the Nahgüterzug, on the Tyne the pick-up from the goods yard. Gives: a well-made train saves the stops their shunting, so that train's next runs lose fewer held days (a punctuality figure the board already grades).

**2. The pick-up goods (R, L).** A different view: the line as a strip with three wayside sidings, one of them facing the wrong way, and a single loop in the middle. The train sets out loaded wagons and collects empties. Twist: the wrong-way siding can only be served after running round, and the loop holds four wagons. Norway and Rhine branch lines, early era. Gives: the first freight from small places; it fits the extra places of slice 4 and leads straight into part B.

**3. The fish train on the tide (S, X).** At the quay the boats land in turn. Each box wagon is iced at the ice house spot and loaded, and the freshest catch must be nearest the engine because it comes off first in the city. Twist: the wagon loaded last has to end up first out, so the player builds the train backwards on a short quay road. Norway fjord, and North Shields on the Tyne; 1900 to 1950. Gives: a freshness premium on that consignment and the first line in the service record under "express goods".

**4. The staithes (G, X, O).** Loaded hoppers stand above the river; the collier below has three holds that take different coal in a stated order. Each wagon is run on to its drop, tipped, and rolls away down the empties road by gravity. Twist: nothing comes back up. A wagon sent down too early blocks the road for the empties behind it. Tyne only, 1900 to 1960. Gives: the ship turns round sooner, which raises the harbour's daily intake for a season.

**5. Timber on bolsters (K, L).** Long logs ride on two bolster wagons coupled as a pair, and sawn deals on single flats. Twist: pairs cannot be split, a pair takes two places on every road, and the two shortest roads hold three. Norway, all eras; Rhine for the Hunsrück forest traffic. Gives: the long logs fetch the better sawmill price, and it is the obvious first shunting commission in Norway, where the order book starts.

**6. The vintage special (F, O).** Must in open vats comes down from the villages and goes to the cellars. Twist: a filled vat wagon may be moved twice at most, so the empties have to be arranged around the full ones. Rhine, autumn only, and offered in a year the harvest event (H4) calls a great vintage. Gives: a premium per vat that arrives unshaken; a spilled vat is the failure cost.

**7. Through coaches (F, E, O).** An express arrives with portions for two destinations and a dining car between them. The station pilot splits it and adds the waiting branch coaches. Twist: a coach with passengers aboard may be moved once, and the dining car must stay with the main portion. Rhine main line from about 1910, Tyne from 1920. Gives: a through-coach service between two towns, which raises demand on that pair for a year.

**8. The ferry deck (L, X, T).** Wagons cross the fjord or the Rhine on a deck with three short tracks. Twist: the engine may not go on to the link span, so wagons are pushed aboard behind two empty reach wagons, and the two outer tracks must carry loads within one wagon of each other or the ferry lists. Norway and Rhine, 1900 to about 1935. Gives: a map-edge connection before any bridge exists, and a reason to build the bridge later.

**9. Clearing the yard before the water (B, P).** The river gauge is posted and the lowest road goes under after eight moves, the next after fourteen. Twist: not everything can be saved, so the player chooses. Loaded wagons of a customer count more than empties, and the engine must itself end on dry ground. Rhine, with the flood event (N8); it is the only scenario that is a choice as well as a puzzle. Gives: fewer wagons lost and no compensation owed to the customer.

**10. The breakdown train (O, T, L).** After a derailment (M7) the crane train must leave in working order: crane with its jib over a match wagon and facing the site, tool van, packing wagon, riding van. Twist: the crane stands the wrong way round on the shed road and the turntable takes only the crane without its match wagon. All regions from 1905. Gives: the section reopens some days sooner than the contract crane's twelve.

**11. The court train by protocol (O, T, F).** The saloon rides in the middle with its balcony to the rear, the baggage car next to the engine and the escort coach behind. Twist: once the saloon is placed at the platform it may not be moved again, so it goes last and everything else is built around that. All regions, with the state visit (H7) and the court train (P1). Gives: the card's reward without the deduction for a late or untidy train.

**12. The works pilot's round (X, P).** Inside the works each wagon has a door: ore to the bunkers, coal to the boilers, empties to the loading bank. Twist: the pilot pulls three, and the weighbridge road must be clear at the end. Tyne steelworks, Rhine and Norway sawmill and quarry. This is the one scenario that generates well without limit, so it carries the "yard of the day". Gives: in a works where the player holds a stake (R6), a good round raises that season's output a little.

**13. The plough formation (T, E, O).** Before a drift is cleared the snow train is made up: plough leading, two engines back to back so that one faces home, a van of shovellers. Twist: both engines have to visit a table that holds exactly one, and the plough may only be pushed. Norway, with the snowdrift event (N7). Gives: the line opens in one day and the 20 km/h period afterwards is shorter.

**14. Doubling the hill (E, L, P).** A goods train too heavy for the ramp is taken up in two halves. Twist: the summit loop holds half the train plus the engine and no more, and the brake van must end at the tail of the reunited train. With a banking engine in later eras the puzzle changes: the banker has to be got behind the train and away again. Norway and Rhine side valleys, any era. Gives: the train keeps its full load over a grade without the player buying a second engine.

**15. The shed roster (O, T, X).** This one has no wagons. Six engines come on shed in the evening and must stand, after coaling and turning, in the order of tomorrow's first departures, each facing its way. Twist: the coal stage and the table are single spots that every engine passes once. All regions; it needs the depot from slice 3. Gives: the veteran's depot screen a reason to be opened, and a day saved on the morning's first departures after a bad night.

**16. The exchange siding (O, L).** At the map edge, wagons are handed to the neighbouring company in the order of its next train, and its wagons are taken over in ours. Twist: two yards in one, with a single connecting road that holds three. All regions once a map-edge point exists (slice 4). Gives: a lower transfer charge per wagon for the season.

**17. The show train (X, L).** A travelling show arrives on flats that unload over one end ramp, so the wagons must stand in a single unbroken rake against the ramp in the order the tents go up, with the animal vans at the shaded dock. Twist: the ramp road is shorter than the rake. With the regional exhibition (H6). Gives: a one-off fee and a crowd at that station.

**18. Turning on the wye (T, L).** Turning in its plainest form. An engine and an inspection saloon must come back facing the other way over a triangle whose tail holds two vehicles. Any region without a turntable. It gives nothing of its own and is a teaching level for T.

## 3. Where each belongs

Five possible places:

| Place | What it costs | What it gives | What annoys |
|---|---|---|---|
| (i) Moment attached to an action | A card, a hook per action, a generator good enough for repeats | The puzzle is about my own wagons | Buying wagons is frequent. A card on every purchase is the "same toast" the fun critic felt nothing at |
| (ii) Commission in the order book | One new objective type; hand-made layouts will do | Deposit, deadline, giver, story; the player opts in | Almost nothing, since declining is free |
| (iii) Yard book in the main menu | No simulation work at all | Replay, stars, daily yard; a test bench for the puzzle | Alone it is a second game beside the first, and nothing in the career hangs on it |
| (iv) Examination | Three set papers | A named step ("Rangierschein") | As a rank gate it would make shunting compulsory, which the brief rules out |
| (v) Later levels only | Nothing extra | Keeps the first hour simple | Repeats the fault the fun critic found: the good part arrives after the player has left |

The fun critic's verdict was that the order book is the real game and the rest is bookkeeping about it. So the puzzle should enter through the order book. A shunting commission has what a class B or C commission has: a giver, money put down, a date, a result. The player has chosen it. Hand-made layouts are enough, so the generator is not on the critical path. My recommendation is (ii) first.

The owner's example fits there without loss. The wagon works becomes a giver: "Collect your order from our yard yourselves and we waive the delivery charge." It is offered once after the first wagon purchase and later in the normal round, never as a popup on each purchase.

(i) comes second, and only for events. A derailment, a drift, a flood or a state visit is rare by the director's rules, so a button "take the lever yourself" on those cards does not wear out.

(iii) follows as soon as there are twelve or more puzzles; before that it is an empty book. A plain list of solved yards with the best move count is enough in the first release.

(iv) I would keep only as the last page of each yard book chapter. Passing it improves the gang: a skipped puzzle is then resolved at par plus a quarter and no longer par plus a half. It unlocks nothing outside shunting.

(v) is right for single scenarios (ferry, shed roster, exchange siding) because their systems come late, and wrong as a policy.

| Scenario | (i) event or action | (ii) commission | (iii) yard book | Notes |
|---|---|---|---|---|
| 0 Works collection | first purchase, once | B | chapter 1 | owner's example |
| 1 Night goods | | B | chapter 1 | |
| 2 Pick-up goods | | B | chapter 2 | |
| 3 Fish train | | C | chapter 2 | |
| 4 Staithes | | C | Tyne set | |
| 5 Timber pairs | | B | chapter 1 | |
| 6 Vintage special | H4 | C | Rhine set | |
| 7 Through coaches | | C | chapter 3 | |
| 8 Ferry deck | | C | chapter 4 | later level |
| 9 Before the water | N8 | | Rhine set | event only |
| 10 Breakdown train | M7 | | chapter 3 | event only |
| 11 Court train | H7, P1 | wager variant | chapter 4 | |
| 12 Works pilot | | B, repeatable | daily yard | |
| 13 Plough formation | N7 | | Norway set | event only |
| 14 Doubling the hill | | C | chapter 3 | |
| 15 Shed roster | | | chapter 4 | needs depot |
| 16 Exchange siding | | B | chapter 4 | needs map edge |
| 17 Show train | H6 | | | see ranking |
| 18 Wye | | | teaching level | |

## 4. Rewards, stakes and the skip rule

**Outcome bands.** Every puzzle has a par from the solver and a gang figure of par plus a half, rounded up.

| Result | Name on the card | Effect |
|---|---|---|
| At or under par | "Sauber rangiert" | Full reward |
| Par + 1 up to the gang figure | "Ordentlich" | 70% of the reward, deposit back (the framework's partial result) |
| Worse than the gang | "Die Rotte hätte es besser gemacht" | No reward; on the upper levels the failure cost |
| Left to the gang | | Baseline, see below |

**Rewards.** All in the units the other papers use.

- Money: 0.15 to 0.40 P30 as a premium, below a transport commission of the same class because no investment is needed. A waived delivery charge or a discount of 3 to 5% on the wagon order for scenario 0.
- Days: delivery of new stock 10 economic days sooner; a blocked section open 2 to 4 days sooner; one train's departure not delayed.
- Experience: the build plan's single figure. A shunting commission weighs 1, the two wager variants 2. Each named scenario enters the service record once per company. Repeats pay money and records only, so nobody climbs the ladder in the yard.
- Commendation lines: "Rangierschein" (all of chapter 1 at par), "Ohne Rückstoß" (ten puzzles in one company without an undo), "Die Tide gehalten", "Vierzig Wagen, elf Züge". They follow the existing commendation format and count like any bronze entry.
- The yard master. One named foreman per region who speaks before and after: Eilert Brekke at the fjord, Jupp Lorscheid on the Rhine, Amos Charlton on the Tyne. His remark is built from the result ("Eleven draws. My lads wanted sixteen."). About forty lines per region, none repeated within ten puzzles. He remembers the player's best and says so when it falls. After the certificate he calls the player by the new title.

**Failure costs and difficulty.**

| | Level Line | Rolling Line | Mountain Line | Ruling Grade |
|---|---|---|---|---|
| Undo | free | free | three per puzzle | none |
| Hint (next useful move) | free | one per puzzle | none | none |
| Par shown | yes | yes | yes | only after solving |
| Worse than the gang | nothing lost | reward lost | one wagon to the shops for 20 days, repair 5% of its price | the same, and the train leaves 5 days late |
| Deposit on a commission | none | table | table | table × 1.3 |

The damaged wagon is the right-sized cost: visible, repaired by waiting, counted under the exposure limit of the framework like any other penalty.

**The skip rule.** Every card has two buttons of equal size: "Selbst an den Hebel" and "Der Rotte überlassen". Skipping an attached moment costs nothing and gives the baseline. Skipping an accepted commission is an abandon under the framework: the deposit is lost, which the player knew when signing. A puzzle in progress can be handed to the gang at any move for the baseline result, so no one is ever stuck in a yard. A setting "always leave yards to the gang" removes the cards altogether. No rank gate, region lock or piece of equipment depends on a solved puzzle.

## 5. Twenty hours without repeating

One new mechanic per step, then combinations. The hours are career time; in the yard book the chapters are simply in this order.

| Career time | New | Scenarios | Yard size |
|---|---|---|---|
| 0 to 2 h | O, L | works collection, night goods | 3 roads, 6 to 8 wagons |
| 2 to 5 h | K, P, R | timber pairs, pick-up goods | 3 to 4 roads, 8 to 10 |
| 5 to 9 h | S, X, F | fish train, works pilot, vintage, staithes (G) | 4 roads, 10 to 12 |
| 9 to 14 h | T, E | breakdown train, through coaches, doubling the hill, plough | 4 to 5 roads and a table |
| 14 to 20 h | B, mixed | before the water, ferry deck, shed roster, exchange siding, court train | 5 roads, 14 to 16, two engines |

What keeps the fifteenth from being the third:

- The goal changes kind. "Free my wagons" becomes an order, then places, then a facing, then a balance, then a choice of what to save. That is five kinds of goal, where a weaker design would have one kind with more wagons each time.
- The picture changes. Strip view for the pick-up, a deck for the ferry, a fan of shed roads with a table, a high line over water for the staithes.
- Regional sets. Each region has four yards no other region has (Norway: timber, fish, plough, ferry; Rhine: vintage, flood, through coaches, ferry; Tyne: staithes, steelworks pilot, fish quay, shed roster). This also answers the veteran's "same economy with the nouns swapped" in a small way, because a staithe and a fish quay are different puzzles.
- Records against oneself. Per yard: best moves, fewest undos, and a third star for the solver's optimum where it is below par. The foreman's par is a human figure; the optimum is there for those who look for it.
- The yard of the day. Generated from the calendar date, the same for every player, drawn from scenario 12 and from the mechanics the profile has met. It lives in the profile store, needs no server and gives no career reward. A one-line result ("Yard 2027-03-14, Tyne, 13 moves, par 15") can be copied, which is the cheap audience the veteran asked for.
- Inside a career, repeatable commissions (works pilot, night goods) draw new layouts from the save seed and are offered at most once in 360 days each.

## 6. Three audiences

**The complete beginner** never needs it. The first shunting card is not shown before R1, so the first half hour stays about the first train. On Level Line there is no deposit, undo and hints are free, and the gang button is always there. What the beginner gets if curious: chapter 1, eight minutes, a discount on the wagons and a foreman who is pleased.

**The genre veteran** gets consequence and a second solution. On Mountain Line the undo is rationed and a bad shunt costs a wagon. The commission has a deposit. The flood yard asks what to give up. The veteran's depot screen gets the shed roster, and the missing opponent gets a small stand-in: the gang's figure and the solver's optimum are two rivals that never sleep and cost no track-laying code.

**The long-term player** gets variety after 30 hours: regional sets, the daily yard, the third star, the committed mode without undo, and event yards that turn up perhaps twice in a career and are therefore still new in year forty.

What none of them gets is a promotion that depends on it.

## 7. Presentation

The yard is a diorama on a baseboard: its own small scene, a fixed three-quarter camera with a slow drift, the region's terrain as a painted backdrop. It holds a few dozen instanced wagons and no town, so it is far lighter than the map and safe on the owner's machine.

Cheap, from what the repository has:

- Track and turnouts from `track-mesh.ts` and `turnout-mesh.ts`, wagons and engines from the vehicle set through `consist-placement.ts`, works and sheds from `rendering/works`, water from `water-surface.ts` for quay, ferry and staithes.
- The shunter: one low figure with a pole and a hand lamp, who walks to the coupling the player picks. The lamp is the interface: white for "come on", green for "ease up", red for a move the rules refuse. It replaces an error message.
- Point levers that swing, a wagon number chalked on each solebar, the player's own wagons in company colour.
- Steam as sprites from the engine on each draw, three buffer sounds chosen by the length of the rake, a whistle on departure.
- Night versions for the night goods and the shed roster: emissive lamp sprites and lit cabin windows, no real lights.
- Backdrops by region: fjord wall and drying racks, vineyard terraces and a river steamer, pit heaps and the river with a collier alongside.
- The replay. After solving, the whole shunt runs once at speed as a short film with the move count ticking, ending with the train leaving the baseboard. It costs almost nothing because the move list is already stored, and it is the part the player will show someone.

## 8. Ranking

**First release, top five**

1. Night goods in station order. It is the plainest form of "order", it fits every region, and its reward touches a figure the board grades.
2. Timber on bolsters. One new rule that needs no explanation, and it is Norway, where the order book starts.
3. Fish train on the tide. The best story in the list, and the stack rule makes players build backwards, which feels new.
4. Pick-up goods. A different picture and the bridge to part B.
5. Works pilot's round. The generator's home and the base of the daily yard.

**Later, five**

6. Staithes, with the Tyne career in slice 2. The strongest regional identity of all eighteen.
7. Breakdown train, with the derailment event in slice 3.
8. Through coaches, once passenger service has consequence.
9. Ferry deck, with map-edge points in slice 4.
10. Before the water. The only puzzle with a real sacrifice, and it needs the flood event.

Held for the yard book's later chapters: plough formation, doubling the hill, shed roster, exchange siding, vintage special.

**Drop**

- The show train (17). It is "order plus a short road" again with a different paint, and its only hook is one event.
- The wye as a scenario (18). Turning is a mechanic inside the breakdown train, the plough and the shed roster. Keep one teaching level.
- The court train (11) as its own scenario. Its rules are those of through coaches with a fixed coach. Make it the wager variant of scenario 7 on the state visit card.

## 9. The smallest first release

**Name:** Rangieraufträge, in the Norway order book of slice 1 or directly after it.

**One placement:** a commission with a new objective type, `marshal`. It is offered in the normal round of three, at most one shunting card per round and none before R1. It has a window of 60 economic days in which the player opens the yard when it suits. The game is paused inside.

**Four puzzles, hand-made, three layouts each:**

| Card | Giver | Class | Mechanics | Reward |
|---|---|---|---|---|
| Abholung im Wagenwerk | wagon works, after the first purchase | B | base rule | delivery charge waived, stock 10 days sooner |
| Der Nachtgüterzug | station master | B | O, L | 0.20 P30, fewer held days on that train |
| Langholz | sawmill | B | K, L | 0.25 P30 and the long-log price for 60 days |
| Der Fischzug | fish buyers at the fjord quay | C | S, X | 0.40 P30, deposit 0.10 |

**With it:** the three outcome bands, the gang button, the foreman Eilert Brekke with forty lines, the diorama with one Norwegian backdrop by day and by night, the replay film, and a list "Gelöste Bahnhöfe" on the career page with the best move count per yard. Experience weight 1, once per scenario. Two levels as in slice 1: Level Line without deposit and with free hints, Rolling Line as in the table.

**Not in it:** generator, yard book, daily yard, examination, event hooks, damaged wagons (they arrive with Mountain Line).

**What it needs from others:** the puzzle core and solver from part A, the order book of slice 1, one command in the deterministic step that checks a move list.

**Blind-play questions:** Did you accept a shunting card, and why or why not? Did you retry for par? Did anyone feel they had to? Did the beginner finish the hour without opening a yard and without noticing a loss? The release has worked if half the players who see a card accept one, a third of those replay a yard, and no diary calls it a chore.

## 10. Open questions

1. Does a shunting commission occupy the single running slot of slice 1, or does it have its own "yard chit" beside it? I prefer the chit, limited to one per round, since the puzzle takes no game time.
2. Is a retry after a bad result allowed inside the commission window? I propose yes on the two lower levels and first result only on the upper two.
3. Part A's par: is it the solver's optimum or a human figure above it? The three bands and the third star assume the second.
4. Part B: if live-map shunting ships, the pick-up goods should exist only there, not in both forms.
5. The rewards in days must be checked against the one-clock rule once the freight rebalance has been measured; 10 days may be too much or nothing.
6. Should the daily yard be open to a profile that has never started a career? It would be the cheapest demo the game could have.
