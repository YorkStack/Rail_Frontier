# Street traffic: working notes

Branch `studio/traffic`, worktree `~/RailFrontierStudio/rf-traffic`. Street traffic is scenery: no income, no saved state. The tram is scenery too.

## Design

- `src/world/traffic-catalogue.ts`: the vehicles, their size, speed class, years and paint.
- `src/world/traffic-network.ts`: drivable street graph of one town and the lane paths of routes.
- `src/world/traffic-plan.ts`: routes, trips, parked vehicles and the tram line of one town. Pure, from town id, seed, year and phase.
- `src/world/traffic-sim.ts`: where each vehicle is. A timetable gives the position as a function of time; a vehicle may fall behind it (level crossing, junction, slower vehicle ahead) and is back on time when it leaves town or waits at a stop.
- `src/rendering/traffic/`: instanced drawing, one draw per model and level, motion in the vertex shader.

Clock: the work clock (`rfWorkTime`): game time, at most twice real time, still while paused.

## Done

- Merged `origin/studio/integration` (2505d22: private sidings, works railway, schema 17) without conflicts. `tsc` passes, `npm test` 513 of 513, `npm run validate:assets` exits 0.
- Plan, timetable and simulation in `src/world/traffic-*.ts`; 15 Node tests in `tests/traffic.test.ts`.
- Renderer in `src/rendering/traffic/`, hooked into `fjord-renderer.ts` (construction, `setWorld` in `addVillageRoads`, `update`, `dispose`). Graphics technique `traffic`.
- `tests/browser/street-traffic.spec.ts`, four tests: Norway by era with budgets, Tyne left-hand traffic and tram towns, tiers and session switch, level crossing closed by hand.
- Level crossing with a real train, seen once in the browser: a carriage waited in front of the rails while the train came, nothing stood on the rails, and it crossed afterwards. The spec does not wait for a real train (it took 400 s to get a vehicle and a train there together); it closes the crossing through the probe.
- Pictures in `docs/art/realism/traffic/` (8).

## Budgets measured by the spec (traffic alone, main pass)

| Town | Calls | Triangles |
|---|---|---|
| Fjellhavn 1900 | 1 to 3 | 2,757 to 5,596 |
| Fjellhavn 1930 to 1995, with tram | 5 to 8 | 5,922 to 18,044 |
| Newcastle 1900 to 1995, phase 4 with tram | 6 to 9 | 7,467 to 22,412 |

Limit: 14 calls and 45,000 triangles. Whole views stayed at 47 to 104 calls and under 1.27 M triangles.

## Rules

Timetable plus a bounded delay; leader gap on the same directed stretch; give way at junctions; do not enter a junction or crossing that cannot be left; vehicles that meet in a narrow street pull aside; one bus or lorry at a time in most towns. Right-hand traffic, left on the Tyne. Clock: the work clock (game time, at most twice real time, still while paused).

## Next

1. Rails are hard to see on setts and tar; consider the artist's `tram-track-straight` where the street is wide enough.
2. A picture of the routes from above (`traffic.showRoutes(true)`) and a picture at tier low.
3. Trams turn at the end of the line by fading; a loop or a crossover would be better.
4. Station forecourt: wait longer after a train has arrived (not done).

## Known limits

- Two vehicles that meet where the houses stand closer than both are wide (3.4 m pinches) overlap for a moment: under 3 % of the time for the worst pair of a town in the Node runs, more for the 26 m tram of 1990 (the measure treats it as straight).
- Rails are drawn in code (two steel strips per track), not with `tram-track-straight`.
- Doors of the 1960 and 1990 buses and trams are on the wrong side on the Tyne; nothing is mirrored.
- With the probe's phase override in Granli, several carriages queue at the station forecourt.
- The tram cuts across a grass corner at the junction beside the station road in Fjellhavn.
