# Side quests for the Norwegian fjords (Zusatzaufträge Norwegen)

Written 2027-01-02 from the source on `main` (read only) and the studio papers. Nothing was run. `FRAMEWORK.md` did not exist yet, so the quests use the assumed fields: giver, brief, offer condition, measurable objective, deadline, deposit, reward in money, experience and reputation, penalty, risk class. All numbers are proposals for a balance run.

## What the region really has

| Fact | Source | Value |
|---|---|---|
| Towns | `src/content/norway.ts` | Sundvik (1,800), Granli (1,250), Fjellhavn (3,200) |
| Distances, straight | town positions | Sundvik to Granli 3.0 km, Granli to Fjellhavn 4.8 km, Sundvik to Fjellhavn 7.8 km |
| Works | `src/content/industries.ts` | Granli Forest: 20 timber a day, store 500. Sundvik Sawmill: 10 timber into 7 lumber per half day, so 14 lumber a day at most, store 500 |
| Town material | `town-growth.ts` | lumber, building cap 60 |
| Fares | `tariffs.ts` | passengers 20 + 8 per km, mail 10 + 4 per km, freight 30 + 7 per km, plus 20 per unit of building material |
| Stock | `vehicles.ts` | Nord 2-6-0 120,000; coach 30,000 (48 seats, 24 mail); freight wagon 24,000 (40 units). Electric from 1922, diesel 1960 and 1981 |
| Track | `track-classes.ts` | local 4 %, regional 3 %, main line 2.25 % |
| Landmarks | `norway-v3.ts`, `norway-engineering.ts` | waterfall with its plunge pool at about (3200, 6350); fjord crossing of about 700 m at Sundvik; Granli mountain spur with a tunnel corridor of about 875 m; three cliff belts |
| Daily travellers | `floor(population × 0.025)` | Sundvik 45, Granli 31, Fjellhavn 80 |
| Money | owner | start 5.0 M NOK, starter network about +0.5 M a year |

Two things the brief names do not exist in Norway today: a harbour works (the export harbour is Rhine and Tyne content) and any place besides the three towns and two works. Quests that need them are marked "needs" and stay out of the first release.

Conventions. Amounts are whole NOK. Deadlines are operating days, so they hold in the 360-day and the 60-day calendar alike. Passenger targets are set from the demand model (population), never from what the player carried last year, so nobody gains by running a poor service before an offer. Budgets for engineering quests are a share of the planner's own quote at the moment of the offer, because I did not measure building costs. Experience (XP) runs from 20 for a small job to 500 for a megaproject. Reputation is per giver, plus or minus 1 to 3. Ranks R1 (rookie manager) to R6 (railroad tycoon) are placeholders for the framework's ladder.

## Catalogue

Ratings 1 to 5, higher is better in every column: F fun, C clarity, E exploit resistance, B build cost (5 means it needs almost nothing new). "Rep." says whether the quest may return in later years with scaled numbers.

| ID | Title (DE / EN) | Giver | Offered | Objective | Deadline | Deposit | Reward NOK / XP | Penalty | Risk | Rep. | F C E B |
|---|---|---|---|---|---|---|---|---|---|---|---|
| N01 | Bauholz für das Schulhaus / Timber for the schoolhouse | Granli parish council | 1900+, R1, sawmill and Granli served | 300 lumber delivered at Granli | 120 d | none | 45,000 / 25 | reputation −1 | low | yes, other buildings and towns, 300 to 800 | 3 5 4 5 |
| N02 | Markttag in Fjellhavn / Market day at Fjellhavn | Fjellhavn traders' guild | 1900+, R1, Fjellhavn connected | 450 market visitors delivered in a 3-day window, at most 40 left waiting at its end | announced 60 d ahead | none | 60,000 / 40 | reputation −1, town demand −5 % for 360 d | low | yearly | 4 4 4 4 |
| N03 | Stämme vor dem Frost / Logs before the frost | Sundvik Sawmill, proprietor Aslak Brenna | 1900+, R1, forest and sawmill on the network | 1,800 timber from Granli Forest to the sawmill | 120 d before winter | 20,000 | 90,000 / 50 | deposit lost | medium | yearly, up to 2,200 | 4 5 4 5 |
| N04 | Die Nachtpost / The night mail | District postmaster, Sundvik | 1901+, R1, all three towns connected | no mail older than one day at any station on 80 of 90 days | 90 d | none | 40,000 / 30, then 40,000 per renewed quarter | contract ends after 10 late days | low | renews | 3 4 4 4 |
| N05 | Haltepunkt am Wasserfall / A halt at the falls | Hotelier Solveig Aamodt, Hotel Fossen | 1902+, R2, Sundvik to Granli open | halt within 400 m of the plunge pool, joined to the network, 2 trains a day for 60 d | 540 d | 30,000 | 180,000 / 120, plus 60 summer visitors a day for good | deposit lost | medium | no | 5 4 4 2 |
| N06 | Die Linie mit 2,25 % / The 2.25 per cent line | County engineer Thorvald Lindqvist | 1903+, R2, two towns connected, Fjellhavn not | Granli to Fjellhavn in service, steepest grade 2.25 %, cost at most 115 % of the planner's cheapest quote | 720 d | 50,000 | subsidy of 30 % of building cost, at most 400,000 / 150 | deposit lost | medium | once per town pair | 5 4 4 4 |
| N07 | Regatta auf dem Fjord / Regatta on the fjord | Sundvik Rowing Club | 1903+, R2, all towns connected | 600 visitors into Sundvik on the day, at most 30 still there at the end of the next day | announced 90 d ahead | 15,000 | 110,000 / 70 | deposit lost, reputation −2 | medium | every second year | 5 4 4 3 |
| N08 | Sommerfrische / Summer visitors | Fjellhavn innkeepers' association | 1904+, R2 | 2,400 summer guests delivered at Fjellhavn in the summer quarter, at most 5 % left behind | 90 d | none | 130,000 / 80 | reputation −1 | low | yearly, +15 % a year | 3 4 4 4 |
| N09 | Die Wette des Konsuls / The consul's wager | Timber merchant Consul Edvard Rasmussen | 1904+, R2, sawmill and Fjellhavn served | 1,000 lumber delivered at Fjellhavn | 45 d | 100,000 | 400,000 / 160 | deposit lost | high | every third year | 5 5 3 5 |
| N10 | Schnittholz auf drei Jahre / Lumber for three years | Rasmussen & Son, timber merchants | 1905+, R2, N03 kept once | 4,000 lumber at Fjellhavn in each of three 360-day periods | 1,080 d | 60,000 | 120,000 a period, 200,000 at the end / 300 | 80,000 for a missed period, contract ends | medium | once per decade | 4 5 4 4 |
| N11 | Die Milchfuhre / The milk run | Øvre Dalen dairy cooperative | needs more places; R2 | station at the hamlet, a train leaves before noon on 170 of 180 days | 540 d | none | 90,000 / 90 | reputation −2 | medium | no | 4 4 4 2 |
| N12 | Fjordbrücke im Kostenrahmen / The fjord bridge within budget | County council, bridge committee | 1908+, R3, cash or credit above 1 M | bridge of 500 m or more across the Sundvik narrows, structure cost at most 90 % of the planner's quote, 4 trains a day over it for 60 d | 900 d | 100,000 | 600,000 / 250 | deposit lost, credit grade −1 for 360 d | high | no | 5 3 3 3 |
| N13 | Der Dampfer wartet nicht / The steamer does not wait | Harbour master Nils Thorsen, Fjellhavn | needs harbours; R2 | 560 lumber on the quay at each of four sailings | 4 sailings, 40 d apart | 40,000 | 55,000 a sailing / 110 | 20,000 for a short sailing | medium | yearly | 4 4 4 2 |
| N14 | Winterdienst am Pass / Winter service over the pass | County road and rail board | needs weather; R2 | 2 trains each way between Granli and Fjellhavn on 85 of 90 winter days | 90 d | none | 150,000 / 100, half the cost of snow fences | reputation −2 | medium | yearly | 4 4 4 2 |
| N15 | Sturmholz / Windfall timber | Granli forest owners' cooperative | needs events, after a gale; R1 | 1,500 extra logs carried away from the forest | 60 d | none | 75,000 / 50 | none, the wood rots | low | after each gale | 4 4 4 3 |
| N16 | Der zweite Wald / The second forest | Sawmill board | needs stakes and places; R3 | average 30 timber a day into the sawmill | 180 d, inside 720 d | none | 200,000 / 180 | works loss | medium | no | 4 4 4 2 |
| N17 | Der Morgenexpress / The morning express | District governor's office | 1910+, R3 | Sundvik to Fjellhavn, run time under 9 minutes on 50 of 60 days | 720 d | 40,000 | 250,000 / 170 | deposit lost | medium | later at 7 minutes | 4 3 4 3 |
| N18 | Ein Lokschuppen für Granli / An engine shed for Granli | Granli parish council | needs depots; R2 | depot at Granli, two engines based there for 720 d | 900 d | none | 80,000 / 60, Granli grows faster | reputation −1 | low | no | 2 4 4 2 |
| N19 | Ein Jahr ohne Ausfall / A year without a failure | State railway inspector | needs wear; R3, 3 engines | 360 d, no failure in section, no engine below 70 % condition, at least last year's train-kilometres | 360 d | 30,000 | 160,000 / 120, credit grade +1 for 360 d | deposit lost | medium | every fifth year | 3 4 4 2 |
| N20 | Neutralitätswache / The neutrality guard | Ministry of Defence, transport office | 1914, R3, all towns connected | 12 state specials a year, each no more than one day late, for four years | 1,440 d | none | 90,000 a year, 300,000 at the end / 350 | 40,000 for a late year | medium | no | 4 3 4 2 |
| N21 | Unter Draht / Under the wire | County power board | 1922+, R4 | Granli to Fjellhavn electrified, only electric engines on it for 360 d | 1,080 d | 100,000 | 40 % of the wiring cost, at most 500,000 / 220 | deposit lost | medium | once per line | 3 4 4 3 |
| N22 | Der Komiteezug / The committee train | Parliamentary railway committee | needs events; 1912+, R3, 3 trains | special from Sundvik to Fjellhavn and back on a fixed day, no more than 10 minutes late | one day, 120 d ahead | none | 50,000 / 150, reputation +3 | reputation −3 | high | every tenth year | 4 4 4 2 |
| N23 | Holz auf Termin / Lumber on account | Consul Rasmussen | 1908+, R3 | 90 extra per lumber unit delivered at Fjellhavn, for at most 5,000 units in 360 d | 360 d | 150,000, not returned | up to 450,000 / 30 per 1,000 units | only the deposit | high | every third year | 4 4 3 5 |
| N24 | Die Krisenjahre / The lean years | County council | 1929, R4 | trains per day on every line at or above the 1928 level for 1,080 d | 1,080 d | none | 700,000 / 400 | 150,000 | high | no | 4 3 4 2 |
| N25 | Durch den Granli-Sporn / Through the Granli spur | State Railway Commission | 1925+, R5 | tunnel of 800 m or more in service, Sundvik to Fjellhavn run time 25 % shorter | 1,800 d | 300,000 | 1,500,000 in three stage payments / 500 | deposit lost, credit grade −1 | high | no | 5 4 4 3 |
| N26 | Gegen den Bus / Against the bus | County transport board | needs road competition; 1935+, R4 | rail share Sundvik to Granli 60 % or more in three years running | 1,080 d | none | 250,000 a year / 350 | none, the share falls | medium | per town pair | 4 3 4 1 |
| N27 | Ein Zug für alles / One train for everything | State timber office | 1960+, R5 | 6,000 timber into the sawmill in 360 d with one freight engine in the company | 360 d | 50,000 | 350,000 / 200 | deposit lost | medium | no | 4 5 3 4 |
| N28 | Der Veteranenzug / The veteran train | Fjellhavn Railway Society | needs wear; 1970+, R5 | a Nord 2-6-0 aged 60 years, in running order, 20 summer specials with 90 % of seats filled | 360 d | none | 120,000 a year / 250 | none | low | yearly | 5 4 4 2 |

## The best twelve

### N02 Markttag in Fjellhavn / Market day at Fjellhavn

Giver: Fjellhavn traders' guild.

DE: "Zum Herbstmarkt erwarten wir die Leute aus Sundvik und Granli in Scharen. Stellen Sie Züge, die alle hin und am Abend wieder heim bringen, und die Kaufmannschaft wird es Ihnen danken."
EN: "For the autumn market we expect the people of Sundvik and Granli in crowds. Provide trains that bring them all in and home again at night, and the traders will show their thanks."

Offered from 1900 at R1 once Fjellhavn is connected, 60 days before the market. For three days Sundvik and Granli send about four times their normal travellers to Fjellhavn, some 600 in all. The objective is 450 of them delivered inside the window and at most 40 still waiting at its end. No deposit. Reward 60,000 NOK, 40 XP, reputation +1. Failure costs reputation and 5 % of Fjellhavn's demand for a year, the same figure the exhibition event uses. Risk low. It returns every year, with the crowd growing with the towns.

The player has 60 days to decide between two more coaches for 60,000, a second train or a passing loop. Only the loop and the train still earn after the market.

### N03 Stämme vor dem Frost / Logs before the frost

Giver: Sundvik Sawmill, proprietor Aslak Brenna.

DE: "Ehe der Frost den Waldweg sperrt, brauche ich 1.800 Stämme auf meinem Platz. Liefern Sie pünktlich, so zahle ich über den Frachtsatz hinaus."
EN: "Before frost closes the forest road I need 1,800 logs in my yard. Deliver on time and I shall pay above the freight rate."

Offered every year from 1900 at R1 if forest and sawmill both have a station. Objective: 1,800 timber from Granli Forest delivered at the sawmill in 120 days. The forest grows 2,400 in that time and stores only 500, so the player must capture three quarters of the output and may not let the store overflow. Deposit 20,000, reward 90,000 and 50 XP, deposit lost on failure. Risk medium. Later years ask for up to 2,200.

With one wagon on a passenger train the figure is out of reach. The player has to buy wagons or a freight train, and a freight train on the single passenger line is the very case the adviser cannot yet explain. The quest puts a price on solving it.

### N05 Haltepunkt am Wasserfall / A halt at the falls

Giver: Solveig Aamodt, Hotel Fossen.

DE: "Mein Hotel am Wasserfall ist fertig, doch die Gäste kommen nur zu Fuß herauf. Bauen Sie mir einen Haltepunkt, und ich fülle Ihre Wagen den ganzen Sommer."
EN: "My hotel at the falls is finished, yet guests can only reach it on foot. Build me a halt and I shall fill your carriages all summer."

Offered from 1902 at R2 when Sundvik and Granli are joined. Objective: a halt within 400 m of the plunge pool, connected to the network, with two trains a day for 60 days, all inside 540 days. Deposit 30,000. Reward 180,000, 120 XP, and a lasting source of about 60 summer travellers a day at the halt. Risk medium, not repeatable.

The falls drop from 285 m to 22 m between the two valleys. A halt at the bottom is cheap and far from the first line. A halt at the lip needs a climb that a local line at 4 % can just manage. This is the first quest that sends the player into terrain no adviser button covers, and it needs the "connect this station to the nearest track" fix and a place type that is not a town.

### N06 Die Linie mit 2,25 % / The 2.25 per cent line

Giver: County engineer Thorvald Lindqvist.

DE: "Der Kreis wünscht eine Bahn nach Fjellhavn, die auch schwere Züge im Winter bewältigen. Halten Sie 2,25 vom Hundert als größte Steigung ein, und der Kreis trägt ein Drittel der Baukosten."
EN: "The county wishes a railway to Fjellhavn that heavy trains can manage in winter. Keep to 2.25 in the hundred as the steepest grade, and the county will bear a third of the cost."

Offered from 1903 at R2 while Fjellhavn is unconnected. Objective: a line from Granli to Fjellhavn in service within 720 days, no edge steeper than 2.25 %, total cost no more than 115 % of the planner's cheapest local-class quote at the time of the offer. Deposit 50,000. Reward: 30 % of the building cost back, capped at 400,000, and 150 XP. Risk medium. One such dare per town pair.

The cheap way to Fjellhavn climbs at 4 %. The gentle way is longer or needs a cutting and a short tunnel, and the cost ceiling stops the player from buying the answer with one long tunnel. It is the first reason in the game to draw a route by hand and look at the profile.

### N07 Regatta auf dem Fjord / Regatta on the fjord

Giver: Sundvik Rowing Club.

DE: "Am Sonntag nach Sankt Hans rudern die Mannschaften des ganzen Fjords vor Sundvik. Sechshundert Gäste wollen morgens her und abends heim, und keiner soll auf dem Bahnsteig übernachten."
EN: "On the Sunday after Midsummer the crews of the whole fjord row off Sundvik. Six hundred guests wish to come in the morning and go home at night, and none shall sleep on the platform."

Offered from 1903 at R2, every second year, 90 days ahead. Objective: 600 visitors from Granli and Fjellhavn delivered at Sundvik on the day, and at most 30 still at Sundvik at the end of the next day. Deposit 15,000, reward 110,000 and 70 XP, on failure the deposit and two points of reputation. Risk medium.

It is a one-day peak of about four times the daily traffic of the line, in both directions. Coaches bought for it stand idle afterwards unless the player has a use for them, such as the summer visitors of N08. Once hired stock exists, hiring is the better answer.

### N09 Die Wette des Konsuls / The consul's wager

Giver: Consul Edvard Rasmussen, timber merchant.

DE: "Ich wette hunderttausend Kronen, dass Ihre kleine Bahn keine tausend Lasten Schnittholz in fünfundvierzig Tagen nach Fjellhavn schafft. Halten Sie dagegen?"
EN: "I wager a hundred thousand kroner that your little railway cannot bring a thousand loads of sawn timber to Fjellhavn in forty-five days. Will you take the bet?"

Offered from 1904 at R2, at most every third year. Objective: 1,000 lumber delivered at Fjellhavn in 45 days. Stake 100,000, reward 400,000 and 160 XP. Risk high.

The sawmill makes 630 in 45 days, so the wager is lost unless the sawmill's store is nearly full on the day the player signs and the logs keep coming without a gap. The offer stays open for 30 days, so the player can prepare: stop lumber trains, let the store fill to 500, then sign and haul. Preparing is the intended way to win and costs a month of lumber fares. One weak point: the count must take only lumber that leaves the sawmill after signing, or stock parked in wagons wins the bet.

### N10 Schnittholz auf drei Jahre / Lumber for three years

Giver: Rasmussen & Son.

DE: "Wir haben auf drei Jahre Schnittholz nach England verkauft und brauchen jährlich 4.000 Lasten in Fjellhavn. Wer liefert, hat einen festen Kunden; wer ein Jahr versäumt, hat keinen mehr."
EN: "We have sold sawn timber to England for three years and need 4,000 loads a year at Fjellhavn. Who delivers has a steady customer; who misses a year has none."

Offered from 1905 at R2 after N03 was kept once. Objective: 4,000 lumber at Fjellhavn in each of three periods of 360 days. Deposit 60,000. Reward 120,000 per period kept and 200,000 at the end, 300 XP. A missed period costs 80,000 and ends the contract. Risk medium. Once per decade.

The sawmill can make 5,040 a year, so the player needs four fifths of its capacity for three years. That leaves little lumber for the growth of Sundvik and Granli, which feed on the same boards, and the player chooses between the merchant's money and growing towns. A stake in the sawmill with expansion removes the conflict.

### N12 Fjordbrücke im Kostenrahmen / The fjord bridge within budget

Giver: County council, bridge committee.

DE: "Der Kreis will den Fjord bei Sundvik überbrückt sehen, doch nicht um jeden Preis. Bauen Sie die Brücke für neun Zehntel des Voranschlags, so zahlen wir 600.000 Kronen Prämie."
EN: "The county wishes to see the fjord bridged at Sundvik, though not at any price. Build the bridge for nine tenths of the estimate and we shall pay a premium of 600,000 kroner."

Offered from 1908 at R3 with cash or credit above 1 M. Objective: a bridge of at least 500 m across the Sundvik narrows, structure cost no more than 90 % of the planner's quote for the straight crossing at 30 m, open within 900 days and crossed by four trains a day for 60 days. Deposit 100,000. Reward 600,000 and 250 XP. Failure costs the deposit and one credit grade for a year. Risk high.

The saving has to come from the crossing height and the approach: a lower deck is cheaper and needs steeper ramps on the Sundvik shore. The four trains a day stop a bridge to nowhere, so the quest only makes sense with a destination on the far bank. It should therefore be offered together with the first new place there.

### N14 Winterdienst am Pass / Winter service over the pass

Giver: County road and rail board.

DE: "Im Winter ist der Fahrweg nach Fjellhavn wochenlang zu. Halten Sie die Bahn jeden Tag offen, so zahlt der Kreis den halben Schneezaun."
EN: "In winter the road to Fjellhavn is shut for weeks. Keep the railway open every day and the county pays half the snow fences."

Needs the snowdrift event. Offered yearly at R2. Objective: two trains each way between Granli and Fjellhavn on 85 of the 90 winter days. Reward 150,000, 100 XP and half the cost of fences or a shed built during the quest. Failure costs two points of reputation. Risk medium.

It turns weather from a misfortune into a contract. The player pays for fences before winter or trusts the plough and the five days of slack.

### N17 Der Morgenexpress / The morning express

Giver: District governor's office.

DE: "Die Herren vom Amt müssen morgens in Fjellhavn und mittags zurück in Sundvik sein. Schaffen Sie die Strecke in neun Minuten, so reist der Staat fortan mit Ihnen."
EN: "The gentlemen of the office must be in Fjellhavn in the morning and back in Sundvik by noon. Cover the distance in nine minutes and the state will travel with you henceforth."

Offered from 1910 at R3. Objective: a train from Sundvik to Fjellhavn with a measured run time under 9 minutes on 50 of 60 days, inside 720 days. Deposit 40,000, reward 250,000 and 170 XP. Risk medium. It returns later with 7 minutes. The limit must be calibrated against the planner's run times, which I did not measure.

Faster trains earn nothing extra today. Here speed pays: the player upgrades the line to regional class, straightens the worst curve or builds the direct line along the fjord, and must keep the freight train out of the express's way.

### N23 Holz auf Termin / Lumber on account

Giver: Consul Rasmussen.

DE: "Zahlen Sie mir heute 150.000 Kronen, und ich lege ein Jahr lang auf jede Last Schnittholz in Fjellhavn neunzig Kronen drauf. Ob sich das rechnet, ist Ihre Sache."
EN: "Pay me 150,000 kroner today and for one year I shall add ninety kroner to every load of sawn timber at Fjellhavn. Whether that pays is your affair."

Offered from 1908 at R3, every third year. The 150,000 is a price and does not come back. The premium is 90 per lumber unit at Fjellhavn for at most 5,000 units in 360 days, so the most it pays is 450,000. Break-even lies at 1,667 units. XP is 30 per 1,000 units. Risk high once fire and storm events can stop the forest.

The quest cannot fail outright. It has a result on a scale, and the player sees it move all year. It also gives a loan a purpose: borrow 150,000 against a flow the freight forecast can show. It may not run beside N10, or the two rewards stack on the same boards.

### N25 Durch den Granli-Sporn / Through the Granli spur

Giver: State Railway Commission.

DE: "Der Staat will die Fjordbahn als Hauptlinie sehen und trägt anderthalb Millionen bei, wenn der Granli-Sporn durchbohrt wird. Gezahlt wird in drei Raten: Anstich, Durchschlag, erster Zug."
EN: "The state wishes to see the fjord railway a main line and will contribute one and a half million if the Granli spur is pierced. Payment comes in three parts: first blast, breakthrough, first train."

Offered from 1925 at R5. Objective: a tunnel of at least 800 m in service within 1,800 days, and the Sundvik to Fjellhavn run time 25 % shorter than on the day of signing. Deposit 300,000. Reward 1,500,000 in three stage payments and 500 XP. Failure costs the deposit and a credit grade. Risk high.

No yearly profit pays for this bore, so it needs a loan carried over several years, and the later stage payments only come with progress. Staged building does not exist in the game. Until it does, the stages can be: tunnel ordered, tunnel built, first train through.

## Spread over the game

| Years | Rank | Within reach | Ambitious |
|---|---|---|---|
| 1900 to 1903 | R1 | N01, N02, N03, N04 | N05, N06 |
| 1904 to 1913 | R2 to R3 | N07, N08, N15, N18 | N09, N10, N12, N17, N23 |
| 1914 to 1928 | R3 to R4 | N13, N14, N19, N22 | N20, N21, N25 |
| 1929 to 1959 | R4 | N08 and N03 scaled, N14 | N24, N26 |
| 1960 to 1990 | R5 to R6 | N28 | N27, N26 on further town pairs |

The repeating quests (N01 to N04, N07, N08, N14, N15) fill the years between the single ones. After 1930 the list is thin, as it is for the events, and it depends on features that do not exist yet.

## Top ten for a first release

Chosen because they run on what the game has today plus the framework:

1. N03 Logs before the frost
2. N02 Market day at Fjellhavn
3. N09 The consul's wager
4. N06 The 2.25 per cent line
5. N10 Lumber for three years
6. N07 Regatta on the fjord
7. N01 Timber for the schoolhouse
8. N08 Summer visitors
9. N04 The night mail
10. N17 The morning express

N05 is the best quest of the second wave. It waits for places that are not towns and for the branch fix.

## Counters the simulation needs

I searched the content and simulation sources for these and did not find them. The events selection already asks for some of the same machinery.

- A quest ledger: accepted quests with start tick, deadline, progress, deposit held apart from cash, and a ledger category for rewards and penalties.
- Experience and a reputation value per giver.
- Deliveries per quest: units of one cargo from a named origin to a named station inside a window, counted only when loaded after signing.
- Special demand: an extra pool of travellers for one origin, destination and window, and how many of them were delivered and how many were still waiting at the end.
- A quest buyer at a station (the merchant's yard at Fjellhavn). Today a town is the only lumber sink, and I did not check whether a station takes lumber without limit once the town is built out.
- Age of the oldest waiting mail per station per day.
- Trains per day over an edge or between two stations, and departures before a time of day.
- Steepest grade and building cost of the track that joins two stations, and the structure cost of one bridge or tunnel, kept after building. The planner knows both while quoting.
- The planner's quote stored at the offer, as the basis for a budget.
- Measured run time between two stations per trip. The dispatch statistics may already hold it.
- Train-kilometres per year, failures in section, lowest engine condition (needs wear).
- Days a line was closed by weather (needs weather events).
- Ship sailings and the quay store (needs harbours).
- Places that are not towns: hotel halt, hamlet, second forest.
- Rail share per town pair (needs road competition).
- Engines in the company by kind and age, for fleet limits and the veteran.

## Open questions

- Is the harbour in Norway a coming works at Fjellhavn, or should harbour quests stay with Rhine and Tyne? N13 assumes the first.
- May a quest add a permanent source of traffic (the hotel in N05)? That is a better reward than money, and it changes the map.
- Does the 60-day calendar apply to careers? I wrote all deadlines in days so either answer works, and "yearly" then means every 60 days, which may be too often for market day and regatta.
- How many quests may run at once? N10 and N23 must exclude each other in any case.
- Do passenger specials use the normal fare, or a special fare on top of the reward?
