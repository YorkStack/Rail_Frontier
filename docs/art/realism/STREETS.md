# Streets and footpaths

Towns draw their streets from two inputs: the checked corridors of the road planner and the game year. The planner (`src/world/`) decides where a road runs and how wide it can be. The renderer (`src/rendering/town/roads-*.ts`) decides what it looks like.

## Where streets run

| File | Job |
|---|---|
| `src/world/village-road-seeds.ts` | The streets each region wishes for, and the style of its towns |
| `src/world/street-curves.ts` | Turns a checked line into a bending street and measures its free width |
| `src/world/settlement-paths.ts` | Lays seeds, side lanes, door paths, station streets and short cuts |
| `src/world/road-look.ts` | Era of each road and the look of each era |

The planner works in a fixed order: main street, other seeds, lanes to houses the streets miss, doors, stations, late houses, short cuts. A later house gets its own path. It moves an older street only if it stands on that street's ground.

- Norway: the main street follows the rows of houses. Granli keeps one farm lane that wanders between the yards.
- Middle Rhine: a narrow main street along the terrace, with short lanes forking off on both sides.
- Tyne and Wear: a bent old main street and two nearly parallel terrace streets, turned away from the main axis.
- Arizona: a surveyed grid with uneven blocks. A wagon road leaves its south end at a slant, and tracks lead out to the ranches.

Door paths slant toward the town centre, because the planner counts part of the remaining walk when it picks the place where a path joins a street. Old streets in Norway and on the Rhine run straight for 60 m at most.

If a railway cuts a town in two, the hub stays on the station's side. Streets on the other side are still drawn. They are listed in `islands`, outside the navigation graph, and their houses stay `blocked`.

## Eras

| Era | Main street | Lanes | Footpaths | Lamps |
|---|---|---|---|---|
| 1900 | Setts with earth shoulders; earth in Arizona | Earth with wheel ruts and puddles | Trodden earth | Gas |
| 1930 | Setts, tar in Norway, gravel in Arizona; kerbs and slabs | Gravel | Gravel | Masts with enamel shades |
| 1960 | Patched asphalt, slab pavements, worn centre line | Asphalt | Slabs | Concrete columns |
| 1990 | Smooth asphalt, lines, cycle lane, parking bays, brick pavements | Asphalt | Brick | Steel masts |

Granli's lanes never get paved. `roadEra(roadId, {year, roadEras})` returns the era of one road. The main street changes first (from 1914, 1948 and 1972) and the last lane follows by 1926, 1960 and 1984. `roadEras` overrides the year for single roads.

Road ids are `town:1:main`, `town:1:lane:<house id>`, `town:1:door:<building id>` and `town:1:station:<station id>`.

## How they are drawn

Each town is one mesh: a grid of about 1 m that lies on the terrain. Every vertex stores its distance to the nearest road edge, the position along and across the road, and the surfaces that meet there. The shader draws edges, ruts, kerbs, pavements and lines from those numbers. Junctions therefore have no overlapping ribbons, and an asphalt street can meet a gravel lane without a seam.

Textures are generated in code: six layers of 256 x 256 for a 3 m tile.

Weights must be clamped before they are normalised (`rdShares`). At partly covered pixels they are extrapolated and can turn negative, and one such pixel is bright enough to bloom.

Lamps, picket fences (Norway) and hedges (Rhine, Tyne) add two draw calls per town. They are off when the ground cover tier is off or low, and hidden beyond 900 m.

The mesh is rebuilt when the railway, the terrain, a town or a road's era changes. While towns modernise, the renderer checks every third year.

## Limits

- On ground this uneven, the Bacharach streets climb in tight bends. The houses there stand on separate terraces.
- Planning the Rhine takes about 1.2 s after a railway change (0.8 s with the old planner). The other regions take 50 to 230 ms.
- Paths added while a town grows come from the town layout as straight lines. One that two or more neighbours join is drawn as a lane.
- Ground cover does not know the streets in `islands`, so grass tufts can stand on them.
- There are no footbridges or zebra crossings.

## Pictures

![Sundvik](streets/sundvik-eras.jpg)
![Granli](streets/granli-eras.jpg)
![Boppard](streets/boppard-eras.jpg)
![Newcastle](streets/newcastle-eras.jpg)
![Red Mesa](streets/red-mesa-eras.jpg)
![Street networks from above](streets/networks.jpg)
![Village views](streets/village-views.jpg)
![Close views and grown towns](streets/close-and-grown.jpg)
