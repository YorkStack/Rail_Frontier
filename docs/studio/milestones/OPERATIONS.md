# Milestones and commendations: building, operating, engineering, safety

Scope: the railway itself. Ranks and promotion rules, and the money, industry and town milestones with the difficulty levels, are in the two sister papers. Nothing here was run; conditions were written against the state the code keeps today (`src/domain/operations.ts`, `src/simulation/dispatch-stats.ts`, `src/rail/planner.ts`, `src/simulation/advisor.ts`) and against the wear, works and event designs in `docs/studio/events/`.

## 1. What the catalogue has to fix

Both red-team players said the same thing in different words: the five goals "complete by waiting", every toast reads "Saubere Arbeit", and the depth of the track planner (tunnels, bridges, grades, credit) is "a system I have no reason to touch". A commendation list that pays for waiting would repeat that mistake with more items. Four rules follow, and every entry below was checked against them.

1. A structure or a piece of track counts only when it is in traffic. "In traffic" means revenue trains have crossed it; most entries also ask for a year of service. The game has no track removal today, so build-and-demolish is not possible yet, but a 50 m bridge to nowhere is.
2. Yearly commendations need a minimum size (trains, kilometres) and at least as many train-kilometres as the year before. Otherwise the cheapest way to a year without waiting is to run one train.
3. The game has no timetable, so "late" needs a definition the player can see. Here it is the time a train stands waiting for track, platform or loop (`TrainHold`, already counted per route in `lineStats`). The train card already shows "Wartet in Granli, bis Zug 2 die Strecke freigibt".
4. Nothing is judged at the moment of a click. Evaluation runs once per economic day and at New Year, as a pure function of saved state, so a reload gives the same result.

One game year is about 15 minutes of play at mixed speeds in the 60-day calendar. Times below are game years for a player who builds at a normal pace, then hours.

## 2. The catalogue

Counter column: E = exists in the save today; N1 to N8 = new, listed in section 7; W = needs wear bands; EV = needs the event chronicle. Tiers are bronze/silver/gold (B/S/G) unless marked one-off. All figures in tonnes, kilometres and years are starting values to be tuned by the balance harness.

### Building

| Id | German / English | Condition | Counter | Tier | Time | Rewards |
|---|---|---|---|---|---|---|
| B01 | Brückenschlag / First Span | First bridge of 50 m or more, crossed by 20 revenue trains | E spans, N1 | one-off | year 1 to 2, 0.5 h | Leaving the valley floor once |
| B02 | Durchschlag / Breakthrough | First tunnel of 100 m or more, crossed by 20 revenue trains | E spans, N1 | one-off | year 2 to 4, 1 h | Paying for a shorter or flatter line |
| B03 | Netz in Betrieb / Mileage in Traffic | 15 / 40 / 100 km of track that a revenue train used in the last 30 days | N1 | B/S/G | year 2 / 8 / 25 | Growth that is used, not laid |
| B04 | Alle Orte am Netz / Every Town on the Map | Every town of the region has a station and at least four trains a day for 90 days | E coverage, N2 | one-off per region | year 5 to 10, 2 h | Serving the awkward town too (Bacharach, St. Goar) |
| B05 | Kreuzungsstelle / The Crossing Place | Two trains pass each other 50 times at a passing loop the player placed | N6 | one-off | year 1 to 2, 0.5 h | Learning capacity before the adviser sells it |
| B06 | Abzweig / The Junction | A turnout whose two legs each carry three trains a day for 180 days | N1 | one-off | year 4 to 8 | A network instead of one line |
| B07 | Großer Bahnhof / Station of Standing | A station with second track and goods shed where both tracks are occupied at once on 20 of 30 days | N6 | B, later S with tracks 3 and 4 | year 3 to 6 | Upgrading where traffic is, not everywhere |
| B08 | Unter Voranschlag / Below the Estimate | A new line of 5 km or more built for at most 80 / 70 / 60 % of the adviser's estimate for that station pair, then one year in traffic with an operating profit | E `estimateLine`, N4 | B/S/G, own best ratio | any time, 1 h per try | Surveying by hand; reading the ground |
| B09 | Großbauwerk / Great Works | A bridge of 150 / 300 / 500 m or a tunnel of 300 / 700 / 1,200 m on a line that earned an operating profit over its first 360 days | E spans, N1, N4 | B/S/G, own longest | year 3 / 10 / 20 | A big structure that pays for itself |
| B10 | Unter Draht / Under the Wire | A whole route electrified and worked only by electric traction for 360 days; silver 30 km, gold every route with a grade above 2 % | E `electrified`, N2 | B/S/G | from the 1920s | Electrifying the steep line first |
| B11 | Hauptbahn / Main-Line Standard | 10 / 30 / 60 km of main-line class on which a train ran faster than the regional limit | E class, N1 | B/S/G | year 15 and later | Raising class where speed is used |
| B12 | Werksanschluss / Works Connection | A private siding carries 1,000 t in 360 days; silver: every heavy works of the region | E siding, N2 | B/S | year 3 to 12 | Freight from the source |

### Engineering

| Id | German / English | Condition | Counter | Tier | Time | Rewards |
|---|---|---|---|---|---|---|
| E01 | Sanfte Rampe / The Easy Grade | A line that climbs 120 m or more between two stations with a ruling grade of at most 2.5 / 2.0 / 1.5 %, one year in traffic | N4 | B/S/G, own lowest per region | year 3 to 15 | Longer and dearer now, faster and heavier trains for ninety years |
| E02 | Massenausgleich / Cut Equals Fill | A new line of 5 km or more with cut and fill volumes within 15 % of each other and under 100 m of structure | E earthwork sections, N4 | one-off | any time | Following the contour |
| E03 | Schnellste Fahrt / Fastest Run | Start-to-stop average of 45 / 60 / 80 km/h between two stations 10 km or more apart, in regular service | N5 | B/S/G, record per station pair | year 2 / 12 / 30 | Curves, grades, class and engine choice together |
| E04 | Umbau unter Betrieb / Rebuilt under Traffic | Renew a section and raise its class while its route keeps 75 % of its usual train-km | W, N2 | one-off | year 20 and later | Planning a renewal instead of suffering it |

### Operating

| Id | German / English | Condition | Counter | Tier | Time | Rewards |
|---|---|---|---|---|---|---|
| O01 | Erster Güterzug / First Goods Train | A train without coaches delivers 200 t | E delivered, N3 | one-off | year 1 to 3, 1 h | Trying freight as its own service |
| O02 | Freie Fahrt / Clear Road | A calendar year in which no train stood waiting longer than 3 hours; four trains or more, at least two on one single-track route, train-km not below last year's | N2, N3 | B 1 year, S 3 in a row, G 5 in a row; streak record | year 3 / 6 / 10 | Loops, platform tracks and train count in balance |
| O03 | Niemand bleibt stehen / No One Left on the Platform | A year in which passengers and freight left behind are under 2 % of what was carried | N2 | yearly, counted | year 3 and on | Capacity where demand is |
| O04 | Gut besetzt / Well Filled | A year with 65 % or more of offered seat-km and tonne-km used; five trains or more, each ran on 300 of 360 days | N2, N3 | yearly, counted | year 4 and on | The right train, not the biggest; no idle fleet |
| O05 | Fahrplanmeister / Master of the Timetable | O02, O03 and O04 in the same year | none new | gold only, yearly, counted | year 6 and on, rarely | The three pull against each other |
| O06 | Dichter Verkehr / Busy Single Line | 4 / 6 / 8 trains on one single-track route for 90 days with under 24 train-hours of waiting per 30 days | E `lineStats` | B/S/G, own most | year 3 / 8 / 15 | Squeezing one track before doubling it |
| O07 | Post am selben Tag / Same-Day Mail | Every mail lot between two towns 20 km or more apart arrives within 24 hours, for 90 days | E `loadedTick`, N7 | one-off per town pair | year 4 to 10 | A fast, frequent trunk |
| O08 | Langläufer / The Veteran | One locomotive reaches 2,000 / 5,000 / 10,000 km without ever entering the red band or failing in section | E `distanceM`, N3, W | B/S/G | year 5 / 12 / 25 | Overhauls on time, a home works |
| O09 | Rekordjahr / Record Year | Passenger-km or tonne-km at least 10 % above the company's best earlier year | N2 | repeatable, counted | every few years | Growth after the map is connected |
| O10 | Gemischter Betrieb / Mixed Traffic | A single-track route with four passenger and two freight trains keeps the Clear Road limit for 180 days | N3, E `lineStats` | one-off | year 5 to 10 | Fitting the slow train between the fast ones |

### Safety and resilience

| Id | German / English | Condition | Counter | Tier | Time | Rewards |
|---|---|---|---|---|---|---|
| S01 | Gute Gleislage / Track in Good Order | A calendar year in which no section and no structure was below yellow for a single day; 20 km or more in traffic | W, N2 | B 1 year, S 5, G 10 in a row; streak record | from year 6 | Upkeep level and renewal as a habit |
| S02 | Rechtzeitig erneuert / Renewed in Time | Renew or overhaul an asset in the orange band before its stored grace runs out: 3 / 10 / 25 | W | B/S/G | year 6 / 15 / 30 | Acting on the adviser's warning |
| S03 | Strecke frei / Line Clear | End a class S2 or S3 blockage in half the time its card stated; bronze once, silver for 5 event types, gold for 10 | EV | B/S/G | year 4 / 15 / 35 | A works in reach, a relief engine, the dearer option when it is worth it |
| S04 | Vorgesorgt / Forearmed | An event strikes a site where the player's mitigation was already in force: 3 / 10 / 25 different sites | EV `mitigationsInForce` | B/S/G | year 5 / 15 / 35 | Fences, firebreaks and felled strips where the risk is shown |
| S05 | Ohne Unfall / No Accident | 5 / 15 / 30 years in a row without a derailment or collision, counted from the end of the events' grace period and only with five trains or more | EV, N2 | B/S/G, streak record | year 8 / 18 / 33 | Never letting track and stock go red together |
| S06 | Im Bereich des Bahnwerks / Within Reach of the Works | For 360 days all track in traffic lies within reach of a works and three trains are based at one | W works | one-off | year 6 to 12 | Where the depot stands |
| S07 | Chronist / Book of the Line | 5 / 12 / 20 event types in the chronicle with a choice the player made (not the default) | EV `defaultUsed` | B/S/G | year 6 / 20 / 50 | Little; it is a collection |
| S08 | Standfest / Stood the Test | After an S3 event the 30-day train-km are back at 95 % of the level before it within 45 days | EV, N2 | repeatable, counted | from year 4 | Provisional working, diversion, spare stock |
| S09 | Altes Eisen / The Old Bridge | A bridge 40 years in traffic and never below yellow | W, N1 | one-off | year 40 and later | Care over decades |

### Regional

| Id | German / English | Condition | Counter | Tier | Time | Rewards |
|---|---|---|---|---|---|---|
| R01 | Winterfest / Winter-Proof (Norway) | A winter with at least one snowdrift warning in which no line was closed for more than one day | EV | yearly, counted | from year 4 | Fences, sheds, forest left beside cuttings |
| R02 | Vom Fjord aufs Fjell / From Fjord to Fell (Norway) | A line from a station near sea level to one at least 250 m higher, ruling grade 2.5 % or less, one year in traffic | N4 | one-off | year 8 to 15 | The cliff route nobody has a reason to build today |
| R03 | Durch die Enge / Through the Narrows (Rhine) | First and last town of the gorge joined with at most 600 m of tunnel in all and a fastest run of 50 km/h | N4, N5 | one-off | year 5 to 12 | Hugging the river well |
| R04 | Trockenen Fußes / Dry-Shod (Rhine) | A riverside line of 10 km or more stays open through a high-water year that the planner's flood figure warned of; silver three such years, gold five | EV, N4 | B/S/G | year 6 / 20 / 40 | Paying for height above the river at the survey |
| R05 | Kohle zur Küste / Coal to the Coast (Tyne) | 20,000 / 50,000 / 100,000 t of coal in one year from a colliery siding to harbour or steelworks, in goods trains | E delivered by kind, N2 | B/S/G, own best year | year 4 / 10 / 20 | A mineral line run as one |
| R06 | Über dem Abbaufeld / Over the Workings (Tyne) | A line across a subsidence zone: five years never below yellow and no speed limit longer than 30 days | W, EV | one-off | year 12 and later | Packing yearly or building round |
| R07 | Drei Reviere / Three Regions | Clear Road in silver in all three regions | N8 profile | one-off | 15 h and more | Starting the second and third region |

### Hidden

| Id | German / English | Condition | Counter | Tier | Time | Rewards |
|---|---|---|---|---|---|---|
| H01 | Letzter Dampf / Last of Steam | A steam locomotive in daily revenue service 20 years after the first diesel was offered, never red | N3, W | one-off | 1950s to 1970s | Keeping an old engine fit |
| H02 | Eine Lok, ein Jahr / One Engine, One Year | A full year with a single locomotive, 15,000 passengers and 1,000 t carried | N2 | one-off | year 1 to 2 | Mixed trains and a tight turn-round |
| H03 | Der Streckenläufer / The Ganger's Find | A fault found by the ganger under thorough upkeep before a train met it | EV | one-off | from year 4 | Thorough upkeep on the risky section |
| H04 | Drei Tafeln / Three Plaques | A structure with three chronicle lines that is still in traffic | EV | one-off, then per structure | year 15 to 40 | Rebuilding on the old site |
| H05 | Urtrasse / The Original Line | A piece of track from the founding year still in traffic 60 years later, renewed but never realigned | N1, N4 | one-off | year 60 | Surveying well at the start |

That is 47 entries. Firsts: B01, B02, B05, O01. Mastery: B08, E01 to E04, O02 to O07, O10. Scale: B03, B09 to B12, O08, O09. Resilience: S01 to S09. Regional: R01 to R07. Hidden: H01 to H05.

## 3. Ratings

F = fun to chase, C = clarity of the condition, X = resistance to cheap tricks and grinding, K = cheap to build (5 is cheapest). The sum is a guide. I also weighed the mix of kinds and whether an entry needs a system that is not built yet.

| Id | F | C | X | K | Sum | Top 20 | | Id | F | C | X | K | Sum | Top 20 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B01 | 3 | 5 | 4 | 5 | 17 | | | O08 | 4 | 4 | 4 | 4 | 16 | |
| B02 | 3 | 5 | 4 | 5 | 17 | | | O09 | 4 | 5 | 3 | 5 | 17 | yes |
| B03 | 3 | 5 | 4 | 5 | 17 | | | O10 | 4 | 3 | 4 | 4 | 15 | |
| B04 | 3 | 4 | 4 | 4 | 15 | | | S01 | 4 | 5 | 4 | 4 | 17 | yes |
| B05 | 4 | 4 | 4 | 4 | 16 | yes | | S02 | 3 | 4 | 3 | 4 | 14 | |
| B06 | 3 | 3 | 4 | 4 | 14 | | | S03 | 5 | 4 | 4 | 4 | 17 | yes |
| B07 | 3 | 3 | 3 | 3 | 12 | | | S04 | 4 | 4 | 3 | 4 | 15 | yes |
| B08 | 5 | 4 | 4 | 3 | 16 | yes | | S05 | 4 | 5 | 4 | 5 | 18 | yes |
| B09 | 5 | 5 | 4 | 4 | 18 | yes | | S06 | 3 | 3 | 4 | 4 | 14 | |
| B10 | 3 | 4 | 4 | 4 | 15 | | | S07 | 3 | 4 | 3 | 5 | 15 | |
| B11 | 2 | 3 | 3 | 4 | 12 | | | S08 | 4 | 3 | 4 | 3 | 14 | |
| B12 | 3 | 4 | 4 | 4 | 15 | | | S09 | 3 | 5 | 5 | 4 | 17 | |
| E01 | 5 | 4 | 5 | 4 | 18 | yes | | R01 | 5 | 4 | 4 | 4 | 17 | yes |
| E02 | 3 | 2 | 4 | 3 | 12 | | | R02 | 4 | 3 | 4 | 3 | 14 | |
| E03 | 5 | 5 | 4 | 4 | 18 | yes | | R03 | 4 | 3 | 4 | 4 | 15 | |
| E04 | 3 | 2 | 3 | 2 | 10 | | | R04 | 5 | 4 | 5 | 3 | 17 | yes |
| O01 | 4 | 5 | 4 | 5 | 18 | yes | | R05 | 5 | 5 | 4 | 4 | 18 | yes |
| O02 | 5 | 4 | 4 | 4 | 17 | yes | | R06 | 4 | 4 | 4 | 3 | 15 | |
| O03 | 4 | 4 | 4 | 3 | 15 | yes | | R07 | 4 | 5 | 5 | 3 | 17 | |
| O04 | 4 | 4 | 4 | 3 | 15 | yes | | H01 | 4 | 4 | 5 | 4 | 17 | |
| O05 | 5 | 4 | 5 | 5 | 19 | yes | | H02 | 4 | 5 | 4 | 4 | 17 | |
| O06 | 5 | 3 | 4 | 4 | 16 | yes | | H03 | 3 | 4 | 3 | 5 | 15 | |
| O07 | 4 | 4 | 4 | 3 | 15 | | | H04 | 5 | 5 | 4 | 5 | 19 | yes |
| | | | | | | | | H05 | 3 | 5 | 5 | 4 | 17 | |

## 4. The top 20 and why the others lose

The twenty: B05, B08, B09, E01, E03, O01, O02, O03, O04, O05, O06, O09, S01, S03, S04, S05, R01, R04, R05, H04.

Why these. Eight of them can ship before wear and events exist (B05, B08, B09, E01, E03, O01 to O06, O09 need only the new counters), so the first release already has firsts, mastery, a record board and yearly repeats. Each of the three regions gets one entry that only makes sense there. B08, E01 and R04 pay for exactly the planner depth the fun critic found and had no reason to use. O02, O03 and O04 are picked as a set because of O05: a year without waiting is easy with few trains, no one left behind is easy with many, and well-filled trains punish both. S03 and S04 reward the two honest answers to an event, preparing and reacting, and S01 and S05 reward the year in which nothing happened because of what the player did earlier. H04 costs almost nothing once the chronicle writes plaque lines, and it makes a wrecked bridge into something the player is proud of.

Why the others lose.

- B01, B02: clear and cheap, but one purchase each. Keep them as free extras if the rank paper wants early steps; they do not earn a place among twenty.
- B03, B04, B06, B12: scale that a growing company reaches anyway. B03 is the natural input for the rank ladder and belongs there, not here as a badge.
- B07, B11, E04: they reward buying an upgrade. The use conditions help, but the cheapest path is still "pay, then wait".
- B10: waits for the 1920s and for the era work.
- E02: the player cannot see cut and fill balance while drawing; it would need a new readout in the planner.
- O07, O10: good, but they overlap O02 and O06 and need more counters.
- O08, S09, H01, H05: decades long. They suit a second wave once careers last that long; no blind player has passed year 5.
- S02: the adviser already tells the player to renew. Doing what the card says is not a feat.
- S06: one placement decision, then permanent.
- S07: a collection, and the player collects it by suffering. It rewards bad luck.
- S08: "back at 95 %" is hard to show on a card while it is running.
- R02: the Norwegian map has to offer a town on the fell first; today all three towns lie on the valley floor.
- R03, R06: strong second entries for their regions. R06 needs subsidence, which is wave 2 of the events.
- R07: needs a profile outside the save. Worth building with the rank ladder, which needs the same store.
- H02, H03: fine hidden extras. H03 depends on a dice result the player cannot steer much.

## 5. Repeats and records

Yearly, counted in the company report as "n-mal": O03, O04, O05, O09, R01, S08. Yearly with a streak: O02, S01, S05 (the badge shows the current and the longest run, and a broken run is named in the year report, which gives the next year a purpose).

Per region: everything except R07 is earned per company and shown per region on the title screen, so the Rhine shelf is empty when the Norway shelf is full. R07 is the only one that reads across regions.

Records the player can beat (own best, with year and place, kept in a "Rekordbuch" page of the company report):

- Lowest cost against the adviser's estimate (B08).
- Longest bridge and longest tunnel in profitable traffic (B09).
- Lowest ruling grade on a line that climbs 120 m (E01).
- Fastest run per station pair (E03). This is the one that never ends: every new engine, renewal and realignment can beat it, and the train that did it is named.
- Most trains on a single-track route within the waiting limit (O06).
- Longest Clear Road streak, longest accident-free streak, longest good-track streak (O02, S05, S01).
- Best year in passenger-km, tonne-km (O09) and coal tonnes (R05).
- Fastest clearance per event type (S03).

A new record writes one line into the year report. It does not open a dialog; the critic's complaint was toasts that mean nothing, and a record every second month would become one.

## 6. Commendation texts for the top 20

Curly braces are filled from the frozen record (names can change later, as in the chronicle). The voice is a letter from the supervising authority, one sentence, never the same sentence twice.

| Id | Deutsch | English |
|---|---|---|
| B05 | Fünfzigmal sind sich in {Ausweiche} zwei Züge begegnet, und keiner musste am Endbahnhof auf den anderen warten. | Fifty times two trains have met at {loop}, and neither had to wait at the terminus for the other. |
| B08 | Die Strecke {A} bis {B} wurde für {x} % des Voranschlags gebaut und trägt sich seit einem Jahr; die Direktion nimmt das mit Erstaunen zur Kenntnis. | The {A}–{B} line was built for {x} % of the estimate and has paid its way for a year; the board notes this with some surprise. |
| B09 | {Bauwerk}, {m} Meter lang, hat seine Baukosten gerechtfertigt: ein Jahr Betrieb mit Gewinn. | {structure}, {m} metres long, has justified its cost: a year of traffic at a profit. |
| E01 | {h} Meter Höhe gewonnen und nirgends steiler als {g} ‰: Auf dieser Rampe muss keine Lokomotive um Atem ringen. | {h} metres climbed and nowhere steeper than {g} ‰: no engine will fight for breath on this bank. |
| E03 | Zug {n} fuhr von {A} nach {B} mit {v} km/h im Mittel, schneller als je ein Zug dieser Bahn. | Train {n} ran from {A} to {B} at an average of {v} km/h, faster than any train of this railway before it. |
| O01 | Der erste reine Güterzug hat {t} Tonnen nach {B} gebracht; von nun an rechnet man hier auch in Wagenladungen. | The first goods train has brought {t} tons to {B}; from now on this railway also counts in wagonloads. |
| O02 | Im Jahr {jahr} stand kein Zug länger als drei Stunden vor einem Signal, und es fuhren nicht weniger Züge als im Vorjahr. | In {year} no train stood at a signal for more than three hours, and no fewer trains ran than the year before. |
| O03 | Im Jahr {jahr} blieb auf den Bahnsteigen und Laderampen dieser Bahn so gut wie niemand und nichts zurück. | In {year} hardly a passenger or a load was left behind on the platforms and docks of this railway. |
| O04 | Die Züge des Jahres {jahr} waren zu {x} % besetzt, und kein Fahrzeug stand müßig im Schuppen. | The trains of {year} ran {x} % full, and no vehicle stood idle in the shed. |
| O05 | Frei, voll und für jeden Platz: Das Betriebsjahr {jahr} gilt der Aufsichtsbehörde als Muster. | Clear, full and room for all: the authority holds up the working year {year} as a model. |
| O06 | {n} Züge auf einem einzigen Gleis zwischen {A} und {B}, und sie warten kaum: Das zweite Gleis kann noch warten. | {n} trains on one track between {A} and {B}, and they hardly wait: the second track can. |
| O09 | {jahr} war das stärkste Jahr seit Gründung: {x} % mehr Verkehr als im bisher besten Jahr {alt}. | {year} was the strongest year since the founding: {x} % more traffic than the best year before it, {old}. |
| S01 | Der Bahnmeister meldet für {jahr}: kein Abschnitt, keine Brücke und keine Weiche in schlechtem Zustand, an keinem Tag. | The permanent-way inspector reports for {year}: no section, no bridge and no turnout in poor condition on any day. |
| S03 | {Ereignis} bei {Ort}: nach {d} Tagen wieder befahrbar, halb so lang wie veranschlagt. | {event} at {place}: open again after {d} days, half the time allowed for. |
| S04 | Bei {Ort} kam, was zu erwarten war, und {Schutz} stand schon da. | At {place} what was expected came, and {mitigation} was already standing. |
| S05 | {n} Jahre ohne Entgleisung und ohne Zusammenstoß; das ist keine Frage des Glücks. | {n} years without a derailment or a collision; luck does not last that long. |
| R01 | Der Winter {jahr} hat geweht, was er konnte, und keine Strecke war länger als einen Tag gesperrt. | The winter of {year} blew what it could, and no line was closed for more than a day. |
| R04 | Der Rhein stand {jahr} hoch, und die Züge zwischen {A} und {B} fuhren weiter, weil das Gleis hoch genug liegt. | The Rhine stood high in {year} and the trains between {A} and {B} kept running, because the track lies high enough. |
| R05 | {t} Tonnen Kohle in einem Jahr von {Zeche} an die Küste: Das Revier fährt mit dieser Bahn. | {t} tons of coal in one year from {pit} to the coast: the coalfield moves by this railway. |
| H04 | {Bauwerk} trägt drei Tafeln, {j1}, {j2} und {j3}, und steht immer noch. | {structure} bears three plaques, {y1}, {y2} and {y3}, and is still standing. |

## 7. Counters the simulation needs

Today the save has structure spans and cost per edge, earthwork volumes, waiting per route for 30 days, platform waits and freight left behind per station for 10 days, totals delivered per cargo, and distance, age and condition per train. It has no history beyond 30 days and nothing per calendar year. The list below is what is missing. All counters are integers, written during the tick that causes them or at the daily step, so they are deterministic. One schema step covers all of it; an older save starts the counters at zero on the day it is migrated and history-based entries count from then.

- N1 Edge traffic. Per edge: `revenuePasses` and `lastRevenueDay`. Gives "in traffic", which almost every building entry needs.
- N2 Year book. One record per calendar year, closed at New Year and kept: train-km, passenger-km, tonne-km, offered seat-km and tonne-km, tonnes by cargo kind, held ticks, longest single hold, passengers and freight left behind and carried, and once wear and events exist the worst band of the year and the number of accidents. About ninety small records in a full career. The year report that both players asked for reads the same record.
- N3 Train year figures. Per train: longest hold this year, days run this year, whether it ever carried coaches, and once wear exists whether it was ever red or failed in section.
- N4 Line record. Written by the build command for each new station-to-station line: the two stations, the adviser's estimate at the first quote for that pair, final cost, length, ruling grade, total climb, cut and fill volume, structure metres, year. Nothing is recomputed later.
- N5 Run record. Per ordered station pair: best start-to-stop time, with train and day.
- N6 Use counters. Per passing loop: crossings (both tracks occupied at once). Per station: days on which two or more platform tracks were occupied at once.
- N7 Passengers left behind per station (the adviser computes this on the fly today; freight is already stored) and late mail lots per town pair in a 90-day window.
- N8 Commendation ledger. In the save: awards with tier, day and frozen text, current streaks, records. Outside the save, in the same place as the settings: which commendations each region has produced, for the title screen and for R07. The rank ladder needs the same store, so it should be built once.

From systems that are planned and not built: the wear bands per asset, the stored grace, and the chronicle record. The chronicle needs one added field, the duration stated on the card at onset (`statedEndDay`), so that S03 compares against what the player was told.

## 8. Notes for the sister papers and open points

- Difficulty. With events "Off" the whole S group and R01, R04, R06, H03, H04 cannot be earned. I would show them as locked with the reason and leave the choice of whether "Gentle" caps tiers at silver to the difficulty paper.
- The guided start should award nothing except B05 and O01, which ask for something the tutorial does not do for the player.
- Presentation. A commendation belongs in three places that already exist or are planned: the year report, the site card's plaque line, and the company album with the stored camera pose. Each text is its own sentence with its own figures.
- Track removal is on the list of things the events left out. When it arrives, awards stay, records need the "in traffic" test again, and B03 must count current mileage.
- The thresholds for R05 and O08 depend on numbers that are about to move (Rhine and Tyne freight is known to be too generous; a steam engine is calibrated at about 400 km a year in `machines.md`).
