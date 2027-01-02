# Texts for wear, works, weather and events

German and English wording for everything the simulation core names by key. The simulation stores keys and figures only. Placeholders in braces are filled by the interface: `{site}` is the frozen name of the place (for track and trains the name of the line, such as "Sundvik–Granli"; for the exhibition the town), `{town}`, `{train}`, `{day}` a date, `{days}` a number of days, `{cost}` money the game books, `{takings}` what a line took per day in the last 60 days, `{m}` metres, `{percent}` a chance.

A card prints only what the game sets: fees, days, speeds, the stated chance, the trains that are held. It prints no forecast of lost revenue. In its place it states what the line took per day over the last 60 days (`event.takings`), which is a fact about the past. No text may use a predicted money figure until the figure has passed the rule in `tests/figure-rule.ts`.

Cards follow `DIRECTOR.md` 4.2: two sentences, then the figures. Every button states cost, duration and result on its face. No button is highlighted.

## Difficulty

| Key | Deutsch | English |
|---|---|---|
| `difficulty.title` | Verschleiß und Ereignisse | Wear and events |
| `difficulty.off` | Verschleiß und Ereignisse: aus | Wear and events: off |
| `difficulty.off.note` | Loks und Gleise altern nicht, das Wetter hat keine Folgen, nichts passiert. Die Bahn läuft wie bisher. | Engines and track do not age, the weather has no consequences, nothing happens. The railway runs as before. |
| `difficulty.gentle` | Sanft | Gentle |
| `difficulty.gentle.note` | Seltene, kleine Ereignisse mit langer Vorwarnung. Ein Jahr Schonfrist. | Rare, small events with long warnings. One year of grace. |
| `difficulty.normal` | Normal | Normal |
| `difficulty.normal.note` | Etwa zwei Ereignisse im Jahr bei einer mittleren Bahn. | About two events a year on a railway of medium size. |
| `difficulty.harsh` | Hart | Harsh |
| `difficulty.harsh.note` | Häufiger und teurer. Warnungen, Schonfrist und Notbetrieb bleiben. | More often and dearer. Warnings, grace and provisional working stay. |
| `difficulty.offer.title` | Neu: Verschleiß und Ereignisse | New: wear and events |
| `difficulty.offer.text` | Dieser Spielstand stammt aus einer älteren Version. Loks und Gleise können jetzt altern, und Sturm, Hochwasser oder ein Liegenbleiber können den Betrieb stören. Beides ist bei dieser Bahn ausgeschaltet, bis du es einschaltest. | This save comes from an older version. Engines and track can now age, and a gale, a flood or a failed engine can disturb the service. Both are switched off for this railway until you switch them on. |
| `difficulty.offer.on` | Einschalten (sanft): ein halbes Jahr Schonfrist ab heute | Switch on (gentle): half a year of grace from today |
| `difficulty.offer.off` | Ausgeschaltet lassen | Leave switched off |
| `difficulty.pause` | Bei jeder Entscheidungskarte anhalten | Stop at every decision card |
| `difficulty.pause.off.note` | Ohne Anhalten gilt nach drei Tagen die Vorgabe der Karte. | Without stopping, the card's default applies after three days. |
| `difficulty.next-year` | Gilt ab dem 1. Januar {year}. | Applies from 1 January {year}. |

## Condition and upkeep

| Key | Deutsch | English |
|---|---|---|
| `condition.good` | Gut | Good |
| `condition.worn` | Abgenutzt | Worn |
| `condition.poor` | Schlecht | Poor |
| `condition.bad` | Sehr schlecht | Bad |
| `condition.train.worn` | Abgenutzt. Der Betrieb kostet 10 % mehr. | Worn. Running costs 10 % more. |
| `condition.train.poor` | Schlecht. Betrieb 25 % teurer, Höchsttempo 10 % niedriger, ein Ausfall ist möglich. | Poor. Running 25 % dearer, top speed 10 % lower, a failure is possible. |
| `condition.train.bad` | Sehr schlecht. Betrieb 50 % teurer, Höchsttempo 25 % niedriger, ein Ausfall ist wahrscheinlich. | Bad. Running 50 % dearer, top speed 25 % lower, a failure is likely. |
| `condition.track.poor` | Schlechtes Gleis. Züge fahren hier nur noch drei Viertel der Streckengeschwindigkeit. | Poor track. Trains run at three quarters of line speed here. |
| `condition.track.bad` | Sehr schlechtes Gleis. Halbe Streckengeschwindigkeit, ein Schienenbruch ist möglich. | Bad track. Half line speed, a broken rail is possible. |
| `overhaul.works` | Überholung im Bahnwerk {station}: {cost}, {days} Tage | Overhaul at {station} works: {cost}, {days} days |
| `overhaul.contract` | Überholung im Auftrag: {cost}, {days} Tage | Overhaul by contract: {cost}, {days} days |
| `overhaul.ordered` | Überholung bestellt. Der Zug fährt beim nächsten Halt ins Werk. | Overhaul ordered. The train goes in at its next stop. |
| `overhaul.stalls-full` | Beide Stände im Bahnwerk sind belegt. | Both stalls of the works are taken. |
| `overhaul.rule` | Regel: Züge selbst zur Überholung schicken | Rule: send trains for overhaul by themselves |
| `overhaul.rule.worn` | sobald abgenutzt | when worn |
| `overhaul.rule.poor` | sobald schlecht | when poor |
| `overhaul.rule.never` | nie | never |
| `upkeep.title` | Unterhalt dieses Abschnitts | Upkeep of this section |
| `upkeep.sparse` | Sparsam: 40 % billiger, das Gleis altert 60 % schneller, Schäden findet erst der Zug. | Sparse: 40 % cheaper, the track ages 60 % faster, and a train finds the fault before the ganger does. |
| `upkeep.standard` | Normal | Standard |
| `upkeep.thorough` | Gründlich: 40 % teurer, das Gleis altert 30 % langsamer. | Thorough: 40 % dearer, the track ages 30 % more slowly. |
| `renewal.closed` | Abschnitt erneuern, gesperrt: {cost}, {days} Tage | Renew the section, shut: {cost}, {days} days |
| `renewal.traffic` | Abschnitt unter Betrieb erneuern: {cost}, {days} Tage mit halber Geschwindigkeit | Renew the section under traffic: {cost}, {days} days at half speed |
| `report.wear-cost` | Verschleißkosten diesen Monat | Wear cost this month |
| `hold.closure` | Wartet: die Strecke voraus ist gesperrt. | Waiting: the line ahead is shut. |
| `ledger.overhaul` | Überholung | Overhaul |
| `ledger.renewal` | Gleiserneuerung | Track renewal |
| `ledger.incident` | Ereigniskosten | Event costs |

## Railway works

| Key | Deutsch | English |
|---|---|---|
| `works.title` | Bahnwerk (Lokschuppen) | Railway works (engine shed) |
| `works.build` | Lokschuppen bauen: {cost}, Unterhalt {upkeep} am Tag | Build an engine shed: {cost}, upkeep {upkeep} a day |
| `works.about` | Züge, deren Linie hier hält, altern langsamer und werden hier billiger und schneller überholt. Der Bautrupp erreicht Schäden bis 12 km Gleis. | Trains whose line calls here age more slowly and are overhauled here faster and for less. The repair gang reaches faults within 12 km of track. |
| `works.stalls` | Stände: {used} von 2 belegt | Stalls: {used} of 2 taken |
| `works.relief` | Reservelok | Relief engine |
| `works.relief.none` | Keine. Eine Lok, die hier steht, kann in Reserve gehen. | None. An engine standing here can go into reserve. |
| `works.relief.assign` | {train} als Reservelok abstellen (halber Unterhalt, kein Verschleiß) | Hold {train} in reserve (half upkeep, no wear) |
| `works.relief.release` | Reservelok wieder einsetzen | Put the relief engine back into service |
| `works.gang` | Bautrupp: in {days} Tagen vor Ort | Repair gang: on site in {days} days |
| `works.contractor` | Kein Bahnwerk in Reichweite. Eine Fremdfirma kommt in 8 Tagen und rechnet das Anderthalbfache ab. | No works in reach. A contractor comes in 8 days and charges one and a half times the price. |

## Weather

| Key | Deutsch | English |
|---|---|---|
| `weather.wetness` | Nässe und Pegel | Wetness and river level |
| `weather.snowpack` | Schneedecke | Snowpack |
| `weather.dryness` | Trockenheit | Dryness |
| `weather.spell.gale` | Sturm | Gale |
| `weather.spell.storm` | Gewitter | Thunderstorm |
| `weather.spell.frost` | Strenger Frost | Hard frost |
| `weather.spell.thaw` | Tauwetter | Thaw |
| `weather.spell.heat` | Hitze | Heat |
| `weather.spell.fog` | Nebel | Fog |
| `weather.severe` | schwer | severe |
| `weather.committed` | {weather} erwartet am {day} | {weather} expected on {day} |
| `weather.committed.river` | Hochwasser | High water |
| `weather.committed.dry` | Brandgefahr | Fire danger |
| `weather.forecast` | Morgen {tomorrow}. In zwei bis drei Tagen {later}. | Tomorrow {tomorrow}. In two to three days {later}. |
| `weather.outlook.snow.more` | Es wird ein schneereicher Winter erwartet. | A winter with much snow is expected. |
| `weather.outlook.snow.less` | Es wird ein milder Winter erwartet. | A mild winter is expected. |
| `weather.outlook.wet.more` | Die kommenden Monate werden nasser als üblich. | The coming months will be wetter than usual. |
| `weather.outlook.dry.more` | Die kommenden Monate werden trockener als üblich. | The coming months will be drier than usual. |

## Hazard lines in the route quote

| Key | Deutsch | English |
|---|---|---|
| `hazard.forest` | Wald: {m} m führen durch Wald. Bei Sturm können Bäume aufs Gleis fallen. | Forest: {m} m run through forest. In a gale trees can fall on the track. |
| `hazard.drift` | Schneewehen: {m} m offener Einschnitt, bis {figure} m tief. Er kann im Wintersturm zuwehen. | Snowdrifts: {m} m of open cutting, up to {figure} m deep. A winter gale can fill it. |
| `hazard.flood` | Hochwasser: {m} m liegen nur {figure} m über dem Wasser. | Flood: {m} m lie only {figure} m above the water. |
| `hazard.fire` | Böschungsbrand: {m} m Steigung bis {figure} ‰ an trockenem Hang. Eine schwer arbeitende Dampflok kann ihn anzünden. | Lineside fire: {m} m of grade up to {figure} ‰ on a dry bank. A hard-working steam engine can set it alight. |
| `hazard.avoid.raise` | 1,5 m höher bauen: {cost} mehr | Build 1.5 m higher: {cost} more |
| `hazard.avoid.snow-shed` | Schneegalerie: {cost} mehr | Snow shed: {cost} more |
| `hazard.avoid.felled-strip` | Schneise fällen: {cost} | Fell a strip: {cost} |
| `hazard.avoid.firebreak` | Brandschutzstreifen: {cost} | Firebreak: {cost} |
| `badge.raised` | Risiko erhöht | Risk raised |
| `badge.high` | Risiko hoch | Risk high |
| `measure.felled-strip` | Schneise fällen: {cost}. Ein Baum fällt hier dann halb so oft aufs Gleis wie an einer gleich bewaldeten Stelle ohne Schneise. Sie wächst in zehn Jahren wieder zu. | Fell a strip: {cost}. A tree then falls on the track here half as often as at an equally wooded place without one. It grows back in ten years. |
| `measure.felled-strip.lapsed` | Die Schneise auf der Strecke {site} ist zugewachsen. Das Risiko ist wieder wie vorher. | The strip on the {site} line has grown back. The risk is what it was before. |
| `measure.snow-fence` | Schneezäune: {cost}. Der Einschnitt weht dann halb so oft zu wie ein gleicher ohne Zäune. | Snow fences: {cost}. The cutting then drifts shut half as often as one like it without fences. |
| `measure.firebreak` | Brandschutzstreifen: {cost}. Die Böschung brennt dann halb so oft wie eine gleiche ohne Streifen. | Firebreak: {cost}. The bank then burns half as often as one like it without a break. |
| `measure.note` | Das Schild am Gleis zeigt weiter, wie gefährdet die Stelle von Natur aus ist. Eine Maßnahme steht daneben. | The badge on the track still shows how exposed the place is by nature. A measure is listed beside it. |
| `measure.spark-arrester` | Funkenfänger für {train}: {cost}, 5 % weniger Zugkraft. Sind alle Dampfloks der Linie ausgerüstet, brennen ihre Böschungen halb so oft. | Spark arrester for {train}: {cost}, 5 % less tractive force. With every steam engine of the line fitted, its banks burn half as often. |

## Event cards

`band.*` names the likelihood. On gentle the interface shows the percentage in place of the word.

| Key | Deutsch | English |
|---|---|---|
| `band.likely` | wahrscheinlich | likely |
| `band.possible` | möglich | possible |
| `band.certain` | sicher | certain |
| `event.show-place` | Ort zeigen | Show the place |
| `event.held` | Es stehen: {trains}. | Held: {trains}. |
| `event.takings` | Diese Strecke hat in den letzten 60 Tagen rund {takings} am Tag eingenommen. | Over the last 60 days this line took about {takings} a day. |
| `event.places` | Betroffen sind {places} Stellen: {list}. | {places} places are affected: {list}. |
| `strip.possible` | {weather} am {day}: {what} möglich bei {site} | {weather} on {day}: {what} possible near {site} |
| `strip.possible.tree` | Bäume im Gleis | trees on the track |
| `strip.possible.snowdrift` | Schneewehen | snowdrifts |
| `strip.possible.grassfire` | Böschungsbrand | a lineside fire |
| `event.default` | Ohne Entscheidung bis {day}: {choice}. | Without a decision by {day}: {choice}. |
| `event.why` | Warum hier: {first}, {second}. | Why here: {first}, {second}. |
| `factor.forest` | Wald am Gleis | forest beside the track |
| `factor.drift` | offener Einschnitt | open cutting |
| `factor.flood` | Gleis dicht über dem Wasser | track close above the water |
| `factor.fire` | trockene Böschung an der Steigung | dry bank on the grade |
| `factor.engine` | Lok in schlechtem Zustand | engine in poor condition |
| `factor.track` | sehr schlechtes Gleis | bad track |
| `factor.wear` | lange nicht erneuert | not renewed for a long time |
| `factor.gale` | Sturm angesagt | gale forecast |
| `factor.storm` | Gewitter angesagt | thunderstorm forecast |
| `factor.frost` | strenger Frost | hard frost |
| `factor.thaw` | Tauwetter | thaw |
| `factor.heat` | Hitze | heat |
| `factor.fog` | Nebel | fog |
| `factor.river` | der Fluss steigt | the river is rising |
| `factor.dry` | wochenlang kein Regen | weeks without rain |
| `factor.certificate` | Kesselfrist läuft ab | boiler certificate runs out |
| `factor.announced` | lange angekündigt | announced long ahead |

### Tree on the line

| Key | Deutsch | English |
|---|---|---|
| `event.tree.warning` | Für {day} ist Sturm angesagt. Im Wald auf der Strecke {site} können Bäume aufs Gleis fallen ({band}). | A gale is forecast for {day}. In the forest on the {site} line trees may fall on the track ({band}). |
| `event.tree.keep` | Fahrplan halten. Fällt ein Baum: Strecke {days} Tag gesperrt, der Bautrupp räumt für {cost}. Mit {percent} trifft ihn ein Zug: Reparatur {repair}, die Lok steht {out} Tage im Werk. | Keep the timetable. If a tree falls: line shut for {days} day, the gang clears it for {cost}. At {percent} a train meets it: repair {repair}, and its engine is in the works for {out} days. |
| `event.tree.keep.open` | Fahrplan halten. Fällt ein Baum, räumt ihn der Bautrupp noch am selben Tag für {cost}. Züge fahren dort einen Tag Schritt. Mit {percent} trifft ihn ein Zug: Reparatur {repair}, die Lok steht {out} Tage im Werk. | Keep the timetable. If a tree falls, the gang clears it the same day for {cost}. Trains pass at walking pace for a day. At {percent} a train meets it: repair {repair}, and its engine is in the works for {out} days. |
| `event.tree.caution` | Vorsichtig fahren: 40 km/h in allen Waldstücken dieser Linie ab dem {from} bis {day}. Fällt ein Baum, räumt ihn die Zugmannschaft für {cost}, die Strecke bleibt offen. | Run at caution: 40 km/h in every forest section of this line from {from} until {day}. If a tree falls the train crew clears it for {cost} and the line stays open. |
| `event.tree.struck` | Der Sturm hat auf der Strecke {site} an {places} Stellen Bäume aufs Gleis geworfen. | The gale has thrown trees across the track at {places} places on the {site} line. |
| `chronicle.tree.title` | Der Sturm von {year} auf der Strecke {site} | The gale of {year} on the {site} line |
| `chronicle.tree.keep` | Der Fahrplan wurde gehalten. Die Strecke war {days} Tage gesperrt, das Räumen kostete {cost}. | The timetable was kept. The line was shut for {days} days and clearing cost {cost}. |
| `chronicle.tree.caution` | Die Züge fuhren vorsichtig, die Mannschaft räumte selbst. Kosten {cost}. | The trains ran at caution and the crew cleared the line. Cost {cost}. |
| `chronicle.tree.spared` | Der Sturm zog durch, die Bäume blieben stehen. | The gale passed and the trees stood. |

### Snowdrift

| Key | Deutsch | English |
|---|---|---|
| `event.snowdrift.warning` | Für {day} ist Schneesturm angesagt. Der Einschnitt auf der Strecke {site} kann zuwehen ({band}). | A blizzard is forecast for {day}. The cutting on the {site} line may drift shut ({band}). |
| `event.snowdrift.run` | Fahren. Weht es zu: {days} Tage gesperrt, Freischaufeln {cost}. Mit {percent} bleibt ein Zug stecken: {extra} Tage länger und {stuck} für die Reisenden. | Run. If it drifts: shut for {days} days, digging out {cost}. At {percent} a train sticks fast: {extra} days longer and {stuck} for the passengers. |
| `event.snowdrift.hold` | Züge am {day} zurückhalten. Die Strecke ruht einen Tag, niemand bleibt stecken, Freischaufeln {cost}. | Hold the trains on {day}. The line rests for a day, nobody sticks fast, digging out {cost}. |
| `event.snowdrift.plough` | Schneepflug vorausschicken: {cost} jetzt. Die Strecke bleibt offen, {days} Tage mit 20 km/h. | Send the plough ahead: {cost} now. The line stays open, {days} days at 20 km/h. |
| `event.snowdrift.plough.unavailable` | Ein Pflug steht nur in einem Bahnwerk in Reichweite. | A plough is kept only at a works in reach. |
| `chronicle.snowdrift.title` | Der Winter {year}, in dem der Einschnitt auf der Strecke {site} zuwehte | The winter of {year}, when the cutting on the {site} line drifted shut |
| `chronicle.snowdrift.run` | Die Züge fuhren. Die Strecke war {days} Tage zu, Kosten {cost}. | The trains ran. The line was shut for {days} days, cost {cost}. |
| `chronicle.snowdrift.hold` | Die Züge warteten den Sturm ab. Kosten {cost}. | The trains waited out the storm. Cost {cost}. |
| `chronicle.snowdrift.plough` | Der Pflug hielt die Strecke offen. Kosten {cost}. | The plough kept the line open. Cost {cost}. |
| `chronicle.snowdrift.spared` | Der Schneesturm kam, der Einschnitt blieb frei. | The blizzard came and the cutting stayed clear. |

### Line under water

| Key | Deutsch | English |
|---|---|---|
| `event.flood.warning` | Der Fluss steigt. Am {day} erreicht das Wasser wohl das Gleis auf der Strecke {site} ({band}). | The river is rising. On {day} the water will probably reach the track on the {site} line ({band}). |
| `event.flood.struck` | Das Gleis auf der Strecke {site} steht unter Wasser, voraussichtlich {days} Tage. Nichts ist zerstört. | The track on the {site} line is under water, probably for {days} days. Nothing is destroyed. |
| `event.flood.transfer` | Reisende um die Lücke führen: zwei Drittel der Fahrgelder bleiben, Gebühr {fee} am Tag. Danach stopfen eigene Leute das Gleis: {cost}, {slow} Tage mit 30 km/h. | Take passengers round the gap: two thirds of the fares are kept, fee {fee} a day. Afterwards the section's own men repack the track: {cost}, {slow} days at 30 km/h. |
| `event.flood.ballast` | Wie oben, danach sofort ein Schotterzug: {cost}, nur 1 Tag mit 30 km/h. | As above, then a ballast train at once: {cost}, only 1 day at 30 km/h. |
| `event.flood.suspend` | Betrieb ruhen lassen: keine Gebühr, {days} Tage fährt hier nichts. Danach {cost} und {slow} Tage mit 30 km/h. | Suspend the service: no fee, nothing runs here for {days} days. Afterwards {cost} and {slow} days at 30 km/h. |
| `event.flood.suspend.unavailable` | Das ist die Hauptstrecke der Bahn. Der Betrieb darf hier nicht ganz ruhen. | This is the railway's main line. Service may not stop here altogether. |
| `event.flood.raise` | Reisende umleiten und das Gleis beim Stopfen 1,5 m höher legen: zusätzlich {capital}. Hier steht dann kein Wasser mehr. | Take passengers round the gap and raise the track by 1.5 m while repacking: {capital} more. The water will not stand here again. |
| `chronicle.flood.title` | Das Hochwasser von {year} auf der Strecke {site} | The flood of {year} on the {site} line |
| `chronicle.flood.transfer` | Die Reisenden wurden {days} Tage um das Wasser geführt. Kosten {cost}. | Passengers were taken round the water for {days} days. Cost {cost}. |
| `chronicle.flood.ballast` | Die Reisenden wurden um das Wasser geführt, ein Schotterzug machte die Strecke gleich wieder schnell. Kosten {cost}. | Passengers were taken round the water and a ballast train had the line fast again at once. Cost {cost}. |
| `chronicle.flood.suspend` | Der Betrieb ruhte {days} Tage, bis das Wasser fiel. Kosten {cost}. | Service was suspended for {days} days until the water fell. Cost {cost}. |
| `chronicle.flood.raise` | Das Gleis wurde höher gelegt. Kosten {cost}. | The track was raised. Cost {cost}. |
| `chronicle.flood.spared` | Der Fluss blieb unter dem Gleis. | The river stayed below the track. |

### Lineside grass fire

| Key | Deutsch | English |
|---|---|---|
| `event.grassfire.warning` | Brandgefahr hoch. An der Steigung auf der Strecke {site} kann Funkenflug oder ein Blitz die Böschung anzünden ({band}). | Fire danger high. On the grade on the {site} line sparks or lightning may set the bank alight ({band}). |
| `event.grassfire.carry-on` | Weiterfahren wie bisher. | Carry on as before. |
| `event.grassfire.ease` | Loks an der Steigung schonen: 40 km/h ab dem {from} bis {day}. Halbiert die Gefahr. | Ease the engines on the grade: 40 km/h from {from} until {day}. Halves the danger. |
| `event.grassfire.struck` | Die Böschung auf der Strecke {site} brennt. Die Strecke ist gesperrt. | The bank on the {site} line is burning. The line is shut. |
| `event.grassfire.gang` | Bautrupp mit Wasserwagen schicken: {cost}. {days} Tag gesperrt, danach 1 Tag mit 40 km/h. | Send the gang with the water wagon: {cost}. Shut for {days} day, then 1 day at 40 km/h. |
| `event.grassfire.burn-out` | Ausbrennen lassen: Entschädigung {cost}. {days} Tag gesperrt, danach {slow} Tage mit 20 km/h über verkohlte Schwellen. | Let it burn out: compensation {cost}. Shut for {days} day, then {slow} days at 20 km/h over scorched sleepers. |
| `chronicle.grassfire.title` | Der Böschungsbrand von {year} auf der Strecke {site} | The lineside fire of {year} on the {site} line |
| `chronicle.grassfire.gang` | Der Bautrupp löschte. Kosten {cost}. | The gang put it out. Cost {cost}. |
| `chronicle.grassfire.burn-out` | Das Feuer brannte aus. Kosten {cost}. | The fire burnt out. Cost {cost}. |
| `chronicle.grassfire.spared` | Es blieb trocken, aber es brannte nicht. | It stayed dry, and nothing burnt. |

### Failed in section

| Key | Deutsch | English |
|---|---|---|
| `event.failed.warning` | Der Werkmeister meldet: {train} hält nicht mehr lange durch. Ein Ausfall auf der Strecke um den {day} ist {band}. | The foreman reports that {train} will not last much longer. A failure on the road around {day} is {band}. |
| `event.failed.keep` | Weiterfahren lassen. | Keep it running. |
| `event.failed.repair` | Laufende Reparatur: {cost} jetzt. Senkt die Gefahr von wahrscheinlich auf möglich. | Running repair: {cost} now. Lowers the danger from likely to possible. |
| `event.failed.overhaul` | Jetzt zur Überholung schicken: {cost}, {days} Tage. Eine Lok im Werk bleibt nicht auf der Strecke liegen. | Send it for overhaul now: {cost}, {days} days. An engine in the works does not fail on the road. |
| `event.failed.struck` | {train} ist auf der Strecke {site} liegen geblieben. Der Abschnitt ist besetzt, kein Zug kommt vorbei. | {train} has failed on the {site} line. The section is occupied and no train can pass. |
| `event.failed.relief` | Reservelok schicken: Strecke in {days} Tagen frei, Reparatur {cost}. | Send the relief engine: line clear in {days} days, repair {cost}. |
| `event.failed.relief.unavailable` | Keine Reservelok in Reichweite. | No relief engine in reach. |
| `event.failed.fetch` | Eigenen Zug zum Abschleppen schicken: frei in {days} Tagen, {cost} mit dessen ausgefallenen Fahrten. | Send one of your own trains to fetch it: clear in {days} days, {cost} with the trips that train loses. |
| `event.failed.fetch.unavailable` | Dafür braucht die Bahn mindestens drei Züge. | The railway needs at least three trains for that. |
| `event.failed.hire` | Lok mieten: frei in {days} Tagen, {cost}. | Hire an engine: clear in {days} days, {cost}. |
| `event.failed.wait` | Auf fremde Hilfe warten: frei in {days} Tagen, {cost}. | Wait for outside help: clear in {days} days, {cost}. |
| `chronicle.failed.title` | {year}: Liegenbleiber auf der Strecke {site} | {year}: failure in section on the {site} line |
| `chronicle.failed.relief` | Die Reservelok räumte die Strecke. Kosten {cost}. | The relief engine cleared the line. Cost {cost}. |
| `chronicle.failed.fetch` | Ein eigener Zug schleppte ab. Kosten {cost}. | One of the company's own trains towed it away. Cost {cost}. |
| `chronicle.failed.hire` | Eine Mietlok räumte die Strecke. Kosten {cost}. | A hired engine cleared the line. Cost {cost}. |
| `chronicle.failed.wait` | Die Strecke blieb {days} Tage besetzt. Kosten {cost}. | The line stayed blocked for {days} days. Cost {cost}. |
| `chronicle.failed.spared` | Die Lok hielt durch. | The engine held out. |
| `chronicle.failed.overhauled` | Die Lok kam rechtzeitig ins Werk. | The engine went into the works in time. |

### Broken rail

| Key | Deutsch | English |
|---|---|---|
| `event.brokenrail.warning` | Der Streckenläufer meldet Risse im Gleis auf der Strecke {site}. Ein Schienenbruch um den {day} ist {band}. | The ganger reports cracks in the track on the {site} line. A broken rail around {day} is {band}. |
| `event.brokenrail.struck` | Schienenbruch auf der Strecke {site}. Züge fahren dort vorerst 20 km/h. | Broken rail on the {site} line. For now trains run at 20 km/h there. |
| `event.brokenrail.struck.sparse` | Ein Zug hat einen Schienenbruch auf der Strecke {site} gefunden. Die Strecke ist gesperrt, bis der Bautrupp da ist. | A train has found a broken rail on the {site} line. The line is shut until the gang is there. |
| `event.brokenrail.plate` | Laschen: {cost}. 60 Tage lang 20 km/h an dieser Stelle. | Plate it: {cost}. 20 km/h at this spot for 60 days. |
| `event.brokenrail.re-rail` | Neue Schienen auf diesem Stück: {capital}, {days} Tag gesperrt. Das Gleis ist danach wie neu. | New rails on this length: {capital}, shut for {days} day. The track is as new afterwards. |
| `chronicle.brokenrail.title` | {year}: Schienenbruch auf der Strecke {site} | {year}: broken rail on the {site} line |
| `chronicle.brokenrail.plate` | Der Bruch wurde gelascht. Kosten {cost}. | The break was plated. Cost {cost}. |
| `chronicle.brokenrail.re-rail` | Das Stück bekam neue Schienen. Kosten {cost}. | The length was re-railed. Cost {cost}. |
| `chronicle.brokenrail.spared` | Die Schiene hielt. | The rail held. |

### Boiler certificate

| Key | Deutsch | English |
|---|---|---|
| `event.boiler.card` | Diese Kesselfristen laufen ab. Für jede Lok ist eine Entscheidung nötig. | These boiler certificates run out. Each engine needs a decision. |
| `event.boiler.line` | {train}: Frist bis {day} | {train}: certified until {day} |
| `event.boiler.overhaul` | Hauptuntersuchung mit neuen Rohren: {cost}, {days} Tage. Neue Frist von acht Jahren, Lok wie neu. | General overhaul with new tubes: {cost}, {days} days. A new certificate for eight years and the engine as new. |
| `event.boiler.extend` | Verlängerung mit weniger Druck: {cost}, 20 % weniger Zugkraft. In zwei Jahren kommt diese Karte für die Lok wieder. | Extension at reduced pressure: {cost}, 20 % less tractive force. In two years this card comes back for the engine. |
| `event.boiler.lay-up` | Abstellen: kostet nichts, die Lok fährt nicht, bis sie untersucht ist. | Lay up: costs nothing, and the engine does not run until it has been overhauled. |
| `calendar.boiler` | Kesselfrist {train} | Boiler certificate {train} |
| `chronicle.boiler.title` | {year}: Kesselfristen | {year}: boiler certificates |
| `chronicle.boiler.struck` | Die fälligen Kessel wurden geprüft. Kosten {cost}. | The boilers that were due were dealt with. Cost {cost}. |

### Regional exhibition

| Key | Deutsch | English |
|---|---|---|
| `event.exhibition.announce` | {town} richtet ab {day} die Gewerbeausstellung aus. Fünf Wochen lang wollen dreimal so viele Reisende dorthin und zurück, rund {visitors} zusätzlich. | From {day} {town} holds the district's trade exhibition. For five weeks three times as many people want to travel there and back, about {visitors} more. |
| `event.exhibition.prepare` | Was jetzt hilft: ein zweites Bahnsteiggleis, ein längerer Zug, ein weiterer Zug. | What helps now: a second platform track, a longer train, another train. |
| `event.exhibition.running` | Ausstellung in {town}: noch {days} Tage. Befördert {carried}, aufgegeben haben {leftBehind}. | Exhibition at {town}: {days} days left. Carried {carried}, gave up {leftBehind}. |
| `event.exhibition.limit` | Geben mehr als {limit} Reisende das Warten auf, fährt {town} ein Jahr lang 5 % weniger Bahn. Sonst 5 % mehr. | If more than {limit} travellers give up waiting, {town} travels 5 % less by rail for a year. Otherwise 5 % more. |
| `calendar.exhibition` | Gewerbeausstellung {town} | Trade exhibition {town} |
| `chronicle.exhibition.title` | Die Gewerbeausstellung {year} in {site} | The trade exhibition of {year} at {site} |
| `chronicle.exhibition.carried` | Die Bahn brachte {carried} Besucher hin, nur {leftBehind} gaben auf. Die Stadt fährt seither lieber Bahn. | The railway carried {carried} visitors and only {leftBehind} gave up. The town has travelled by rail more gladly since. |
| `chronicle.exhibition.left-behind` | {carried} Besucher kamen mit der Bahn, {leftBehind} bekamen keinen Platz. Die Stadt hat es sich gemerkt. | {carried} visitors came by rail and {leftBehind} found no seat. The town has not forgotten. |

### Withdrawn warnings

A warning is withdrawn when the company goes into a rescue plan at the bank or falls back below two earning trains. One line serves every type: the keys are `chronicle.<type>.withdrawn`.

| Key | Deutsch | English |
|---|---|---|
| `chronicle.*.withdrawn` | Die Warnung wurde zurückgenommen. Die Bahn hatte gerade andere Sorgen. | The warning was withdrawn. The railway had other worries at the time. |
