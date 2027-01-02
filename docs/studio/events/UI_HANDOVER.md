# Interface handover: wear, works, weather and events

The simulation side is on branch `studio/events-core`. It did not touch `src/main.ts`, `src/ui/**`, `src/rendering/**` or the locale files. This page lists what the interface has to show, which fields of the snapshot it reads and which commands it sends. All wording is in `TEXTS.md` as key, German, English; copy it into the locale files.

The last section, "Changes after the core review", corrects sections 1, 2 and 7 where they differ: the game now stops at decision cards by itself, older saves open with an offer, and badges read the exposure of the ground.

Everything below reads `game.snapshot()`. The two records are `snapshot.operations.wear` and `snapshot.operations.events` (types in `src/domain/events.ts`). Helper functions are pure and take the snapshot. Days are economic days: `Math.floor(tick / 1200)`.

## 1. Difficulty setting

Read `events.difficulty` and `events.nextDifficulty`. Send `{type: 'setDifficulty', difficulty}` with `off`, `gentle`, `normal` or `harsh`. Before the first tick it applies at once, later at the next calendar year, and `nextDifficulty` holds the pending value until then (show `difficulty.next-year`). New companies start on gentle. The new-game dialog should offer the four settings with their notes.

With "off" nothing wears and nothing happens, so the condition bars, the weather strip and the event strip can hide.

## 2. Event cards

`events.records` holds every event that is warned or running. The interface decides which card to show from `record.kind`, `record.state` and `record.needsDecision`.

| Record | Card |
|---|---|
| `kind: 'negative'`, `state: 'pending'` | Warning card. Opens when the record appears. Optional actions. |
| `kind: 'negative'`, `state: 'active'`, `needsDecision: true` | Onset card with responses. The default applies on `decideByDay`. |
| `kind: 'negative'`, `state: 'active'`, `needsDecision: false` | No card. One line in the event strip until `endDay`. |
| `type: 'boiler'` | Duty card: one row per engine in `siteIds`, decided rows are in `decisions`. |
| `type: 'exhibition'`, `state: 'pending'` | Announcement, shown once, then a calendar entry and a countdown. |
| `type: 'exhibition'`, `state: 'active'` | Strip line with visitors carried and given up. |

For a negative record call `eventCourses(snapshot, record)` from `src/simulation/events.ts`. It returns the courses with their figures: `id`, `stage` (`warning` or `onset`), `available`, `cost` (booked as event cost), `capital` (a lasting improvement, booked as renewal), `closedDays`, `provisional` (`days`, `fareShare`, `feePerDay`), `slowDays` and `slowMps`, `risk` (`chance` and what it adds), `trainOutDays`, `estimate`. Show the courses of the current stage as equal buttons, and put cost, duration and result on each button from these figures. An unavailable course stays visible with its `*.unavailable` text. The figure on a button is the figure the ledger books: the tests check it.

The default is `defaultCourse(courses, record.type, stage)` from `src/simulation/event-plans.ts`. On a warning it is the first course, which is to do nothing special. Name it on the card with `event.default` and `record.decideByDay` (onset) or `record.onsetDay` (warning).

Other fields the card needs: `record.onsetDay` and `record.warnedDay`, `record.band` (on gentle show `bandChance(record.band)` as a percentage), `record.factors` (two text keys for "why here"), `record.plannedImpact * record.p30` as the expected loss with the default, `record.siteIds` and `record.siteKind` for "show the place", `record.weather`.

Commands:

- `{type: 'prepareEvent', eventId, actionId}` takes a warning action. One action per warning. It cannot be taken back.
- `{type: 'answerEvent', eventId, choiceId}` answers an onset card.
- `{type: 'answerEvent', eventId, choiceId, subjectId}` decides one engine on the boiler card; `choiceId` is `overhaul`, `extend` or `lay-up`, `subjectId` the train.

"Show the place": for `siteKind: 'edge'` fly to the middle of the first edge in `siteIds`, for `train` follow the train, for `town` go to the town. Tint the site edges on the map while the record is active.

Pause rules from `DIRECTOR.md` 4.1 are the interface's job: pause on a warning or onset of class 2 and higher, drop to 1x on class 1, and keep the adviser silent while a card with `needsDecision` is open. The simulation does not pause itself. If nobody answers, the default applies on the stated day.

Show one card at a time and queue the rest. While a misfortune waits for a decision the director opens no other, so the queue holds at most that card plus a boiler card or an exhibition announcement.

## 3. Event strip and span states

Running events: `events.records` with `state: 'active'`, at most three lines. Days left are `endDay - today`, cost so far is `record.costBooked`.

The state of a piece of track comes from `spanState(events, edgeId, today)` in `src/simulation/modifiers.ts`: `open`, `slowed` (with `speedMps`), `provisional` (passengers taken round a gap, with `fareShare`), `closed` or `out`, each with `untilDay` and the `eventId` that caused it. Draw closed spans red, provisional ones blue, slowed ones amber. `closedEdges(snapshot)` and `speedCaps(snapshot)` (in `wear.ts`) give the same for all edges at once.

A train that waits in front of shut track has `trainServices[id].hold.reason === 'closure'`. The train card needs the text `hold.closure`. A train with `status: 'failed'` stands where it failed; `overhaul` and `reserve` mean it is in the works or held in reserve and should be drawn at its station or hidden.

## 4. Chronicle and calendar

`events.chronicle` is the list of past events, oldest first. Each entry has `titleKey`, `textKey` and `params`, plus `year`, `siteName`, `struck`, `choice`, `defaultUsed`, `costBooked`, `revenueLost`, `alternativeEstimate` (what the best other response would have cost by the same estimate) and `position` for the camera. Compose title and text from the keys; the names in `params` are frozen as they were on the day. Entries with `struck: false` are warnings that came to nothing and belong at the lowest rank. The year report lists the year's entries.

`events.calendar` holds dated entries, soonest first: `{day, kind: 'boiler' | 'exhibition', refId, eventId}`. `refId` is the train or the town. Each entry gets a "show" button. `events.contracts` holds the exhibition's traffic: `quantity` is the expected number of extra visitors, `progress` those carried so far. `events.gaveUp[townId]` counts those who gave up.

## 5. Condition bars and map tint

Trains: `trainServices[id].condition` is the locomotive, `stockCondition` the wagons (absent means 1). `bandOf(value)` in `src/simulation/wear.ts` gives `good`, `worn`, `poor` or `bad`. Show a bar under the train's name in the band colour (none, yellow, orange, red) with the `condition.train.*` line. `trainLimits(snapshot, trainId)` gives the factors in force on running cost, top speed and tractive force.

Overhaul: `worksVisit(snapshot, train)` in `src/simulation/works.ts` gives `by`, `worksId`, `cost`, `days` and `stallsFull`. Send `{type: 'overhaulTrain', trainId, by: 'works' | 'contract', expectedCost}`; `by: 'cancel'` withdraws the order. The train goes in at its next stop, at the works only when that stop is the works station. While `overhaulOrdered` is set show `overhaul.ordered`. The company rule is `wear.policy.overhaulAt`, set with `{type: 'setOverhaulPolicy', overhaulAt}`.

Track: `wear.edges[edgeId]` has `condition`, `tonnes`, `upkeep` and `structures` (one value per span of `infrastructure[edgeId].spans`, meaningful for bridges and tunnels). One overlay "Risiko und Zustand" with two modes serves both this and the hazards. In condition mode tint each edge by `bandOf(Math.min(condition, ...structures))`. Outside the overlay draw only orange and red, as a thin line under the rails.

A section is the track between two stations or junctions: `sectionOf(snapshot, edgeId)`. On the track card offer:

- upkeep level: `{type: 'setUpkeepLevel', edgeId, level}` with `sparse`, `standard`, `thorough`;
- renewal: `renewalQuote(snapshot, edgeId, 'closed' | 'traffic')` gives `cost`, `days`, `lengthM`, `byWorks` and the section's mean `condition`; send `{type: 'renewSection', edgeId, mode, expectedCost}`.

The monthly report gets one line, `report.wear-cost`, from `wearCostThisMonth(snapshot)`. The ledger has three new categories: `overhaul`, `renewal`, `incident`. `src/ui/ledger-rows.ts` shows unknown categories by their description today; give them the titles `ledger.*`.

## 6. Works module on the station card

`wear.works[stationId]` exists when the station has a works: `level`, `stalls` (train IDs under overhaul, two at most), `reliefTrainId`. Without one, a station with a platform offers `{type: 'buildWorks', stationId, quotedCost}`; price and upkeep are `WORKS.price` and `WORKS.maintenancePerDay` in `src/content/wear.ts`.

Relief engine: `{type: 'assignReliefEngine', stationId, trainId}` while that train stands at the works station, and `trainId: null` to release it. The command fails with a reason when the engine is elsewhere or the platform is taken.

Reach: `worksInReach(snapshot, edgeId)` returns the nearest works and the distance along the track, or null. In the overlay draw each works' 12 km reach (`WORKS.reachM`) as an outline and hatch track outside every reach. `gangDays(snapshot, edgeId)` gives the days until a gang is on site and whether it is the works' own.

## 7. Hazard lines in the route quote, and badges

Before building: `game.previewHazards(curves, groundCostPerM)` returns the hazard lines of the planned line, worst first. Each has `kind` (`forest`, `drift`, `flood`, `fire`), `lengthM`, `figure` (metres above water, cutting depth, grade in per mille), and `avoid` with `measure` and `cost`. Show them under the price with the `hazard.*` and `hazard.avoid.*` texts. `groundCostPerM` is the quote's ground cost divided by its ground length; 17,500 is the usual figure on easy ground.

The avoidance prices are shares of the ground cost of the exposed stretch (`AVOID_SHARE` in `src/simulation/hazard.ts`). Building the line higher or with a shed is not a build option yet, so for now the line says what the protection would cost and the measures below can be bought after building.

After building: `riskBadges(snapshot)` in `src/simulation/events.ts` returns the company's risk index and, per edge, the hazards whose badge stands with `level` `raised` or `high`. These are the numbers the director uses. Show them on the track card and in the hazard mode of the overlay. `wear.hazards[edgeId]` has the raw measurements.

Measures: `measureQuote(snapshot, measure, target)` in `src/application/events.ts` gives the price and the edges it covers. Send `{type: 'buyMeasure', measure: 'felled-strip' | 'snow-fence' | 'firebreak', edgeId, expectedCost}` or `{type: 'buyMeasure', measure: 'spark-arrester', trainId, expectedCost}`. A measure halves its risk. Two on the same hazard reach a quarter, which is the floor.

## 8. Weather and forecast line

`weatherAt(weatherKey(snapshot), today)` in `src/simulation/weather.ts` (the key comes from `src/simulation/events.ts`) returns `wetness`, `snowpack`, `dryness` from 0 to 4, the running `spell` (`kind`, `severe`, `day`, `lengthDays`) and a `level`. `forecast(key, today, 3)` returns the next three days: tomorrow exact, the two after as a band of one step, each with the spell that will run. `seasonOutlook(key, today)` gives one sentence a quarter.

Show one strip: three small bars, the current spell, the forecast line. The function is pure, so the interface may call it every frame.

## 9. What is not there yet

- Hiring stock for the exhibition, and the class raise during a renewal.
- A plough as an object: the plough is the course `plough` on the snowdrift card, available with a works in reach.
- Works levels 2 and 3, the crane, and the electric shop.
- `works-output` and `build-cost` modifiers. No wave-1 event needs them.
- The "out" and "temporary" span states are stored and read (`edge-closed` with `state: 'out'`), and no wave-1 event sets them.
- Snow fences and firebreaks have no upkeep yet; only the felled strip lapses (after 3,600 days). `SELECTION.md` 4.6 asks for upkeep or a lapse on every bought measure.
- The grace distance of `machines.md` A5 is not built. A worn engine or a red stretch of track becomes a candidate with a hazard that grows with its condition, and the director's roll decides.

## Changes after the core review (2 January 2027)

The review is `CORE_REVIEW.md`. These are the changes the interface has to follow. Branch `studio/events-gate`, built on `studio/events-core`.

Nothing was renamed in the commands or in the snapshot. Two commands and a few optional fields are new, and three things mean something different.

New commands:

- `{type: 'acknowledgeEvent', eventId}` sets a warning card aside without an action ("decide later" or "close"). The warning's default, which is to do nothing special, stands.
- `{type: 'setEventPause', pause}` switches stopping at decision cards on or off. It is on by default.

New optional fields in `operations.events`: `offer` (true on an older save that has not been asked yet), `enabledDay` (the day wear and events were switched on in a running company), `pauseOnCards` (false when stopping is off). On a record: `acknowledged`. In `record.data`: `dayRevenue`, `enginePrice`, `orderLoss`, `mild`. The director gained `typeRun`, `otherTypeDay`, `struckType`, `struckRun` and `sites` on an onset. A schema-19 save written before this change still loads.

### Cards hold the game

The simulation now stops by itself. `game.awaitingCard` is true while a card waits and stopping is on, and `game.advance()` then performs no step. `waitingCards(snapshot)` in `src/simulation/events.ts` lists the records that wait: every record with `needsDecision` (onset cards of any class, and the boiler card) and every warning with actions that has been neither acted on nor set aside. The interface must show the first of them and send `prepareEvent`, `acknowledgeEvent` or `answerEvent`; until it does, time does not pass. The exhibition announcement is not a decision card and does not hold the game.

With stopping off (`setEventPause` false) nothing holds, and the default of an onset card applies after three days instead of one (`record.decideByDay`).

### Older saves

A save from schema 18 or earlier now opens with `difficulty: 'off'` and `offer: true`. Show the offer (`difficulty.offer.*` in `TEXTS.md`) once, when the save is opened. Either answer is `setDifficulty`: while `offer` is set it applies at once, whatever the date, and removes the offer. Switching on sets `enabledDay`; the grace period and the 30 days a badge must have stood count from that day, and the track's wear starts from new.

### Speed orders and the weather strip

A speed order taken on a warning card takes effect two days before the onset, not at the click. `orderFromDay(record, today)` gives the day; the button texts have a `{from}` placeholder for it. The price on the button is for those two days and is what the chronicle reports.

The director may warn up to three weeks before the weather arrives, and the three-day forecast will not show it yet. `committedWeather(snapshot)` returns `{day, eventId, type, weather}` for every warned day; the strip must mark each of them (`weather.committed`) from the moment the card exists, so that card and strip never disagree.

### Prices, likelihood and what they mean now

Fees on the cards come from asset prices: a gang day is a share of what an engine shed costs, claims and rails are shares of what the stretch cost to build, repairs shares of the engine's price. They no longer follow the company's profit. `course.cost`, `course.capital`, `course.provisional` and `course.estimate` are read as before.

`record.band` now comes from the weather of the onset day: a severe gale is "likely", an ordinary one "possible". For a failing engine it follows the condition band.

`record.plannedImpact` is the cost of the event at that place with nobody answering and the stated risk come true, as a share of `record.p30`. It is computed from the courses and is no longer a figure the fees are fitted to.

The flood card has four responses (`transfer`, `ballast`, `suspend`, `raise`); `ballast` existed before the review but its text key may be missing in the locale files. The failure warning has a third action, `overhaul`, which orders the ordinary overhaul: show its price from `worksVisit(snapshot, train)`. The tree card has a second wording for "keep" where the line stays open (`course.closedDays === 0`): `event.tree.keep.open`.

### Badges and measures

`riskBadges(snapshot)` reads the exposure of the ground. A measure no longer lowers or removes the badge; each badge entry has a new field `measure` (1, 0.5 or 0.25) to show beside it. The measure texts were rewritten to say what a measure does: the place is struck half as often as an equally exposed place without it. When a felled strip has grown back (`felledDay + 3,600` has passed) the badge counts its 30 days afresh; the interface should show `measure.felled-strip.lapsed` once when that day passes.

### Withdrawn and cancelled warnings

A chronicle entry with `struck: false` can now have the text key `chronicle.<type>.withdrawn` (the company went into a rescue plan or fell back into grace) or `chronicle.failed.overhauled` (the engine went into the works in time).

### Not done from the review's side notes

The offset of the exposed stretch inside an edge for "show the place", upkeep on fences and firebreaks, and the calendar-month half of check P4.

## Changes after the second review (3 January 2027)

The review is `CORE_REVIEW_2.md`. No command and no snapshot field was renamed. One optional field is new: `operations.events.takings`, per line the takings of each of the last 60 days. `record.data` gained `takings`, `siteRevenue` and `places`.

### No predicted money on a card

A card prints only what the game sets: `course.cost`, `course.capital`, the fee of taking passengers round a gap, days closed, days and speed of a speed order, the stated chance of a risk, and the trains that are held. It prints no forecast of lost revenue and no "what the other answer would have cost". `course.estimate` and `course.estimateStruck` still exist because the simulation and the bots use them; the interface must not show them. Every `{lost}` placeholder is gone from `TEXTS.md`.

In place of a forecast the card states a fact about the past: `record.data.takings` is what the event's line took per day over the last 60 days, already rounded to two digits (`event.takings`). It is absent until the line has run for 30 days; then the sentence is left out. The trains that stand are those whose `trainServices[id].hold.reason` is `closure` (`event.held`).

In the chronicle `revenueLost` is always 0 and `alternativeEstimate` always null. Show the booked cost and the days. `tests/figure-rule.ts` holds the rule under which a predicted figure may come back, and `tests/event-gate2.test.ts` fails if a text uses a placeholder that is neither set by the game nor verified.

### Warnings that do not stop the game

A minor warning (class 1) whose band is "possible" no longer gets a card of its own accord and does not hold the game. `interrupts(record)` in `src/simulation/events.ts` says which kind a record is, and `waitingCards(snapshot)` lists only the interrupting ones. For the others `committedWeather(snapshot)` returns an entry with `card: false`, the day, the type and `siteIds`: show it as a line in the weather strip (`strip.possible`) with a marker on the stretch. A click on the line opens the same warning card with the same actions; `prepareEvent` works as before. If such a warning strikes, the onset card comes as for any event, and where the event has an onset decision it holds the game.

The reviewer asks for one observation in the playtest: whether testers notice the strip line. If they do not, it needs a brief highlight or a sound, not a pause.

Serious events (class 2) are now warned only when they are likely, so every card that stops the game for a warning is of the "likely" kind.

### One weather event, several places

A gale, a blizzard, a flood or a dry spell now reaches up to 3 places on a small company, 6 on a medium one and 10 on a large one. `record.siteIds` lists them, the first being the one the card is anchored to. The card names the places (`event.places`), "show the place" steps through them, the map tints all of them, and a closure or speed order applies to each. The prices on the card are for the whole event.

