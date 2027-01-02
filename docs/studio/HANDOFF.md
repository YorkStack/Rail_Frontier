# Studio handoff — state on 2026-12-27 (pause for travel)

Work happens in `~/RailFrontierStudio` (not in iCloud Documents, not in /tmp). Every branch below is on GitHub.

| Branch | Content | State |
|---|---|---|
| `main` (7799e6a) | playable: first ride, graphics, tunnel view, ground-first planner, growing towns, streets, bank + adviser, junctions/loops, animated works (old models) | pushed |
| `studio/integration` | main + station growth (2nd track, goods shed, level crossings) + review gallery (`gallery.html`) | pushed, not on main |
| `studio/stabilize` | integration + performance work: cheaper low tier, reflection skip/stand-in, chunked terrain, faster session start, loading indicator, guards | pushed; full browser suite not yet green twice; GPU capture needs lid open |
| `studio/art4` | art audit: authored works/harbour/site/era models, mill race, rolling mill | pushed |
| `studio/works2` | stabilize + art4 + works siting without plateau, brook for the water mill, legacy assets retired | pushed; browser evidence in progress |
| `studio/art5` | works2 + fixes for the owner's 13 gallery notes | in progress |
| `studio/siding` | integration state 65cf88b + private sidings (schema 17), works railway with shunter and works wagons | pushed; Node suite green, works-siding browser journey green; see `SIDING_IMPLEMENTATION.md` |

Order to finish: works2 evidence → art5 → merge (stabilize, station, works2, art5) → full browser suite twice + GPU capture with the lid open → main.

Open owner requests after that: farms/cooperative, harbour economy and fishing, quarry/cement, industry eras, station tracks 3–4 and freight yard, level-crossing gates, Rhine street planner cost, lazy model loading.

Servers: game `npm run dev` on 5173 from `rf`; gallery at `/gallery.html` (second source expects an asset server on 5174 from the art worktree).
Higgsfield balance: 559 credits.

## Owner requests added 2026-12-27 (train), not started

- Works grading by cut and fill instead of a high terrace (in progress on `studio/works2`).
- Large industries (steelworks, rolling mill, colliery, cement) get their own rail connection: a private siding the player connects ("Gleis anschließen", design section B/S2), and, when large enough, a works railway: small shunting locomotive and works wagons (ladle, ingot, tub) moving between the plant's buildings on its own track, as cheap animated scenery tied to production.
- Street traffic in towns by era: horse carriages and carts (1900), early cars, buses and lorries (1930), cars, buses, lorries (1960, 1990), trams where a town is large enough (horse or early electric tram 1900, later types by era) with rails in the street; vehicles follow the street graph, wait at level crossings while a train passes, scale with town size, cheap (instanced, near camera only, off at graphics tier low).

## Pause 2026-12-27

- `studio/integration` = main clone HEAD: includes sidings and works railway (schema 17). 498/498 Node tests, tsc and validate:assets pass. Browser suite not run on the merged state.
- `studio/siding`: merged into integration; worktree removed.
- `studio/traffic` (HEAD 5bfb0e4, worktree `rf-traffic`): PAUSED mid-work, not merged. tsc passes, 15 Node tests for plan/timetable/simulation, renderer hooked in and seen in the browser for all four eras. Missing: `tests/browser/street-traffic.spec.ts`, evidence pictures, crossing queue never observed, full `npm test` not rerun. Continue from `docs/studio/TRAFFIC_NOTES.md` on that branch.
- No agents and no dev servers running. Restart the game with `npm run dev -- --host 127.0.0.1 --port 5173` in the main clone.
- Next: finish traffic, merge, then full browser suite twice plus GPU capture (lid open, on power, no other load), then move `main`.

## State 2026-12-28

- `studio/integration` now also contains street traffic by era (merged from `studio/traffic`, 4b77ef0) and the track-sketch fixes (edge chips to off-screen stations, connected sketch lines, Escape discards). 513/513 Node tests, tsc and validate:assets pass; sketch browser specs 11/11.
- Traffic open points: tram rails hard to see, trams fade at line ends, vehicles may overlap in narrow pinches, bus/tram doors wrong side on Tyne, crossing queue seen once with one vehicle. See `TRAFFIC_NOTES.md`.
- Owner feedback 2026-12-28: building track is hard; destination not findable on the map; remnants of sketch attempts. First fixes are in; a broader pass on track-building ease is still owed.

## Pause 2026-12-29

- Two rounds of naive playtests (notes in ~/RailFrontierStudio/playtest/, not in the repo). Verdict: passengers nearly self-explanatory, freight not yet. One player reached year 5 with profit (Norway, free play).
- `studio/plan-fixes` (12ad50f, main clone): buildable suggestions in all regions and both building orders, suggestions avoid own track, station site search, station tool follows the player's focus, euro display setting, adviser estimates refitted, menu and label fixes. 523 Node tests; building/bank/region/menu browser specs pass on a quiet machine.
- `studio/ops-fixes` (cd09cd0, worktree `rf-ops`): contains plan-fixes plus operations fixes: ordered wagons survive saving (schema 18), departure from the right platform track, reasons at "Linie zuweisen", truthful coverage text, adviser hints, translated texts, tutorial counter. 536/536 Node tests on its merge commit; full `npm test` on HEAD still owed.
- Next: run `npm test`, validate:assets and the full browser suite on `studio/ops-fixes` (quiet machine, functional specs with at most 2-4 workers, timing specs alone), then make it `studio/integration` and move `main`. Then a third playtest round, one player at a time, focused on freight.
- Call tools directly (node_modules/.bin/...), not through npx: npx stalled for minutes on this machine.
- No servers or agents are running.

## State 2026-12-31

- `main` = `studio/integration`: everything up to regional freight. 556 Node tests; full browser suite 127/127 (one teardown timeout passed alone); timing specs pass.
- Three playtest rounds (~/RailFrontierStudio/playtest/, not in the repo). Passengers: a beginner reaches five profitable years unaided (Norway). Freight: Norway timber fixed (e00300f); Rhine/Tyne reworked (02c5ee4): adviser offers freight wagons on running trains, works take inputs by recipe share, stations reach works within 1,500 m, coal source moved for new companies.
- Open: freight on Rhine/Tyne is too generous (wagons pay back in about 5 months; target 3-6 years); Tyne colliery siding refused as steep at its new site; a dedicated freight train on a single passenger line loses and the adviser does not say why; Tyne oil terminal out of reach; no naive playtest of Rhine/Tyne freight yet.
- Machine notes: the owner's charger delivers 8 W; a full browser run costs about 45 % battery, and below ~20 % the Mac throttles and tests fail by timeout. Background work is throttled when the display sleeps: prefix long runs with `caffeinate -dimsu`. Call tools directly, never through npx.

## State 2027-01-01

- `main` = `studio/integration`: blind playtest tools (tools/playtest, docs/studio/PLAYTEST_PROTOCOL.md) and the dead ends they found. 556 Node tests; full browser suite 124/127 on the first pass, the three failures were consequences of the new next-step line and station heading, fixed and rerun green; timing specs pass.
- Picture audits (playtest/audit1-3, not in the repo): unsure pictures Norway 6 -> 4 -> 4, Rhine 9 -> 9 -> 6 of 34.
- Open from audit 3: Bacharach and St. Goar station sites are dear because level ground near these towns lies on the plateau or in the built-up centre with rail ends on the slope (measured); the game now says so instead of advising flatter ground. Goal "Neue Häuser" leaves the player unsure whether to wait; the trains panel opens mid-list after a longer game; the Rhine freight goal does not say where works and buyers are. Edge tabs for towns out of view were not re-judged.
- Not done yet: a whole game played blind with tools/playtest/hands.mjs; freight on Rhine/Tyne is still too generous.

## State 2027-01-02

- `studio/after-blind` (worktree `rf-blind`, from main c9f990c): fixes after the first two blind games (playtest/blind1, not in the repo). Not merged.
- Done: the next-step line ends for good with the first fare; a card when the last goal is reached (figures, the adviser's tip as a button, freight, another region) and a note at each New Year with the year's result, plus "year by year" in the company report; a station without track beside a line is offered a short branch with turnout and price (`src/ui/branch-suggest.ts`), and "no buildable route" marks a place and names a reason (`diagnoseRouteFailure`); structure boxes are small tags and the drawn line lies above them; works signs open the works card after a region switch (they kept the first region's objects); true message after a station is built and a sign on stations without track; passing loop "show" and "build" are two different buttons; houses under a platform are counted beforehand; adviser: "full" only after full loads, estimates as a span, works named with their station, ordered wagons no longer light the lamp; the train card changes after buying.
- Measured limits, not fixed: along the first Norwegian line the track lies about 12 m below the ground 130 m to either side and climbs more than 2.5 %, so a short branch is refused almost everywhere; the tool then says so and offers the long way as a plain option. The station tool does not yet say before building whether a branch will fit. A sign named "Weiche bei …" is still offered as a start although no track can begin on a turnout; the failure now explains it.
- Audit script: the new situations are at the end of `tools/playtest/situations.mjs`. On the Rhine the goals loop takes over ten minutes.
- Checks at 7d6fba1: tsc, 566/566 Node tests, validate-assets, test build; browser 119/119 functional with three workers, 10/10 timing specs alone. Second-look pictures in playtest/after-blind1/final (Norway complete, Tyne up to the branch, Rhine up to the first New Year).
- New finding from the audit, guarded in the tool only: a station could be placed in the Rhine. The station tool now refuses water; the build command itself still accepts it.

## State 2027-01-02, evening: after blind test 2

- `studio/after-blind2` (worktree `rf-blind2`, from main d7dbf66): fixes after the second pair of blind games (playtest/blind2, not in the repo). Not merged. The first session died in a machine crash after 642e19b; a second session finished the branch.
- Freight from a station of the player's own: the railway office recommends the freight train where a works at the stations has a buyer on the same rails and coaches would earn less (`src/ui/train-choice.ts`, `freightChances` in `src/simulation/advisor.ts`); coaches that would lose money are "not recommended". The station tool says before building what a place would serve and what is already served elsewhere (`src/simulation/station-prospect.ts`). A passenger train without a fare in 60 days is named by the adviser with reason and remedy.
- Enter in a drop-down list, slider or number field of a form no longer sends it (`src/ui/train-form.ts`); a train bought without a line is offered its own start before any further purchase.
- Drawing by hand: every stretch is coloured as ground, bridge or tunnel with a running price (`src/rail/draft-ground.ts`, `src/ui/draw-aid.ts`); a finished sketch that is much cheaper on the ground beside it gets "adapt to the ground" (at most 80 % of the drawn estimate and 50,000 saved), and the advice changes on the second dear draft.
- Station siting: ground tint from cheap to dear around the pointer from the build command's own survey, reach rings with a one-line key, a sign on the site when the preview is a speck (`src/rail/station-siting.ts`, `src/ui/station-siting.ts`, `src/rendering/station-siting.ts`).
- Contradictions removed: see the commit messages of 95d4b03, 1d70ca9 and 0b7abad. From the picture judge's second look (playtest/blind2/after-judge): a place with nothing new in reach is "buildable", not "ready", and its button is not gold; a loan is not the gold button while "adapt to the ground" is offered; the adapted line's card says so.
- Known and not fixed: the first card of a dear hand-drawn line is still titled "Terrain variant" or "Detour" and gives "only a bridge and a tunnel work here" as its reason, also on the adapted line with 0 % grade; the adviser counts "the last 366 days" for a train that is younger; the end card's day count and the calendar date disagree; two monthly figures for one line (track tool and train card) differ by a few per cent; "Haltepunkt 25.000" in the type list beside a total of ten times that on a slope; works signs do not sit on their buildings (Rhine); the wheel zooms to the screen centre, not the pointer. A halt beside a works can take the town's passengers from the town's own station when it lies nearer to the town centre: the tool says so before building.
- Checks on the final state: tsc, 584/584 Node tests, validate-assets, test build; browser specs after-blind2, after-blind, menu, tutorial, first-ride, localization-exit, construction, passenger, starter-aid, operations, ux-service-state, station-growth: 23/23 with one worker. The full browser suite was not run on this branch.

## State 2027-01-02, night: fix round three (after blind test 3)

- `studio/fix-round-3` (worktree `rf-fix3`, from main 7c7cdc2): fixes after the third pair of blind games (playtest/blind3, players E and F, not in the repo). Not merged. A career and order-book branch is being written in parallel in another worktree; this branch keeps its changes to `src/main.ts` local and its locale keys beside the keys they belong to.
- "Adapt to the ground" (item 1). Cause: the offer compared and named a forecast of the kind of ground (one even grade between sketch points, `draftEstimate`), for the drawing as well as for the adapted line, while the player saw and paid the planner's price. On the Tyne that forecast puts a three-point drawing at 9.5 to 12.5 million where the planner builds it for 1.7 to 2.1 million. Now the adapted line is planned by the search and certification every sketch gets (`src/ui/sketch-plan.ts`, worker plus slices), compared with the planner's price of the draft (`fitVerdict` in `src/ui/draw-aid.ts`), and the quoted plan is handed to the planner as it stands. A dearer adapted line gets no button and the advice says so; a cheaper one that saves less than a fifth gets a plain button.
- Goods forecast (item 2). Measured on player E's network: the recommended train earns what its card says at steady state (6,302 forecast, about 6,300 a month over six months). What differed: a train bringing a steelworks coal and ore loaded coal first until the works' coal share was full, so no steel for three trips (`serviceFreight` now shares wagon space by the recipe); the adviser judged a goods train by its books after 30 days, which start in the red because the first trip is empty and freight is paid on delivery (`FREIGHT_START_DAYS`: no "loss" while the forecast is in the black and the only finding is "thin"); the track tool priced a line between works as a failed passenger line (`planFigures` now takes the goods train when it earns more, field `goods`); the card said "after all costs" without the track's upkeep (now "after the train's own costs", with the upkeep named when a lone train does not cover it); a works lacking its second input is named before the purchase (`starvedLine`). Player F: after a purchase the card showed the forecast of the next train; it is hidden until "see another train". A wagon on a passing train and a goods train of its own for the same freight are compared and only the one that pays back sooner is offered; the wagon's figure is the forecast of the train's own line with and without it (`wagonOnTrain`).
- Station tool (items 3, 4). Standing stations show with a sign (name, what they serve) and white rings; the takeover warning gives the old station's distance and two ways out; a click on the sign of a town or works means that place (the sign is stacked above its place and covers ground hundreds of metres away from far above); the tool opens at the nearest town without a station instead of the first in the list.
- Junction (item 5). Measured: a straight sketch from a platform end to the nearest point of a line almost never plans, and player E's station lay 1.8 km from the line behind a river, beyond the short branch's 900 m. A station without track that is farther off than the short branch reaches now gets "join the existing track" first in the track tool: a drivable sketch into a turnout from the branch search with a wider reach (`joinSketches`), priced by the planner. A click within 14 px of existing track means the track at any zoom.
- Items 6, 7, 8. The train form listed one to three cars in fixed markup; it now offers up to ten and greys what does not fit the platform. The level-crossing card was a leftover of the company behind the menu, shown until the next refresh (every 15 frames, seconds in a slow browser); it is refreshed on every session switch and emptied when hidden. "Trains wait 678 hours" was right (train-hours of two trains, 47 % of their time) but unreadable and counted waiting from before the purchase: a passing loop or second platform track now starts the count for its routes anew, and the advice names the trains and their share of time.
- Small ones done: stations are called after their town, else the works they stand at, by one rule for map, office and adviser (`src/simulation/station-name.ts`; no more "Bahnhof–Bahnhof", `town:0–town:0`, "Bahnhof bei North Shields 2"); wheel zooms to the pointer; "first freight" for a goods train; the town card has its build button; the crossing note says it is charged after the line; the start of a train is said once; missing full stop; "Die Züge dieser Linie" for "Ihre Züge"; a declined growth offer with no waiting behind it does not return.
- Left open: camera inside a tree while following a train; clipped buttons and drop-downs in the office and on the town card; overlapping signs and toasts over the map; the game's own station suggestion for a town may still take a works from a standing station (it now says so with the ways out); the junction offer for a far station is not compared with the cost of a line to the next station; works are as small as before (a steelworks fed by one train makes about 3 t a day), so a pure goods railway on the Tyne still earns little, and now says so earlier.
- Balance note: freight loading by recipe share changes how fast a two-input works starts; the two-year adviser runs on Rhine and Tyne still pass.
