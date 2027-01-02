# Side quests for the Middle Rhine ("Zusatzaufträge")

Written 2027-01-02 from the repository (read only). No code was run. `docs/studio/quests/FRAMEWORK.md` did not exist when this was written, so the catalogue assumes the fields named in the brief: giver, brief, offer condition, measurable objective, deadline, optional deposit, reward in money, experience (XP) and reputation, failure penalty, risk class. Ranks are written R1 (rookie railway manager) to R6 (railroad tycoon); the framework should map them to its own names and XP thresholds. All numbers are proposals to be measured.

## What the region gives a quest designer

These facts come from `src/content/europe.ts`, `industries.ts`, `tariffs.ts`, `regional-vehicles.ts` and `clock.ts`.

- Three towns on the left bank: Boppard (3,400 people, north), St. Goar (2,100, middle), Bacharach (2,400, south). Straight-line distances are about 12.5 km and 11 km. The campaign starts in 1900, so the 1860 to 1900 part of the period tone lives only in the wording.
- Works: coal wharf, iron ore mine, brickworks and export harbour at St. Goar; the steelworks on its terrace at Bacharach; the oil terminal at Boppard. A station serves works within 1,500 m, and large works can get a private siding.
- Recipes per economic day: wharf 20 coal, mine 20 ore, brickworks 20 materials, oil terminal 15 oil. The steelworks turns 10 coal and 15 ore into 12 steel every 900 ticks, so at most 13.3 coal and 20 ore in and 16 steel out per day. The harbour takes 8 steel and 4 oil every 600 ticks, so at most 16 steel and 8 oil a day. Stores hold 600 units.
- Fares in Mark: freight 30 + 14 per km, passengers 20 + 42 per km. A unit of coal from St. Goar to Bacharach pays about 200 Mark. Freight is known to be too generous, so the quests below pay small premiums and put most of their value in XP and reputation.
- Time: one economic day is 60 simulated seconds. A Prussian G 3 at 60 km/h needs about 12 days for one 12 km leg and about 26 days from Boppard to Bacharach. A ten-wagon coal train (250 units) makes roughly one round trip a month between St. Goar and Bacharach. Every deadline below is in economic days for that reason. "Festival day" and "trains per day" would mean nothing in this game; festivals are windows of 20 to 50 days.
- Rolling stock dates: G 3 from the start, P 8 from 1906, tank wagon 1900, hopper 1935, electric E 10 from 1956, diesel V 100 from 1958. Track classes local (80 km/h), regional (110) and main line (140) exist. Double track does not; capacity comes from passing loops.
- Vineyards are scenery. There is no wine cargo, so the wine quests move people, and one open question below asks whether casks should become a quest cargo.

Quantities are for the 360-day year. Under the 60-day calendar, deadlines in days stay as written and "per year" targets are divided by six.

## How a year is filled

At New Year the board shows three Rhine offers: one at the player's rank, one a rank above, and one seasonal job. Seasonal windows are fixed days of the year, so the player learns them: spa guests day 120 to 270, pilgrims day 140 to 185, harvest day 250 to 300, festival day 270 to 300, coal before day 330. Event-bound quests (low water, flood, rockfall) are offered when the forecast announces the event.

| Period | Within reach | Ambitious |
|---|---|---|
| 1900 to 1905, R1 to R2 | R01, R02, R04, R09 | R03, R05, R08, R10 |
| 1906 to 1913, R2 to R3 | R06, R07, R12, R13 | R11, R16, R20 |
| 1914 to 1945, R3 to R4 | R17, R18, R22, R14 | R15, R19, R25, R27 |
| 1946 to 1990, R4 to R6 | R26, R25, R20 | R21, R23, R24, R28 |

## Catalogue

Reward is written as Mark / XP / reputation. "Dep." is a deposit the player pays on acceptance and gets back on success.

| ID | Title (DE / EN) | Giver | Offered when | Objective the simulation measures | Deadline | Dep. | Reward | Penalty | Risk | Repeats |
|---|---|---|---|---|---|---|---|---|---|---|
| R01 | Ziegel für das Schulhaus / Bricks for the schoolhouse | Town council of Bacharach | R1, from year 1, brickworks and the town both served | 150 materials delivered to Bacharach after acceptance | 90 days | none | 40,000 / 60 / +2 | rep −1 | low | yearly, another town and building, +25% |
| R02 | Kohle vor dem Frost / Coal before the frost | Works director Albrecht Tewes | R1, offered day 200 to 240, steelworks within reach of a station | 500 coal delivered to the steelworks | day 330 | none | 60,000 / 80 / +2 | rep −2 | low | yearly, +20% |
| R03 | Das Anschlussgleis / The works siding | Works director Tewes | R2, from year 2, steelworks has no siding | a private siding at the steelworks exists, and 400 ore and 300 coal arrive over it | 240 days | 50,000 | 250,000 / 200 / +4 | deposit, rep −3 | medium | once; twins for harbour and brickworks |
| R04 | Lesehelfer / Harvest hands | Wine growers' cooperative "Steilhang" | R1, announced day 200, Bacharach has a station | 90% of 500 pickers waiting at Boppard and St. Goar delivered to Bacharach between day 250 and 300 | day 300 | none | 50,000 / 70 / +3 | rep −2 | low | yearly; doubled in a good harvest year |
| R05 | Das Weinfest / The wine festival | Festival committee of Bacharach | R2, from year 3, all three towns connected | 900 visitors (400 Boppard, 500 St. Goar) delivered to Bacharach between day 270 and 300, and 80% carried home by day 320 | day 320 | 30,000 | 180,000 / 180 / +5 | deposit, rep −4 | medium | yearly, crowd grows with the towns |
| R06 | Die Nachtpost / The night mail | Postal councillor Ehlert | R2, from year 2, two towns connected | for 180 days, 90% of mail delivered within 20 days of posting | 180 days | none | 90,000 / 120 / +3 | rep −3, no postal offer for two years | medium | yearly, limit 20, then 16, then 12 days |
| R07 | Niedrigwasser / Low water | Shipping agent Cornelius Brack | R2, low water forecast (or a fixed dry year), St. Goar connected | 700 materials from the brickworks delivered to Boppard and Bacharach, at least 250 each | 60 days | none | 1.5 × fare plus 40,000 / 150 / +3 | rep −2 | low | every low water |
| R08 | Hochwasserfrei nach Bacharach / Dry feet to Bacharach | District president Freiherr von Haldern | R3, years 1 to 6, no flood-safe route between St. Goar and Bacharach | a route between the two stations with every edge at least 5 m above the river, built for at most 8.0 M Mark, and one fare-paying train over it | 720 days | 200,000 | 1,200,000 / 400 / +8 | deposit, rep −4 | high | once |
| R09 | Kurgäste / Spa guests | Spa and improvement society of Boppard | R1, from year 2 | 800 spa guests from St. Goar and Bacharach delivered to Boppard between day 120 and 270, none waiting over 40 days | day 270 | none | 60,000 / 80 / +3 | rep −2 | low | yearly, +15% |
| R10 | Auf Kredit gebaut / Built on credit | Banking house Kessel & Söhne | R2, two towns connected, cash under 6 M | a project loan of at least 3 M taken, the third town connected within 540 days, no instalment missed for 720 days | 720 days | none | 150,000 interest rebate / 250 / +3, bank grade up | rep −5, 100 basis points surcharge for two years | medium | once |
| R11 | Der Dreijahresvertrag / The three-year contract | Works director Tewes | R3, from year 4, siding exists | three years in a row, each with 3,000 coal and 4,500 ore delivered and at most 30 days on which the works stood for lack of input | 3 years | 300,000 | 250,000 per kept year, 600,000 at the end / 700 / +10 | deposit, rep −6, ends at the first failed year | high | once a decade, scaled to the works |
| R12 | Stahl zum Schiff / Steel to the ship | Harbour master Jost Pelzer | R3, steelworks producing, harbour within reach | the export harbour takes in 480 steel and 240 oil | 90 days (sailing day) | 40,000 | 220,000 / 220 / +4 | deposit, rep −3 | medium | up to three sailings a year |
| R13 | Die Wallfahrt / The pilgrimage | Dean Matthias Löhr | R3, from year 3, three towns connected | 95% of 600 pilgrims reach Boppard between day 140 and 160 and leave it between day 165 and 185 | day 185 | none | 150,000 / 200 / +5 | rep −4 | medium | every second year |
| R14 | Fangzaun am Hang / Fence on the valley side | District president | R3, rockfall events live, 3 km of flagged track | every flagged edge between St. Goar and Bacharach protected by day 300 | day 300 | none | half the cost back, at most 400,000 / 250 / +4 | rep −2 if a rockfall closes the line over 3 days in the next two years | low | once per line |
| R15 | Die Hochwasser-Zusage / The flood pledge | District president | R4, floods live, accept by day 30 | if a flood is declared, a fare-paying train reaches each town in every 15-day span of it | day 120 | 250,000 | flood kept: 1,500,000 / 500 / +10; no flood: 60,000 / 50 / 0 | deposit, rep −6 | high | yearly |
| R16 | Hoher Besuch / The state visit | Court marshal's office | R4, three trains on shared track, 60 days' notice | one named train leaves Boppard inside a 2-day window, reaches Bacharach within 22 days, held under 6 game hours | fixed date | 100,000 | 400,000 / 350 / +8 | deposit, rep −8 | high | about once a decade |
| R17 | Kriegsfahrplan / War timetable | Line command | R3, 1914 to 1918 | each year 24 state trains pass from Boppard to Bacharach, each held under 12 hours, and own passenger deliveries stay at 70% of the year before | 4 years | none | 300,000 per year / 800 / +8 | rep −5 per failed year | medium | once; again 1939 to 1945 |
| R18 | Die Kesselfrist / The boiler deadline | Boiler inspector Baurat Dornfeld | R3, wear and depot live | a depot stands, and every steam locomotive has condition 0.8 or better on inspection day | 300 days | none | 120,000 / 200 / +3 | failed engines withdrawn 60 days, rep −3 | medium | every six years |
| R19 | Teilhaber der Ziegelei / Partner in the brickworks | Widow Henriette Amrhein, owner | R4, stakes live, brickworks within reach | stake bought, and 5,000 materials leave the works by rail in the next 360 days | 360 days | none | 150,000 / 400 / +5 | rep −3 | medium | once; twin as a minority stake in the steelworks |
| R20 | Platz im Tal / Room in the valley | Chamber of commerce | R3, a line with three trains and over 80 held train hours in 30 days | for 120 days, five trains on St. Goar to Bacharach with at most 20 held train hours per 30 days | 240 days | none | 200,000 / 300 / +4 | rep −2 | medium | per line, train count rises |
| R21 | Strom durchs Tal / Wires through the valley | Regional power company Talstrom | R5, from 1956 | every edge between Boppard and Bacharach electrified within 4 years, then 80% of train kilometres electric for 360 days | 5 years | 500,000 | 2,000,000 / 900 / +10 | deposit, rep −5 | high | once |
| R22 | Durch die Krise / Through the slump | District president | R4, 1930 to 1932 | in each of three years every town gets 12 passenger train arrivals, no instalment is missed, no train is sold | 3 years | none | 350,000 per year / 700 / +9 | rep −6 | medium | once; twin in 1974 |
| R23 | Die Rheinbrücke / The Rhine bridge | Provincial diet | R6, a right-bank place exists, company value 40 M | a rail bridge over the Rhine and a route from a left-bank station to the right bank; stages at 2, 4 and 5 years | 5 years | 1,000,000 | 2,000,000 per stage / 1,500 / +15 | deposit, later stages lost, rep −10 | high | once |
| R24 | Der Schnellzug "Rebenland" / The Rebenland express | Ministry of transport, long-distance office | R5, from 1950 | a named train runs Boppard to Bacharach in 12 days or less, 20 runs in 360 days, 18 of them inside the limit | 360 days | 300,000 | 1,200,000 / 800 / +10 | deposit, rep −6 | high | yes, limit 9 days |
| R25 | Gewerbe- und Gartenschau / Trade and garden show | Exhibition society of St. Goar | R4, from year 8, again after 1960 | 3,600 visitors delivered to St. Goar in 120 days, at most 15% give up waiting | 120 days | 150,000 | 700,000 / 500 / +8 | deposit, rep −5 | medium | once a decade |
| R26 | Dampf am Sonntag / Steam on Sundays | Railway friends' society | R4, from 1970, a steam locomotive built before 1910 still owned | that engine makes 10 excursion round trips from St. Goar to Bacharach in 360 days, carries 2,000 excursionists and never fails in section | 360 days | none | 150,000 / 400 / +8 | rep −2 | low | yearly |
| R27 | Die große Wette / The big wager | A consortium of iron merchants, through agent Brack | R5, R11 kept once | the export harbour takes in 1,800 steel | 150 days | 600,000 | 2,500,000 / 900 / +8 | deposit, rep −6 | high | every five years, +15% |
| R28 | Die goldene Uhr / The golden watch | Chamber of commerce | R6, eight trains, wear live | 360 days with no train failed in section, at most 150 held train hours, no line closed over 3 days | 360 days | none | 800,000 / 1,200 / +12 | none | medium | yearly |

## Ratings

Fun, clarity and exploit resistance: 5 is best. Build cost: 1 is cheap (existing systems plus a counter), 5 is dear (needs a feature that does not exist).

| ID | Fun | Clarity | Exploit resistance | Build cost | | ID | Fun | Clarity | Exploit resistance | Build cost |
|---|---|---|---|---|---|---|---|---|---|---|
| R01 | 3 | 5 | 4 | 1 | | R15 | 5 | 3 | 3 | 5 |
| R02 | 3 | 5 | 4 | 1 | | R16 | 4 | 3 | 4 | 3 |
| R03 | 4 | 4 | 4 | 2 | | R17 | 3 | 3 | 3 | 4 |
| R04 | 3 | 4 | 4 | 2 | | R18 | 3 | 4 | 4 | 4 |
| R05 | 4 | 4 | 3 | 2 | | R19 | 4 | 4 | 3 | 4 |
| R06 | 3 | 3 | 3 | 3 | | R20 | 4 | 3 | 2 | 2 |
| R07 | 3 | 4 | 3 | 2 | | R21 | 4 | 4 | 4 | 3 |
| R08 | 5 | 3 | 3 | 3 | | R22 | 3 | 4 | 3 | 2 |
| R09 | 2 | 4 | 4 | 2 | | R23 | 5 | 4 | 4 | 5 |
| R10 | 4 | 4 | 3 | 2 | | R24 | 5 | 4 | 3 | 3 |
| R11 | 4 | 4 | 4 | 2 | | R25 | 4 | 4 | 3 | 2 |
| R12 | 4 | 5 | 4 | 1 | | R26 | 4 | 4 | 4 | 3 |
| R13 | 4 | 3 | 4 | 3 | | R27 | 5 | 5 | 4 | 1 |
| R14 | 3 | 3 | 4 | 4 | | R28 | 4 | 3 | 3 | 4 |

## The best twelve

### R02 Kohle vor dem Frost / Coal before the frost

> "Der Rhein führt im Winter Eis, und die Kähne bleiben aus. Schaffen Sie mir bis zum Frost 500 Einheiten Kohle an die Hütte, so soll es Ihr Schade nicht sein. Tewes, Hüttendirektor."
>
> "The Rhine carries ice in winter and the barges stay away. Bring 500 units of coal to my works before the frost and you will not regret it. Tewes, works director."

This is the first freight quest a rookie can keep: two trips with ten wagons, or four with five. The decision is small but real. Ten open wagons cost about 210,000 Mark, and the player can instead hang five on the passenger train and hope two months are enough. Only deliveries after acceptance count, so a full works store on the day of signing is worth nothing.

### R01 Ziegel für das Schulhaus / Bricks for the schoolhouse

> "Die Stadt Bacharach baut ein neues Schulhaus am Markt. Der Rat bittet die Bahn, 150 Einheiten Ziegel binnen dreier Monate anzufahren."
>
> "The town of Bacharach is building a new schoolhouse on the market square. The council asks the railway to bring 150 units of brick within three months."

The expansion paper's "town building contract" in Rhine dress. It is the only quest that ends in something the player can look at, and the building should appear where the town plot plan has a free slot. The question for the player is whether mineral wagons or goods vans go on which train, because both carry materials and the vans are also needed for steel later.

### R04 Lesehelfer / Harvest hands

> "Die Trauben hängen schwer, und im Tal fehlen die Hände. Bringen Sie uns im Herbst 500 Lesehelfer aus Boppard und St. Goar nach Bacharach, ehe der Most verdirbt."
>
> "The grapes hang heavy and the valley is short of hands. Bring us 500 pickers from Boppard and St. Goar to Bacharach this autumn, before the must spoils."

Pickers are a tagged passenger batch that waits at two stations through a 50-day window. They compete with ordinary travellers for seats, so the cheap answer is two more coaches and the better answer is a second train that stays useful afterwards. In a good harvest year (event H4) the cooperative doubles the number, and the player who bought coaches last autumn is ready for it.

### R03 Das Anschlussgleis / The works siding

> "Das Abfahren von der Station zur Hütte kostet mich täglich Fuhrlohn und Zeit. Legen Sie ein Gleis auf meine Terrasse und fahren Sie Erz und Kohle bis vor den Ofen; die Hütte trägt ihren Teil."
>
> "Carting from the station to the works costs me wages and time every day. Lay a track onto my terrace and bring ore and coal to the furnace door; the works will bear its share."

The steelworks stands on a bench on a 13% valley side, so the siding is an engineering problem in its own right: a ramp within the 2.5% branch limit, or a longer approach from the south. The 250,000 Mark reward is meant to cover about half of a sensible siding. It also teaches the feature that R11, R12 and R27 need.

### R12 Stahl zum Schiff / Steel to the ship

> "Der Dampfer legt am genannten Tage an und wartet auf niemanden. Er nimmt 480 Einheiten Stahl und 240 Einheiten Öl; was fehlt, bleibt am Kai liegen."
>
> "The steamer calls on the day named and waits for nobody. She takes 480 units of steel and 240 of oil; whatever is missing stays on the quay."

The harbour only works when steel and oil arrive in its recipe share of two to one, and they come from opposite ends of the valley: steel from Bacharach, oil from Boppard. The player has to run two flows into one siding at St. Goar on a date. Tank wagons are a new purchase for most players at this point.

### R05 Das Weinfest / The wine festival

> "Zum Weinfest erwartet Bacharach an die 900 Gäste von rheinabwärts. Wer sie herbringt und nach dem Feste wieder heim, dem dankt die Stadt mit barer Münze und gutem Ruf."
>
> "For the wine festival Bacharach expects some 900 guests from down the river. Whoever brings them, and takes them home again afterwards, will have the town's thanks in coin and good name."

The return leg is what makes this a timetable problem. Visitors become a second batch at Bacharach when the window closes, and a train that has just left for Boppard will not be back for a month. The player must decide which trains to hold at Bacharach, and a short platform there limits the coaches. Failure is visible as a crowd left on the platform.

### R08 Hochwasserfrei nach Bacharach / Dry feet to Bacharach

> "Die Uferstraße stand in diesem Jahrhundert dreimal unter Wasser. Die Regierung zahlt einen Zuschuss für eine Bahn, die fünf Meter über dem Strom bleibt und nicht mehr als acht Millionen kostet."
>
> "The bank road has been under water three times this century. The government will pay a subsidy for a railway that stays five metres above the river and costs no more than eight million."

The suggested bank line costs about 5 M and a line over the heights several times that. Eight million with a height rule forces the middle way: a shelf cut into the valley side with one or two short tunnels where the rock comes down to the water. It pays off again when flood events ship, because the player already owns the route that stays open. The cost is summed over the edges of the qualifying route, so building cheap and low first does not help.

### R10 Auf Kredit gebaut / Built on credit

> "Ein Unternehmen, das nur aus der Kasse baut, bleibt klein. Nehmen Sie drei Millionen bei uns auf, schließen Sie die dritte Stadt an und zahlen Sie pünktlich, so erlassen wir Ihnen einen Teil der Zinsen."
>
> "A company that builds only from its cash box stays small. Borrow three million from us, connect the third town and pay on time, and we shall remit part of the interest."

Both blind players never needed the bank. This quest makes the loan the subject and rewards paying it back on time with a better grade, which matters for R21 and R23. It is offered only while cash is under 6 M, so a rich player cannot take a loan they do not need and repay it the next day; early repayment before day 360 voids the quest.

### R11 Der Dreijahresvertrag / The three-year contract

> "Ein Hochofen, der kalt wird, ist ein teurer Steinhaufen. Ich biete Ihnen einen Vertrag auf drei Jahre: 3.000 Einheiten Kohle und 4.500 Einheiten Erz im Jahr, und kein Monat Stillstand."
>
> "A blast furnace gone cold is an expensive heap of stone. I offer you a contract for three years: 3,000 units of coal and 4,500 of ore a year, and not a month of standing idle."

That is about 62% of what the works can take, or one coal train and two ore trains all year on a single line that also carries passengers. The idle-day rule stops the player from delivering everything in one autumn rush. Three years is long enough for a boiler certificate, a flood or a failed engine to fall inside it, so a spare locomotive becomes a sensible purchase for the first time.

### R27 Die große Wette / The big wager

> "Meine Auftraggeber brauchen 1.800 Einheiten Stahl im Exporthafen, in fünf Monaten und nicht einen Tag später. Sie hinterlegen 600.000 Mark; liefern Sie, so erhalten Sie das Vierfache obendrauf."
>
> "My principals need 1,800 units of steel in the export harbour, in five months and not a day later. You put down 600,000 Mark; deliver, and you receive four times that on top."

The number is chosen against the recipes. 1,800 steel is 150 furnace cycles, so the works needs 1,500 coal and 2,250 ore, and the harbour will only swallow the steel if 900 oil arrives from Boppard as well. That is the whole valley working at three quarters of its limit for 150 days. A player who reads the works cards can calculate before signing whether their trains and loops are enough, which is the kind of decision the red team asked for.

### R15 Die Hochwasser-Zusage / The flood pledge

> "Kommt das Wasser, so ist die Straße auf Wochen gesperrt und das Tal abgeschnitten. Verpflichten Sie sich heute, die Züge auch dann fahren zu lassen, so zahlt die Regierung reichlich; bleibt der Strom friedlich, so haben Sie wenig verloren."
>
> "If the water comes, the road is closed for weeks and the valley is cut off. Pledge today that the trains will run even then, and the government pays well; if the river stays quiet, you have lost little."

A bet on the player's own alignment. With a flood-safe route (R08) it is nearly free money in a flood year. With a bank line it is a gamble on the weather, unless the player spends the spring raising the worst kilometre. It needs the flood event and a forecast the player can read before day 30.

### R23 Die Rheinbrücke / The Rhine bridge

> "Zwischen Koblenz und Mainz trägt keine Brücke die Bahn über den Strom. Der Landtag bewilligt sechs Millionen in drei Raten dem, der sie baut; wer die Fristen versäumt, verliert die folgenden."
>
> "Between Koblenz and Mainz no bridge carries the railway across the river. The diet grants six million in three instalments to whoever builds one; miss a date and the later instalments are lost."

The megaproject of the expansion paper. The river is widest where the banks are flat and narrowest where the rock is steepest, so the cheap span has the dearest approaches. Staged payment means the player must finance the first two years, probably with a loan. It depends on right-bank places being added to the map.

## Briefs for the other sixteen

- R06: "Die Post will ihre Briefe nicht länger dem Zufall überlassen. Befördern Sie neun von zehn Sendungen binnen zwanzig Tagen, so schließen wir auf ein Jahr ab." / "The post office will no longer leave its letters to chance. Carry nine in ten within twenty days and we sign for a year."
- R07: "Der Pegel fällt, meine Kähne liegen fest. Übernehmen Sie die Ziegel für Boppard und Bacharach, ich zahle anderthalbfache Fracht." / "The gauge is falling and my barges lie fast. Take over the bricks for Boppard and Bacharach; I pay freight and a half."
- R09: "Die Saison beginnt, und unsere Gäste scheuen die Postkutsche. Bringen Sie 800 Kurgäste nach Boppard, und lassen Sie keinen lange warten." / "The season opens and our guests shun the mail coach. Bring 800 spa guests to Boppard and keep none waiting long."
- R13: "Die Gemeinden ziehen im Mai zur Bergkapelle über Boppard. Bringen Sie 600 Pilger hin und nach der Andacht wieder heim." / "In May the parishes go to the hill chapel above Boppard. Take 600 pilgrims there and home again after the service."
- R14: "Am Hang über Ihrem Gleis lösen sich Steine. Sichern Sie die bezeichneten Strecken vor dem Winter; die Regierung trägt die Hälfte." / "Stones are working loose above your track. Secure the marked lengths before winter; the government bears half."
- R16: "Seine Hoheit bereist das Rheintal und wünscht die Bahn zu benutzen. Der Sonderzug hat pünktlich abzufahren und ohne Aufenthalt durchzukommen." / "His Highness is touring the valley and wishes to go by rail. The special must leave on time and pass without a stop."
- R17: "Die Linie steht ab sofort im Dienste des Heeres. Militärzüge haben Vorrang; der bürgerliche Verkehr ist dennoch aufrechtzuerhalten." / "The line now serves the army. Military trains have priority; civil traffic is to be kept up all the same."
- R18: "In zehn Monaten prüfe ich jeden Kessel Ihrer Gesellschaft. Was nicht in Ordnung ist, lege ich still." / "In ten months I shall inspect every boiler your company owns. Whatever is not in order, I shall shut down."
- R19: "Die Ziegelei ist mir allein zu schwer geworden. Treten Sie als Teilhaber ein und sorgen Sie dafür, dass die Ware auf der Schiene abgeht." / "The brickworks has grown too heavy for me alone. Come in as partner and see that the goods leave by rail."
- R20: "Die Kaufleute klagen über Züge, die stundenlang vor dem Signal stehen. Schaffen Sie Platz für fünf Züge, ohne dass einer wartet." / "The merchants complain of trains standing for hours at the signal. Make room for five trains without one of them waiting."
- R21: "Unser Kraftwerk hat Strom übrig, Ihre Lokomotiven brauchen Kohle. Spannen Sie den Fahrdraht von Boppard bis Bacharach; wir beteiligen uns." / "Our power station has current to spare and your engines burn coal. String the wire from Boppard to Bacharach; we shall share the cost."
- R22: "Die Fabriken entlassen, die Kassen sind leer. Halten Sie den Verkehr in alle drei Städte aufrecht, und die Regierung wird es nicht vergessen." / "The factories are laying off and the coffers are empty. Keep the service to all three towns and the government will not forget it."
- R24: "Der Fernzug 'Rebenland' soll künftig durch Ihr Tal laufen. Zwölf Tage von Boppard bis Bacharach, und das zuverlässig." / "The long-distance train 'Rebenland' is to run through your valley. Twelve days from Boppard to Bacharach, and reliably."
- R25: "St. Goar richtet die Gewerbe- und Gartenschau aus. Wir rechnen mit 3.600 Besuchern, die alle mit der Bahn kommen wollen." / "St. Goar is to hold the trade and garden show. We count on 3,600 visitors, all of whom mean to come by train."
- R26: "Sie besitzen noch eine Dampflok aus Kaisers Zeiten. Lassen Sie sie sonntags für uns fahren; die Leute kommen von weit her." / "You still own a steam engine from the Kaiser's day. Let her run for us on Sundays; people will come a long way."
- R28: "Ein Jahr ohne liegengebliebenen Zug hat im Tal noch keiner gesehen. Gelingt es Ihnen, so überreicht die Kammer die goldene Uhr." / "Nobody in the valley has yet seen a year without a stranded train. Manage it and the chamber presents the golden watch."

## Exploit notes

- Every quantity counts from the tick of acceptance and at the named receiver. The global `delivered` totals cannot be used, because coal left at Boppard would count for the steelworks.
- R02, R11 and R12 ask for flows the player may already run. Each should require a quantity above the player's own average of the last 90 days, or the offer should only appear while that average is below half the target.
- Quest passengers are tagged. Ordinary travellers do not count, and tagged ones who give up are a loss.
- R08 and R23 sum construction cost over the final route's edges, whoever built them and whenever. A fare-paying train must use the route.
- R20 is the weakest: a player can park trains. It needs a minimum of delivered units per train over the 120 days.
- R15 pays a retainer when no flood comes. Keep it below the interest on the deposit, or accepting it every year is free money.
- Deposits matter only while money matters. With today's balances (income twenty times the dearest purchase) all penalties here are noise; the freight rebalance comes first.

## Top ten for a first release

1. R02 Coal before the frost
2. R01 Bricks for the schoolhouse
3. R04 Harvest hands
4. R03 The works siding
5. R12 Steel to the ship
6. R05 The wine festival
7. R08 Dry feet to Bacharach
8. R10 Built on credit
9. R11 The three-year contract
10. R27 The big wager

They cover ranks R1 to R5, all three towns and all six works, and none needs wear, weather, stakes or new map places. R15 and R23 are the best of the rest and wait for floods and the right bank.

## Counters the simulation needs

Already there: total deliveries per cargo, connected towns, monthly accounts, held ticks per route (`lineStats`), freight handled per station, construction cost, span kinds and electrification per edge, siding records with `builtYear`, age and condition per train, the bank's record of missed instalments.

Missing:

1. Deliveries per receiving works or town and per cargo since a given tick, with the stop they arrived at (station or private siding).
2. Tagged passenger batches with origin, destination and window, and counts of delivered and given up.
3. Age of each mail unit at delivery.
4. Days on which a works did not run for lack of an input.
5. Intake at the export harbour (units consumed, not units lying in the store).
6. A route query between two stations that returns the lowest height above river level and the summed construction cost of its edges.
7. Passenger train arrivals per station in a window.
8. A named train or run: departure tick, arrival tick and held ticks for one trip, and a count of runs inside a limit.
9. State trains as guest consists on the player's line (R17).
10. Electric share of train kilometres.
11. From the event system: flood declared, days a line was closed, trains failed in section, rock-risk flag and protection per edge.
12. A link between a quest and a loan, and early repayment detected.
13. Stake held in a works and units leaving it by rail.
14. Build year per locomotive (today age sits on the train service, not the vehicle) and a depot building.
15. The player's 90-day average per flow, for the baseline rule.

## Open questions

- Should wine casks become a quest cargo carried in covered vans? It would give the cooperative a freight job, at the cost of the first cargo that no works produces.
- Festivals and visits are windows of weeks because a leg takes 12 days. Is that acceptable to the owner, or should special trains run on a faster clock?
- Under the 60-day calendar a round trip from Boppard to Bacharach is most of a year, and R11's yearly targets shrink to 500 coal and 750 ore. Do multi-year quests keep their meaning there?
- R21 is dated 1956 because the only Rhine electric locomotive in the content is the E 10. The expansion paper speaks of electric traction in the 1920s; an earlier engine would move the quest to mid-game.
- R23 needs right-bank places. Until they exist, the bridge has no destination.
- XP values assume a scale where R6 lies near 10,000. They need the framework's thresholds.
