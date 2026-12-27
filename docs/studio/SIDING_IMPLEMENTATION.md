# Private sidings and works railways: what is built

State of branch `studio/siding`, cut from the integrated state (junctions, station growth, works on graded benches). Amounts are whole units of the region's currency.

## What the player can do

- Open the card of a heavy works (click the building on the map, or pick it in the list under "Züge & Linien") and read one button: "Gleis anschließen · 90.705 £". Under it the card says what is built and where trains can run from there.
- Click it once. The planned branch lies on the map as a gold band, with turnout and loading track. Nothing is bought yet.
- Click "Jetzt bauen". Turnout, branch, loading track and buffer stop are built in one step and charged as one ledger line.
- Use the works as a stop. It stands in every stop list as "Stahlwerk (Anschlussgleis)", with a works icon in the route draft. A train loads and unloads there straight from and into the works' store, 240 units per stop and cargo. No passengers, no mail.
- Click "Güterzug einrichten" on the same card instead. The game buys the cheapest engine and up to four wagons that fit the works' cargo, makes the shuttle to the nearest station the works trades with, and sends the train off.
- Watch the works railway. At a steelworks with its rolling mill a small tank engine moves a ladle car and two ingot cars along the fronts while the works produces. It stands when the works stands, and goes on from the same place when the works starts again.
- Read why a siding is not offered: "Im Umkreis von 900 m liegt kein Gleis.", "Das Werk liegt zu hoch über der Strecke oder zu tief darunter.", or the turnout sentence of the track tool.
- Load an older company. Nothing changes there until a siding is built.

The guided first ride shows none of this.

## Which works

| Works | Loading track | Works railway |
|---|---|---|
| Steelworks | along the fronts of furnace and rolling mill, or behind the furnace | yes, where the rolling mill stands |
| Colliery (Tyne) | in front, or behind | yes, once it has its siding |
| Iron mine (Rhine), quarry | in front only: rock behind | no |
| Brickworks | in front, or behind | no |
| Sawmill | in front, beyond the lumber stacks, or behind | no |
| Export harbour, coal wharf | along the goods shed of the yard | no |
| Cement works | registered; the simulation has no cement works yet | registered |

The Tyne iron mine has no works model, so it has no rail side and gets no siding.

Sawmill: the design gives it a siding from level 2. Levels are not simulated, so every sawmill may have one. A sawmill with a siding is drawn as the large steam mill (the level 2 model), which has room for a loading track.

## Numbers

Siding prices, as the game quoted them in the fixtures. The price is one turnout (12,000) plus track at the normal rates, loading track included. No base fee.

| Works | Length | Price | Trains from there reach |
|---|---|---|---|
| Sundvik sawmill, Norway opening line | 448 m | 124,960 | Granli, where the forest loads |
| Colliery, Tyne opening line | 794 m | 160,529 | North Shields |
| Brickworks, Tyne opening line | 755 m | 127,392 | Newcastle |
| Export harbour, Tyne steel line | 692 m | 116,855 | Sunderland |
| Steelworks, Tyne steel line | 456 m | 90,705 | the halt east of Sunderland |

Freight per stop and cargo: 80 at a halt, 160 with a goods shed, 240 at a private siding.

A steel line with and without the siding, 360 days with the real simulation (`tools/siding-economics.ts`). Tyne: one engine and six stake wagons (210 units) carry steel from the steelworks to the export harbour, 11 km. Coal and ore for the furnace and oil for the harbour are topped up daily in both runs, so the works makes 16 units of steel a day and the harbour ships as much. The train takes about a month for a round trip, so the store at the works is always fuller than one stop takes.

| | Without siding | With siding |
|---|---|---|
| Stops | harbour halt, Sunderland halt (covers the works) | harbour halt, east halt (turn), loading point |
| Largest load at the works | 80 | 210 (the whole train) |
| Calls at the works | 15 | 12 |
| Steel delivered | 1,120 | 2,310 |
| Freight revenue | 144,222 | 336,405 |
| Result of the company after upkeep and running costs | -139,257 | +48,156 |

Revenue is 2.3 times as high. The siding cost 90,705 and earns 187,412 more a year: it has paid for itself after 174 days. On a short line, where a train calls every few days, the store never holds more than 80 and the siding changes nothing about the load.

Rhine: on the opening line every heavy works stands some 80 m above the track in the gorge. The game answers "Das Werk liegt zu hoch über der Strecke oder zu tief darunter." there. A siding becomes possible once a line climbs to the works.

Tyne steelworks: its rail side looks into a gully. A branch from the north would need a bridge, which a siding may not have. With a line south of the works the game lays the loading track behind the furnace.

## Rules

| Rule | Value |
|---|---|
| Loading track | 140 m, straight, at the rail side of the works at the distance in `src/content/sidings.ts`; behind the works where the front cannot be reached; it falls at most 1.2 % |
| Where the branch starts | the nearest stretch of open line within 900 m, tried every 90 m for 630 m both ways, and any free rail end within 900 m |
| Branch | staked out as arc, straight, arc with 200 m, then 140 m radius, or as one easy bend; fitted by the alignment solver, given a profile along the ground, certified and priced like any line; ground only, 1,600 m at most |
| Which branch wins | the one whose trains reach a station the works trades with, then the cheapest; the front before the back |
| Loading point | a station of class `works-siding`: no catchment, no building, upkeep 15 a day, platform length 140 m |
| Dispatcher | the loading track is a waiting place of its own length; a train holds it while it stands |
| Trains | reach the loading point from the side the turnout faces. A train for the other side runs on to the next station and turns there: the stop list then names that station in between |
| Works seat | saved with the loading point; the works stays there whatever is built later |
| Works railway | along the level front of the works; at least 44 m of level ground; rake at 2.4 m/s, 16 s rest at each end; one more wagon at level 2 |

## Schema 17

`schemaVersion` 17, `gameVersion` 0.17.0. The migration from 16 changes only the two version fields. New is the station layout `works-siding` with `industryId`, `stopNodeId`, `throatNodeId`, `edgeIds`, `usableLengthM`, `turnoutNodeId`, `seat` and `builtYear`; see `SAVEGAME_FORMAT.md`. The works railway is not saved.

Command: `connectSiding {industryId, curves, from, expectedRevision, quotedCost, rulesVersion}`. The last curve must be the loading track of that works; the handler quotes again and refuses a stale revision, a changed price, a works that has its siding, and too little cash.

## For the adviser

```ts
sidingProposal(state, terrain, industryId):
  {ok:true; industryId; seat; curves; from; lengthM; loadingLengthM; turnouts; turnoutCost; trackCost; cost; limitPerStop:240; reaches:Id<'station'>[]}
  | {ok:false; reason:SidingRefusal}
sidingServiceStops(state, loadingPointId): Id<'station'>[] | null
```

Both live in `src/application/siding.ts`. A proposal takes 100 to 650 ms and is kept per railway revision.

`advise` has the finder `connect-siding`. It speaks when a works left 120 units or more behind at its halt in ten days and has more in store than a stop takes ("Anschlussgleis Sägewerk Sundvik: In 10 Tagen blieben 150 Einheiten liegen. Ein Anschlussgleis lädt 3-mal so viel pro Halt"), or when a heavy works beside the line has no station at all. Its action is `{type:'connect-siding', industryId}`; the interface opens the works card with the gold preview.

## New models

Authored in Blender by `tools/blender/generate_works_railway.py`: boxes and tubes, one material, one 128 px atlas of plain colours (64 px for the far level). In the Norway pack, shared into Rhine and Tyne.

| Model | Near | Far |
|---|---|---|
| `shared-works-shunter-1900` (0-4-0 saddle tank) | 1,246 triangles | 262 |
| `shared-works-ladle-car` | 476 | 86 |
| `shared-works-ingot-car` | 482 | 86 |
| `shared-works-tub-wagon` | 392 | 66 |

`worksShunters` in `src/rendering/works/works-railway.ts` is the list of engines by year; a diesel shunter for 1960 is one more entry.

## Cost of the views

Measured in `tests/browser/works-siding.spec.ts` at preset high, main pass, at the Tyne steelworks with siding and works railway.

| View | Main draw calls | Triangles | Of that the works |
|---|---|---|---|
| close (70, 45, 85) | 168 | 1.44 to 1.46 million | 12 calls, 30,578 triangles |
| mid (-230, 150, 260) | 95 | 0.65 million | 9 calls, 9,742 triangles |
| yard (-40, 30, 60) | 70 | 0.63 million | 12 calls, 30,578 triangles |

The works budget is raised from 10 to 14 draw calls. The railway adds two: one mesh for all the track of a site and one for the whole rake. The other ten were there before.

The rake is one rigid mesh per works. While it moves it gets one matrix a frame; standing, or on the low tier, it gets none.

## Pictures

From `tests/browser/works-siding.spec.ts`, reduced copies in `docs/studio/siding/`: `card-1440.jpg`, `card-1210.jpg`, `preview-gold.jpg`, `siding-whole.jpg`, `siding-loading-track.jpg`, `siding-turnout.jpg`, `siding-buffer-stop.jpg`, `card-connected.jpg`, `route-stop-list.jpg`, `train-loads-at-works.jpg`, `shunter-0s.jpg`, `shunter-2s.jpg`, `shunter-stalled.jpg`, `shunter-low-tier.jpg`, `works-railway-whole.jpg`, and the review sheets of the four models.

## Where it differs from the design and the brief

- No base fee of 25,000: the price is turnout plus track.
- The sketch planner does not search the branch. It follows a drawn sketch, and between two fixed directions a few hundred metres apart it found nothing. The siding stakes out its own line and uses the same alignment solver, certificate and quote as every other line.
- The loading track may lie behind the works. Without that the Tyne steelworks could not be connected.
- One length of loading track for all works, 140 m.
- A works stays served by a station that covers it. The siding is a second, larger way to load.
- Works railway track is its own flat mesh in the colours of the game's track, not the track renderer itself: that one costs three or more draws per piece.
- The works budget is 14 draw calls instead of 10.
- A colliery counts as large enough for a works railway when it has its siding; levels are not simulated.
- A click on a works building opens its card. Until now the card opened only from the list.

## Not built

- Loans for sidings. The bank's plan holds a track build and a train; a siding would be a third kind of plan.
- Removing a siding.
- A second loading track, or a connection facing both ways. A train from the far side turns at the next station.
- Works railways for quarry with cement works and for the big sawmill.
- A diesel works shunter for 1960.
- Smoke from the shunter's chimney, turning wheels.
- A loading ramp or crane at the loading track.
- A name for a halt without a town: the card says "station 173".
