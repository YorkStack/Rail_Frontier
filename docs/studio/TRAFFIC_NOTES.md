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

- Plan, timetable and simulation (`src/world/traffic-*.ts`), 15 Node tests in `tests/traffic.test.ts`.
- Rules that stayed: timetable plus a bounded delay; leader gap on the same directed stretch; give way at junctions; do not enter a junction or a level crossing that cannot be left; vehicles that meet in a narrow street pull aside; one bus or lorry at a time in most towns.
- Tried and dropped: waiting at the mouth of a narrow street (gridlock around short stretches), a single tram track in the middle of the street (nothing can pass the car).

## Next

1. Renderer and shader in `src/rendering/traffic/`, hook into FjordRenderer (construction, update, dispose).
2. Level crossings: closed flags from the trains.
3. Tram: rails, wire, masts, stop signs.
4. Probe, browser spec, pictures, budgets.

## Known limits

- Two vehicles that meet where the houses stand closer than both are wide (3.4 m pinches) overlap for a moment. In the Node runs this is under 3 % of the time for the worst pair of a town, more for the 26 m tram of 1990.
- Trams change direction at the end of the line by fading out and in on the other track.
