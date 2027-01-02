# Interface for wear, works and events

What the player sees of the simulation core described in `UI_HANDOVER.md`. Texts are in `src/i18n/locales/de.json` and `en.json` (copied from `TEXTS.md`, plus the titles and labels the interface needed).

## Where things are

| Part | File | Notes |
|---|---|---|
| Card texts, strip lines, chronicle sentences, weather line | `src/ui/event-texts.ts` | Pure. The figure on a button is the figure of its course; `tests/event-texts.test.ts` checks both languages. |
| Card, strip, markers, notes, weather line, chronicle, difficulty | `src/ui/events-ui.ts`, `src/ui/events.css` | One card at a time. |
| Condition bar, overhaul, works module, sections and renewal | `src/ui/condition-ui.ts` | On the train card and the station card. |
| Hazard lines in the quote | `src/ui/route-hazards.ts` | A ticked line is bought for the new track right after it is built. |
| Map: tinted spans, signs, shed, reach, condition overlay | `src/rendering/events/event-layer.ts` | Rebuilt only when its signature changes. |
| Engine shed model | `tools/blender/generate_engine_shed.py`, `shared-engine-shed-1900` | One material, one embedded sheet, no new texture file. |
| Probe helpers for pictures and specs | `src/application/event-probe.ts`, `window.__railProbe.events` | Test and dev builds only. |

## Rules the interface keeps

- A card that waits for an answer (`needsDecision`) opens by itself, stops the clock in the same frame and gives the speed back when it is answered or put off. A warning of class 2 and higher opens its card too. A class-1 warning is a line in the strip with its day, and drops fast-forward to normal speed. An exhibition is a line in the strip and never stops the game.
- Answers are equal buttons. A course that is not available stays on the card with its reason. The default and its day are named under the buttons.
- "Ort zeigen" flies the camera to the site and moves the card to the right edge, so the site is not under it.
- The strip holds at most three event lines and two condition notes, bottom left. Nothing about events is a toast.
- At most three markers on the map. Closed spans are hatched red, provisional ones blue, slowed ones amber. Poor and bad track shows as a thin orange or red line outside the overlay.
- With difficulty "off" the weather line, the strip, the condition boxes, the hazard lines and everything on the map are gone. A works that was built stays a building.

## Budget on the map

All active events together: at most 6 draw calls and 20,000 triangles (`EVENT_BUDGET`). One ribbon mesh for every tinted span and the thin condition lines, one merged mesh for the procedural signs (snow heaps, water, flames, flag, gang with trolley), the fallen trees as instances of a vegetation model of the pack (one call per material). Fire smoke uses the works' particle batch. `window.__railProbe.events.render()` reports calls and triangles; `tests/browser/events.spec.ts` checks them against the budget.

## Not built

- A track card of its own: sections are listed on the station card ("Strecken ab hier"), not picked on the map.
- The hazard mode of the overlay. Risk badges and their measures are on the station card's section rows.
- Snow on the landscape in winter. The weather line says "Schneedecke 4/4" over green ground.
- Trains under overhaul or in reserve are not moved into the shed; they stay where they stood.
- The pause setting of `DIRECTOR.md` 4.1 (every event, serious events, never). Serious events is what is built.
- The closing card at the end of an event and the plaque line on a site card. The ending is the chronicle entry.
- The spark arrester button on a train card, and the overhaul rule of the company (`setOverhaulPolicy`).
- "Build 1.5 m higher" and the snow shed as real changes of the alignment. The quote offers the protection that exists as a command: felled strip, snow fences, firebreak, and the raised stretch as a flag on the track (`buyMeasure` with `raise`, added for this).
