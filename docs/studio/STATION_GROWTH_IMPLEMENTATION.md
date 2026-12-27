# Station growth and level crossings: what is built

State of branch `studio/station`, slice S1 of `NETWORK_AND_INDUSTRY_DESIGN.md` plus level crossings. Amounts are whole NOK.

## What the player can do

- Accept a card. When trains have waited for a platform, one card appears: "Granli braucht ein zweites Gleis. Züge standen in 10 Tagen 8 Stunden vor dem Bahnhof." It has the price on its button, "Auf der Karte zeigen" and "Nicht jetzt". Nothing is bought without the click.
- See the second track: a throat turnout on the approach, a track 4.5 m beside the first on the side away from the building, a narrow side platform, a buffer stop at a terminus and an exit signal for each track.
- Stand two trains side by side. A train whose platform track is taken is sent to the free one. A train bought while another stands on track 1 is delivered to track 2. An idle train no longer blocks a running one.
- Add a goods shed from the station card ("Güterschuppen · 40.000 NOK"). The card then reads "Fracht pro Halt: 160 Einheiten".
- Get a level crossing. A town cut in two shows "Die Bahn teilt Granli: 6 Häuser haben keinen Weg zum Bahnhof." with "Bahnübergang für 1.500 NOK bauen". A line built through a town gets its crossings with it; the route review names them and their price first.
- Find the same offers on the station card and in the adviser's list.
- Load an older company: every station keeps its single track.

The guided first ride shows no card, no station offers and builds no crossing.

## Numbers

| Thing | Value |
|---|---|
| Second track at a halt of the opening line | 94,000 to 100,000 (25,000 base, 12,000 turnout, the rest track and earthworks) |
| Freight per stop and cargo | 80, with goods shed 160 |
| Goods shed | 40,000, upkeep 30 a day; served industries store 200 more |
| Level crossing | 1,500 |
| Card for a second track | 400 ticks of waiting for a platform in 10 days, or a town of phase 3 with two trains calling |
| Card for a goods shed | 120 units left behind in 10 days |

Level crossings and reachable doors:

| Place | Before | After one crossing |
|---|---|---|
| Granli, preview company, in the game (15 houses) | 9 with a path, 6 without | 15 with a path, 0 without |
| Granli, preview company, day-one plots in the Node test (8 placed) | 2 with a path, 6 without | 8 with a path |
| St. Goar, no railway at all | 15 with a path, 39 without | not a railway matter: the 39 have no path before any track exists, and no street meets the first line there |
| Boppard, first Rhine line | 39 of 39 placed houses with a path, one street cut | the street stays whole; no door changes |

## Cost of the views

Measured in the browser journeys at preset high, main pass only (budget: 300 calls, 2.0 million triangles).

| View | Main draw calls | Triangles |
|---|---|---|
| Granli with second track, throat turnout, two exit signals, goods shed and two trains | 190 to 197 | 1.44 to 1.45 million |
| Passing loop in the forest with two turnouts, two signals and two trains | 116 | 2.00 million |

The loop view is a free camera over dense forest and sits at the triangle limit without the loop; loop track, turnouts and signals add about 15,000 triangles. All turnouts of a railway share three instanced meshes, all signals two or three, all level crossings four.

On the low tier the turnout timbers, the second track and the signals are rebuilt in the plain look when the tier changes (`station-throat-low.jpg`, `two-track-station-low.jpg`).

## Pictures

From `tests/browser/station-growth.spec.ts`, reduced copies in `docs/studio/station-growth/`: `card-1440.jpg`, `card-1210.jpg`, `card-preview.jpg`, `two-track-station.jpg`, `station-throat.jpg`, `two-trains-side-by-side.jpg`, `station-card-1440.jpg`, `station-card-1210.jpg`, `goods-shed.jpg`, `crossing-card-1440.jpg`, `crossing-card-1210.jpg`, `crossing-before.jpg`, `level-crossing-close.jpg`, `level-crossing-wide.jpg`, and the two low-tier pictures.

## Rules

| Rule | Value |
|---|---|
| Track 2 | 4.5 m from track 1, on the pad, on the side away from the building; it runs 35 m past each platform end where the approach allows (then 20, 10, 0, or further out: 60, 90, 130) |
| Throat | Standard turnout on the approach; through track where both ends of the station are connected, bay with buffer stop where one is |
| Approach | Ground only, radius at least 110 m, grade at most 2.0%; the new track itself at least 85 m radius; no train within 30 m of the turnout |
| Track choice | A train heads for track 1; when its request is refused because that platform track is taken and another one at the same station is free, its path is changed to that one |
| Parked train | A train that has not started and cannot leave stays at its stop |
| Freight limit | Per stop and cargo, arrival and departure together; what a train had room for and could not load is counted once |
| Level crossing | See `docs/world/SETTLEMENT_NAVIGATION_CHECKPOINT.md` |

## For the adviser

Pure functions in `src/simulation/station-advice.ts`:

```ts
stationTrackBenefit(state:Readonly<GameState>,terrain:Terrain,stationId:Id<'station'>):
  {stationId;platformWaitTicks10d:number;trainsCalling:number;tracks:number;option:'track'|'bay'|null;cost:Money;reason:StationTrackRefusal|null}
freightLeftBehind(state:Readonly<GameState>,stationId:Id<'station'>):
  {stationId;units10d:number;handled30d:number;limitPerStop:number;nextModule:'goods-shed'|null;nextLimitPerStop:number;cost:Money}
stationSuggestions(state:Readonly<GameState>,terrain:Terrain):StationSuggestion[]
```

`src/simulation/advisor.ts` has three new finders: `build-loop` (from `lineDelay` and `passingLoopProposal`), `expand-station-track` and `add-freight-module`. Each carries a cautious monthly gain where one can be worked out, or the `.plain` sentence with the price where not, and the bank's view through the existing `funding` check. Their actions are `{type:'build-loop', routeId}` and `{type:'expand-station', stationId, option}`; the interface answers them through `src/ui/advisor-actions.ts` by showing the loop or the station offer with its price.

The bank does not sign loans for these yet. Its plan type holds a track build and a train; a loop or a station expansion would need a third kind of plan.

## Where it differs from the design

- The layout kind stays `single-platform` with optional `tracks` and `freight` (decision S1).
- Only track 2 is built. Tracks 3 and 4, the freight yard, the private siding and platform lengthening are S2.
- A second track costs about 95,000 to 100,000, not 85,000.
- Tracks are not fixed to a direction in a through station; the dispatcher takes the free one.
- The approach rule is looser than for turnouts on the open line (decision S6).
- The card for a second track uses 400 ticks of waiting, not 600: with one train held by an idle one, two visits in ten days are the evidence.
- The goods shed is the pack model placed past the platform end on the building side. Ramp and crane are not placed.
- A level crossing may lie inside the stretch a later second track uses. The crossing deck is then drawn for the first track only.

## Not built

- Loans for loops and station expansions.
- Gates or lights that close for a train; the warning cross stands open.
- A second deck where a crossing meets two tracks.
- Signals from the pack models with the works animation hook; signals stay behind `createSignals` in `src/rendering/turnout-mesh.ts` until `work-motion.ts` is on main.
