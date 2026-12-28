# Private sidings and works railways: working notes

Branch `studio/siding`, cut from `studio/integration` state 65cf88b. Kept current after every step; the last section says what comes next.

## Decisions

- A private siding ends in a loading point that is a `Station` with class `works-siding` and layout kind `works-siding`. Routes, cargo lots, the dispatcher and the route interface keep working with station IDs.
- The loading point serves its works only: it has no catchment, no passengers, no mail and no building. The works stays served by a station whose catchment covers it, at that station's limit.
- Every loading track is 140 m long (the longest train that may call), level, and lies along the rail side of the works at the distance in `src/content/sidings.ts`.
- The layout stores the `seat` of the works (position and heading) at the time the track was laid. The renderer keeps the works there, so later track does not move it away from its own siding.
- Price: turnout, track and loading track at the normal rates. No base fee (the design named 25,000; the brief says turnout + track + loading track).
- Schema 17 adds the layout kind. Migration 16 to 17 changes nothing but the version.

## Done

- 1a: content flag (`sidingSpecs`), layout kind, schema 17 with migration, coverage, freight limit 240, waiting place of the dispatcher.
- 1b: `sidingSite`, `sidingProposal`, command `connectSiding`, loading track in front or behind the works, Node tests (`tests/siding.test.ts`).
- 1c: adviser finder `connect-siding`, `sidingServiceStops`, industry card with gold preview and freight train, buffer stop, works pinned to its seat, works clickable on the map, German and English strings.
- 1d: browser journey `tests/browser/works-siding.spec.ts` on the Tyne steel line (`tools/siding-fixture.ts` writes the state it adopts).
- 2: works railway: four authored models (`tools/blender/generate_works_railway.py`), planner `works-railway.ts`, meshes and rake in the works renderer, `tests/works-railway.test.ts`.
- 3: budgets measured (works 12 of 14 draw calls, 30,578 triangles), `tools/siding-economics.ts`, `SIDING_IMPLEMENTATION.md`, `SAVEGAME_FORMAT.md`.

## Next

- Loans for sidings (a third kind of bank plan).
- Works railways for quarry with cement works and the big sawmill; diesel shunter 1960.
- A connection that faces both ways, or a second loading track.
- Merge: the pack files `assets/runtime/packs/{norway,rhine,tyne}.json` gained four entries each and `tools/validate-assets.ts` counts them (113, 114, 118). The art branch edits the same files.
