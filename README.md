# Rail Frontier

**Draw your line along the fjord.**

A calm, single-player railway game in your browser. Place two stations, sketch the track, compare what a bridge, tunnel or detour would cost, and watch your first train leave.

- Sketch freely; the game turns it into buildable track and shows the price first
- Carry passengers, mail and freight; towns grow when you serve them
- Norway fjords to learn, Middle Rhine and Tyne & Wear to play freely
- German and English, local saves, MIT licensed

`npm ci && npm run dev`, then open http://127.0.0.1:5173

![The first ride ends with a success card: passengers carried, first income and the next goal](docs/screenshots/first-ride-success.png)

## Start here: the first ride

"First ride" ("Erste Fahrt") in the main menu is the tutorial level. It takes a new player from an empty map to a train that earns money in seven short steps:

1. Build a station in Sundvik. The gold preview already stands in a good spot.
2. Build a second station in Granli.
3. Press "Suggest a route" in the track tool, or draw your own line.
4. Check the price and build.
5. Press "Start the train" in the railway office. One click buys the recommended train, sets up the line and sends it off.
6. Follow the train.
7. The first fare arrives, and a card shows what you earned and the next goal.

After that the company is a normal one and keeps running. A station in the wrong place does not block the level; the guide says how to carry on.

What the game does not have: sound, competitors, multiplayer, signals, extra platforms or sidings, a playable Arizona (it is a scenery study), a guided start outside Norway, touch controls or a hosted online version. No unassisted human play-test has confirmed yet that beginners find it easy. On the Middle Rhine the first line the planner offers is long and tunnel-heavy (about 28 million Mark), so that region starts with 40 million.

Current state, verification and known limits: [CURRENT_STATUS.md](CURRENT_STATUS.md). The sections below are the development log, newest first.

Astra and Sol refer to Codex models. The actual rendering engine is **Three.js**, with TypeScript and Vite. Current implementation and model-handoff decisions are documented in [CURRENT_STATUS.md](CURRENT_STATUS.md).

The route planner first checks a tight corridor around the player's drawing. If station approaches do not fit there, it now automatically checks a wider 300 m detour and displays the resulting coloured, buildable railway. A disabled build button never retains the price of an obsolete proposal.

## September 22 — exact missing railway links

Creating a service now names every disconnected leg in travel order, for example **Sundvik → Granli**, instead of showing a generic rejection. The notice uses normal interface text size, stays fully visible in the Railway Office and preserves the chosen stops so the missing track can be built without entering the line again.

![The German Railway Office listing the exact missing track connection](docs/screenshots/missing-track-connections.png)

The helper is checked at the rail-graph level for shuttle and loop services and through the real German browser flow, including focus, minimum text size and panel visibility.

## September 22 — Middle Rhine, Tyne/Wear and the Arizona ranch

Two new 32 km playable regions can now be selected when starting a company. **Middle Rhine** follows a real elevation corridor around Boppard, St. Goar and Bacharach; **Tyne & Wear** covers Newcastle, North Shields and Sunderland. Each has its own locally generated Blender catalogue for regional houses, period stations, mines, steelworks, ports, vegetation, props, four locomotive eras and eight coach/wagon types. Coal, ore, steel and oil work through the existing inventory and train-service simulation. The year and region limit which vehicles may be bought. Interpolated shore geometry removes the former square water steps; a reconstructed shallow Rhine channel bridges gaps where the elevation source measures the water surface instead of the river bed.

| Middle Rhine settlement and river | Tyne/Wear industrial settlement |
| --- | --- |
| ![Boppard settlement with Rhine houses, local streets, river and oil wharf](docs/screenshots/middle-rhine-settlement.png) | ![Newcastle settlement with British brick buildings, church, streets and regional vegetation](docs/screenshots/tyne-wear-settlement.png) |

Arizona gains a ranch windpump, stock fencing and eight additional desert plant types. The scenery study has a dedicated windpump view.

![Arizona ranch windpump, water tank, stock fence and desert vegetation](docs/screenshots/arizona-windpump.png)

The European terrain is reproducibly resampled from real Mapzen/Skadi elevation tiles with source URLs, hashes and attribution bundled in the project. Water stages, roads, towns and industries are game compositions rather than exact historical reconstruction. The Rhein-Charta asks for connected river towns and industrial freight; the Tyne/Wear Industrie-Charta tracks coal, ore and steel deliveries. **244 core tests and four focused Chrome journeys pass**, together with TypeScript, production build and all regional asset checks. [Sources, asset inventory, integration details and limits](docs/world/REGIONAL_EXPANSION_CHECKPOINT.md).

## September 22 — paths that can be navigated

Town paths now have explicit junctions, house doors and station entrances. A route query verifies that connected entrances really reach their town. New railway construction rebuilds the network: a checked detour is allowed, while an inaccessible entrance stays blocked without an invisible rail crossing.

**238 core tests and seven focused Chrome journeys pass**, including construction in both directions and exact path reconstruction after save/reload. [Navigation contract and crossing policy](docs/world/SETTLEMENT_NAVIGATION_CHECKPOINT.md). This prepares the routes for future residents; moving people and managed level crossings are still forthcoming. The graphics below remain current.

## September 22 — regional station architecture and period surfaces

Stations now have pitched roofs, detailed windows and doors, canopies and textured timber, brick or plaster facades. New buildings reflect their construction period and region; older stations keep their original architecture. Cobbled streets, dusty paths and later asphalt are distinct. Platforms gain gravel, timber or paving, textured stone edges, benches and lamps instead of a single grey slab.

![Norway in 1900: timber station, gravel platform and cobbled streets](docs/screenshots/station-era-norway-1900.png)

![Arizona art fixture in 1900: brick depot and timber platform](docs/screenshots/station-era-arizona-1900.png)

**234 core tests and six focused Chrome journeys pass**, including actual year transitions, later station purchases and save/reload. [Period comparisons, references, generation instructions and test scope](docs/world/REGIONAL_STATION_ART.md). Arizona remains a scenery study; its picture uses an explicitly enabled art-test construction fixture. Test servers and browsers are stopped afterwards.

## September 22 — see the station entrance before buying

Station placement now previews the building, public entrance, paved forecourt and a checked footpath to the town. A visible status above **Build station** explains whether access is connected, missing or unsuitable. Turning or moving the station recalculates the preview in the background; cancelled or outdated results cannot enable the purchase.

![German station planner showing the public entrance, proposed path and access status before purchase](docs/screenshots/station-access-preview.png)

![The built station entrance and supported paved forecourt beside the town path](docs/screenshots/station-forecourt-close.png)

**230 core tests and 15 distinct Chrome journeys verified**, including preview/build agreement, saving and reloading, rapid rotation, cancellation, failed-worker recovery, and 150% interfaces. [Exact validation history and limits](docs/world/SETTLEMENT_PATHS_CHECKPOINT.md). The forecourt adds supported visual paving; station costs and passenger catchment rules remain unchanged. Navigable crossings and moving residents are the next settlement work. Local test servers and browsers are stopped afterwards.

## September 22 — connected streets and visible station access

Village paths now reach the actual authored house doors and connect to a shared local street network. They check terrain, water, buildings and railway tracks instead of hiding overlapping pieces. Stations have a visible public-side entrance, a connecting path where feasible, and a German/English access status. Farm lanes and doorstep paths stay unpaved; town streets retain their era-based surfaces.

![Sundvik houses linked by lanes and door paths, with a connection to the rotated station](docs/screenshots/connected-town-paths.png)

![Arizona residential and commercial entrances connected to local streets](docs/screenshots/arizona-connected-paths.png)

**227 core checks passed; eight distinct browser journeys verified**, including station construction, exact path reconstruction after saving, German/English inspection and Arizona access. [Scope, validation history and all four settlement views](docs/world/SETTLEMENT_PATHS_CHECKPOINT.md). Passenger demand still uses catchment rules. The later LIV-01b checkpoint above adds preview-time review and supported forecourts. Explicit crossings, separately priced grading and moving residents remain planned. Test servers are stopped after verification.

## September 22 — broader playtesting and safer recovery

Eighteen review roles covered novice/experienced play, large interfaces, four construction lessons, passenger/freight services, deliberate input mistakes and critical UX review. Eleven agent workers ran the roles; seven roles reused workers with fresh browsers after a tool limit. These are simulated perspectives, not tests with actual age groups.

Thirteen issue groups were corrected. Saved companies now survive switching into construction practice; larger controls retain usable space; available cash remains visible during purchases; existing services can be managed; disconnected-route errors appear at the attempted action; freight trains and stalled industries explain their actual state.

![Large German station controls with usable orientation tools, cash and build action](docs/qa/swarm-2026-09-22/evidence/station-controls-after.png)

**224 core tests and 49 distinct browser cases passed.** The broad run passed 48/49; correcting one test locator made the remaining case pass, without changing the application. [Full findings, evidence, limitations and exact validation accounting](docs/qa/swarm-2026-09-22/RESULTS.md). All test browsers and local development/test servers were stopped afterwards.

[Multiple platforms, turnouts, parking sidings, freight areas and train reformation are now planned](docs/construction/STATION_EXPANSION_AND_YARDS.md). They are not yet implemented. Until real expansion exists, new stations cannot acquire a longer platform through a catalogue-only upgrade; the interface explains this before purchase.

## September 22 — continuous rails beside the station platform

Station ballast and sleepers no longer disappear into grass. The prepared ground now stays below the rails, and the platform follows the entire saved station length with a clear boarding edge. The building stays its original size and has a grounded foundation.

![A connected track continues alongside the complete Sundvik platform and waiting train](docs/screenshots/station-connected-train.png)

Existing saves migrate automatically without moving track, changing trains or charging construction costs again. Verified with **219 core tests and seven browser journeys**, including real construction, passenger/mail delivery and save/reload; two final focused cases also passed after the foundation detail. Reload the game and continue your saved company to see the correction.

## September 22 — orient your station and keep track of the year

Before building, use the **left/right 15° buttons** or **Align toward settlement** to turn the station preview. The latter points toward your selected town; terrain, curves and construction cost still need checking. Built stations keep their orientation. The current **day and year now remain beside the time controls**, including while planning track or managing trains.

![Station direction controls and the persistent calendar in German](docs/screenshots/station-direction-time.png)

Checked with **217 core tests and 17 distinct focused browser cases**, including DE/EN construction and orientation after save/reload. Exact run accounting is in [CURRENT_STATUS.md](CURRENT_STATUS.md).

Next: connected textured town paths and station entrances, followed by people, period traffic and animals visible at close zoom. These features are **planned**, not yet simulated. The [living-settlement plan](docs/world/LIVING_SETTLEMENTS.md) explains the sequence, historical references and performance checks. The calendar already unlocks vehicles by year; multi-century content and pacing still need work.

## September 22 — independent player and UX checks

Three first-play agents tested onboarding, track construction and train operations; two subsequent agents audited navigation, keyboard behavior and small/scaled layouts. The review resulted in fixes for misleading paused-service messages, loaded-service guidance, lost route comparisons, Space activating the wrong action, missing icon names and overlapping enlarged controls. Cargo totals and the reviewed German operational text are clearer, and reopening the office reveals the relevant next action.

![The loaded service offers an explicit resume action in German](docs/qa/evidence/resumed-office-after.png)

**215 core tests and 34 distinct browser cases verified**, including real passenger/mail and timber/lumber deliveries, persistence, DE/EN and 100–150% interface layouts. [Findings, before/after evidence and exact run results](docs/qa/PLAYER_REVIEW_2026-09-22.md). Agent testing supplements human playtesting; it does not establish Safari, screen-reader or touch-gameplay acceptance.

Run `npm run test:acceptance` for the isolated player-journey suite and its HTML/JUnit reports.

## September 22 — station approaches that fit

A normal valley route now finds certified departure curves even when both stations keep their default orientation. This works from Sundvik to Granli and in reverse, with the same construction rules and quoted-price checks.

![A buildable Granli–Sundvik route with unchanged station directions](docs/screenshots/station-approach.png)

214 core tests and six construction/browser journeys pass, including real construction and save/reload in both directions.

## September 22 — clearer construction targets

Reopening a built railway no longer labels every internal alignment point as a destination. Real station connections, open ends and junctions remain selectable; nearby names avoid overlapping and appear when their target is focused or hovered.

![Construction after building: one clear destination instead of stacked connection signs](docs/screenshots/construction-targets.png)

Validated with 211 core tests and eight drawing, connection-selection and keyboard browser journeys.

## September 22 — take your new railway into service

After building a practice route, continue in the same company: **assemble a train → choose its stops → assign the service → resume and follow**. The next action updates from the real game state and resumes correctly after saving and loading. Existing trains and routes are reused; opening the guide spends no money.

Remote mountain practice stops explain that they support test running and need town connections for passenger traffic. Moving to the next construction lesson remains optional and saves the current company first. New guidance is available in German and English, including a compact layout.

![A purchased train on the player's railway, with the next service action in German](docs/screenshots/practice-first-service.png)

Checked with **209 core tests and eight browser journeys**, including saving midway through service setup, real train movement and a 390 px viewport.

Try [the valley construction exercise](http://127.0.0.1:5173/?draw-practice=1&lang=de). After building, choose **Zug zusammenstellen**.

## September 22 — follow a real train, explore a fuller woodland

**Follow train** now appears only when a service has a valid route. Without a commissioned train, neither the button nor the F shortcut can send the camera into an unrelated mountain. Paused trains and trains boarding at a station remain followable; the camera stays with the chosen train.

The local Blender pipeline now gives the Norwegian trees irregular crowns and layered branches at both detail levels. Mixed stands, gaps, smaller trees higher up and a larger shrub/fern layer replace the sparse scatter. The look remains stylised. Conservative instance culling keeps the four checked views below the existing two-million-triangle budget; [recorded scene counts](docs/performance/woodland-runtime.json).

Held arrow keys now reshape a route as **one undoable edit**, with cost calculation on release. Freehand movement avoids repeated terrain picks and redundant panel updates. [Input measurements and limits](docs/performance/ROUTE_PLANNING.md#held-keys-and-long-strokes-september-22).

![Norwegian mixed woodland and low shrub groups, captured in the running game with German controls](docs/screenshots/norway-woodland.png)

**Validation:** 206 core tests, asset checks and 16 focused browser journeys, including the camera sweep and 100-train scale fixture.

Try [the German mountain exercise](http://127.0.0.1:5173/?draw-practice=1&lesson=highland&lang=de) with the local server running. Follow remains absent until a train service exists.

## September 21 — keep editing while prices are checked

The final cost check now gives the interface time to respond between route candidates. You can restart or edit the sketch while that check runs; superseded results cannot replace the new plan. Build unlocks only after the complete current proposal has passed live-terrain checks.

A small Chrome experiment with fourfold CPU throttling reduced the worst observed frame pause from **300 to 67 ms**. The complete alternatives took slightly longer, still below one second in these runs. [Method, tradeoffs and measurements](docs/performance/ROUTE_PLANNING.md). Checked with **203 core tests and eight browser journeys**.

## September 21 — better climbs and descents

The route search now looks ahead over the terrain and refines railway heights around promising routes. It can combine separate climbs, descents and cuts across successive hills, while retaining the exact station connections. Every offered option still passes the real grade, curve and price checks. These choices are labelled **Terrain variant / Geländevariante**.

Checked with **201 core tests and seven browser journeys**, including retained designs, local comparisons, undo/redo and real construction. The bounded search can still miss a solution; further drawing, performance and campaign work remains open.

Try [the mountain construction exercise in German](http://127.0.0.1:5173/?draw-practice=1&lesson=highland&lang=de) with the local server running. Compare the complete prices before building.

## September 21 — compare the actual trade-off

Bridge, tunnel and land-route alternatives now show their **full price and the saving or extra cost against a fixed reference**. Local comparisons say whether they change an obstacle and its approaches or the whole route. **Show compared section** frames that area; unchanged outside curves are muted only after their geometry is verified.

The selected option remains named above **Build**, including while scrolling through alternatives. Selection previews the route without spending money; Undo/Redo still restores the exact chosen design. Checked with 197 core tests, TypeScript/build and nine focused browser journeys.

![Local engineering comparison with the selected route, price difference and complete purchase price](docs/screenshots/route-comparison.png)

## September 21 — help where the sketch needs work

Self-crossings, overlapping sections and points outside the map now receive a **labelled map marker and a concrete correction** in German or English. **Edit marked point** takes you to the relevant handle: drag it, use arrow keys, or press Delete. Undo/Redo keeps working. If a route search fails, the game can suggest a tight bend to widen; an advisory hint never overrides the actual engineering checks.

The repair action stays visible at 1280×720. No money is spent while correcting your sketch. Checked with 194 core tests, TypeScript/build and six focused browser journeys, including language switching and correction through the real controls.

![German correction guidance for a self-crossing sketch, with a map marker and directly accessible edit action](docs/screenshots/route-sketch-help.png)

## September 21 — smarter drawn routes

Route proposals now check the **order of your drawing**, so a nearby return leg cannot silently replace a deliberate loop. A bounded search can switch sides at successive obstacles and choose railway heights independently of the terrain under your cursor. Finished curves still require the normal radius, grade, terrain and cost checks before purchase. Very tight bends may need reshaping or **Wider detours**; the search does not guarantee a solution.

**Checked:** 189 core tests, TypeScript/production build and six focused browser journeys for drawing, retained designs and the construction exercises.

Try [the inlet exercise in German](http://127.0.0.1:5173/?draw-practice=1&lesson=inlet&lang=de) with the local server running. Draw your route, finish on the destination and compare the priced alternatives.

## September 21 follow-up — keep your plans; clearer streets

Selected railway designs now survive switching tools and save/reload. **Undo/Redo** includes route alternatives and track-standard changes as well as drawing edits. Manual saves, autosaves and portable exports retain up to 30 history steps. The game rechecks and reprices the exact retained curves before purchase; planning alone never spends company cash. Old saves migrate with no active draft.

Village streets now curve along houses and farm courts and follow the ground. Norwegian town streets use procedural cobbles, side lanes and Arizona use earth/gravel, and later town roads switch to asphalt. The gold **station preview** now shows two rails, sleepers, a platform and a shelter outline, distinct from the road surface. These are visual scenery improvements; road traffic and managed railway crossings remain future work.

**Checked:** 183 core tests, TypeScript/build and nine focused browser journeys, including saved route choices and the complete first-revenue loop.

| Village lanes beside the houses | Station preview with actual railway shapes |
| --- | --- |
| ![Curved village roads with paving and dirt surfaces beside Norwegian houses](docs/screenshots/village-roads.png) | ![Unbuilt station preview showing rails, sleepers and platform](docs/screenshots/station-interface-de.png) |

## September 21 update — languages, menus and mountain construction

The interface now supports **Deutsch and English**, including live language switching in Settings, the introduction, construction tools and the save/exit flow. Numbers, prices and dates follow the selected locale. Additional languages use JSON translation packs and one registry entry; see the [translation guide](docs/LOCALIZATION.md). Technical diagnostics and uncatalogued low-level errors may still fall back to English.

The main menu opens over the actual landscape. Choose **New game → Introduction** for a guided first company, **Free play**, or **Construction school** for four prepared railway challenges. A visible **Game menu** button offers settings and return to the main menu, with **Save & leave / Leave without saving / Keep playing**. Failed saves keep the company open. Stations, tracks, trains/lines and operations have separate bottom actions; camera and time controls sit separately. The station panel keeps its construction price and build button visible.

New tunnels need nine metres of cover; shallower sections become open cuts. Portals face outward and have an actual terrain opening, while retaining walls taper to local shoulder heights. Existing saved tunnel classifications remain intact. The fourth **highland** exercise introduces more pronounced relief and real bridge/tunnel choices; a connected campaign with staged unlocks remains planned.

For a running local server: [play in German](http://127.0.0.1:5173/?lang=de), [play in English](http://127.0.0.1:5173/?lang=en), [highland construction](http://127.0.0.1:5173/?draw-practice=1&lesson=highland&lang=de).

| Main menu over the Norwegian landscape | Safe return to the main menu |
| --- | --- |
| ![German main menu with new game and construction school](docs/screenshots/main-menu-de.png) | ![Save, discard current changes or continue playing](docs/screenshots/game-exit-de.png) |
| Station placement and the guided introduction | Highland route planning |
| ![German station planner with visible construction price and build action](docs/screenshots/station-interface-de.png) | ![Mountain railway alternatives with real bridge and tunnel lengths and costs](docs/screenshots/highland-planning-de.png) |

![Tunnel mouth connected to the terrain with a visible entrance and tapered approach walls](docs/screenshots/tunnel-entrance.png)

The new images come from the running game. Recreate them with `npx tsx tools/capture-ux-update.ts` while the development server is running.

## Try the new track drawing

**2026-09-21 playtest:** choose **Construction school / Bauschule → 1 · Along the valley** in the main menu. A separate practice company starts with two real stations in Norway; an active company is archived first. Click a named **Start here** station sign. Click or drag through the landscape to sketch your path; release anywhere and continue elsewhere. A live cursor line previews the next segment. Finish on the **Finish here** destination sign. Grab anywhere on the dashed sketch to reshape it, or use Undo/Redo. Right-drag pans the camera. No drawing-mode switch is needed.

The panel follows **Start → Draw path → Build**. Track standards sit under settings, and the purchase summary appears after choosing a destination. Named endpoints remain on the map; station selection keeps the camera in place. The first proposal and build button remain visible at 1280×720.

New normal companies start with **NOK 5 million** in Norway, 20 million Mark on the Middle Rhine and GBP 10 million on Tyne & Wear. Drawing practices start with **NOK 10 million before buying the two prepared stations**. Existing companies keep their current cash.

Try four construction exercises in order: **valley → inlet → mountain ridge → highlands**. After connecting the stations, continue to the next exercise in a new company; your current railway is saved first. Other exercises are also available under **Construction school / Bauschule** in the main menu. These are construction exercises on the real map, not completed campaign progression.

The game offers your drawn course first, then distinct alternatives with actual costs, gradients and structure lengths. Click a **bridge or tunnel marker** to compare solutions for that obstacle and its approaches. Other route sections remain unchanged. If the comparison spans the whole route, the panel says so. A mountain detour may shorten a tunnel without removing it entirely. Confirm the price to buy the exact reviewed geometry. Redrawing or starting a global wider search replaces the comparison list; Undo restores the previous design. The chosen design and draft history are included in company saves.

With the development server running: [valley drawing practice](http://127.0.0.1:5173/?draw-practice=1&lang=de), [inlet: bridge or land route](http://127.0.0.1:5173/?draw-practice=1&lesson=inlet&lang=de), [ridge: compare tunnels and detours](http://127.0.0.1:5173/?draw-practice=1&lesson=ridge&lang=de). The older illustrated prototype is not the game.

| Inlet crossing following the sketch | Ground route around the inlet |
| --- | --- |
| ![Actual bridge proposal, price and clickable engineering marker](docs/screenshots/construction-inlet-bridge.png) | ![A certified land alternative with its real construction cost](docs/screenshots/construction-inlet-land.png) |

![Ridge comparison with the current design retained as an option](docs/screenshots/construction-ridge-options.png)

**Validation:** 178 core tests, TypeScript and production build; 14 distinct focused Chrome scenarios cover drawing/editing/keyboard/compact layouts, practice progression and archive, bridge/tunnel persistence, menu and language switching, tutorial flows, save/exit recovery and the full passenger/mail-revenue/save loop. Human playability acceptance and broader performance/accessibility work remain. The Norway V3 seabed bug is also fixed: water crossings now use genuinely submerged terrain.

## Current build

The Norway vertical slice is playable now. It has the complete build → station → consist → route → delivery → revenue loop, passenger, mail and timber traffic, town growth, objectives, save archives and safe single-track dispatch. Corrected roofs, settlement-scale opening cameras, natural terrain materials, camera-aware vegetation and Norway V3 landmark cliffs/waterfall have landed. The Middle Rhine and Tyne/Wear are selectable playable free-company foundations with regional terrain, settlements, industries and rolling stock; they currently reuse the shared opening objectives and economic balance. Arizona V2 geology, circa-1900 architecture, ranch windpump and expanded desert vegetation are complete as a scenery study. Semantic construction terrain, retaining walls, exact bridge/tunnel transitions, the engineering profile and worker-based route alternatives are implemented. The guided first-service builder and optional seven-step hands-on introduction run through the real construction and operating commands. Active-step resume, archive import and storage-failure preservation are covered. Automated integrated acceptance is complete; unassisted human playtests, authored objectives for the two new regions, deployment and supported browser/device checks follow.

An isolated Arizona terrain and scenery study is also available at `http://127.0.0.1:5173/?skip-menu=1&world=arizona`. Its current heightfield previews a 24 km basin with irregular stepped mesas, broken escarpments, talus and connected meandering canyon branches, plus desert materials and habitat-based procedural vegetation, without the company HUD. Ten original Blender building types replace the former boxes across three composed settlements, with gabled, hipped, adobe, false-front and railway/industrial forms. The ranch view adds its working-landscape silhouette and expanded plant catalogue. Arizona gameplay and US rolling stock remain later EXP-004/005 work.

**2026-09-20 implementation update:** CON-01–06 deliver station-first placement, continuous horizontal/vertical alignment planning, deterministic terrain earthworks, quoted station pads, engineering review and terrain-aware corridor alternatives. The original corridor foundation includes a capped coarse-to-fine heading/elevation lattice. The new drawn-route slice currently uses bounded wish-path fits through the same cancellable worker and live-terrain certification boundary; full ordered-corridor search remains planned. UX-003 adds the guided first-service builder and honest pre-purchase checks for budget, connection, platform length and electric power. The first CON-07 slice adds a persisted seven-step introduction, real-action evidence, guided/free-play starts and lossless dismissal. GFX-R03–07 provide natural terrain materials, camera-aware vegetation, Norway V3 cliffs/waterfall, Arizona V2 geology and 20 original Arizona architecture GLBs across 180 deterministic building plots.

Historical validation around runtime checkpoint `e70bddd` recorded 164 active Node tests and coverage of 26 browser scenarios: guided/free-play/dismiss/active-step-resume/practice-company flows, the service-builder journey, Norway and Arizona landform/material/architecture checks, semantic construction, repeated current-scene replacement and full passenger/mail/freight/save journeys. TypeScript, asset validation and the production build also pass. Schema 9 persists the optional learning state and migrates all schema-8 companies to no active tutorial. Tutorial archives preserve active evidence, failed storage writes leave it untouched, and loading reconciles it against real entities before display. Schema 8 terrain data still rebuilds station pads and alignment earthworks deterministically over the immutable base terrain.

| Norwegian fjord landscape and live HUD | Steam passenger service |
| --- | --- |
| ![A regional view over the Norwegian fjord landscape with the game HUD](docs/screenshots/norway-landscape-hud.png) | ![A steam locomotive and passenger coaches on the Northern Line](docs/screenshots/train-service.png) |
| Sundvik station and timber village | Landscape and motion settings |
| ![Sundvik station, train and Norwegian timber houses](docs/screenshots/sundvik-station.png) | ![Rail Frontier landscape and motion settings menu](docs/screenshots/settings-menu.png) |
| Engineering review and build quote | Arizona V2 settlement street |
| ![Rail Frontier alignment planner with engineering profile, construction types and quote](docs/screenshots/alignment-engineering.png) | ![Arizona V2 period settlement with varied railway, timber, brick and adobe buildings](docs/screenshots/arizona-street.png) |
| Arizona V2 canyon landscape | |
| ![Arizona V2 canyon, sandstone terrain and desert vegetation](docs/screenshots/arizona-canyon.png) | |

| Guided first-service builder |
| --- |
| ![Railway Office showing the three-step first-service flow and live consist preview](docs/screenshots/first-service-builder.png) |

| Optional hands-on introduction |
| --- |
| ![Rail Frontier showing step one of the persistent first-railway introduction](docs/screenshots/guided-introduction.png) |

| First revenue and the next railway tools |
| --- |
| ![Railway Office after the first passenger delivery, offering upgrades, freight and the company report](docs/screenshots/first-revenue-next-tools.png) |

## Run

Node ≥22.12 and npm required. Tested on Apple M2 Pro with Node 25.8.0, npm 11.11.0 and Chrome 153.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173. Drag to orbit, right-drag to pan, scroll to zoom; WASD pans. F follows the train, R restores the regional camera, Space pauses/resumes, and Escape closes the active panel. Map labels and rendered trains/stations open live detail cards. The Operations panel reports cash, monthly results, infrastructure and owned-asset value, plus train and route profitability. The Overlays panel shows station catchments, industry sites and current track reservations. Background tabs pause explicitly. Save/load persists the company to IndexedDB; the company archive can export and import portable `.railfrontier.json` backups.

### First company

1. Choose **Build station**. Click suitable ground near Sundvik, rotate the platform toward Granli and build. The preview shows the platform footprint, internal track and both connection rings.
2. Build a second station near Granli and point it along the same corridor.
3. Choose **Build tracks**, click the named starting station and sketch by clicking or dragging through the landscape. Finish on the destination station sign. Drag the dashed line to reshape it, compare bridge/tunnel solutions and confirm the construction price. **Undo/Redo** revises the sketch; right-drag pans the camera. Track standards are under the optional settings disclosure.
4. Open **Trains & lines**, buy a locomotive with one or more cars, add both stations as ordered stops, create the route and assign the train.
5. Choose **Resume and follow train** to start the assigned service, then optionally switch to 4× or 8× and watch passengers, mail, freight and company results. Save from the header or create a named archive slot in the main menu.

The commissioned preview already contains a legacy three-station railway and a passenger train. **Start new company** opens the new station-first construction flow.

The diagnostics button exposes tree visibility and a clearly identified rendering stress scene. Debug programmatic inspection is available only in development builds. The visible shell is an early playable interface and remains subject to release polish.

## Validate and build

```sh
npm run check
npm test
npm run validate:assets
npm run test:acceptance
npm run test:browser
npm run spike
npm run spike:network
npm run build
npm run preview
```

Browser tests require installed Google Chrome (Playwright channel chrome). **`test:acceptance` is the recommended player-journey gate:** it builds a separate site, uses port 5180, runs fresh contexts without automatic retries, and writes HTML/JUnit reports plus failure traces. [Coverage and instructions](docs/qa/ACCEPTANCE_TESTS.md). The older `test:browser` command uses port 5173 and may reuse an existing server; the normal preview serves on port 4173. No deployment configured or performed. Font assets are bundled locally. The Three.js chunk produces Vite's normal size advisory and remains within the current compressed download budget.

General README screenshots are captured from the running application with `npm run screenshots:readme`; the new terrain-choice images use `npx tsx tools/capture-construction-lessons.ts`. Set `RAIL_FRONTIER_URL` to capture a server other than `http://127.0.0.1:5173`.

## Reproduce Blender assets

Blender is optional to run tests because the small runtime GLBs are tracked. Tested generator: Blender 4.0.2 / Python 3.10.13.

```sh
"/Applications/Blender.app/Contents/MacOS/Blender" --background --factory-startup --python tools/blender/generate_norway_pack.py
npm run validate:assets
```

Use the matching local Blender executable on other platforms. [ASSET_PIPELINE.md](ASSET_PIPELINE.md) defines units, axes, materials, naming, LOD and validation.

## Continue in Sol

Read [CURRENT_STATUS.md](CURRENT_STATUS.md), [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DATA_MODEL.md](DATA_MODEL.md), [ECONOMIC_CONTRACT.md](ECONOMIC_CONTRACT.md), [SAVEGAME_FORMAT.md](SAVEGAME_FORMAT.md), [DECISIONS.md](DECISIONS.md) and [ASSET_PIPELINE.md](ASSET_PIPELINE.md). The active renderer is `src/rendering/fjord-renderer.ts`; the small study fixtures remain isolated under `spikes/`.

Tests: [TESTING.md](TESTING.md). Measured limits: [PERFORMANCE.md](PERFORMANCE.md). Engine evidence: [RENDERING_CAPABILITIES.md](RENDERING_CAPABILITIES.md). Dependency/art attribution: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
