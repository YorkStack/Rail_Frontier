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

## Next

- 1b: `sidingSite`, `sidingProposal`, command `connectSiding`, tests.
- 1c: renderer (buffer stop, pinned seat), industry card, gold preview, route interface, adviser.
- 1d: browser spec.
- 2: works railway.
