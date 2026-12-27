# Works siting: working notes

## Done
- Works grounds are graded by cut and fill for new companies (`works-bench` terrain operation, `src/world/works-ground.ts`, tests in `tests/works-ground.test.ts`). Old saves keep the plinth.
- Seen by eye: Rhine steelworks front, rear, side, grazing (benches, no wall); Tyne pair on one level. Images here; `*-before.jpg` are the plinths.
- Browser specs passed on 5195: works, regions, region-opening, graphics-regression, session-switch, first-ride, construction, tunnel-view.
- Docs: SAVEGAME_FORMAT.md, DECISIONS.md D24, ../WORKS.md.

## Open
- No retaining wall for tight spots: the search keeps room for the slopes instead.
- Sundvik race pond still stands on the bank of its model; Norway gets no bench.
- A track the player lays across a bench makes the works move off it; the planner does not refuse it.
