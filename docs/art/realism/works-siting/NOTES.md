# Works siting: working notes

## Task in hand (owner, after seeing the Rhine steelworks terrace)
Grade works grounds by cut and fill instead of a plinth alone.

## Done
- `src/world/works-ground.ts`: terrain operation `works-bench` (version 1). Level under the building plus 9 m, cutting 1:1 above, embankment 1:1.5 below, floor where cut and fill balance. Applied by `addRegionalIndustries` for new companies only, stored in `operations.terrain`, free.
- `EngineeredTerrain` shapes it; save schema accepts it; `planWorks` seats works on benches (`WorksWorld.benches`), old saves keep search + plinth.
- Furnace and rolling mill get one bench each, 20 m apart (`ROLLING_MILL_AT`), own levels unless within 0.6 m.
- Unit tests in `tests/works-ground.test.ts`.

## Next
1. `npm test` in full; fix what the graded ground changes.
2. Build, serve on 5195, capture Rhine steelworks front, rear, side, grazing; Tyne pair. Look and iterate (cut face and embankment must read as earthwork, no table).
3. Browser specs: works, regions, region-opening, graphics-regression, session-switch, first-ride, construction, tunnel-view.
4. Docs: SAVEGAME_FORMAT.md, DECISIONS.md, WORKS.md. Not done yet: Sundvik race pond bench, retaining wall where an embankment has no room (the search simply keeps 23 m of room instead).
