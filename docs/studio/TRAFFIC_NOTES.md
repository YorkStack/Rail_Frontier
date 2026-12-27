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

- Read the contract and the street planner. Notes started.

## Next

1. Plan module and Node tests.
2. Simulation step and Node tests.
3. Renderer, shader, hook into FjordRenderer.
4. Level crossings.
5. Tram line.
6. Probe, browser spec, pictures, budgets.
