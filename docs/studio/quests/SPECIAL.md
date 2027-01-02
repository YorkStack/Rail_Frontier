# Special commissions (Sonderaufträge)

Thirty optional commissions for the `any` pool. The regional catalogues carry the everyday work. These carry the wagers, the weather, the change of era and the step from railway manager to industrialist. Nothing here was run or measured, and every figure is a tuning target.

## 1. Fit with FRAMEWORK.md

Units, classes A to D, XP, the exposure limit, the partial result at 70%, giver standing and the town demand factor are taken from `FRAMEWORK.md` as written. A row in the tables below that names only a class uses that class's reward, deposit, penalty and XP. Named givers are faces for bodies that exist on the map (the post, the bank, a town, a works, the state, a society), so the card can point the camera at them.

The special pool asks the framework for six things it does not have yet:

1. Wager form. A class D commission in which the whole loss (1.5 P30) is put down at acceptance and there is no residual penalty. Reward 3.0 P30 as for D. The sum at risk is the same; the player sees all of it leave the till on day one. Duration 30 to 60 days where D says 120 to 360, because a tight date is the point.
2. Prestige form. XP and standing of the stated class, money fixed at the class A reward (0.3 P30), no deposit and no residual penalty. Failure costs giver standing and the town factor. Success gives the town factor in every served town of the region.
3. Chains. A `next` field: keeping a step unlocks the following template with the same giver after a stated wait. Giver standing (minus 2 to +3) already carries the memory.
4. Dilemmas. Two offers on one card with an `excludes` link. Taking one lowers standing with the other giver by 1.
5. Rewards that are rights: an option on a stake, a licence decision, a founding share. The framework only knows money and lent wagons.
6. Two objective types: `onTime` (one named train arrives inside a window on one day) and `record` (a timed run beats a stored time).

Classes C and D open at ranks 3 and 5, so a beginner meets none of the wagers. G1 therefore ships twice, as the framework allows: a class C template from rank 3 and the wager from rank 5.

### What keeps a lost wager from ending the company

- The framework's exposure limit: all open losses together may not exceed 20% of L on the gentlest level and 35% on normal. L leaves out loans drawn in the last 30 days, so the stake cannot be borrowed.
- On the gentlest level the loss of a failed D is 0.60 P30, deadlines run 25% longer, every event extends the deadline, the card shows a percentage, and a misread card can be handed back within 3 days.
- Added here: one wager at a time. After a lost wager the next is offered 180 days later at the earliest. No wager while P30 is falling by more than 30% over 90 days.
- A wager never removes track, trains or a works. On the two lower levels a failed commission cannot start a rescue plan (framework 5.3).

### How the odds are shown

There is no roll after acceptance. The chance on the card is built from two things the game already computes: how far the target lies above what the `needs` estimate says the company can reach, with the adviser's span around it, and the director's visible hazard for the sites in the footprint during the window. A second line names the purchase that moves the chance most, with its price.

## 2. The thirty

Groups: G wager, E event and weather, A era, M magnate, P prestige, C chain, D dilemma.

| Id | German title | English title | Giver (invented), kind | Class | Repeat |
|---|---|---|---|---|---|
| G1 | Die Terminwette | The delivery wager | Wholesale merchant Konrad Weißhaupt, society | D wager; C variant | wait 8 rounds, new relation |
| G2 | Die Nachtpost-Garantie | The night mail guarantee | Chief postal inspector Emil Brandvold, post | D wager | once per town pair |
| G3 | Die Eröffnungswette | The opening day bet | Banker Leopold Sternhagen, bank | D wager | once per unconnected town |
| G4 | Alles auf den Sommer | All on the summer | Festival chairwoman Mathilde Rohrbeck, town | D wager | wait 12 rounds |
| G5 | Doppelt oder nichts | Double or nothing | the giver who just lost a wager | special | once after each won wager |
| E1 | Hilfszüge nach dem Brand | Relief trains after the fire | Relief committee, Pastor Anselm Grote, town | B, event | per town fire |
| E2 | Post durch die Schneewehe | Mail through the drift | Emil Brandvold, post | B, event | once a winter |
| E3 | Die Brücke vor der Ernte | The bridge before harvest | Farmers' union, Jost Hellwege, society | C, event | per lost bridge in a harvest year |
| E4 | Hochwasserhilfe | Flood relief | District officer Gerold von Tannrode, state | A, event | per flood |
| E5 | Der Dampfer liegt fest | The steamer lies idle | Shipowner Thies Callenborn, society | B, event | per closed water season |
| E6 | Brennstoff vor dem Frost | Fuel before the frost | Town treasurer Alwin Prewitt, town | B, event | per hard winter forecast |
| A1 | Licht am Bahnsteig | Light on the platform | Engineer Oskar Fenninger, works | A, era | once per region |
| A2 | Abschied von den Alten | Farewell to the old engines | Works foreman Tobias Grimmelt, society | B, era | once per locomotive generation |
| A3 | Der Omnibus über den Berg | The bus over the hill | Town council against carrier Ludger Pahl, town | C, era | once per town pair |
| A4 | Lastwagen an der Rampe | Lorries at the loading dock | Works director Clemens Orth, works | B, era | once per works |
| A5 | Unter Draht | Under the wire | Ministry counsellor Eberhard Quistorp, state | C, era, unique | once per region |
| M1 | Teilhaber im Werk | A partner in the works | Works owner Henriette Mertens, works | B | once per works kind |
| M2 | Das wankende Werk | The failing works | Receiver Dr. Valentin Krogh, works | C, event | at most once a decade |
| M3 | Werk auf grüner Wiese | A works on a green field | Manufacturer August Dellbrügge, works | C, unique | once per region and era |
| M4 | Die zweite Stufe | The second stage | Works manager Nils Hagerup, works | C | once per owned works |
| M5 | Ein Sitz im Aufsichtsrat | A seat on the board | Chairman Cornelius Thackwell, works | B, unique | once per career |
| P1 | Der Hofzug | The court train | Court marshal Count Wenzel von Arnstedt, state | C prestige, unique | every 8 to 12 years |
| P2 | Die Landesausstellung | The regional exhibition | Commissioner Ferdinand Lobeck, state | C prestige, event | once a decade |
| P3 | Die Rekordfahrt | The record run | Senior driver Jasper Quinnell and the paper "Telegraph-Bote", society | A prestige | 3 attempts per Y |
| P4 | Der Jubiläumszug | The jubilee train | Railwaymen's veterans, Matthes Kroll, society | B prestige, unique | every 25 company years |
| C1 | Die Post des Inspektors | The inspector's mail, 3 steps | Emil Brandvold, post | B, D, C | once per region |
| C2 | Die Brücken der Frau Aldenrath | Mrs Aldenrath's bridges, 3 steps | Bridge engineer Henrike Aldenrath, state | A, B, C | once per region |
| C3 | Das Hotel am Hang | The hotel on the slope, 4 steps | Hotel keeper Adele Vossberg, society | A, C, B, B | once per region |
| D1 | Markttag oder Werktag | Market day or works day | Mayor Lorenz Habich against Clemens Orth | B each | wait 12 rounds, other station |
| D2 | Ruhe im Kurpark | Quiet in the spa gardens | Spa director Balduin Seyfried against August Dellbrügge | B each | once per town |

### Terms

"Base" is the framework's baseline: what the company does today on that measure over the same number of days. The last column lists only what differs from the class table. Days are economic days. No entry has a deposit unless the class or this column gives one.

| Id | Offered when | Objective (type) | Days | Decision it forces | Differs from the class table |
|---|---|---|---|---|---|
| G1 | a freight relation with a consumer at the far end | 2.5 × base of one cargo from A to B (`deliver`, fresh cargo only) | 45 | add wagons and a loop, or strip another line | wager form |
| G2 | mail runs between two towns | mail from A reaches B inside t hours on 25 of 30 nights (`journey`) | 30 | give the mail the night path over freight | wager form; reward 2.6; 18 to 24 nights is the partial result |
| G3 | a town whose line pays back in over 6 years by the adviser | station, track and first paid delivery (`connect`) | 240 | cheap long route or dear short one against the date | wager form; reward 3.75; the line stays if lost |
| G4 | a fair or season announced 60 days ahead | 2.5 × base passengers into the town (`deliver`) | 45 | spare coaches from other lines for six weeks | wager form |
| G5 | straight after a won wager | the same objective again, 15% higher | as before | stop while ahead | stake is the prize just won; pays double; XP 560 |
| E1 | town fire (H1) in a served town | the town's rebuilding material delivered (`deliver`) | 30 | take material wagons off paying work | no deposit; residual penalty replaced by town factor minus 5% for 180 days |
| E2 | snowdrift badge (N7) on a mail line | line reopened and one mail delivery within 3 days of the drift (`journey`) | 3 after the drift | hire the plough on the forecast or trust the gang | deposit is the plough hire |
| E3 | bridge lost (N12), harvest inside 90 days | span open and first harvest lot delivered by harvest day (`upgrade`, `deliver`) | to harvest day | full rebuild or provisional trestle with a speed limit | reward is the harvest premium, 1.5 P30 |
| E4 | flood (N8) beside a served town | 5 days of free passage out of town and sandbag material in (`service`, `deliver`) | 7 | give up a week of fares on that line | no money reward; XP as B |
| E5 | water route closed (low water N11, ice, storm) | ship's cargo, 1.5 × base, between two served places (`deliver`) | 30 | is the spare capacity real | none |
| E6 | hard winter forecast 45 days ahead | fuel stock at the town's station by first frost (`deliver`) | to first frost | haul fuel now or keep export traffic | failure pauses the town's growth until spring |
| A1 | the region's first power station opens | lighting fitted at one station, then an evening passenger target there (`upgrade`, `deliver`) | 90 + 360 | which station deserves it | reward is a lasting +5% passengers at that station |
| A2 | successor type on sale and 3 engines over 20 years old | every engine over 20 years retired or rebuilt (`upgrade`) | 720 | replace, rebuild, or keep one as a museum piece | reward is a scrap premium of 15% of the new price per engine |
| A3 | a bus licence applied for on a served pair | n trains a day and journey under t minutes (`service`, `journey`) | 360 | frequency or speed on single track | reward: licence refused for 5 Y; loss: 15% of the pair's passengers until the next hearing |
| A4 | lorries on sale, a works within 25 km of its buyer | that works' lots wait under 2 days on average (`fluid`) | 180 | a shunt turn or longer trains | reward: haulage agreement, +10% fare for 10 Y; loss: half its short-haul output goes by road |
| A5 | state grant for electric traction | a line steeper than 2% electrified and used by electric trains (`upgrade`) | 540 | which line, and what becomes of the steam stock | grant of 30% paid up front as in-kind work; repaid over 24 months on failure |
| M1 | the player carries a works' output | 80% of its output leaves by rail (`deliver`, share) | 180 | tie wagons to one customer | reward: option on a stake at 20% under price |
| M2 | a served works announces closure in 120 days | its full input delivered and its output carried (`deliver`) | 360 | rescue the traffic source or let it die | deposit is the year's wages, paid monthly; reward: the works at a nominal price |
| M3 | a maker seeks a site (H16) | siding to the chosen site and first input delivery (`connect`) | 300 | which town, and so which hauls for decades | reward: founding share of 25% |
| M4 | an owned works runs at capacity | branch to a second source, then 90 days at the higher input (`connect`, `deliver`) | 720 | build a branch that fares alone never justified | partner pays 40% of the branch; on failure that share becomes a loan |
| M5 | rank 7, and 3 Y at 80% of the largest works' input | hold that share through the offer year (`deliver`, share) | 360 | commit the trunk to one customer | reward: minority stake offered; counts as the industry gate for rank 8 |
| P1 | 3 trains on shared track; 60 days' notice | one special train arrives within 10 minutes of its time (`onTime`) | 1 | hold ordinary trains for a morning | prestige form |
| P2 | exhibition announced 90 days ahead (H6) | visitors carried and nobody waiting over a day (`deliver`, `service`) | 30 | borrowed coaches or a second platform track | prestige form; coaches lent in kind |
| P3 | any line over 10 km | beat the standing time from A to B by 3% with two coaches or more (`record`) | 1 | clear the line and lose a day's traffic | prestige form; entry fee 0.05 P30 |
| P4 | 25th company year and one original engine kept | the oldest engine covers the whole network in a day (`onTime`) | 1 | only open to those who kept an engine in A2 | prestige form; cannot be lost at a cost |
| C1 | rank 2, mail carried | day mail, night mail (G2), travelling post office | 3 to 6 Y | see section 4 | |
| C2 | first bridge over 150 m | survey, strengthening, great viaduct | 5 to 8 Y | pay for knowledge before the river tests the bridge | step 3 carries a state grant of 30% |
| C3 | a town with a view and no works | excursions, branch, through coach, winter season | 6 to 10 Y | a branch built on a promise | step 4 gives a hotel share |
| D1 | a single-track station shared by a market town and a works | either 4 passenger arrivals before 9 on market days or 3 freight paths before 9 (`service`) | 180 | pick a side, or build a loop and keep both | mayor pays in the town factor, works in money |
| D2 | a spa town with a works beyond it | either no freight through the station from 22 to 6 or 2 night freights (`service`) | 360 | reroute, retime or choose | spa pays +10% passengers for the year, works in money |

### Briefs not given in section 4

| Id | Deutsch | English |
|---|---|---|
| G3 | "Im Club wettet man, dass Ihre Bahn den Ort vor dem Herbst nicht erreicht. Ich halte dagegen, wenn Ihr Geld neben meinem liegt." | "The club is betting your railway will not reach the town before autumn. I will back you if your money lies beside mine." |
| G4 | "Das Fest soll das größte seit Menschengedenken werden, doch die Gäste müssen erst herkommen. Bringen Sie sie, und die Kasse teilt mit Ihnen." | "The festival is to be the greatest in living memory, but the guests must get here first. Bring them and the takings are shared." |
| G5 | "Sie haben mein Geld ehrlich gewonnen. Geben Sie mir Gelegenheit, es zurückzuholen?" | "You won my money fairly. Will you give me the chance to win it back?" |
| E2 | "Der Schnee liegt mannshoch im Einschnitt, und im Sack sind Briefe, die nicht warten können. Wer die Strecke rasch frei hat, dem vergisst das die Post nicht." | "The snow lies man-high in the cutting, and the bag holds letters that cannot wait. Whoever clears the line quickly, the Post will not forget it." |
| E4 | "Das Wasser steht in den Gassen, und die Leute müssen fort. Der Kreis bittet um freie Fahrt und um Säcke für den Damm." | "The water stands in the lanes and the people must leave. The district asks for free passage and sacks for the dyke." |
| E5 | "Mein Schiff liegt fest und die Ladung verdirbt am Kai. Fahren Sie sie, ich zahle den Schiffspreis und etwas darüber." | "My ship lies idle and the cargo spoils on the quay. Carry it and I pay the ship's rate and something over." |
| E6 | "Die Alten sagen einen harten Winter voraus, und die Schuppen sind halb leer. Die Stadt zahlt gut für Vorrat vor dem ersten Frost." | "The old people foretell a hard winter and the sheds are half empty. The town pays well for stock before the first frost." |
| A1 | "Unser Werk liefert Strom, und ein Bahnhof soll als erster leuchten. Welcher, das bestimmen Sie." | "Our works supplies current, and one station shall be the first to shine. Which one is yours to choose." |
| A2 | "Die Alten ziehen noch, aber sie fressen Kohle und Werkstattstunden wie zwei. Die Fabrik nimmt sie jetzt in Zahlung, später nur noch als Schrott." | "The old ones still pull, but they eat coal and shop hours like two. The maker takes them in part payment now, later only as scrap." |
| A4 | "Der Lastwagen steht morgens an der Rampe, Ihr Wagen erst übermorgen. Holen Sie schneller ab, oder ich kaufe mir drei davon." | "The lorry is at the dock in the morning, your wagon the day after tomorrow. Collect faster, or I buy three of them." |
| A5 | "Das Ministerium fördert eine elektrische Bergstrecke im Land. Wer rechtzeitig unter Draht fährt, behält den Zuschuss." | "The ministry will fund one electric mountain line in the country. Whoever runs under the wire in time keeps the grant." |
| M1 | "Sie fahren meine Ware, also sollen Sie auch am Werk verdienen. Zeigen Sie mir ein halbes Jahr, dass auf Sie Verlass ist." | "You carry my goods, so you should earn from the works as well. Show me for half a year that you can be relied upon." |
| M4 | "Das Werk könnte mehr leisten, wenn es genug Rohstoff bekäme. Bauen Sie die Zweigbahn, ich finde den Teilhaber." | "The works could do more if it had the raw material. Build the branch and I will find the partner." |
| M5 | "Wer vier Fünftel unserer Kohle fährt, gehört an unseren Tisch. Halten Sie das noch ein Jahr, und der Sitz ist Ihrer." | "Whoever hauls four fifths of our coal belongs at our table. Keep it up one more year and the seat is yours." |
| P2 | "Das ganze Land kommt zur Ausstellung, und es kommt mit der Bahn. Lassen Sie niemanden am Bahnsteig stehen." | "The whole country is coming to the exhibition, and it is coming by rail. Leave nobody standing on the platform." |
| P4 | "Fünfundzwanzig Jahre, und die alte Lok steht noch im Schuppen. Lassen Sie sie einmal über das ganze Netz fahren." | "Twenty-five years, and the old engine still stands in the shed. Let her run the whole network once." |
| C2 | "Ihre Brücke trägt, aber ich wüsste gern, wie lange. Lassen Sie mich messen, bevor der Fluss es tut." | "Your bridge holds, but I should like to know for how long. Let me measure before the river does." |
| C3 | "Von diesem Hang sieht man das halbe Land, nur kommt niemand herauf. Bringen Sie mir Gäste, und ich baue." | "From this slope one sees half the country, only nobody comes up. Bring me guests and I shall build." |
| D2 | Kurdirektor: "Unsere Gäste zahlen für Schlaf." Fabrikant: "Und meine Öfen brennen auch nachts." | Spa director: "Our guests pay for sleep." Manufacturer: "And my furnaces burn at night as well." |

## 3. The maths of the wagers

Stake S is 1.5 P30 and the prize R is 3.0 P30 unless the terms say otherwise. With chance p the expected gain is pR − (1 − p)S, so a plain wager breaks even at one chance in three. The framework's target for a player who has just reached rank 5 is p = 0.35, which is worth +0.08 P30: a coin toss in money.

| Id | Breaks even at | Signs and waits | Framework target | Competent player | Expected gain, competent |
|---|---|---|---|---|---|
| G1 | 33% | about 10% | 35%, +0.08 | about 50% | +0.75 P30 |
| G2 | 37% of decided months | wins 15%, partial 30% | wins 35%, partial 30%, +0.39 | wins 50%, partial 30%, loses 20% | +1.00 P30 |
| G3 | 29% | about 20% | 35%, +0.34 | about 60% | +1.65 P30 |
| G4 | 33% | about 10% | 35%, +0.08 | about 45%, partial 25% | +0.90 P30 |
| G5 | 50% | | | about 40% | −0.60 P30 |

Where the competent figures come from:

- G1. The target is two and a half times today's flow, so signing and waiting fails. The `needs` line lists the wagons and the loop that close the gap. What remains is the chance that an incident lands in the 45 days. The director aims at a few strikes per Y for a whole company, so a single relation is disturbed in perhaps one window in five, and a first attempt at a loop often costs a week. That puts careful play near one in two. The pull is that the wagons and the loop are still there afterwards.
- G2. Weather decides most lost nights and the season badge is on the card. In summer the competent chance to win outright is above 60%, in a Norwegian January under 35%. The partial band means one storm does not turn a good month into a total loss.
- G3. The figure looks generous, and the catch is the cost of the line. The town is one whose line does not pay on fares. The prize shortens the payback by a few years and does not make the line good. The adviser's estimate can be 45% low, and the date pushes toward the short route with the tunnel. A player can win the bet and own a poor line.
- G4. Passengers cannot be stockpiled, so this is the purest test of spare stock. The partial result at 70% is reached by most players who try at all.
- G5. Negative in money by design, and the card says so. It pays the XP of a D with distinction and a commendation ("Spielernatur"). The stake is the prize just won, so the company is never poorer than before the first wager.

The money a competent player expects is positive and well under a month's profit. XP is the larger prize: 450 for a kept wager against 100 for a class B.

## 4. The best twelve

### G1 Die Terminwette / The delivery wager

"Ich habe Ware verkauft, die noch nicht verladen ist, und der Käufer wartet keinen Tag länger. Liefern Sie pünktlich, teilen wir den Aufschlag; liefern Sie nicht, behalte ich Ihr Pfand."
"I have sold goods that are not yet loaded, and the buyer will not wait a day longer. Deliver on time and we share the premium; fail and I keep your pledge."

Weißhaupt names a cargo the region already moves (timber in Norway, building material on the Rhine, coal on the Tyne). The card shows the gap in tonnes, the chance and what closes it. The player spends six weeks watching a counter against a calendar and deciding whether to rob the passenger line of its engine. The class C variant ("Kleine Terminwette", 1.8 × base, 90 days, class C money) teaches the form at rank 3. It is cheap to build, since `deliver` with fresh cargo is in the framework's first slice.

### G2 Die Nachtpost-Garantie / The night mail guarantee

"Die Post verlangt, dass ein Brief vom Abend am Morgen zugestellt ist. Garantieren Sie mir dreißig Nächte, und die Verwaltung zahlt für Verlässlichkeit, nicht für Gewicht."
"The Post Office requires that an evening letter is delivered by morning. Guarantee me thirty nights and the administration pays for reliability, not for weight."

Thirty boxes fill one by one, so the player always knows the score. It is the first commission that asks for speed and not tonnage, which gives a fast light engine a use. The regional night mails (N04, TY-11) are the gentle form with 80 of 90 days and no stake. This one is their hard sibling and the second step of chain C1.

### E1 Hilfszüge nach dem Brand / Relief trains after the fire

"Ein Drittel der Stadt liegt in Asche, und der Winter fragt nicht nach Schuld. Jeder Wagen Bretter, den Sie bringen, ist ein Dach."
"A third of the town lies in ashes, and winter does not ask whose fault it was. Every wagon of planks you bring is a roof."

The town fire (H1) is the owner's own example. There is no deposit. The cost is wagons taken from paying work for a month. Declining is free and the town rebuilds slowly. Accepting and failing costs the town factor for half a year, because a promise was broken. The town panel already has building sites waiting for material, so the objective reads existing state.

### E3 Die Brücke vor der Ernte / The bridge before harvest

"Das Korn steht gut, aber ohne Brücke fault es auf dem Feld oder fährt teuer mit dem Fuhrwerk. Steht die Brücke zum Erntetag, fährt die ganze Ernte bei Ihnen."
"The corn stands well, but without a bridge it rots in the field or goes dearly by cart. If the bridge stands by harvest day, the whole harvest travels with you."

Bridge scour (N12) meets the harvest year (H4). The player chooses between a full rebuild, which may miss the day, and a provisional trestle that is ready in time, carries a speed limit and has to be replaced within two years. The card gives both finishing dates with the adviser's span. The footprint is the site of the event that offers it, so the framework's rule against offers on an active event site needs an exception for commissions the event itself brings.

### A3 Der Omnibus über den Berg / The bus over the hill

"Herr Pahl will mit seinem Omnibus über den Berg fahren, und der Rat entscheidet über die Konzession. Zeigen Sie uns ein Jahr lang, dass die Bahn genügt."
"Mr Pahl wishes to run his omnibus over the hill, and the council decides on the licence. Show us for a year that the railway suffices."

The selection paper shelved the bus event (H11) because without demand that answers to service it is only a permanent cut. As a commission it works today: trains per day and journey time are both measured, and the council's verdict is one modifier on one town pair. On single track more trains slow each other, so the player has to choose. Losing hurts for five years and then there is another hearing.

### M2 Das wankende Werk / The failing works

"Das Werk schließt in vier Monaten, wenn niemand die Löhne trägt. Wer es ein Jahr versorgt und seine Ware abfährt, dem überschreibe ich es für einen symbolischen Preis."
"The works closes in four months unless someone carries the wages. Whoever supplies it for a year and hauls its goods away shall have it for a token price."

The player never sets a price or a shift. The works lives if trains bring its full recipe input and take its output away, and the wage bill falls due each month either way. Failure leaves a hole in the freight map where a customer was. It follows the expansion paper's rule that a works earns only on what leaves by the owner's rails. On the gentlest level the player may step out after six months with half the wages returned.

### M3 Werk auf grüner Wiese / A works on a green field

"Ich baue, wo die Bahn zuerst ist. Zwei Gemeinden bieten mir Land; legen Sie mir ein Gleis an eines davon, und Sie sind mit einem Viertel dabei."
"I build where the railway arrives first. Two parishes offer me land; lay me a siding to one of them and you are in for a quarter."

Built on event H16. The card shows both sites with their hauls: one near the inputs and far from the buyers, the other the reverse. Private sidings exist. The choice fixes traffic for the rest of the career, and the other town's standing drops by 1. Dellbrügge returns in D2, where his night freights wake the spa.

### P1 Der Hofzug / The court train

"Seine Majestät reist am vierzehnten durch Ihr Gebiet und wünscht um elf Uhr einzutreffen. Nicht früher, und um Himmels willen nicht später."
"His Majesty travels through your territory on the fourteenth and wishes to arrive at eleven. Not earlier, and for heaven's sake not later."

One train on one day, announced sixty days ahead. The player clears paths, perhaps brings the boiler inspection forward so the best engine is free, and then watches. It pays 0.3 P30 and, being unique, 440 XP, close to a kept wager. No real monarch is named and the crest is invented per region. The gentlest level allows 20 minutes.

### P3 Die Rekordfahrt / The record run

"Die Zeitung stiftet einen Pokal für die schnellste Fahrt zwischen den beiden Städten. Quinnell sagt, er schaffe es, wenn die Strecke frei ist."
"The newspaper offers a cup for the fastest run between the two towns. Quinnell says he can do it if the line is clear."

The physics exists (`consistPhysics`, grades, braking), so a timed run is honest. Each record has to beat the last by 3%, so the third cup needs a better engine or an eased curve. Only 40 XP each, but the board of records in the company report gives a reason to come back for decades. The first cup should be a bronze milestone.

### C1 Die Post des Inspektors / The inspector's mail

"Ich prüfe Bahnen, seit es hier welche gibt, und gelobt habe ich noch keine. Fangen wir mit einem Sack am Tag an."
"I have inspected railways for as long as there have been any here, and I have praised none yet. Let us begin with one bag a day."

Brandvold is dry, exact and slow to praise, and he ages with the company. Step 1 (class B, rank 2): mail between two towns every day for 90 days. Step 2 (rank 5, at least 2 Y later): the night mail guarantee. Step 3 (class C, 3 Y after a kept step 2): a travelling post office coach on a through train across three towns, rewarded with a ten-year mail agreement at a fixed fee. A failed step can be tried again after 8 rounds. He also sends E2 in a snow winter, and his letter on retirement is the commendation.

### D1 Markttag oder Werktag / Market day or works day

Bürgermeister: "Am Markttag müssen die Leute vor neun in der Stadt sein." Werksdirektor: "Vor neun brauche ich das Gleis für drei Kohlenzüge."
Mayor: "On market day the people must be in town before nine." Works director: "Before nine I need the track for three coal trains."

Both offers arrive on one card and the single track cannot serve both. The player may take one, neither, or both, and both can be kept only with a passing loop or a second platform track built in time. The dilemma therefore has an engineering way out that costs money. Taking both uses two active slots, so it is open from rank 3.

### A2 and P4, as a pair

A2 turns the locomotive dates into a dated offer: the scrap premium is real money when a new type appears, and it lapses. The better decision is the exception. One engine may be kept, which costs a depot stall for decades and is the only way to qualify for the jubilee train 25 years later. Both need a build year per locomotive, which the boiler certificate (M14) needs as well.

## 5. Ratings

For fun, drama, clarity and exploit resistance 5 is good. Build cost runs the other way: 1 is cheap, 5 is expensive.

| Id | Fun | Drama | Clarity | Exploit res. | Build cost |
|---|---|---|---|---|---|
| G1 | 4 | 4 | 5 | 4 | 1 |
| G2 | 5 | 5 | 5 | 4 | 2 |
| G3 | 4 | 4 | 4 | 3 | 1 |
| G4 | 4 | 3 | 4 | 4 | 1 |
| G5 | 3 | 4 | 5 | 4 | 1 |
| E1 | 4 | 5 | 4 | 5 | 3 |
| E2 | 4 | 4 | 5 | 4 | 2 |
| E3 | 5 | 5 | 3 | 4 | 4 |
| E4 | 3 | 4 | 4 | 5 | 3 |
| E5 | 3 | 2 | 3 | 3 | 4 |
| E6 | 3 | 3 | 4 | 4 | 2 |
| A1 | 3 | 2 | 5 | 5 | 2 |
| A2 | 4 | 3 | 4 | 4 | 2 |
| A3 | 5 | 4 | 4 | 4 | 3 |
| A4 | 3 | 3 | 3 | 3 | 4 |
| A5 | 4 | 3 | 4 | 3 | 3 |
| M1 | 4 | 2 | 4 | 3 | 4 |
| M2 | 5 | 5 | 4 | 3 | 4 |
| M3 | 5 | 4 | 4 | 4 | 4 |
| M4 | 4 | 3 | 3 | 3 | 4 |
| M5 | 3 | 3 | 3 | 4 | 5 |
| P1 | 5 | 5 | 5 | 5 | 3 |
| P2 | 4 | 3 | 5 | 4 | 2 |
| P3 | 5 | 4 | 5 | 3 | 2 |
| P4 | 3 | 3 | 5 | 5 | 2 |
| C1 | 5 | 4 | 4 | 4 | 3 |
| C2 | 3 | 3 | 3 | 4 | 4 |
| C3 | 4 | 3 | 3 | 3 | 5 |
| D1 | 5 | 4 | 4 | 4 | 2 |
| D2 | 4 | 3 | 4 | 4 | 2 |

Known weak points. G3 can be gamed unless the giver picks the town from lines with a long payback, and the framework's 90-day holdback must apply to the prize. P3 needs the two-coach rule or players will run a light engine. M1, M2 and M4 inherit the generous freight income on Rhine and Tyne and should wait for that rebalance. A5 looks odd while electrification is on sale from 1900.

## 6. First release and first cuts

The framework's smallest slice has no D, unique, era or event templates, so nothing here belongs in it. The list below is the first release of the special pool after that slice, in build order.

1. G1 The delivery wager, class C variant first. Uses `deliver` only and proves the odds line.
2. G3 The opening day bet. Uses `connect`, also in the slice.
3. D1 Market day or works day. Uses `service` and adds the `excludes` link.
4. G2 The night mail guarantee. Adds `journey` per night.
5. C1 The inspector's mail. Reuses G2 and adds the `next` field and a character.
6. P3 The record run. Adds the `record` type and the records board.
7. E2 Mail through the drift. The first event commission; rides on snowdrift in event wave 1.
8. P2 The regional exhibition. Rides on event H6 in wave 1.
9. A2 Farewell to the old engines. Shares the build year with the boiler certificate.
10. M1 A partner in the works. The smallest form of industry holdings, and the gate for rank 8 needs one. After the freight rebalance.

E1, E3, P1, A3, M2 and M3 are the strongest of the second wave. They wait for town fire, bridge scour, the special train, the pair modifier and owned works.

The five to cut first:

1. M5 A seat on the board. Needs every other magnate system and appears once in a career.
2. E5 The steamer lies idle. No water transport is modelled, so the ship's cargo would be invented.
3. A4 Lorries at the loading dock. No road freight is simulated and waiting time per lot is hard to read on a card.
4. P4 The jubilee train. Twenty-five years away from any save that exists.
5. G5 Double or nothing. Negative in money by design, and the one entry that is more about gambling than about the railway.

## 7. Counters and systems that do not exist yet

Beyond what `FRAMEWORK.md` section 8 already lists:

- The wager and prestige forms, `next`, `excludes`, and rewards that are rights (section 1).
- The chance on the card: distance of the target from reach, combined with the director's hazard for the footprint.
- Delivery time per lot. `CargoLot.loadedTick` exists; the delivery record per night does not (G2, E2, C1).
- Arrivals and passages per station by hour and train kind (D1, D2); trains per day and journey time per town pair (A3).
- A timed run between two stations and a records board (P3).
- A special train with a hand-set time and priority over ordinary trains (P1, P4).
- Build year per locomotive, retirement with a premium and a "kept" flag (A2, P4).
- A lasting demand modifier per town pair set by a decision (A3) and a station amenity with a passenger bonus (A1).
- Owned works: stake, wages, works ledger category, closure state, transfer at a nominal price (M1 to M5). The expansion paper gives the rules; none is built.
- A stock target at a station (E6) and relief needs of a town after fire or flood (E1, E4).
- A provisional bridge with a speed limit and an expiry (E3).
- A register of recurring characters: age, last meeting, kept and broken promises, lines for the chronicle.
- Events these depend on: N7 and H6 (wave 1); H1, N8, N12, H4, H7 and H16 (wave 2); H11 and N11 in the reduced forms above.

## 8. Open questions

- Are the wager and prestige forms accepted, or must the special pool stay inside the class table's plus or minus 25%? Without the prestige form, "little money, much experience" is not expressible.
- Framework question 2 (is class D offered on the gentlest level) decides whether a gentle player ever sees a wager. This paper assumes yes, from rank 5, at 0.60 P30.
- Event commissions are limited to one per Y. In a bad year fire, flood and snow would compete; which wins, and does E1 deserve an exception?
- Should a player with events switched off get the E group as announced, scripted occasions, or none?
- While cash is as plentiful as the red team found, a stake of 1.5 P30 may feel like nothing. Is that left to the economy rebalance, or should wagers be held back until it is done?
- May the player see a giver's whole chain in advance, or only the next step?
- A failed commission gives no XP in the framework. For a lost wager a chronicle line and a small commendation for nerve ("Lehrgeld") would soften it without being farmable, if it is limited to once per career.
