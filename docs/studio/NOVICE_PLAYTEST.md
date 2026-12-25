# Rail Frontier: novice play-test (German UI)

Persona: casual player, old tycoon games as a kid, never seen this game. No source, no docs, and I never
needed the walkthrough tests. Headless Chrome, 1440×900, about 30 runs. Screenshots: `novice-shots/`.
The test machine was heavily loaded (load average up to ~300), so I make no judgement about frame rate.

## Verdict
I finished everything: guided tutorial (7/7), first income, operating profit, save, a town panel, map layers,
and Bauschule lesson 2 (track connected; I did not run a train there). **No blockers.** The tutorial is
surprisingly easy. What hurts is polish: leftover English, a debug panel in the player UI, cramped or
clipped panels, and a flat-looking landscape from any distance.

## Timeline
1. Main menu: clear. "Neues Spiel" opens the choices *below the fold*; I had to scroll to see them.
2. Geführter Einstieg: camera sits at Sundvik, step card "Schritt 1 von 7" with one gold button. Great.
3. Station: ghost preview already placed next to the houses. One click on "Bahnhof bauen". Lovely.
4. Step 2: camera jumped to Granli by itself, same one click. Lovely.
5. Track: overview with "Start hier · Sundvik / Granli" signs. Two clicks and three priced routes. Best part of the game.
6. I never saw a "Schritt 4"; after building the counter showed 5 of 7.
7. Train: recommended loco and wagons preselected. The buy button is below the panel fold.
8. Line: both stops prefilled. "Linie anlegen", "Linie zuweisen", "Zug begleiten". Train appears, close up.
9. At 8× the first fares arrived around day 8; a toast says the tutorial is complete.
10. Explored: overview, zoom, drag, Betrieb, town list, Kartenebenen, ⌘, save, Spielmenü, main menu.
11. Bauschule "2 · Um die Bucht": bridge for 1.93 M or detour for 0.32 M. Chose the detour; "Verbunden!".

## Friction points

| # | Screenshot | Expected | What the game showed | Severity | Suggestion |
|---|---|---|---|---|---|
| 1 | `10_diagnostics_covers_planner` | Only game UI | The ⌘ button opens "Technische Diagnose" (draw calls, triangles, "Scale test"), in English. It has no × and stayed open over the main menu, then covered the whole track planner in the Bauschule. | confusing | Remove from player builds, or give it a × and close it on every screen change. |
| 2 | `05_mixed_language_line`, `08_report_cutoff_terrain` | German | "cost / result", "idle", "passengers · mail · activity", "catchment", "stored", "Train running cost · maintenance", "Sundvik Sawmill", "Granli Forest", "Fjord Passenger Co…" | confusing | Translate everything, including place names of industries and the ledger. |
| 3 | `08_report_cutoff_terrain` | A readable company overview | Betrieb is one very long scroll that starts with *electrification*. The business report grid is clipped on the right. The ledger repeats "-0 NOK Train running cost" five times. | confusing | Put money first, use two columns, add tabs, sum running costs per day. |
| 4 | `05_mixed_language_line` | "Does my line earn?" | "Linie 43", "Zug 41", "0 Züge · keine Oberleitung". Numbers look like internal IDs, and missing overhead wire sounds like an error for a steam train. | annoying | "Linie 1 Sundvik–Granli", "Zug 1"; hide the wire note unless the loco is electric. |
| 5 | `04_train_panel_overlap` | Tidy 3-step header | "Zug zusammenstellen" runs into circle 2. Dropdowns are truncated ("Nord 2-6-0 · Damp", "2 Wagen · empfohle"). Purchase button hidden below the fold. | annoying | Shorter labels, wider panel, pin the main button to the bottom. |
| 6 | `12_overview_labels` | Readable map | "Sundvik" is hidden behind "Sundvik Sawmill", "Granli" behind "Granli Forest". This is the overview a new player uses to orient. | annoying | Stack or merge labels; towns always win over industries. |
| 7 | `11_lesson_routes` | The sensible route preselected | Default is the 1.93 M bridge; a 0.32 M route sits below the fold as option 2. A beginner clicks the big gold button and overpays six times. | annoying | Show all options at once; mark "günstigste" and preselect it, or ask. |
| 8 | `06_first_train`, `07_train_in_forest` | See my train | A huge beige ring and a pillar to the sky sit on the locomotive the whole time it is followed. | annoying | Small, fading marker; none while the camera follows. |
| 9 | `06_first_train` | A moment of triumph | First fare and tutorial end are only a small toast. Nothing says what to do next. | annoying | Celebration card: "Erste 1.398 NOK!" plus "Als Nächstes: Fjellhavn anbinden". |
| 10 | `07_train_in_forest` | Money visible while watching | The Guthaben and mission cards vanish whenever a right-hand panel is open, including the train panel. | annoying | Keep balance and mission in a top bar at all times. |
| 11 | `02_station_preview` | Know which way "Richtung Granli" is | The step asks me to rotate the platform toward Granli; nothing shows that direction. I left 0° and the track got an odd loop at Sundvik. | annoying | Auto-align the platform to the other town, or draw an arrow. |
| 12 | `05_mixed_language_line` | Step text that fits | "Das Spiel pausiert während des Baus" on the line-setup step. The "Tipp" stays open into later steps and repeats old or unrelated advice. | cosmetic | Close the tip on step change; write text per step. |
| 13 | all | Camera help | Only the planner says "rechts ziehen · Mausrad". Nothing explains rotate or tilt elsewhere. | cosmetic | A small "?" with mouse controls. |
| 14 | `01_tutorial_start` | Clean label | "Geführter Einstieg" is both a region-card subtitle and the start button. | cosmetic | Call the card subtitle "Einsteigerfreundlich". |
| 15 | (save toast) | "Gespeichert" | "Spiel gespeichert (Spielschritt 48.434)". "Km/H", "560 Warten", "Nicht Angebunden". | cosmetic | Drop the tick number; fix capitalisation. |

## What delighted me
- Every tutorial step is one obvious button, and the camera takes me there.
- The route planner: named Start/Ziel signs, live line, prices, length, gradient, bridge metres, alternatives.
- Prefilled train and stops. No fiddling.
- The first close-up of my own steam train at the platform, then riding through the forest.
- Painted wooden houses with little paths; the town panel is clear and tells me what to do.

## Graphics, bluntly
- **Close up:** pleasant, tidy low-poly. Trains, station, platforms and houses read well. Charming, like a model
  railway, but a long way from "realistic" by 2026 standards. Trees are stacked green blobs and cones, repeated.
- **Terrain:** the weakest part. From medium distance it is one smooth olive-green sheet with blurry brown
  smears. No rock, snow, fields or cliffs; the "mountains" look like soft dunes. In `08` there are hard
  tube-like ridges that look like a rendering fault rather than landscape.
- **Water:** a flat blue-teal plane with a regular repeating stripe pattern. No reflections, no shore foam; the
  shoreline is a jagged sawtooth. It does not read as a fjord.
- **Sky and light:** plain grey-green gradient, no clouds, no sun, no time-of-day mood. Everything is murky;
  the dark green UI on dark green land adds to it.
- **Track from a distance:** a hairline. In overview and lesson views I could barely find what I had just built.
- **Houses:** nice colours, but all one shape, with roads that lead nowhere across empty grass.

## Five things that would most help a beginner
1. Make it all German and remove the diagnostics panel.
2. A permanent top bar: balance, profit per month, mission, next suggested action.
3. A real payoff and follow-up goal after the first fare (guide me to Fjellhavn and then to timber).
4. A simpler Betrieb screen: money first, per-line profit in plain words, expert things (electrification) last.
5. A readable map: non-overlapping labels, thicker highlighted track at distance, camera-controls help,
   automatic station orientation.
