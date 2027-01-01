# Events for Rail Frontier: wear, maintenance, accidents, natural hazards

The owner wants the railway to become a living thing that needs care and can be hit by misfortune: wear and maintenance, a railway works (Bahnwerk, a depot/workshop for repairs and servicing), accidents and natural disasters, from a tree on the line after a storm, a flood that tears down a bridge or fills a tunnel, to fire and lightning. Events must feel like occasional, fair challenges, not like a regular tax and not like dice the player cannot answer.

## The game, in short (read the repository for more; change nothing in it)

Repository: ~/RailFrontierStudio/rf (read-only for you). Useful: docs/studio/EXPANSION_DESIGN.md (long-term design, diagnosis), ECONOMIC_CONTRACT.md, docs/studio/HANDOFF.md, src/domain/model.ts and src/domain/operations.ts (what a train, a track edge, a span, a station store), src/simulation (systems, trains, station service, town growth, calendar, advisor), src/content (vehicles by era 1900-1990, track classes, regions norway / rhine / tyne / arizona).

Facts that matter for events:
- Browser game, 3D landscape, one human player, no rival yet. Three regions with real terrain: Norwegian fjords (snow, forest, cliffs), Middle Rhine (river, vineyards, steep banks), Tyne coast (coal, steel, harbour), plus an Arizona study. Eras 1900 to 1990; a year has 360 or 60 game days.
- Deterministic fixed-tick simulation (20 ticks a second): every random outcome must come from a seeded generator stored in the save, so that a loaded game continues identically. No wall-clock randomness.
- Track consists of edges with spans: ground, cutting, embankment, bridge, tunnel; level crossings, turnouts, passing loops, stations with one or two platform tracks, works sidings. Trains have `ageDays` and `condition` stored but no rule reads them yet. Single-track lines with block reservations: one blocked section stops everything behind it.
- Economy: fares and freight per km; upkeep per day for track, stations and trains; a bank with project loans; an adviser that gives hints with figures. After the first two years money is plentiful (this is being rebalanced).
- Graphics budget is tight: effects must be cheap (a marker, a tinted span, a few instanced props, smoke particles that exist already for chimneys and locomotives). No new dependencies.
- The player is often a beginner. Blind playtests show: players press the offered button and get lost as soon as something unexplained happens.

## What a good event is

1. It creates a railway decision: reroute, hold, repair now or cheaply later, insure or risk, build the second track or the stronger bridge, keep a relief engine, station a repair gang. "Pay X, continue" is not a decision.
2. It is fair: the risk was visible beforehand (an old bridge, a river in spate, a worn engine, a dry summer), there was a way to prepare, and there is a way to answer. The player should think "I could have seen that coming" or "good that I had the works nearby".
3. It is rare and irregular enough to be a story ("the winter the Granli tunnel flooded"), and it never stacks so that a beginner loses the company to bad luck in the first years.
4. It is told well: where, what, why, what it costs, what the choices are, in two sentences on a card with a button that shows the place.
5. It belongs to its region, season and era (avalanche in Norway, river flood on the Rhine, sea fog and pit subsidence on the Tyne, flash flood and heat in Arizona; boiler trouble in the steam age, overhead-line faults after electrification).

## Original work only

Invent from railway history and common sense. Do not copy the events, names or texts of any commercial game.
