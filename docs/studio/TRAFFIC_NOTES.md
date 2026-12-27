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

- Plan, timetable and simulation in `src/world/traffic-*.ts`; 15 Node tests in `tests/traffic.test.ts` pass.
- Renderer in `src/rendering/traffic/` (one draw per model and level, wheels, legs, paint, tram bend, dither fade in the vertex and fragment shader), hooked into `fjord-renderer.ts` (construction, `setWorld` in `addVillageRoads`, `update`, `dispose`). Graphics technique `traffic`.
- Seen in the browser (Norway preview company, Fjellhavn): 1900 carriages and carts moving, 1930 cars, lorry and electric tram with masts and wire, 1960, 1990 with the articulated tram bending. Traffic cost there: 7 to 9 calls, 18,000 to 22,000 triangles. No console errors.
- Level crossings: closed flags from train positions, warning distance grows with game speed; probe `forceCrossing`, `setPhase`, `setYear`, `showRoutes`, `nearestTrainM`.
- Rules that stayed: timetable plus a bounded delay; leader gap on the same directed stretch; give way at junctions; do not enter a junction or crossing that cannot be left; vehicles that meet in a narrow street pull aside; one bus or lorry at a time in most towns.
- Tried and dropped: waiting at the mouth of a narrow street (gridlock), a single tram track in the middle of the street.

## In progress

- `tests/browser/street-traffic.spec.ts` is not written yet. Planned: Norway 1900 moving and years via `setYear`; Granli crossing (click `#growth-card .growth-build`, `setPhase(3)`, `forceCrossing`, then a real train at speed 4); Tyne tram and left-hand traffic; tiers low and medium; session switch via `probe.adopt`; budgets by `traffic.show(false)` difference.
- The last build in `dist/` is older than the last three source edits (`nearestTrainM`, standing-train rule, station calls). Rebuild with `npm run build:test` before looking.
- A queue at the Granli crossing with a passing train has not been seen in a picture yet. The scratch scripts for it are in `artifacts/scratch/` (ignored by git): `shot.ts`, `era.sh`, `crossing.js`.

## Next

1. Write and run the browser spec; fix what it finds.
2. Pictures to `docs/art/realism/traffic/` (at most 10, 350 KB each): street in 1900, 1930, 1960, 1990 (two frames), crossing with queue and train, tram with masts and wire, routes from above (`traffic.showRoutes(true)`), Tyne.
3. Check window glow of vehicles after the rebuild (factor is now 0.16), rails on dark tar, Tyne left-hand traffic, low tier.
4. `npm run check`, `npm test`, and the specs graphics-villages, works, station-growth, first-ride, tutorial, session-switch, graphics-regression on port 5196.
5. Final numbers for budgets in Newcastle (phase 4 with tram), the worst case.

## Known failures and limits

- Not run since the renderer was added: full `npm test` and every browser spec. `tsc` passes, `tests/traffic.test.ts` passes.
- Two vehicles that meet where the houses stand closer than both are wide (3.4 m pinches) overlap for a moment: under 3 % of the time for the worst pair of a town in the Node runs, more for the 26 m tram of 1990 (the measure treats it as straight).
- Trams change direction at the end of the line by fading out and in on the other track. Rails are drawn in code (two steel strips per track), not with `tram-track-straight`.
- Doors of the 1960 and 1990 buses and trams are on the wrong side on the Tyne; nothing is mirrored.
- With the phase override in Granli, several carriages queue at the station forecourt.
