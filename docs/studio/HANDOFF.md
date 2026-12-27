# Studio handoff — state on 2026-12-27 (pause for travel)

Work happens in `~/RailFrontierStudio` (not in iCloud Documents, not in /tmp). Every branch below is on GitHub.

| Branch | Content | State |
|---|---|---|
| `main` (7799e6a) | playable: first ride, graphics, tunnel view, ground-first planner, growing towns, streets, bank + adviser, junctions/loops, animated works (old models) | pushed |
| `studio/integration` | main + station growth (2nd track, goods shed, level crossings) + review gallery (`gallery.html`) | pushed, not on main |
| `studio/stabilize` | integration + performance work: cheaper low tier, reflection skip/stand-in, chunked terrain, faster session start, loading indicator, guards | pushed; full browser suite not yet green twice; GPU capture needs lid open |
| `studio/art4` | art audit: authored works/harbour/site/era models, mill race, rolling mill | pushed |
| `studio/works2` | stabilize + art4 + works siting without plateau, brook for the water mill, legacy assets retired | pushed; browser evidence in progress |
| `studio/art5` | works2 + fixes for the owner's 13 gallery notes | in progress |

Order to finish: works2 evidence → art5 → merge (stabilize, station, works2, art5) → full browser suite twice + GPU capture with the lid open → main.

Open owner requests after that: farms/cooperative, harbour economy and fishing, quarry/cement, industry eras, station tracks 3–4 and freight yard, level-crossing gates, Rhine street planner cost, lazy model loading.

Servers: game `npm run dev` on 5173 from `rf`; gallery at `/gallery.html` (second source expects an asset server on 5174 from the art worktree).
Higgsfield balance: 559 credits.
