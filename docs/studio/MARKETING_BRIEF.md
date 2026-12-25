# Rail Frontier: marketing and first-play brief

Voice (from PRODUCT.md): a calm Scandinavian field instrument. Short sentences, concrete verbs, "du" in German. No hype, few exclamation marks.

## 1. Positioning

Pitch DE: Rail Frontier ist ein ruhiges Eisenbahnspiel im Browser: Du zeichnest deine Strecke durch Fjorde und Flusstäler, siehst vor dem Bau, was Brücke oder Tunnel kosten, und begleitest dann deine Züge.

Pitch EN: Rail Frontier is a calm railway game in your browser: draw your line through fjords and river valleys, see what a bridge or tunnel costs before you build, then watch your trains run it.

Players
- The layout lover: wants a living model railway to look at. Stays if the train and landscape look good within a minute.
- The route planner: likes finding the clever way around a mountain. Stays if every option shows a price and a shape.
- The lapsed tycoon player: has one evening, no patience for a manual. Stays if money comes in within five minutes.

Selling points (all in the game today)
1. Draw the line yourself. The game turns a rough sketch into checked, buildable curves, with land, bridge and tunnel options at full price. Nothing is charged until you press Build.
2. Money follows real trips. Fares arrive only when passengers, mail or freight reach their destination; connected towns grow.
3. Places with character. A fjord campaign map, plus Middle Rhine and Tyne & Wear built from real elevation data (roads, towns and water are game compositions). Runs in the browser in German and English, saves locally.

What newcomers tend to struggle with in this genre (our design assumption, not researched), and our answer
- Too many panels at once: one task card, one highlighted button.
- Unclear why a build fails: say what is wrong, mark the spot, offer the fix.
- Fear of wasting money: preview is free, price sits next to Build.
- "Why is nothing happening?": every stopped train or empty station says why and what to do.

## 2. The first five minutes (acceptance criteria for the "Erste Fahrt" tutorial)

Measure with a first-time player on a desktop with mouse, no outside help.

By minute 1 (see and start)
- From the main menu, "Erste Fahrt" starts in at most 2 clicks.
- Camera opens close on Sundvik: houses, water and mountains in frame, not a bare overview.
- Exactly one instruction card; the button it names is highlighted; a suggested station site is marked.
- The first station is built, with a confirmation toast and visible buildings.

By minute 3 (plan and build)
- Second station built near Granli.
- Player has drawn a line and sees one recommended, buildable route with price. No track settings required.
- Build succeeds on the first try for a straight, sloppy sketch. Cash after building still covers the recommended train.

By minute 5 (run and earn)
- Train bought with one recommended choice; line created and started in no more than 3 clicks.
- Camera follows the train out of the station.
- First fare posts with amount shown, and the next goal appears (objective: connect two towns, carry 200 passengers, or earn NOK 10,000 profit).
- Designers must guarantee the timing: short tutorial leg or automatic faster time while the player watches.

Always: skippable, resumable, no step waits on an action the screen does not name.

## 3. On-screen copy

### Main menu hero
| | DE | EN |
|---|---|---|
| Headline | Zieh deine Linie durch den Fjord. | Draw your line along the fjord. |
| Subline | Setz zwei Bahnhöfe, zeichne die Strecke und schau deinem ersten Zug nach. | Place two stations, sketch the track and watch your first train leave. |

The hero is Norway-specific. Rhine and Tyne selections keep their region name as headline.

### Start options
| DE label | DE line | EN label | EN line |
|---|---|---|---|
| Erste Fahrt | Schritt für Schritt bis zur ersten Fahrkarte. Nur Norwegen. | First ride | Step by step to your first fare. Norway only. |
| Freies Spiel | Alle Werkzeuge, dein Tempo, deine Gesellschaft. | Free play | All tools, your pace, your company. |
| Bauschule | Vier Übungen: Tal, Bucht, Bergrücken, Hochland. | Building school | Four exercises: valley, inlet, ridge, highlands. |

### Region cards (12 words max)
| Region | DE | EN |
|---|---|---|
| Norwegen / Norway | Fjorde und Fels. Hier lernst du das Bahnbauen. | Fjords and rock. The place to learn railway building. |
| Mittelrhein / Middle Rhine | Enges Tal, Flussschleifen, Burgenland. Wo passt dein Gleis? | A tight valley and river bends. Where will your track fit? |
| Tyne & Wear | Kohle, Stahl und Häfen. Güter wollen ans Meer. | Coal, steel and harbours. Freight wants to reach the sea. |

### "Erste Fahrt" steps
| # | DE | EN |
|---|---|---|
| 1 | Dein erster Bahnhof in Sundvik | Your first station in Sundvik |
| 2 | Ein Ziel: Bahnhof in Granli | Somewhere to go: a station in Granli |
| 3 | Zeichne deine Strecke | Draw your railway |
| 4 | Stell deinen Zug zusammen | Put your train together |
| 5 | Richte die Linie ein | Set up the line |
| 6 | Schau deinem Zug nach | Watch your train go |
| 7 | Die erste Fahrkarte | Your first fare |
| 8 | Wohin als Nächstes? | Where next? |

The current tutorial has 7 stages (plan and build track are separate, no "next goal"). The new list merges those two and adds step 8.

### Toasts
| Moment | DE | EN |
|---|---|---|
| First station | Der erste Bahnhof steht. Sundvik ist auf der Karte. | Your first station is up. Sundvik is on the map. |
| First track | Die Gleise liegen. Von hier nach dort. | Track laid. You can get there from here. |
| First train | Dampf steht an. Dein erster Zug ist bereit. | Steam is up. Your first train is ready. |
| First fare | Erste Fahrkarte: {amount}. Gute Fahrt weiterhin. | First fare: {amount}. A good start. |
| Objective | Ziel erreicht: {objective}. Saubere Arbeit. | Goal reached: {objective}. Nicely done. |

### Loading tips (controls verified in code)
| DE | EN |
|---|---|
| Linke Maustaste ziehen dreht die Ansicht. Rechts ziehen verschiebt sie, auch WASD geht. | Drag to orbit. Right-drag to pan, or use WASD. |
| Mit dem Mausrad kommst du näher an die Gleise. | Scroll to get closer to the track. |
| F folgt deinem Zug. R zeigt wieder die Übersicht. | Press F to follow your train, R for the overview. |
| Die Leertaste hält die Zeit an. Planen kostet dann keine Minute. | Space pauses time, so you can plan in peace. |
| Strg+Z (Mac: ⌘Z) nimmt beim Zeichnen den letzten Schritt zurück. | Ctrl+Z (Mac: ⌘Z) undoes your last drawing step. |
| Punkt anwählen, mit Pfeiltasten schieben, mit Entf löschen. Esc schließt das Fenster. | Select a point, nudge it with arrows, remove it with Delete. Esc closes panels. |

## 4. Glossary

| Concept | DE | EN | Note |
|---|---|---|---|
| station | Bahnhof (toolbar: Bahnhöfe) | station | keep |
| smallest class | Haltepunkt | rural halt | keep |
| track (physical) | Gleise (toolbar: Gleise) | track(s) | keep |
| planned or built alignment | Strecke | railway / alignment | never "Linie" for this |
| train service | Linie | route | keep; avoid "line" for a route in EN UI |
| sketch | Wunschlinie / Zeichnung | your sketch | prefer "Zeichnung" for beginners |
| trains panel | Züge & Linien | Trains & lines | keep label as is |
| railway office | Bahnbetrieb | Railway Office | keep both |
| operations (finance) | Betrieb | Operations | keep |
| company | Gesellschaft | company | keep |
| objectives | Ziele | goals | charter names (Rhein-Charta) stay |
| introduction | Erste Fahrt | First ride | replaces "Geführter Einstieg" |
| building school | Bauschule | Building school | EN today says "Construction school"; pick one |
| practice company | Übungsfirma | practice company | keep |
| map overlays | Kartenebenen | Overlays | keep |
| graphics quality | Grafikqualität: Niedrig / Mittel / Hoch | Graphics quality: Low / Medium / High | not in the game yet |
| golden hour | Abendlicht | golden hour | not in the game yet |
| follow train | Zug folgen | Follow train | keep |

Fix while you are in there: the difficulty fact reads "Surveyor" in EN and "Einsteiger" in DE; the header says "Die Nordbahn" in the Rhine screenshot; some older screenshots mix English HUD text into German (check it is fixed).

## 5. README hero (EN)

> # Rail Frontier
> **Draw your line along the fjord.**
> A calm, single-player railway game in your browser. Place two stations, sketch the track,
> compare what a bridge, tunnel or detour would cost, and watch your first train leave.
>
> - Sketch freely; the game turns it into buildable track and shows the price first
> - Carry passengers, mail and freight; towns grow when you serve them
> - Norway fjords to learn, Middle Rhine and Tyne & Wear to play freely
> - German and English, local saves, MIT licensed
>
> `npm ci && npm run dev`, then open http://127.0.0.1:5173

## 6. Store screenshots for the art team

| # | Camera | Subject | Mood |
|---|---|---|---|
| 1 | Low three-quarter, train close left, fjord behind | Steam loco and red coaches on a shore curve | Quiet evening light, the hero image |
| 2 | Regional view, high and tilted | Whole Sundvik to Granli line with both towns | Clear morning, "I built that" |
| 3 | Planner view, mid height | Sketch over terrain with bridge and tunnel options and prices | Bright, readable, instrument-like |
| 4 | Eye level near platform | Station, forecourt, houses, waiting train | Warm, lived in |
| 5 | Side view down the valley | Bridge span or tunnel portal with a train crossing | Weather and depth, rock and water |
| 6 | Wide Rhine or Tyne settlement | River town or industrial harbour with freight train | Distinct regional colour |

Capture in German and English, from the running game, HUD minimal (shots 2 and 3 keep price or goal cards). Evening light, reflections and richer scenery must exist in the build before they appear in a shot. No paint-overs.

## 7. Do not promise

- Sound or music.
- Competitors, multiplayer, stocks, signals.
- Moving people, road traffic, animals, level crossings.
- Extra platforms, sidings, yards, or lengthening an existing platform.
- A playable Arizona (scenery study only).
- A staged campaign with unlocks, or unique goals and balance for Rhine and Tyne.
- Guided tutorial outside Norway.
- Touch, phone or tablet play; verified Safari or screen-reader support.
- A hosted online version (not deployed).
- Historically exact towns or routes.
- Photorealism, water reflections, bloom, golden hour or quality presets until they ship.
- "Easy for beginners" as a proven claim: no unassisted human playtest yet, and track drawing is not yet accepted as intuitive.
