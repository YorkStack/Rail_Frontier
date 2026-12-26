# Town growth, construction and changing eras

Design for review, based on `7f71bf9`. Nothing here is built yet. Amounts are whole NOK. A day is 60 s at 1x, a month 30 days, a year 360 days.

The numbers marked "prototype" come from a throwaway script that ran the real trains, tariffs, demand and industry code with the town rules below on the Sundvik to Granli line. They are not results of finished code.

## Summary

- Good railway service gives a town growth points. Every 600 points start one construction site.
- A site needs 40 units of building material and 18 days. Without rail deliveries it still finishes, at a quarter of the speed.
- A finished building adds 20 residents. More residents mean more passengers and mail.
- Material pays the normal freight fare plus 20 per unit.
- When a town has no free plots left, it replaces its oldest buildings with houses of the current era.

One decision is needed from the owner: how fast years should pass (section 3.7). At today's calendar, the first new building era (1920) starts after 15 hours at 8x.

## 1. What exists today

### Simulation state (saved)

| Data | Where | Behaviour |
|---|---|---|
| `town.population` | `domain/model.ts` | Grows once a day by `population * max(0, activity - 45) / 100,000`, with a saved fraction |
| `economicActivity` | `simulation/city.ts` | 35, plus 25 if a train serves the town, plus up to 30 for lumber received that day |
| `lumberDemand` | same | Adds `population / 400` a day, capped at 30 days |
| `mailWaiting` | same | Adds 1% of the population a day, capped at 7 days |
| Passenger queues | `simulation/demand.ts` | 2.5% of the population a day, split over all other towns, capped at 7 days |
| Industries | `simulation/industry.ts` | Norway: forest (20 timber a day) and sawmill (10 timber to 7 lumber, twice a day). Rhine and Tyne: coal, ore, steel and oil, with no use for lumber |

A connected town grows about 5.5% a year today, or 17.6% with full lumber supply. None of it is visible.

### Presentation (derived, never saved)

- `settlement-placement.ts` places 15 houses per Norwegian town, `regional-placement.ts` up to 54 per Rhine or Tyne town, and `arizona-settlement-placement.ts` 60 per Arizona town.
- `village-road-seeds.ts`, `settlement-paths.ts` and `settlement-access.ts` derive roads, a path to each door and the walking graph.
- `settlement-era.ts` derives street surfaces from the current year.

The four street eras begin in 1900, 1920, 1960 and 1980. Stations have three families (before 1920, 1920 to 1959, from 1960) and keep the look of their building year. Houses have no era at all.

### Three constraints that shape the design

1. **Building IDs are not stable.** An ID counts accepted plots, so a new track that blocks one plot shifts every later ID. Growth needs stable plots first (section 3.6).
2. **The sawmill is in Sundvik's own catchment.** Freight never loads for the station it stands at, so Sundvik can never receive lumber by rail. Without a local rule, the first town of the game could not be supplied (section 3.4).
3. **All houses are drawn at full detail.** `authoredSettlements` always uses LOD 0. A town of 60 houses would cost about 192,000 triangles instead of 48,000.

## 2. Research

| Source | What we take from it |
|---|---|
| [Railways and growth in Württemberg, MPRA 93644](https://mpra.ub.uni-muenchen.de/93644/1/MPRA_paper_93644.pdf) | Rail access added about 0.3 to 0.4 percentage points of population growth a year, with much more in towns that already had a factory |
| [Bogart and others, railways and population in England and Wales](https://sites.socsci.uci.edu/~dbogart/railwayspopulation_aug102021.pdf) | Stations mostly helped places that were already dense; the smallest gained almost nothing |
| [Görges and others, Tracks to Modernity (Denmark)](https://arxiv.org/abs/2502.21141v1) | Rail access raised population growth and sped up the change of occupations |
| [Lokalhistoriewiki, Stasjonsby](https://lokalhistoriewiki.no/wiki/Stasjonsby) | Norwegian station towns: traders and craftsmen settled at the station first, and small industry followed because sidings were easy to build |
| [London Brick Company](https://en.wikipedia.org/wiki/London_Brick_Company) | Bricks from Peterborough went to the London market by rail. By 1931 the company made a billion bricks a year |
| [Energies 2022, material intensity of buildings](https://mdpi.com/1996-1073/15/16/5825) | Single-family houses weigh 0.61 to 1.95 t per m² of floor. Mineral buildings average twice the weight of wooden ones |
| [Mineral Products Association](https://mineralproducts.org/About-the-Industry/Industry-Overview/Vital-for-Living.aspx) | A modern British house uses about 200 t of mineral products |
| [Railroad town shapes, University of Groningen](https://www.let.rug.nl/usa/essays/1801-1900/the-iron-horse/towns-shapes.php) | Western railroad towns were surveyed as grids; the common form was a T, with the main street at right angles to the track |

I read the search summaries and abstracts of the academic papers, not the full texts.

**Tonnage.** For a 100 m² house, the published range gives roughly 60 t for light wooden construction and up to 195 t for heavy mineral construction. I found no reliable figure for houses of 1900 specifically. The game uses 40 units per building. This is a balance value, not a historical one.

**How transport games keep growth readable.** Common patterns are a rating for the service, a short list of goods a town wants, growth in visible steps, and slower growth instead of punishment when goods are missing. This design uses all four.

**Where we exaggerate.** Real railways added fractions of a percent a year. We use 10 to 25%, because a player must see the result within an hour.

## 3. Game logic

### 3.1 The loop

Service gives growth points. Points start a site. Material finishes the site faster. The building brings residents, and residents bring fares.

### 3.2 Activity (0 to 100)

Calculated once a day per town. It replaces the current formula.

| Part | Points | Rule |
|---|---|---|
| Base | 35 | Always |
| Served | 25 | A train with a route stops at the town's station (today's rule) |
| Passengers | 0 to 15 | `round(15 * satisfaction / 1000)` |
| Mail | 5 | No more than 3 days of mail waiting |
| Material | 20 | No site is waiting for material, and the town has received material at least once |

An unserved town stays at 35 and does not grow, as today.

`satisfaction` is a slow average of the share of passengers who boarded: `satisfaction += trunc((min(1000, 1000 * boardedToday / generatedToday) - satisfaction) / 14)`. All values are integers. On a day without new passengers the value stays the same. The share counts passengers for every town, including towns the player has not connected yet, so a larger network raises it.

Trains per day are not a separate factor. Frequency already shows up in the boarded share.

### 3.3 Growth points and sites

- `growthPoints += max(0, activity - 45)` each day, up to 600.
- At 600 points a new site opens if fewer than 4 are active and a plot is free. The 600 points are then used up.
- When a town is served for the first time, it starts with 500 points. The first site appears about three to six days later. This is a reward the beginner can see.

| Situation | Activity | New site every |
|---|---|---|
| Served, poor passenger share, no material | 62 | 35 days |
| Served and supplied | 82 | 16 days |
| Everything right | 100 | 11 days |

Residents also grow without construction by `population * 15 / 100,000` a day while the town is served. This is today's unsupplied rate, so no existing company grows more slowly than before.

### 3.4 Construction stages and material

| Stage | Material taken at the start | What the player sees |
|---|---|---|
| Staked plot | 0 | Pegs and string, until the first material arrives |
| Foundation | 10 | Trench and foundation walls |
| Shell | 20 | Walls with scaffold and hoist |
| Roof | 10 | Rafters, partly covered |
| Finished | | The building; +20 residents |

- The staked plot is the foundation stage while it waits. Only three stages take time.
- Progress counts in quarter-days. A supplied stage gains 4 a day and needs 24, so it takes 6 days. A stage without material gains 1 a day and takes 24 days, supplied by local carts.
- A supplied building takes 18 days, an unsupplied one 72 days. When material arrives during a stage, the rest runs at full speed.

**Town store.** A station's town accepts building material until it holds 120 units, enough for three buildings. This replaces `lumberDemand`. The town never buys more than it can use, so deliveries cannot become an endless source of money.

**Local supply.** If a town's station also covers a factory that makes its building material, carts bring up to 4 units a day from the factory's store. The carts always leave 14 units, so a train is served first. The railway earns nothing for this. In Norway it supplies Sundvik from the sawmill.

### 3.5 Which cargo

| Region | Building material | Source |
|---|---|---|
| Norway | Lumber (existing) | Forest and sawmill (existing) |
| Rhine, Tyne | New cargo `materials`, "Baustoffe" | New brickworks: 20 units a day, no input |

I recommend one new cargo and no more. Separate bricks, cement and steel would triple the wagons, warnings and explanations without adding a new decision. The era still changes what the player sees: brick piles in 1900, concrete in 1960. As a later extra, towns could accept steel from 1960, which would give the Rhine and Tyne steelworks a local customer.

`materials` fits the existing covered goods van (28) and open mineral wagon (25), so no new vehicle model is needed.

### 3.6 Plots and buildings

**Simulation side.** A town has a number of buildings and a cap. Each building has an ordinal: 0, 1, 2 and so on. The simulation never knows coordinates.

| | Norway | Rhine, Tyne |
|---|---|---|
| Buildings at the start | 15 | 54 |
| Cap | 60 | 90 |

**Presentation side.** The town planner turns ordinals into places:

1. Generate 1.6 times the cap as candidate slots from world seed, town ID and slot number. Railways must not influence this step.
2. Rank the slots once by distance to the town centre and road.
3. Building *n* takes slot *n*. If track, station or water blocks it, only that building moves to the next free spare slot. All others stay.

New buildings after the first connection take free slots nearest the station first, up to half of the new buildings. This forms the station district. The preference needs the station position, so it applies to the choice of a free slot at the moment a site opens. The chosen slot must therefore be saved per new building (`slot` in section 3.9). If a later track blocks it, rule 3 applies.

**As built:** the simulation knows no positions, so `slot` always equals `ordinal`: a new building takes the lowest free number, and a replacement keeps its slot. The station preference is therefore the presentation's job. It orders the slots from `startingBuildings` upward by distance to the first station that serves the town. That station never moves, so the order is stable.

### 3.7 Eras

Buildings use the existing boundaries from `settlementEra`.

| Building era | Built from | Art name |
|---|---|---|
| steam | 1900 | 1900 |
| transition | 1920 | 1930 |
| motor | 1960 | 1960 |
| modern | 1980 | 1990 |

**Replacement rules**

- A site replaces an old building when the town is at its cap. Below the cap, every third site is a replacement if a suitable building exists.
- Suitable means at least 40 years old and from an earlier era. Buildings that exist at the start get a fixed age between 10 and 60 years from the seed.
- Order: oldest first, then lowest ordinal. The simulation knows no distances.
- One building in five is protected forever, chosen by hash of ordinal and generation, so every era leaves some houses. Old towns keep a visible past.
- A replacement skips the staked stage and shows 3 days of demolition first: `replaces && stage === 0 && quarterDays < 12`. Its foundation then runs from 12 to 36 quarter-days. `siteProgress(site)` in `simulation/town-development.ts` returns the step, the progress from 0 to 1 and whether the site waits. The old residents stay counted. The new building adds 10 residents.
- At most 5% of a town's buildings are replaced per calendar year.

**Shops.** Every sixth building is a shop, fixed by ordinal. Its trade follows the era: general store, smith or baker in 1900; grocer or bicycle shop in 1930; self-service shop or petrol station in 1960; supermarket or café in 1990. The trade changes only the sign and window, not the rules.

**The calendar problem.** A year lasts 6 hours at 1x and 45 minutes at 8x.

| Year length | 1920 reached at 8x | 1960 reached at 8x |
|---|---|---|
| 360 days (today) | 15 h | 45 h |
| 120 days | 5 h | 15 h |
| 60 days | 2.5 h | 7.5 h |

Most players would never see an era change with today's calendar. **Decided:** the owner approved a 60-day year as an option; 360 days stays the default. The recommendation was an option for new companies, "Epochentempo: gemütlich / zügig", with 360 or 60 days a year. Only the year display, vehicle dates and eras would change. Days, trains, costs and growth stay the same. Limits "per year" in this document mean 360 days.

With 60-day years, buildings would reach 40 years in 2,400 days. Building age therefore uses calendar years, and the 5% limit uses days.

This option is needed for the owner's wish about changing towns, but not for P1.

### 3.8 Town phases

| Phase | Residents | DE / EN | Visible effect |
|---|---|---|---|
| 1 | below 1,500 | Weiler / Hamlet | Dirt lanes, no square |
| 2 | 1,500 | Dorf / Village | Paved main street, first shop |
| 3 | 3,000 | Kleinstadt / Small town | Square, street lamps, station street |
| 4 | 6,000 | Stadt / Town | Larger buildings near the station, second square |

Granli starts as a hamlet, Sundvik as a village, Fjellhavn as a small town. A phase never goes back. Reaching one shows a banner and counts for goals.

### 3.9 Money

- Material pays the existing freight fare, `30 + 4 per km`, plus a building bonus of 20 per unit. Over 2.9 km that is about 62 per unit, or 2,480 per building.
- Material moved by local carts pays nothing.
- Timber to the sawmill keeps the normal fare.
- The bonus is part of the `freight` income of the same delivery, so the ledger needs no new category.

**Prototype results, Sundvik to Granli, one train**

| Train | Growth rules | Profit after 1 year | Profit after 2 years | Buildings after 2 years (from 15 each) |
|---|---|---|---|---|
| 2 coaches | On, no material | 481,576 | 993,408 | 33 and 33 |
| 3 coaches | Off (today) | 586,374 | not run | not visible |
| 3 coaches | On, no material | 614,700 | 1,340,261 | 33 and 35 |
| 3 coaches, 1 freight wagon | On, with material | 708,025 | 1,504,194 | 54 and 46 |

- One freight wagon costs 24,000 and brought 93,000 more in the first year. That is clearly worth it.
- The building bonus was 25,140 of 1.85 million revenue over two years. It is a signal, not a money printer.
- With material, Sundvik grew from 1,800 to 2,826 and Granli from 1,250 to 2,044.
- The prototype did not include the 500 starting points, the station preference or replacements.

**A limit the owner should know.** Growth only pays if the train has room. With 2 coaches the train was almost full, and two years of growth changed little. Today the player cannot add a coach to an existing train, and a second train on the same single line lowers the profit. "Add a coach" is therefore part of P1. Passing loops are the next real step, but they are a separate project.

### 3.10 What the player sees over time

| | One hour at 1x (60 days) | One hour at 8x (480 days) |
|---|---|---|
| Supplied town | About 2 finished buildings, 1 or 2 sites | About 25 finished buildings |
| Unsupplied town | 1 site | About 12 finished buildings |

### 3.11 State, saves and determinism

New saved record per town, in `operations.townDevelopment[townId]`:

```ts
interface TownDevelopment {
  growthPoints:number;        // 0..600
  materialStock:number;       // 0..120
  materialReceived:number;    // lifetime total
  satisfaction:number;        // 0..1000
  boardedToday:number;
  phase:1|2|3|4;
  sites:{ordinal:number;slot:number;stage:0|1|2;quarterDays:number;supplied:boolean;year:number;replaces:boolean}[]; // max 4
  buildings:{ordinal:number;slot:number;year:number;generation:number}[]; // only new or replaced ones
}
```

- `townEconomy` keeps its field names, because the interface reads them. `lumberDemand` now means the free space in the store; `lumberReceivedToday` and `lumberDelivered` count the region's building material.
- `daysPerYear` (360 or 60) is part of the same schema.
- `CargoKind` gains `materials`. `delivered.materials` is optional.
- Saves go from schema 12 to 13 with one migration. It sets points, stock and satisfaction to 0, keeps population, sets the phase from population and starts without sites. Served towns receive the 500 starting points.
- Existing Rhine and Tyne saves have no brickworks. Their towns grow at cart speed. Adding a factory to a running world could collide with the player's tracks, so I advise against it.
- Size: at most 90 buildings of about 60 bytes per town, below 20 KB for three towns.
- No player command is needed. Growth is passive. "Add a coach" needs its own command, `extendTrain`.
- No random numbers. Choices come from a hash of world seed, town ID, ordinal and generation. The simulation RNG is not touched.
- Order at the day boundary: local supply, sites, activity, points, new sites, residents, mail, then the existing passenger demand.
- `servicePassengers` adds boarded passengers to `boardedToday`. This is the only change per stop.
- Budget: below 0.1 ms per day for three towns and nothing on other ticks. The 720-day test in `ledger-growth.test.ts` must stay below 2 ms per tick.

### 3.12 Interface

**Town card**

- Phase, residents and a trend: "Dorf · 1.904 Einwohner · wächst" / "Village · 1,904 residents · growing".
- One line about sites. "2 Baustellen, alle versorgt" / "2 sites, all supplied", or "3 Baustellen warten auf Baustoffe" / "3 sites are waiting for building material".
- A bar "Baustofflager 45 / 120" / "Building material 45 / 120".
- "Was hilft?" / "What helps?" lists at most two missing things, for example "Mehr Fahrgäste mitnehmen" / "Carry more passengers".

**Map overlay "Wachstum" / "Growth"**: towns coloured by trend, with a small crane icon and the number of waiting sites.

**First hint**, shown when the first site opens: "In Granli wird gebaut! Mit Brettern aus dem Sägewerk geht es viermal so schnell." / "Granli is building! Lumber from the sawmill makes it four times as fast."

**Goals**, in this order after the current ones: finish 5 buildings; deliver 100 units of building material; turn Granli into a village; turn a town into a small town. They need two new objective types, `completeBuildings` and `townPhase`.

## 4. Rules for the town planner (presentation)

### 4.1 Guarantees

1. Every house, shop and site has a walkable path to the town hub in the existing navigation graph. If a slot has no path, it is not used.
2. No building stands within 30 m of a track centre line (today's Norwegian value), and no road enters the rail clearance. Paths cross tracks only where a real crossing exists.
3. Roads stay on slopes and out of water, as `pathValidator` already requires.
4. The same save always produces the same town. Existing buildings do not move when a new one appears.
5. One new building changes only its own path. The town network is not recalculated.

### 4.2 Street network

- **Main street first.** It follows the valley, coast or railway as a curve through 5 to 9 control points and connects the town centre to the station forecourt.
- **Side lanes** leave it at 55 to 125°, not at exactly 90°, and follow the contours on slopes above 8%.
- **No straight piece longer than 60 m** in Norway, on the Rhine or in old parts of Tyne towns.
- **Plots** are 14 to 26 m wide. Houses face the road, turned by up to 8° and set back 2 to 7 m.
- **Squares** are irregular, with 4 to 6 corners, at the main junction.
- **Footpaths** connect rear doors and shortcuts. Small streams get a footbridge where the path planner finds a valid place; otherwise the path goes around.
- **Station district.** After connection, the station street gets shops first, then denser houses. Before 1920 the forecourt has a waiting cart, later a kiosk and parked cars.

| Region | Character |
|---|---|
| Norway | Houses along the shore or on terraces, gardens, wide gaps |
| Middle Rhine | Narrow town between river and slope, a main lane parallel to the river, dense half-timbered core |
| Tyne | Curved old core. New districts after connection are parallel terraces with back lanes. Straight terraces up to 90 m are correct here |
| Arizona | A surveyed grid along the railway with a wide main street. Straight lines and right angles are correct here. The edges become loose tracks |

### 4.3 Surfaces by era

| Era | Main street | Side lanes | Footpaths | Details |
|---|---|---|---|---|
| 1900 | Cobbles; packed earth in hamlets and Arizona | Earth with wheel ruts | Trodden earth | No kerbs, gas lamps from phase 3 |
| 1930 | Setts or tarred surface | Gravel | Gravel | First kerbs, electric lamps |
| 1960 | Asphalt with kerbs and pavements | Asphalt | Paving slabs | Parked cars |
| 1990 | Asphalt with markings | Asphalt | Paving, separate foot and cycle path | Parking bays, crossings |

- Streets change one at a time over several years after an era begins, main street first. The order comes from a hash.
- Farm lanes stay unpaved in every era.
- `SurfaceKind` today has no tar, slabs, kerbs or markings. These need new tiles and a kerb strip in `settlement-roads.ts`.

### 4.4 Acceptance checklist for screenshots

Views: each Norwegian town at 15, 35 and 60 buildings; one Rhine and one Tyne town; years 1900, 1930, 1960 and 1990.

- [ ] Every door has a visible path that reaches a street.
- [ ] Outside Arizona and Tyne terraces, no two neighbouring junctions are both right-angled.
- [ ] No straight street is longer than the regional limit.
- [ ] The main street leads to the station.
- [ ] No house, scaffold or fence stands on a road or track bed.
- [ ] Between two growth stages, only new buildings differ.
- [ ] A viewer can tell the four eras apart from the street alone.
- [ ] At least one old house is visible in the 1990 view.
- [ ] A site is recognisable as a site from the normal playing distance.

The first four should also be automated tests on the derived data.

## 5. Asset list: 40 models

Each model needs LOD 0 and LOD 1. Buildings: at most 3,400 and 600 triangles. Sites: 2,500 and 500. Small props: 600 and 150.

Names: `<region>-house-<era>-<letter>`, `<region>-shop-<era>`, `site-<class>-<stage>`, `build-<object>`.

| Group | Models | Count |
|---|---|---|
| Norway houses | `norway-house-1930-a`, `-b`, `norway-house-1960-a`, `-b`, `norway-house-1990-a`, `-b` | 6 |
| Norway shops | `norway-shop-1900`, `-1930`, `-1960`, `-1990` | 4 |
| Rhine | `rhine-house-1930-a`, `-1960-a`, `-1990-a`; `rhine-shop-1930`, `-1960`, `-1990` | 6 |
| Tyne | `tyne-house-1930-a`, `-1960-a`, `-1990-a`; `tyne-shop-1930`, `-1960`, `-1990` | 6 |
| Sites, small (10 x 8 m) | `site-s-staked`, `site-s-foundation`, `site-s-timber-shell`, `site-s-timber-roof`, `site-s-brick-shell`, `site-s-brick-roof` | 6 |
| Sites, large (14 x 10 m) | `site-l-brick-shell`, `site-l-brick-roof`, `site-l-concrete-shell` | 3 |
| Equipment | `build-hoist-1900`, `build-crane-1960`, `build-mixer`, `build-pile-lumber`, `build-pile-brick` | 5 |
| Other | `staffage-builder`, `street-lamp-gas`, `street-lamp-electric`, `works-brickworks` | 4 |

The existing houses and shops cover 1900 on the Rhine and Tyne and all Norwegian houses of 1900. The large foundation uses the small one, scaled. Colour variants come from materials, not new models.

**Separate nodes**, each with its pivot at the point of rotation:

| Model | Nodes |
|---|---|
| `build-hoist-1900` | `base`, `arm`, `hook` |
| `build-crane-1960` | `mast`, `jib`, `hook` |
| `build-mixer` | `body`, `drum` |
| `site-*-shell`, `site-*-roof` | `building`, `scaffold`, `tarp` |
| Houses and shops | `door` marker as today; shops also `sign` |

The Higgsfield output needs cleaning, scaling and node separation in Blender before it enters the pipeline. Its licence terms belong in the notices file, as for the other generated models.

## 6. Animation

| Effect | How | Runs in |
|---|---|---|
| Hoist arm and crane jib turn | Angle from a time uniform and a per-instance phase | Vertex shader |
| Hook moves up and down | Same uniform, offset in height | Vertex shader |
| Mixer drum turns | Same | Vertex shader |
| Tarpaulin moves | Small wave, strongest at the free edge | Vertex shader |
| Building rises | A clip height per instance, set when the stage changes and then eased over 2 s | Fragment shader; one JS update per stage |
| Stage change | Old and new model cross-fade with a dither pattern | Fragment shader, 2 s |
| Dust on delivery | One pooled group of 12 sprites | JS starts it, shader moves it |
| Workers | 2 static figures per site that change place once a day | JS once a day |
| Lamps and site lantern at dusk | Existing emissive material | Uniform |

- A waiting site stands still, with its tarpaulin on. The player sees at once that material is missing.
- Movement stops when the game is paused and with reduced motion. At 8x it runs at no more than 2x.

**Budget**

| | Limit |
|---|---|
| Additional draw calls in a town view | 40, from instancing by model |
| Additional triangles in a town view | 150,000 |
| Total per fixed view | 300 calls and 2.0 million triangles |
| JS per frame for all sites | 0.1 ms |

The village view has 99 calls and 1.66 million triangles today, so the triangle limit is the tight one. The shore view already uses 16.8 ms of GPU time and has no headroom. Buildings must therefore get LOD before any growth ships: LOD 1 from 300 m, with a margin to avoid flicker.

- Sites are drawn up to 1,200 m, equipment and workers up to 300 m.
- New buildings and sites do not appear in the reflection pass, except on the shore.
- Medium tier: no dust, no tarpaulin movement. Low tier: no animation, no equipment, no workers. The site stages stay visible because they carry information.

## 7. Implementation plan

### P1: Norway grows

| Owner | Work | Files |
|---|---|---|
| Gameplay | Town rules, stages, local supply, building bonus, schema 13, `extendTrain`, two objective types | New `simulation/town-development.ts` and `content/town-growth.ts`; `simulation/city.ts`, `simulation/transfer.ts`, `domain/`, `persistence/save.ts`, `application/trains.ts` |
| Town planner | Stable slots, slot to building mapping, sites, building LOD, curved streets for new plots | New `world/town-plan.ts`; `rendering/settlement-placement.ts`, `world/village-road-seeds.ts`, new `rendering/construction-sites.ts` |
| Artist | 8 models: `site-s-staked`, `site-s-foundation`, `site-s-timber-shell`, `site-s-timber-roof`, `build-hoist-1900`, `build-pile-lumber`, `staffage-builder`, `norway-shop-1900` | Asset pipeline |
| Either programmer, after both | Town card, first hint, banner | `main.ts`, `ui/`, locale files |

Order: stable slots and building LOD first, because everything visible depends on them. The two programmers then work independently against the `TownDevelopment` type. P1 needs simple placeholder boxes for the sites, so the code does not wait for models.

P1 is done when a player on the first line sees a site within the first days, can speed it up with lumber and sees at least two finished new buildings in 60 days.

### P2: eras and other regions

Replacement, building eras, shops by era, street surfaces and kerbs, brickworks and `materials` for Rhine and Tyne, calendar option, 28 further models.

### P3: extras

Growth overlay, squares and lamps by phase, steel as an additional material from 1960, dust, large concrete buildings, Arizona if it becomes playable, the last 4 models.

### Tests

- Points, stages and material are exact over 60 days; the same input gives the same bytes.
- Save and load in the middle of a stage continues identically.
- An unsupplied town still finishes buildings; an unserved town does not grow.
- Material never exceeds 120, and a delivery pays once.
- Sundvik receives lumber from its own sawmill without income.
- Migration keeps population and cash; schema 12 saves load.
- A new track moves only the buildings it blocks.
- Every building in a town of 60 has a path, for all regions and after a track is built through the town.
- A supplied line earns more than an unsupplied one after 360 days, but less than 1.5 times as much.
- Fixed views stay within the budget at 60 buildings in all three towns.

### Risks

| Risk | Answer |
|---|---|
| Existing Norwegian towns change their look when slots become stable | Accept once, or keep the first 15 positions as slots 0 to 14. I recommend the second |
| Recalculating paths causes a visible pause | Add only the new path; measure with 60 buildings before art starts |
| Town growth blocks space the player wants for tracks | Tracks may cross any plot, as today. A blocked building moves to a spare slot, and the station preview should say how many houses move |
| Players never reach a new era | Calendar option |
| Growth without train capacity frustrates players | `extendTrain` in P1 |
| The Rhine opening earns too little to make growth matter | Fix the Rhine balance first; see `BANK_DESIGN.md` |
