# Rail Frontier: game design review for easy play

Reviewed at commit `94c73be`. Sources: the source code, one complete German playthrough of the guided start in Chrome (1440x900), and headless runs of the real simulation. Scripts and screenshots are in `rf/artifacts/studio/designer/` (`walk.ts`, `balance.ts`).

Not tested: construction lessons 2 to 4, Rhine and Tyne play, human players. Amounts are whole NOK; the code stores 1/100 NOK. One economic day is 60 s at 1x.

## Summary

The guided start works. I got from the menu to a running train in about 15 clicks, and the route planner proposed a buildable line in 129 ms. Three problems spoil what comes after:

1. Money has no meaning. The recommended first railway costs about 754,000 and earns about 100 per day, so it pays back in roughly 21 game years (about 128 hours at 1x).
2. Every expansion I tried loses money: a second train, a timber train, the line to Fjellhavn. The best strategy today is to stop after the tutorial.
3. The first train leaves empty, because no demand exists before the end of day 1. The first fare arrives after 5.8 to 7.4 minutes at 1x.

Fix fares and opening demand before adding features. Both are small changes and need no save migration.

## 1. The first 15 minutes as implemented

### Menu

| Element | What the player gets | Problem |
|---|---|---|
| Region cards | Norway, Middle Rhine, Tyne & Wear, plus an Arizona link | Arizona is scenery only and competes with playable regions |
| Neues Spiel | Opens "Geführter Einstieg" and "Freies Spiel" below the button | Two clicks, and the second choice sits at the bottom edge at 1440x900 |
| Bauschule | Four construction lessons | Looks like the tutorial. It teaches drawing, not running a railway |

The guided start exists only in Norway. For the Rhine and Tyne regions the button is hidden.

### The seven guided steps

Defined in `src/ui/tutorial.ts`, wired in `src/main.ts` lines 609 to 612. The game starts paused.

| Step | What happens | Where a beginner stumbles |
|---|---|---|
| 1 Station Sundvik | The card button moves the camera, opens the station tool and places a valid ghost at the town centre. "Bahnhof bauen" works at once | The text asks for level ground and rotation toward Granli, although neither is needed. The panel lists 6 classes from 25,000 to 280,000, a 0 to 355° slider, two turn buttons, a town selector and earthwork volumes |
| 2 Station Granli | Same flow at Granli | Same panel. "It may exist before the connecting railway" is jargon |
| 3 Plan track | Planner opens and frames both stations. Choose "Von: Sundvik", then "Nach: Granli" | The tutorial card is hidden while the planner is open (`study.css:97`), so guidance disappears at the hardest step. Text says "drag from a station end", but two clicks are enough |
| 4 Build track | Two similar proposals, 560,091 and 579,294, both "Bahnhofsbogen · Über Land" | No meaningful choice, but the player must compare grade, bridge and tunnel lengths |
| 5 Buy train | Railway office with recommended defaults already selected | Five selectors and six figures. The buy button is below the fold. The label "Zug zusammenstellen" overlaps step 2 |
| 6 Start service | Stops are pre-filled. Click "Linie anlegen", then "Linie zuweisen" | "Linie", "zuweisen", "Pendelverkehr" and "Rundkurs" are new terms, for one intention: start the train |
| 7 First fare | "Zug begleiten" starts time at 1x | The train runs empty to Granli and back. My run finished at tick 8,823, which is 7.4 minutes at 1x |

At the end a 4-second toast says the introduction is complete. There is no summary, celebration or next step.

### Dead end in the tutorial

`updateLearningAfterCommand` binds the first two stations built, wherever they are. A rural halt covers 900 m. If a player builds outside that radius, or builds both stations in one town, the steps still advance but passengers never travel. Step 7 can then never finish, and no command removes a station. This follows from the code; I did not reproduce it in the browser.

### Construction school

`src/application/construction-practice.ts`: 1 valley (Sundvik to Granli), 2 inlet (bridge or detour), 3 ridge (tunnel or detour), 4 highland (long tunnel or high route). Each starts a separate company with 10 million and two finished stations, and saves the current company first. The lessons are good follow-up material. Lessons 2 to 4 are outside town catchments, so their trains carry nobody.

### "Erster Auftrag"

The three goals are connect 2 settlements, carry 200 passengers, and earn 10,000 operating profit.

- Goal 1 completes when the track is built, without any message.
- Goal 2 took 696 s at 1x in the best case.
- Goal 3 was not reached in 30 days. At the observed rate it needs about 100 days (100 minutes at 1x).
- `objectives.ts` clamps losses to 0. The panel shows "0 NOK / 10.000 NOK" while the company loses money.
- Completing a goal gives no reward and unlocks nothing.

### Smaller confusions seen on screen

- "Züge & Linien" and "Betrieb" open the same panel in two modes.
- The ⌘ button opens technical diagnostics and sits beside "Spiel speichern".
- "Sundvik Sawmill", "Granli Forest" and "Fjord Passenger Coach" remain English. The station list shows "Güterwagen Terminal" instead of "Güterbahnhof".
- Only cash is visible. CSS hides passengers, mail and operating result (`game-shell.css:30`).

## 2. Balance for a beginner

### Opening costs

Starting cash is 5,000,000 in Norway and 10,000,000 on the Rhine and Tyne. `CAMPAIGNS.md` still says 2,500,000.

| Item | Cost |
|---|---|
| 2 rural halts | 50,000 |
| Track Sundvik to Granli, 2.9 to 3.0 km | 524,331 (platforms at 55°) or 560,091 (default 0°) |
| Locomotive and 2 coaches | 180,000 |
| Total | 754,331 to 790,091, about 15% of cash |

Base track rates per metre are 120 on ground, 1,200 for bridges and 1,800 for tunnels, plus terrain surcharges.

### Simulated results with current rules

| Setup | Days | Revenue | Operating cost | Result |
|---|---|---|---|---|
| Sundvik to Granli, 1 coach | 15 | 3,540 | 5,353 | -1,813 |
| Same, 2 coaches (recommended) | 20 | 8,124 | 8,110 | +14 |
| Same, 2 coaches | 30 | 15,060 | 12,130 | +2,930 |
| Same, 3 coaches | 15 | 6,084 | 6,776 | -692 |
| Second passenger train on the line | 20 | 7,728 | 13,321 | -5,593 |
| Separate timber train on the line | 20 | 3,073 | 12,907 | -9,835 |
| One mixed train, 2 coaches and 2 freight wagons | 20 | 7,014 | 9,469 | -2,456 |
| Granli to Fjellhavn, 3.8 million in total | 20 | 5,856 | 11,263 | -5,407 |
| Sundvik to Fjellhavn, 4.6 million in total | 20 | 4,032 | 12,170 | -8,138 |

Causes in `src/simulation/transfer.ts`:

- The passenger fare is max(15.00, 0.35 per km). The minimum applies up to about 43 km on a 16 km map, so distance never matters.
- Timber pays 0.25 per unit and km. The timber train delivered 80 t and earned 61.
- A train reserves the whole path to the next station. A second train on a single line shares the same capacity and adds upkeep.

### Bankruptcy

A sensible beginner will not go broke soon, because over 4 million remains and losses are a few hundred per day. A beginner who buys long tunnels or the Fjellhavn line can end up with little cash and no way to earn it back.

Reaching zero is a dead end. In a run with 755,000 starting cash, 669 remained after setup, cash hit 0, and the train stopped permanently. Trains need cash to move and must move to earn cash. The UI then shows "Wartet auf freie Strecke", which is the wrong reason. The game has no loan, sale, demolition or undo for built items.

### Proposed fares

| Cargo | Now | Proposed (NOK per unit) |
|---|---|---|
| Passenger | max(15, 0.35/km) | 150 + 60/km |
| Mail | max(8, 0.18/km) | 75 + 30/km |
| Freight | 0.25/km | 250 + 30/km |

Applying these to the measured deliveries gives the following projection. It is arithmetic on the runs above; rerun the simulation after the change.

| Setup | Profit per day | Payback |
|---|---|---|
| Sundvik to Granli, 2 coaches | about 8,400 over 20 days, 10,500 over 30 | about 72 to 90 days (18 to 23 minutes at 4x) |
| Mixed train on the same line | about 10,000 | the extra 48,000 returns in about a month |
| Second passenger train, same line | about 7,600 | worse than one train, so the UI must warn |
| Granli to Fjellhavn | about 7,800 | about 485 days; needs a goal reward or a cheaper route |

Raise the profit goal from 10,000 to 100,000, roughly 10 to 12 days of service. Scale the Rhine and Tyne profit targets too.

## 3. Tutorial level "Erste Fahrt"

### Setup

| Topic | Specification | Status |
|---|---|---|
| Site | Norway V3, Sundvik to Granli: 3 km, gentle ground, no bridge or tunnel needed | [exists] |
| Company | Normal company with 5 million, which continues after the tutorial | [exists] |
| Pre-placed | Nothing is built. Station ghosts appear at the two town centres, already turned to 55° | [small change] |
| Opening demand | Run `generateDailyDemand` once for a new company. In my run the first fare moved from 346 s to 175 s | [small change] |
| Time | Paused until step 7, then 2x while following the train: about 90 s to the first fare | [small change] |
| Station binding | Count only a station covering Sundvik for step 1 and Granli for step 2; otherwise explain why | [small change] |
| Stage IDs | Keep the seven `TutorialStage` values and `norway-first-railway`, so saves need no migration | [exists] |

I kept both station builds in the player's hands. They take one click each and are part of the fun.

### Steps

Each step has one gold button that performs or opens the next action.

**1. `station-one` [small change]**
- DE: "Dein erster Bahnhof" / "Hier in Sundvik warten Fahrgäste. Der goldene Bahnhof steht schon am richtigen Platz. Klicke auf „Bahnhof bauen“."
- EN: "Your first station" / "Passengers are waiting here in Sundvik. The gold station is already in a good spot. Click Build station."
**2. `station-two` [small change]**
- DE: "Ein Ziel für deine Fahrgäste" / "Viele möchten nach Granli. Baue dort den zweiten Bahnhof."
- EN: "Somewhere to go" / "Many of them want to travel to Granli. Build the second station there."
**3. `track-planned` [small change]**
- DE: "Verbinde die beiden Orte" / "Klicke auf „Strecke vorschlagen“ oder zeichne selbst: erst Sundvik anklicken, dann Granli."
- EN: "Connect the two towns" / "Click Suggest a route, or draw your own: click Sundvik, then Granli."
**4. `track-built` [small change]**
- DE: "Gleise verlegen" / "Die goldene Linie ist deine Strecke. Du kannst sie mit der Maus verschieben. Gefällt sie dir? Dann baue sie."
- EN: "Lay the track" / "The gold line is your route. Drag it if you want to change it. Happy with it? Build it."
**5. `train-bought` [small change]**
- DE: "Dein erster Zug" / "Eine Dampflok und zwei Personenwagen passen gut zu dieser Strecke. Kaufe den Zug."
- EN: "Your first train" / "A steam locomotive and two coaches suit this line. Buy the train."
**6. `service-started` [small change]**
- DE: "Abfahrt!" / "Der Zug pendelt von nun an zwischen Sundvik und Granli. Schick ihn los."
- EN: "All aboard!" / "The train will run back and forth between Sundvik and Granli. Send it off."
- The button "Zug losschicken" / "Start the train" dispatches `createRoute` and then `assignRoute`.
**7. `first-revenue` [small change]**
- DE: "Die erste Fahrt" / "Begleite deinen Zug nach Granli. Bei der Ankunft bezahlen die Fahrgäste ihre Fahrkarten."
- EN: "The first journey" / "Follow your train to Granli. Passengers pay their fares when they arrive."

### Success moment [new, small UI]

When `first-revenue` completes, pause and show a card over the train view. Reuse the existing `dialog` style and respect reduced motion.

- DE: "Deine Bahn fährt!" / "{n} Fahrgäste sind angekommen. Deine ersten Einnahmen: {amount}."
- EN: "Your railway is running!" / "{n} passengers have arrived. Your first income: {amount}."
- Buttons: "Weiterspielen" / "Keep playing" (primary), and "Brücken und Tunnel üben" / "Practise bridges and tunnels", which opens lesson 2.

### Hidden until later

These are presentation rules only. Commands stay valid, free play shows everything, and a link "Alle Werkzeuge zeigen" / "Show all tools" ends the restriction. No new saved fields are needed, since each condition can be read from existing state.

| Hidden during the tutorial | Appears when |
|---|---|
| Station classes, rotation, town selector, earthwork volumes (behind "Anpassen" / "Customise") | Tutorial complete |
| Track standard, engineering profile, second proposal if within 5% of the price | Tutorial complete |
| Betrieb button, map overlays, goals 2 and up | First fare |
| Freight wagons and industries | 200 passengers carried |
| Electrification | First electric locomotive is available (1922) |

### Handover

Show one current goal with a "Zeig mir wie" / "Show me how" button, instead of three equal rows. The new goals need extra objective entries, a `deliverMail` type and UI rows that are not fixed at three [small change].

1. Carry 200 passengers.
2. Deliver 200 mail items. Coaches already carry mail, so this teaches a second income for free.
3. Earn 100,000 operating profit.
4. Deliver 40 t of timber from Granli to the Sundvik sawmill, with a mixed train.
5. Connect Fjellhavn, the first real decision between a bridge, a tunnel and a detour.

## 4. Prioritised changes

Effort: S is a local edit, M spans several files and their tests, L also changes the save format.

### P1: before the owner plays

**1. Rebalance fares.** Problem: nothing pays off. Behaviour: use the fare table in section 2 and raise the profit goals.
Files: `simulation/transfer.ts`, `content/norway.ts`, `content/europe.ts`, both locale files, `ECONOMIC_CONTRACT.md`. Effort: S. Risk: `tests/economy.test.ts:52` asserts the 1,500 fare; other tests may depend on totals. Old saves load and simply earn more.

**2. Opening demand.** Problem: the first train runs empty. Behaviour: seed one day of passengers when a new company starts.
Files: `main.ts` (`startCompany`) and a small helper. Effort: S. Risk: low if it stays out of `createInitialState`, which many tests use.

**3. No dead end at zero cash.** Problem: a broke company stops forever. Behaviour: if cash cannot cover running costs or upkeep, waive the unpaid part and let trains run. Show "Die Kasse ist leer. Deine Züge fahren im Notbetrieb weiter." / "You are out of cash. Your trains keep running on emergency service."
Files: `simulation/finance.ts`, `maintenance.ts`, `trains.ts`, `main.ts`. Effort: S. Risk: finance and maintenance tests may expect a blocked train. No schema change.

**4. Tutorial guidance that cannot get lost.** Problem: the card vanishes in the planner, and wrong stations break step 7. Behaviour: the texts, station binding and 55° ghosts from section 3; keep a compact card visible beside the planner.
Files: `ui/tutorial.ts`, `main.ts`, `ui/study.css`, locale files. Effort: M. Risk: `tutorial.test.ts`, `tutorial.spec.ts` and `passenger.spec.ts` check stages, labels and "STEP n OF 7".

**5. "Strecke vorschlagen" button.** Problem: players do not know how to begin a line. Behaviour: with two unconnected stations, one click selects both ends and shows the recommended route. The player still confirms the price.
Files: `main.ts`, `ui/route-planner-controller.ts` (reuse `connect`). Effort: S. Risk: low; planning and pricing stay the same.

**6. One button to start a train.** Problem: route creation and assignment are two abstract forms. Behaviour: with two connected stations, "Zug losschicken" creates the shuttle and assigns the train. If the second command fails, keep the route and offer a retry. Manual forms move under "Eigene Linie".
Files: `main.ts`, `ui/service-builder.ts`. Effort: M. Risk: `passenger`, `operations`, `practice-service` and `ux-service-state` specs use the current forms, so keep their IDs.

**7. Simple panels by default.** Problem: too many selectors and figures. Behaviour: show one recommendation, its price and one button. Everything else sits behind "Anpassen", as listed in section 3.
Files: `main.ts`, `ui/study.css`, `ui/game-shell.css`, optionally `ui/preferences.ts`. Effort: M. Risk: browser tests that use the rotation slider or class list must open the section first.

**8. Celebration and one current goal.** Problem: success passes unnoticed and nothing says what to do next. Behaviour: success card, a short message for each completed goal, and the goal chain from section 3. Show losses as negative numbers.
Files: `simulation/objectives.ts`, `domain/model.ts`, `content/norway.ts`, `main.ts`, locale files. Effort: M. Risk: completed goals are saved by ID, so keep the three existing IDs. Check save validation when extending objective types.

### P2: next

**9. Undo the last build.** Problem: a wrong click on a station or track is permanent. Behaviour: "Rückgängig" restores the state before the last purchase, at full refund, until time advances.
Files: `application/game.ts`, `main.ts`. Effort: M. Risk: the railway revision goes backwards, and the renderer and train network may cache by revision. Test build, undo and build again.

**10. Plain-language cost warnings.** Problem: a beginner cannot judge a price of 3.5 million. Behaviour: say what remains and why it is expensive: "Danach bleiben 1,2 Mio. NOK. Teuer wegen 900 m Tunnel." Warn if too little remains for a train (180,000).
Files: `main.ts`, `ui/route-comparison.ts`, locale files. Effort: S. Risk: low.

**11. Explain a full line.** Problem: a second train on a single line lowers profit. Behaviour: warn before purchase or assignment: "Auf dieser Strecke fährt schon ein Zug. Ein zweiter muss warten."
Files: `ui/service-builder.ts`, `main.ts`. Effort: S. Risk: low.

**12. Mixed trains.** Problem: a separate timber train blocks the passenger service. Behaviour: offer 2 coaches and 2 freight wagons. The purchase command already accepts this, and the 77 m train fits the 90 m platform.
Files: `main.ts`, `ui/service-builder.ts`, `ui/cargo-summary.ts`. Effort: S. Risk: the office treats a train as passenger or freight, so its labels need checking.

**13. Goal rewards and selling trains.** Problem: expansion to Fjellhavn costs most of the cash, and an unsuitable train is kept forever. Behaviour: goals pay a grant (start with 100,000 to 500,000), and a stopped train sells for half its price.
Files: `domain/model.ts`, `simulation/finance.ts`, `simulation/accounting.ts`, `application/ports.ts`, `application/trains.ts`, `persistence/save.ts`. Effort: L. Risk: the ledger category list is strict, so this needs save schema 13 and a migration. Do both in one migration.

### P3: polish

**14. Clean up menu and toolbar.** Make "Erste Fahrt starten" the main button for new players, move Arizona to credits or settings, move diagnostics into the game menu, and merge "Betrieb" with "Züge & Linien" or give it its own content.
Files: `main.ts`, CSS, locale files. Effort: M. Risk: `menu.spec.ts` and localization tests.

**15. German texts and status reasons.** Translate the remaining names, fix "Güterwagen Terminal" and the overlapping step label, and separate "no money", "no path" and "line occupied".
Files: `i18n/locales/de.json`, `main.ts`, `ui/study.css`. Effort: S. Risk: tests search for the name "Sundvik Sawmill".

Suggested order: 1, 2 and 3 together with a rerun of `balance.ts`, then 5 and 6, then 4, 7 and 8.

## 5. What not to do

- Do not build a separate tutorial map or scripting engine. The Norway corridor and the seven saved stages are enough.
- Do not add signals, multi-track stations or yards now. The full-line warning and mixed trains cover the beginner's need.
- Do not add competitors, shares, interest-bearing loans or random disasters. The core loop has to pay off first.
- Do not loosen gradient, radius or water-clearance rules to make building easier. The planner already finds valid routes; improve how it presents them.
- Do not fake tutorial income or progress. Real deliveries are a strength of the current design.
- Do not lock commands in the simulation for simple mode. Hide controls in the UI, or old saves and tests will break.
- Do not balance all three regions at once. Get Norway right, then apply the result to the others.
- Do not split `main.ts` as part of this work. It is 160 KB and deserves its own task, with only new code going into separate modules.
