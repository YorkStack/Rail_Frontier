# Nature, weather and terrain: 17 events

Field: storms, floods, slides, snow, fire, heat, frost, fog, ice, drought, subsidence. Written against the repository as it stands on `~/RailFrontierStudio/rf` (read only).

## What I assumed from the code

- One economic day is 1,200 ticks, 60 seconds at normal speed. A 360-day year is six hours of play at 1x, a 60-day year one hour. All durations below are in days of the 360-day calendar. In the 60-day calendar divide by six and never go below a quarter day, otherwise a season of 15 days is eaten by one closure.
- Stored span kinds are `ground`, `bridge`, `tunnel`, `station`. Cutting and embankment are not stored, but the planner already computes clearance (rail level minus natural ground) for every point of a route, so "cutting 7 m deep" or "embankment 9 m high" can be stored per span at build time at no cost.
- The terrain gives `waterLevelM`, a forest mask, a rock mask and slope. That is enough to derive every risk factor below when an edge is built. Nothing needs a per-tick terrain query.
- Build rates are 12,000 per metre for ground, 120,000 for bridge, 180,000 for tunnel. Because money is being rebalanced, I give repair costs as a share of what the damaged span cost to build.
- `rngState` exists in the save, but town development already uses stable hashes of the world seed instead. Events should do the same (see the weather model at the end), so that laying a piece of track never shifts next winter's weather.

## Shared rules for all 17

These are part of each event and I do not repeat them.

1. Hazard is a property of a span, computed when it is built and shown in the route quote as a line: "Flood: rail 1.2 m above the river, under water about once in 12 years. 2 m higher costs 180,000 more." The same value is shown on a hazard overlay of the map (one toggle, spans tinted by their worst hazard).
2. Three stages: watch (the regional state makes the event possible, a small icon on the weather strip), warning (a card with the place, the figure and the choices, map marker at the span), event. Small events may skip the warning, severe ones never do.
3. Closing a span uses the block system that exists: the span counts as occupied. Slowing uses the edge's `speedLimitMps` with a temporary cap.
4. Protection for beginners: no severe event before the company's third year or before it owns three trains; only one closed span at a time until the company has a railway works; after a severe event the region is quiet for three years; a span that was rebuilt after a loss is immune to the same event for ten years ("rebuilt to the new standard").
5. The second time the same event hits the same span, the adviser offers the permanent fix with its price and the figure "this has cost you X so far". The third time should therefore be the player's own choice.
6. Repair time has two parts: the gang's travel from the nearest railway works along the player's own track, then the work. Without a works a contractor comes from outside: fixed four days of waiting and double cost. That is what makes the works worth placing.

Scores: D creates a railway decision, F fairness, S story value, R fit to region and era, C cheap to build, A low annoyance. Each 1 to 5, total out of 30.

---

## Small and frequent

### 1. Tree on the line / Baum im Gleis

Story: The gale of the night has thrown a spruce across the rails in the forest section, and the first morning train stops in front of it.

Where and when: ground spans with forest mask above 0.5 within 25 m of the track. Norway and the Rhine side valleys mostly, Tyne rarely, Arizona high country only. Gale spells, which cluster in autumn and winter. All eras.

Visible risk factors: length of forest section (up), a felled strip beside the line (down to near zero), track class (a main line has a wider cleared formation, half the chance). The quote says "1,400 m through forest".

Warning: gale forecast one to three days ahead on the weather strip. No card before the tree falls. Card when it does.

Effect: one span closed. The first train to reach it stops at the tree. With a works within 15 km the gang clears it in a quarter day; the train crew alone needs half a day (they carry saws in the steam era). Cost: 2,000 for the gang. Overhead line, if there is one, is torn down: add a day and 1% of the electrification cost of the edge.

Choices: during a gale warning, order "run at caution" in forest sections (speed capped at 40 km/h for the spell, the train stops short of the tree and the crew clears it in a quarter day with no damage) or keep the timetable (a one in five chance that the train hits the tree: locomotive to the works for three days). Afterwards: fell a 20 m strip along the forest section (one-off 3,000 per 100 m, sells a little timber in Norway) or leave it.

Works, gang, relief engine: gang halves the clearing time. A relief engine fetches a damaged locomotive so the line reopens the same day.

On the map: marker, span tinted amber, one instanced trunk lying across the rails.

Needs: forest exposure per span, gale spell, temporary speed cap, "felled strip" flag per span (and removal of tree instances beside it).

Scores: D3 F4 S2 R4 C5 A3, total 21.

Weakness: once the strips are felled it never happens again, and before that it is a small fine with a delay.

### 2. Fog / Nebel

Story: Sea fret rolls up the Tyne before dawn and the drivers cannot see the signals until they are under them.

Where and when: edges within 3 km of the sea or a large river and below 60 m above water level. Tyne coast first, Rhine gorge in late autumn, Norwegian fjord heads in spring. Calm weather, night and morning. Until the region has colour light signals (an upgrade from about 1950).

Visible risk factors: low ground beside water (shown on the hazard overlay as a pale band), season, signal type.

Warning: "fog likely tomorrow morning" one day ahead.

Effect: for half a day all trains on affected edges run at a 30 km/h cap and dwell 50% longer at stations. No damage. A run of three fog days cuts harbour freight loading by a third (ships wait outside).

Choices: post fogmen (a per-day charge per station on the affected edges; speed cap rises to 60 km/h); or thin the timetable for the morning so that trains do not queue on single track; or accept the delay. Long term: colour light signals end the event on the edges that have them.

Works, gang, relief engine: none. That is honest: fog is an operating problem.

On the map: the existing haze colour of the region thickened in the band, no marker per span, one weather icon.

Needs: fog spell, "near water and low" flag per edge, a signal upgrade that does not exist yet.

Scores: D2 F4 S2 R4 C5 A3, total 20.

Weakness: it is a slow order with a fee to lift it, and the player cannot do anything clever about it before the signal upgrade exists.

### 3. Rockfall / Steinschlag

Story: The thaw has loosened the slate above the Loreley cutting and a block the size of a goods van lies between the rails.

Where and when: ground spans in a cutting deeper than 5 m, or at the foot of a natural slope steeper than about 35 degrees with rock mask above 0.5. Rhine gorge and Norway. Freeze and thaw days (early spring, late autumn) and after cloudbursts. All eras.

Visible risk factors: depth of cutting and rock slope (up), catch fence or rock netting (down by 80%), a line watchman's hut (no fewer falls, but the block is found before a train is).

Warning: none for the fall itself. The watch stage ("thaw: rock is loose in the gorge") lasts as long as the weather does.

Effect: span closed for half a day to one day. If nobody patrols, a one in four chance that a train finds the block the hard way: locomotive damaged, three to six days in the works, passengers' trust in that line down for a season.

Choices: before, per exposed span: catch fence (about 4% of the span's build cost, one-off), watchman (small daily wage, from 1900; replaced by a trip wire signal from 1930 at a one-off cost), or nothing. During a thaw watch: order caution running in the gorge (cap 40 km/h, no collision possible). After: clear quickly with the gang or slowly with the train crew.

Works, gang, relief engine: gang clears in a quarter day and scales the face so the span is quiet for two years. Relief engine clears a disabled train.

On the map: marker, two or three instanced boulders on the track, a short fence mesh along protected spans.

Needs: cutting depth and slope per span, freeze-thaw flag in the weather state, per-span protection flags.

Scores: D3 F4 S3 R5 C4 A3, total 22.

Weakness: the fence is a one-time purchase, so a careful player turns the event off in year one.

### 4. Broken rail in frost / Schienenbruch bei Frost

Story: At minus eighteen the ganger hears the rail ring wrong under his hammer and finds a crack through the web.

Where and when: any ground or bridge span whose track is worn (needs the wear value that the maintenance design introduces). Hard frost spells. Norway every winter, Rhine and Tyne in hard winters, Arizona plateau at night. More in the era of jointed rail, less after 1960 on renewed track.

Visible risk factors: track wear shown on the edge card ("rails 26 years old, 80% worn"), tonnage, cold.

Warning: cold snap forecast two days ahead; the edge card of any worn edge shows "rail breaks likely in frost".

Effect: found by the patrol in nine cases of ten: span closed for a third of a day while a rail is changed, then a 30 km/h cap for a day. Found by a train in one case of ten: derailment at low speed, a day's closure, wagon repair. Cost about 1% of the span's build cost.

Choices: during the cold snap, put a 50 km/h cap on worn edges (breaks still happen, derailments do not); or run normally. After: patch (the span stays worn and can break again this winter) or renew the whole edge now at the regular renewal price, possibly at a higher track class.

Works, gang, relief engine: a works keeps spare rails, so the closure is a third of a day; the contractor takes two days.

On the map: marker and a red tick across the rails.

Needs: track wear per edge (not there yet), hard frost spell.

Scores: D3 F4 S2 R3 C4 A3, total 19.

Weakness: it is the wear system's event wearing a winter coat; if the wear designer has a "worn track" event, this one is a duplicate.

### 5. Lineside fire / Böschungsbrand durch Funkenflug

Story: The heavy coal train throws sparks on the climb out of Bacharach and by noon the dry vineyard bank is burning for half a kilometre.

Where and when: ground spans on a grade steeper than 1.2%, with grass, vineyard or forest beside them, when the dryness index is 3 or 4 (high summer; Arizona most of the year outside the monsoon). Only lit by steam locomotives working hard, so 1900 to about 1960, and it fades by itself as the fleet changes. Lightning can light the same fire in any era (see event 15).

Visible risk factors: grade and ground cover (on the hazard overlay), the dryness index on the weather strip, and on each locomotive card "spark arrester: no". A heavy train raises the chance, a light one lowers it.

Warning: "Fire danger high" when dryness reaches 3, with the list of the player's spans that are exposed.

Effect, stage one: grass fire. Span closed for a quarter to half a day, sleepers scorched (cap 40 km/h until the gang has been), compensation to the vineyard or farm (a visible claim, about 0.5% of the span cost). Stage two, only when forest mask is above 0.5, dryness is 4 and nobody fights the fire within a day: forest fire. The edge is closed four to eight days, the sleepers of the span are lost (relay at 15% of build cost), a timber bridge or a lineside halt in the burnt area is destroyed, and the forest's timber output drops by a third for two years, which the sawmill traffic feels.

Choices: before: fit spark arresters (one-off per steam locomotive, costs 5% of tractive effort), cut and plough a firebreak along exposed spans (small yearly cost per 100 m), or forbid double loads on the grade while danger is high. During stage one: send the gang with the water wagon (fire out in a quarter day, no stage two) or let it burn out. After stage two: rebuild the burnt bridge in timber again (cheap, fast) or in steel.

Works, gang, relief engine: the works keeps a tank wagon; a gang within 20 km makes stage two impossible. Without a works the fire goes to stage two whenever the forest condition is met. This is the clearest case for placing the works near the forest line.

On the map: the smoke particles that exist for chimneys, placed along the span; burnt ground as a dark tint on the span's strip; marker.

Needs: dryness index, ground cover per span, a "works hard" test per train and grade (traction data exists), spark arrester and firebreak flags, a timed output modifier on an industry.

Scores: D4 F5 S4 R5 C4 A4, total 26.

Weakness: the player's own train is the culprit, and a beginner may feel punished for running the heavy train the adviser just recommended unless the adviser mentions the fire danger in the same breath.

### 6. Heat buckle / Gleisverwerfung

Story: On the third afternoon above 35 degrees the rails on the straight across the plain push sideways into a bow a hand wide.

Where and when: ground spans in full sun (no forest, not in a cutting deeper than 3 m), worst on long straights and on tight curves. Heat wave spells. Arizona every summer, Rhine in hot summers, Tyne and Norway almost never. Jointed track before 1960 buckles less often but needs its joints oiled; early welded rail (1960 to 1975) is the risky period unless it is laid and stressed by a works gang.

Visible risk factors: exposure (overlay), track wear and ballast condition, heat forecast, a line on the edge card "welded, not stressed".

Warning: heat wave forecast two to three days ahead with a card: "Rails will be hottest between noon and evening."

Effect: without precautions, each heat day gives each exposed worn edge a small chance of a buckle: span closed for a day for slewing and cutting, cost 1% of span cost. A train may meet the buckle first (one in six): derailment, a day more, vehicle repair.

Choices: during the spell: afternoon heat restriction (cap 50 km/h from noon for the spell: no buckles, but the timetable slips, which matters on single track), or send the gang to watch the worst edge (one edge per gang made safe at full speed), or run normally and carry the risk. After: have the works gang re-stress the rails on that edge (permanent, a few percent of the edge's track cost).

Works, gang, relief engine: the gang is the whole answer: it protects one edge during the spell and repairs in half the time.

On the map: marker; the span drawn with a slight kink is not worth the geometry, a red tick is enough. Heat shimmer is not needed.

Needs: heat wave spell, exposure flag per span, track wear, the time of day if the sim has one (if not, the cap simply lasts the spell).

Scores: D4 F4 S3 R4 C4 A3, total 22.

Weakness: the safe answer (press "heat restriction" every time the card appears) is obvious, so after the second summer it is a reflex.

### 7. Snowdrift / Schneeverwehung

Story: The wind has packed the cutting at Granli level with the fields, and the afternoon mixed train sits in it up to the buffer beam.

Where and when: ground spans in cuttings deeper than 2 m on open ground (forest mask below 0.3) above a regional height (Norway above 150 m, Tyne moors above 250 m, Rhine heights in hard winters only). Needs snowpack 2 or more and a gale spell. Winter. All eras, though a rotary plough from 1920 and a diesel plough later make clearing faster.

Visible risk factors: shallow open cuttings across the wind (overlay), snowpack on the weather strip, snow fences present or not, forest beside the line (protects, which is a small reason not to fell the strip of event 1 everywhere).

Warning: blizzard forecast one to two days ahead: "Drifts likely in the Granli cutting."

Effect: span closed until ploughed. A train that enters during the blizzard is stuck: its passengers are late by the whole closure and the company pays for their night at the nearest village. Hand clearing by the train crew and locals takes two days; a plough run takes a quarter day.

Choices: before: snow fences along exposed cuttings (2% of span cost, a small yearly repair), or a snow shed over the worst one (40% of span cost, also protects against event 10), or route the line on a low embankment instead of a cutting in the first place, which the quote can say. During the warning: hold trains at stations until the plough has been through (nobody gets stuck, a half day lost), or run and hope. Also: send the plough ahead of the first train, which costs a locomotive for the day.

Works, gang, relief engine: the works is where the plough lives (a cheap wedge plough from 1900, a rotary from 1920). With a plough the closure is hours. A relief engine pulls a stuck train back out.

On the map: the span tinted white, marker with a snowflake, a plough model is a luxury (a locomotive running light with a tag "plough" will do).

Needs: snowpack index, gale spell, cutting depth and openness per span, fence and shed flags, a "plough" attachment or a service train.

Scores: D4 F5 S4 R5 C4 A4, total 26.

Weakness: it only exists in one region for a quarter of the year, so most players on the Rhine or Tyne never meet it.

---

## Medium

### 8. Line under water / Strecke unter Wasser

Story: The Rhine stands at the second-highest mark on the gauge house at Kaub, and the riverside line below the town is a brown mirror with telegraph poles in it.

Where and when: ground spans and tunnel portals whose rail level is less than a set height above `waterLevelM` (for example 3 m on the Rhine, 2 m on Norwegian rivers and the Tyne), and tunnels with a low point inside (a sag in the profile) within reach of the water table. River stage 3 or 4: snowmelt in Norway (May, June), winter and spring floods on the Rhine, autumn storms on the Tyne. All eras.

Visible risk factors: height of rail above the river, shown in the quote and as a blue band on the overlay ("under water about once in 12 years"); for a tunnel, "low point 4 m below the east portal, will hold water".

Warning: the river rises slowly. Stage 2 gives a watch, stage 3 a card four to six days before the water reaches the rails, with the expected peak.

Effect: the ground span is closed for three to eight days while the water stands, then capped at 30 km/h for four days until the ballast is repacked (cost 3% of span cost). Nothing is destroyed. A tunnel with a sag fills and stays closed until pumped: twelve days with a contractor, three with the works pump, and a tunnel with a continuous grade drains by itself in a day.

Choices: when planning: the riverside bench (cheap, floods) or the higher bench cut into the slope (dearer, dry). This is the Rhine's defining route question and the event is what gives the answer weight. Before the peak: move stock to the dry side so that both halves of the line can still run shuttles to the water's edge; arrange a road or boat transfer around the gap for passengers (keeps two thirds of the fares, costs a daily fee). After: raise the span by 1.5 m during the repair (the gang is there anyway, half the normal price) or leave it. For a tunnel: drive a drainage adit (permanent).

Works, gang, relief engine: pump and gang shorten the aftermath, not the flood. The works matters most for the tunnel.

On the map: the span tinted blue with a flat translucent quad over it at water level, which is cheap; marker with the gauge figure.

Needs: river stage per region (and a rise of the drawn water plane by a metre or two would sell it, but a tinted quad over affected spans is enough), rail height above water per span, tunnel profile low point, temporary transfer service.

Scores: D5 F5 S4 R5 C3 A4, total 26.

Weakness: a closure of several days on the only line of a beginner stops the whole company, so the transfer option has to work and be offered on the card.

### 9. Ice on the overhead line / Raureif an der Fahrleitung

Story: After a night of freezing fog the wire is as thick as a broom handle, and the first electric train of the morning crawls out of the station in a shower of blue sparks.

Where and when: electrified edges. Freezing fog or freezing rain spells: Norway at height, Rhine gorge in December and January, Tyne rarely. Only after electrification, so mostly from 1920.

Visible risk factors: electrified edge, open high ground or riverside, a night without trains (ice builds where nothing runs for six hours).

Warning: "Freezing fog tonight" the day before, with the list of electrified edges that have no night train.

Effect: on iced edges electric trains lose half their power and speed until about midday, and each run has a one in eight chance of burning a pantograph: the train stands until rescued and a wire section needs a day's repair. Steam and diesel are not affected.

Choices: before the night: timetable an empty "ice train" through the night on the exposed edges (the historical practice: it costs a crew and current, and keeps the wire clear), or put a steam or diesel engine on the first morning train, or cancel the first electric run. After a burnt pantograph: rescue with the relief engine now, or wait for the thaw.

Works, gang, relief engine: the overhead line crew is a works function from the electric era. A relief engine of another traction type is exactly what this event asks the player to keep.

On the map: the wire of the edge drawn white, a few spark particles at one train, marker.

Needs: freezing fog spell, a per-edge record of the last train's passage, power reduction on a train for a time (traction model exists).

Scores: D4 F4 S3 R4 C4 A3, total 22.

Weakness: it arrives late in the game and only for players who electrify, and it may read as a penalty for having modernised.

### 10. Lightning strike / Blitzschlag

Story: The storm over the gorge puts a bolt into the telegraph wire and every block instrument between Oberwesel and St. Goar shows nothing.

Where and when: thunderstorm spells, summer, all regions (Arizona monsoon most). Targets, by era: the block telegraph of one single-track section (1900 on), a substation or section of overhead line (electric era), dry forest or grass beside the line (leads into event 5).

Visible risk factors: honest answer: few. High open ground, and whether the station has lightning arresters. This is the least foreseeable of the set.

Warning: thunderstorm forecast one day ahead. No warning of the strike.

Effect: signalling strike: the section falls back to pilotman working for a day: one train at a time with a long handover, so capacity is about halved. Substation strike: electric trains on two or three edges stall until power is switched around (a quarter day) and run at reduced power for two days. Repair 1 to 2% of the electrification cost.

Choices: before: lightning arresters at stations and substations (cheap, one-off, cuts strikes by two thirds). During: keep running under the pilotman, or hold freight and give the passenger trains the few paths. For electric lines: send a steam or diesel engine to haul the stalled trains.

Works, gang, relief engine: the signal and line crews repair in a quarter of the time. Relief engine as above.

On the map: marker at the station, the section's signals shown dark. A flash of the scene light once is plenty.

Needs: thunderstorm spell, a "degraded block working" mode (longer reservation handover), arrester flag.

Scores: D3 F3 S3 R3 C4 A3, total 19.

Weakness: it is the one event here that is close to pure dice, and the arrester is a button that a sensible player presses once and forgets.

### 11. Low water and drought / Niedrigwasser und Dürre

Story: By September the Rhine barges lie at Kaub with a third of their load, and the coal merchants come to the railway with their hats in their hands.

Where and when: dryness index 4 held for a season. Two faces. Rhine (and any region with river or coastal shipping): barges cannot load, so works and towns want their coal, stone and grain by rail at once. Arizona and dry summers elsewhere, steam era only: water cranes at small stations run dry.

Visible risk factors: dryness on the weather strip all summer; the gauge figure on the river; for the second face, which stations have "well" and which have "piped supply".

Warning: four to six weeks. "The river is falling. Shipping will stop below 1.2 m at Kaub."

Effect, Rhine face: for 20 to 40 days three urgent freight offers appear at a premium of 30 to 50% above the normal rate, each with a quantity and a last day. They go to whoever has wagons and paths free, and there is no penalty for declining. Served well, the shippers keep a fifth of that traffic on rail afterwards. Effect, dry face: steam locomotives can take water only at stations with a piped supply or a deep well; others are dry. A train whose route has no working water stop within its range must wait for a water train or cannot run.

Choices: Rhine face: take the offers by pulling wagons and engines off regular trains (the regular customers notice), hire wagons for the season, or pass. Dry face: drill a deep well at the key station (one-off), run a daily water train from the river (costs a path and a locomotive), shorten trains so they reach the next water, or bring the diesels forward.

Works, gang, relief engine: hired or spare stock kept at the works is what lets the player say yes. That gives the works a value in good times too.

On the map: river drawn a little narrower is too dear; a gauge marker at the harbour and idle barge props (if any exist) are enough. Dry stations get a small crossed water crane icon.

Needs: dryness index, the contract board from the expansion design (this event is a natural first user of it), steam water range if the dry face is built. The Rhine face can ship without the dry face.

Scores: D4 F5 S4 R5 C3 A5, total 26.

Weakness: the Rhine face depends on a contract board that does not exist yet, and the dry face needs locomotive water, which is a new resource to track.

---

## Severe and rare

### 12. Bridge scour / Unterspülter Brückenpfeiler

Story: For five days the flood digs at the foot of the second pier, and on the sixth morning the watchman sees the parapet line has a dip in it.

Where and when: bridge spans over water with piers in the stream. River stage 4 (the top state, perhaps one year in eight). Snowmelt and autumn rain in Norway, winter floods on the Rhine, spates on the Tyne, monsoon in Arizona washes. All eras; old masonry and timber bridges are weaker than steel and concrete ones.

Visible risk factors, all on the bridge card: number of piers in the water (a longer main span has fewer and costs more), clearance above flood level, age, foundation type ("on timber piles", "on rock"), and whether the piers have stone aprons. The quote offers the choice when the bridge is built: cheap many-pier viaduct or dear long span.

Warning: stage 3 card six days ahead: "The Nidelva is rising. Pier 2 of the Sundvik bridge stands on piles in the current." From then the bridge card shows a scour gauge that moves.

Effect: if nothing is done, a bridge at risk has a chance (about one in three at stage 4 for the weakest kind, near nil for a long span on rock) of losing a pier: the bridge span is gone. Rebuilding costs 50 to 60% of the build cost and takes 30 to 45 days; a temporary timber trestle can carry trains at 20 km/h after 10 days. Since the player was warned, no train is ever lost unless the player chose to keep running at full speed (see below).

Choices: during the warning: close the bridge until the water falls (safe, five to eight days without the line); run at 10 km/h with a watchman, one train at a time (keeps two thirds of the traffic; if the pier goes, the watchman stops trains, but a one in ten chance remains that a train is on it); tip stone around the pier from a ballast train (costs a train and a day, cuts the chance by two thirds, and needs the stone or a works to supply it). After a loss: temporary trestle or wait; rebuild like for like or as a longer span; or abandon the crossing and reroute.

Works, gang, relief engine: the works supplies the stone train and builds the temporary trestle in 10 days instead of 20. Without a works there is no stone train option.

On the map: marker on the bridge, water under it tinted brown; after a loss one deck segment hidden and a gap, which needs no new asset.

Needs: river stage, pier count and foundation attributes per bridge, a "bridge out" state for a span, temporary trestle as a span state with a speed cap, a ballast train action.

Scores: D5 F5 S5 R5 C3 A4, total 27.

Weakness: losing the only bridge of a young company for a month can end the game in practice, so the year-three rule and the trestle are not optional parts.

### 13. Avalanche / Lawine

Story: At four in the morning the whole of the Storfjell gully lets go and puts six metres of snow and a hundred broken birches across the line.

Where and when: Norway only. Ground and bridge spans that lie in the run-out of a slope steeper than 30 degrees rising more than 200 m above the track and reaching above the snow line (`snowLineM` exists in the terrain profile). Snowpack 3 or 4, then either a heavy snowfall or a thaw. January to April. All eras.

Visible risk factors: avalanche paths are drawn on the hazard overlay as pale fans down the slope, computed once from the terrain. Forest on the slope narrows the fan. The quote says "crosses 2 avalanche paths (310 m)". The weather strip shows the avalanche danger level 1 to 4.

Warning: danger level 3 is a watch. Level 4 is a card, one to three days ahead, that names the paths.

Effect: at level 4 each crossed path has about a one in four chance of running. The span is buried and partly torn out: closed 6 to 12 days, relaying at 20% of span cost. A bridge in the path loses its deck (40% of build cost). A train in the path when it runs is the worst single outcome in my set: train lost for 20 days of repair, a heavy compensation bill, and the town's ridership falls for a year. That outcome is only possible if the player ran trains through a named path at level 4.

Choices: when planning: cross the fan (short, cheap), go round or under it in a tunnel, or cross and add a snow shed later. At level 4: close the line until the level drops (two to four days of no traffic, and nothing at risk but the track), or run by day only with a lookout at reduced chance. From 1950: order a controlled release, which closes the line for half a day on the player's own schedule and empties the path for the winter, at the price of clearing two metres of snow with the plough. After: build the shed (40% of span cost, and the path never reaches the rails again) or take the same chance next winter.

Works, gang, relief engine: plough and gang cut the closure to three or four days. The works builds sheds at a quarter less than a contractor.

On the map: a white fan mesh over the slope and span for the season, marker, snow shed as a simple lean-to roof segment instanced along the span (the one new asset this document asks for; it also serves event 7).

Needs: avalanche path per span from slope and height, snowpack and danger level, shed as a span attribute, "bridge deck out" state shared with event 12.

Scores: D5 F5 S5 R5 C3 A4, total 27.

Weakness: path computation on real terrain will mark long stretches of any fjord line, and if half the first railway lies in a fan the event stops being rare; the fans need a hard cap per edge.

### 14. Washout and flash flood / Dammbruch und Sturzflut

Story: Forty minutes of cloudburst up on the plateau, and a wall of brown water comes down the dry wash and takes eighty metres of embankment with it.

Where and when: ground spans on an embankment higher than 4 m that crosses a side valley or a dry wash (a concave terrain profile across the line) without a bridge. Cloudburst spells: Arizona monsoon (July to September) above all, Rhine side valleys in summer storms, Norway and Tyne in autumn rain after the wetness index is already 3. All eras.

Visible risk factors: the quote marks each crossed drainage line and asks: "Culvert (included), large culvert (+), or bridge (++)". Height of the embankment, size of the catchment above it (computed once from the terrain), wetness index.

Warning: the least of the severe events, and deliberately so for Arizona: a cloudburst watch one day ahead for the region, then a card a quarter to half a day before the water arrives ("Rain on the plateau. Water in Diablo Wash within hours."). Elsewhere two days.

Effect: the embankment span is gone: closed 10 to 15 days, rebuilt at 30% of span cost (it is earthwork, so cheaper than a bridge). A train that reaches the gap in the short warning time stops safely only if trains were held or were running at caution.

Choices: when building: culvert size or bridge. On the watch: hold trains short of the washes for the afternoon, or order caution running (cap 30 km/h in those spans). After: refill with the same culvert, refill with a large culvert (immune up to a rarer storm), or replace the embankment with a bridge, which is the permanent answer and the expensive one. During the closure: run each half of the line as a shuttle.

Works, gang, relief engine: the works gang with a ballast train refills in five days; without one, 15. A relief engine brings back a train stranded beyond the gap.

On the map: marker, the span's embankment strip hidden for a gap and a brown translucent quad in the wash. If the earthwork mesh cannot be cut cheaply, tint the span dark and show the gap on the card only.

Needs: drainage crossings and catchment size per span at build time, culvert size as a span attribute, "span out" state for ground (shared with 13 and 15), cloudburst spell.

Scores: D4 F4 S4 R5 C3 A3, total 23.

Weakness: catchment size from an 80 m height grid is rough, and a wrong "safe" label that later washes out would be the most unfair thing in this document.

### 15. Landslide in the cutting / Hangrutsch im Einschnitt

Story: After three wet weeks the vineyard terrace above the line comes down in one piece, wall, vines and all, and fills the cutting to the top.

Where and when: ground spans in a cutting deeper than 6 m in soil or weathered slate (rock mask below 0.5), or on a bench cut into a slope steeper than 25 degrees. Wetness index 4 held for ten days or more. Rhine gorge most, Tyne clay cuttings, Norway in autumn. All eras; risk is highest in the first ten years after a cutting is dug and falls as it settles.

Visible risk factors: depth, soil against rock, slope above, "dug 4 years ago", drains and retaining wall present or not. The quote can offer "cutting with drains and wall (+18%)" or a short tunnel instead.

Warning: the slope moves before it fails. Card 5 to 10 days ahead: "Cracks in the slope above the Kaub cutting. The fence posts are leaning."

Effect: if it fails, the span is closed 8 to 14 days, the cutting is dug out again at 25% of span cost, and a retaining wall, if one was there, is lost with it. With the warning heeded, no train is involved.

Choices: during the warning: send the gang to drain and unload the head of the slope (three days of work, a cap of 30 km/h meanwhile, failure chance down by three quarters); or keep running under a cap and a watchman and accept the slide if it comes; or close and wait. After: dig out as it was, dig out with a flatter slope and drains (costs land and money, permanent), or build a retaining wall. On the Rhine the vineyard owner must be compensated if the player's cutting caused it, and not if the player drained in time.

Works, gang, relief engine: the gang's three days of drainage is the central choice, so without a works or with the gang busy elsewhere the player cannot take the good option. Clearing is 8 days with the works, 14 without.

On the map: marker, a brown wedge mesh across the span (one instanced prop, scaled), a wall segment along protected spans.

Needs: cutting depth, soil or rock, slope above and age per span; long wetness; drain and wall flags; "span out" state.

Scores: D4 F4 S4 R4 C3 A3, total 22.

Weakness: it overlaps with rockfall (3) and washout (14) in what the player does, and three "earth on or under the track" events may blur into one in the player's memory.

### 16. Ice run on the river / Eisgang

Story: The frozen river breaks up in one night, and by morning a wall of floes as high as a house has piled against the bridge piers.

Where and when: bridges with piers in a river that can freeze. Needs a hard frost spell of 15 days or more (river ice forms) followed by a quick thaw. Norwegian rivers most springs in a small way; the Rhine only in the hardest winters and only until about 1960, after which the river no longer freezes (warm water from industry and power stations). Not on the tidal Tyne, not in Arizona.

Visible risk factors: piers in the stream and whether they have pointed ice breakers, length of the frost, the weather strip showing "river frozen", era.

Warning: the river freezing is the watch. The thaw forecast three to four days ahead is the card: "Thaw on Thursday. The ice above the Sundvik bridge will move."

Effect: a jam forms against the piers of about half the exposed bridges. While it stands (two to four days) the bridge is capped at 10 km/h, and each day there is a chance that a pier is pushed out of line: bridge closed 15 to 25 days for repair at 25% of its build cost; in the worst case on an old timber or masonry bridge, the span is lost as in event 12.

Choices: during: blast the jam (a fee, frees the bridge in half a day, a small chance of damaging a pier if no works engineer does it); keep men on the piers with poles and run slowly; close the bridge until the ice has gone. Before, at building or as an upgrade: ice breakers on the upstream pier noses (about 6% of the bridge cost, immune to all but the worst jam), or a span without piers in the water.

Works, gang, relief engine: blasting by the works engineer carries no risk to the pier; a hired blaster does. Repair time halves.

On the map: river surface tinted white under and above the bridge, a few instanced white slabs against the piers, marker.

Needs: a frost-day counter per region, thaw detection, bridge pier attributes (shared with 12), the ice breaker flag.

Scores: D3 F4 S4 R4 C3 A4, total 22.

Weakness: to the player it is event 12 in white, with the same bridges at risk and nearly the same choices.

### 17. Mining subsidence / Bergsenkung

Story: The colliery that fills your wagons is working the seam under your main line, and the station at Ryhope is eight inches lower than it was in spring.

Where and when: Tyne coalfield only: any span within a radius of a working pit (radius grows with the pit's total output over the years). Not tied to weather or season. From the start of play, strongest 1900 to 1960, then fading as pits close, with a last settling when they do.

Visible risk factors: pit working zones are drawn on the hazard overlay as hatched circles that grow slowly. The pit's card shows "working towards the south-east, under your line from about 1912". Structures matter: plain track sinks without harm, a masonry viaduct or a tunnel in the zone cracks.

Warning: years, not days. A card when the workings are two years from the line, then a yearly note with the measured sinking.

Effect: this is a slow event, which makes it fair. Track in the zone gets a speed cap that tightens each year (60, then 40, then 20 km/h) unless it is lifted and packed. A station in the zone needs its platforms rebuilt once. A bridge or tunnel in the zone gets a condition figure that falls; at the bottom it is closed as unsafe and must be rebuilt (a structure lost, but announced years ahead).

Choices: pack and lift the track every year (a steady cost, keeps full speed; plain track can live with this for ever); pay the colliery to leave a pillar of coal under the line (a large one-off, and the pit's output and therefore the player's own coal traffic drops by a share for good); move the line out of the zone; replace a viaduct in the zone with an embankment or a steel trestle that can be jacked. And when planning: keep structures out of the hatched circles, and keep in mind where the circle will be in 1920.

Works, gang, relief engine: packing by the player's own works gang costs half of the contractor's price. A gang that is tied up here every spring is not free for storm damage, which is a real allocation choice.

On the map: hatched ground decal (one texture, scaled per pit), a small "sinking" icon on affected edges. No effects.

Needs: a workings radius per pit driven by cumulative output, a per-span subsidence value, a structural condition for bridges and tunnels (shared with the wear design), the pillar agreement as a modifier on the industry.

Scores: D5 F5 S4 R5 C3 A3, total 25.

Weakness: it is a maintenance cost that never ends, and a player who does not care for the story will read it as a tax on serving the coalfield.

---

## How I attacked my first list

The first draft had 21 events. What changed:

- Forest fire was its own severe event. Asked "can the player do anything?", the answer was no once it burned, so it became stage two of the lineside fire, which the player can stop with a gang and a tank wagon.
- Riverside flooding and tunnel flooding were two events with one mechanic (rail level against river stage). Merged into event 8.
- Storm surge on the coast line failed "is this different from the river flood?" and was dropped. If the Tyne gets a harbour expansion it can come back as a skin of event 8.
- Slippery rail from leaf fall failed "would this be fun the third time?". It is an invisible speed loss every autumn. Dropped.
- Drought was first a penalty only (no water for steam). It became mostly an opportunity, because a set of seventeen misfortunes needs at least one piece of weather the player is glad to see.
- Fog had no choice at all at first. The fogmen and the thinned timetable were added, and I am still not convinced (see the cuts).
- Avalanche first could hit a train without warning. Now a train is only at risk if the player ran it through a named path at danger level 4.

## My ranking

Top eight, in the order I would build them:

1. Bridge scour (27). The best decision in the set is made twice: once at the drawing board (piers or long span) and once with the river rising (close, creep or tip stone). Needs the bridge attributes that ice and subsidence reuse.
2. Line under water (26). Cheapest of the big ones, since nothing is destroyed, and it gives the Rhine riverside route its price.
3. Snowdrift (26). Teaches the whole system in a mild form: forecast, hold or run, plough at the works, fence as prevention.
4. Lineside fire (26). The only hazard the player's own trains cause. It ties locomotive choice and train weight to the land beside the line and fades with the steam era without any rule saying so.
5. Avalanche (27 on points, fifth in build order). It needs the snowpack and the shed that the snowdrift brings, and the path computation is the riskiest piece of code here.
6. Low water (26). The one welcome event. Build it as soon as the contract board exists.
7. Mining subsidence (25). Gives the Tyne something no other region has, and it is slow, so a beginner cannot be ambushed by it.
8. Washout and flash flood (23). Arizona's signature event and the reason to think about culverts. Build it only with a conservative catchment rule.

The three I would cut:

- Lightning strike (19). There is almost nothing to see beforehand, and the arrester is a one-click answer. Keep lightning only as a second way to start the lineside fire in a dry summer, where the firebreak already is the preparation.
- Broken rail in frost (19). It belongs to the wear design. If that design has a worn-track failure, give it a higher chance in a cold snap and the story is told without a second event.
- Fog (20). A slow order is not a story. If the region needs it for atmosphere, make it a visual weather state with a mild delay and no card.

Close to the line: river ice (22) duplicates scour in play and should ship only as a cheap variant once scour exists. Landslide (22) should wait until players have met rockfall and washout and the team can see whether a third earth event is wanted.

## The weather and season model these events need

Keep it to one small record per region and one strip in the interface.

Three slow indices, each 0 to 4, that move by at most one step every few days:

- Wetness (soil and river stage together). Drives events 8, 12, 14, 15.
- Snowpack. Builds from late autumn, melts in spring, feeds wetness as it goes. Drives 7 and 13, and the spring flood of 8 and 12.
- Dryness. Rises in rainless weeks, falls with rain. Drives 5 and 11. Wetness and dryness can be the two ends of one signed value if the team wants one number less.

Six kinds of short spell, one to five days long, at most one active per region: gale, cloudburst or thunderstorm, hard frost, thaw, heat wave, still fog. A spell can push an index (cloudburst raises wetness, thaw lowers snowpack) and opens the small events.

Each region has a table of twelve months with a target for each index and the odds of each spell. Norway: deep snowpack from December to April, melt flood in May and June, autumn gales. Rhine: winter and spring high water, dry late summer, autumn fog, a hard winter perhaps one year in six. Tyne: wet and windy autumn and winter, sea fog in spring and early summer, little snow, no heat. Arizona: dryness 3 to 4 nearly all year, heat from May to September, monsoon cloudbursts from July to September, frost at night on the plateau. There are no global disasters and no climate trend.

Randomness: the index targets and spells for day d come from a stable hash of world seed, region, year and a block of days, in the way town development already does it, not from a stream that player actions advance. The weather is then fixed for the whole game the moment the company is founded: saving and loading cannot change it, and the order in which systems run cannot change it. Whether a particular span is hit is a second hash of seed, span id and day, compared against that span's stored hazard and the current state. Because the weather is a pure function of the day, the forecast is simply the same function read a few days ahead, blurred on purpose: tomorrow exact, three days ahead one step uncertain, the season as a sentence ("a hard winter is expected") from the adviser each quarter.

What the player sees: a strip with the three indices as small bars, the current spell, and a three-day forecast. Nothing else is new on the screen. Hazard overlay and route quote carry the rest.

What keeps events rare and irregular: the top state of each index is reached in only one year of six to ten by the table, a severe event needs that top state plus a span at risk plus a failed roll, and the cooldowns in the shared rules apply after it. Using one hash per block of days and not per day stops the weather from flickering in the 60-day calendar, where a season is only fifteen days long; there the spell lengths stay in days but the indices move one step per day and the number of spells per year is divided by about three, so that a year still has a character.
