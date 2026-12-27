# Branches and passing loops: what is built

State of branch `studio/net`, slices N1a and N1b of `NETWORK_AND_INDUSTRY_DESIGN.md`. Amounts are whole NOK.

## What the player can do

- Start or end a drawn route on any open line. A diamond marks the place; it slides up to 60 m to the nearest spot where a turnout fits and says why ("Zu nah am Bahnhof. Eine Weiche braucht 80 m Abstand."). The review names the turnout and its price ("Darin enthalten: 1 Weiche für 12.000 NOK").
- Build a passing loop with "Ausweiche bauen" in the track tool, or in the railway office when a second train is about to share a line. The first click shows the loop in gold on the map with its price, the second builds it.
- Run two trains on a single line with a loop. They take different tracks by direction and cross in the loop.
- Read why a train waits, in the office, the train list and the train card: "Wartet in der Ausweiche Sundvik Südost auf Zug 44".
- Load an older company and keep playing. Two trains on a line without a loop still run.

The guided first ride shows none of this: the snap marker and the loop offer stay off while the lesson is active.

## Income on the Sundvik to Granli line, 360 days, recommended train

Measured with the real simulation (`tests/net-fixture.ts`, town growth on, no freight). The loop cost 55,821; a train costs 180,000.

| Setup | Revenue | Running cost and upkeep | Operating profit | Passengers |
|---|---|---|---|---|
| 1 train | 630,429 | 145,716 | 484,713 | 11,315 |
| 2 trains, no loop | 585,047 | 238,774 | 346,272 | 10,360 |
| 2 trains, loop | 833,089 | 261,255 | 571,834 | 13,715 |
| 3 trains, loop | 814,155 | 351,079 | 463,076 | 13,571 |

Two trains with a loop earn 32% more revenue and 18% more profit than one train. The extra 235,821 (loop and train) pays back in about 2.7 years. A third train does not pay on this line: the towns do not have the passengers.

## Rules

| Rule | Value |
|---|---|
| Turnout templates | `T190`: radius 190 m, 1:9, branch 40 km/h, 12,000. `T300`: radius 300 m, 1:12, 60 km/h, 18,000 (regional and main line) |
| Turnout piece | An arc, then straight until the two tracks are 4.5 m apart (about 51 m for `T190`). It follows the host line's grade |
| Host line at a turnout | Ground only, radius at least 300 m, grade at most 2.5% and change of grade at most 0.3%, 80 m from a station, 50 m from another turnout, no train within 60 m plus its length |
| Passing loop | Second track at 4.5 m, usable length = shortest platform of the route + 20 m (at least 110 m), host grade at most 2.0%, both sides tried and the cheaper one taken |
| Waiting places | Platform tracks and loop tracks. A train reserves from where it stands to the next one that fits it, all or nothing |
| Order | Longest wait first, then train ID |
| Capacity of a route | Waiting places minus one |
| Breaker | After 200 ticks, when the trains in a group can never move again, the lowest ID may pass the train in its way |

## For the adviser

Both functions are pure and live in `src/simulation/dispatch-stats.ts`.

```ts
lineDelay(state:Readonly<GameState>):{
  routeId:Id<'route'>;trains:number;capacity:number;heldTrainHours30d:number;
  worstSection:{from:Id<'node'>;to:Id<'node'>;lengthM:number;edgeId:Id<'edge'>;edgeDistanceM:number}|null;
}[]
passingLoopProposal(state:Readonly<GameState>,terrain:Terrain,routeId:Id<'route'>):
  {edgeId:Id<'edge'>;edgeDistanceM:number;side:1|-1;usableLengthM:number;cost:Money}|{reason:TurnoutRefusal|'no-route'}
```

`heldTrainHours30d` counts game hours (a day has 24). The proposal is the argument of a `buildPassingLoop` command with `quotedCost: cost`, `expectedRevision` and `rulesVersion` added. `refusalMessage(reason)` in `src/ui/branch-planning.ts` gives the sentence for a refusal. `passingLoopProposal` quotes earthworks and takes some tens of milliseconds; cache it per railway revision.

## Pictures

From `tests/browser/branch-and-loop.spec.ts`, reduced copies in `docs/studio/network/`: `turnout-close.jpg`, `turnout-frog.jpg`, `turnout-wide.jpg`, `branch-turnout.jpg` (turnouts on the ballast bed), `trains-cross.jpg`, `loop-preview.jpg`, `office-line-full.jpg`, `office-second-train.jpg`, `train-waits-in-loop.jpg`, `branch-snap.jpg`, `branch-refused.jpg`, `branch-review.jpg`.

## Where it differs from the design

- No `legacy` turnout records. Old junctions are simply nodes without the turnout mark.
- Turnout upkeep is part of the branch edge's cost record instead of a field on the turnout.
- Running direction in loops is fixed per track (main track A to B, new track B to A), not by right-hand or left-hand running.
- Loop usable length follows the shortest platform of the route, because that bounds the trains.
- Loop grade limit is 2.0% (design: 1.5%). The first Norwegian line climbs at 1.5% almost everywhere.
- Hold reasons are `line`, `platform` and `loop`. A train without a path or without overhead line is reported as before.
- Signals stand at the exits of loop tracks only.
- Two trains that meet almost on time do not stop: the one that arrives first slows down in the loop and gets the line as soon as the other is inside. A hold is reported only when a train comes to a stand.
- The office's note "a second train has to wait" now follows the route's capacity (`lineBusy` in `src/ui/finance-notices.ts`).

## Not built

- Removing a loop, wyes, loops on bridges or in tunnels, double track (N2 and N3).
- Station growth (S1). A through station still has one platform track.
- A loop offer card that appears by itself on the map; the offer sits in the office and the track tool.
- Loop names on the map overlay.
- Turnout parts do not follow a change of the graphics tier until the track is rebuilt.
