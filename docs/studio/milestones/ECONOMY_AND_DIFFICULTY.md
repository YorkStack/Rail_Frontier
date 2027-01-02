# Milestones for money, contracts, holdings, towns and region, and the difficulty levels

Written 2027-01-02 from the repository (read only), `EXPANSION_DESIGN.md`, the two red team logs, `events/DIRECTOR.md`, `HANDOFF.md` and the simulation sources. Nothing was run. Every number for a feature that does not exist yet (contract board, stakes, wear, rail share) is a first proposal. The rank ladder and the building, operating and safety milestones belong to two other papers; where this one touches them it says so.

## 1. Ground rules

### One unit for all money thresholds

Milestones cannot quote fixed sums, because the three regions use three currencies, the display can switch to euro, and the hardest level starts with a sixteenth of the easiest level's capital. All thresholds use one unit, E (Ertragseinheit, earning unit): the yearly operating profit of the suggested starter network on the standard level.

| | Norway | Middle Rhine | Tyne and Wear |
|---|---|---|---|
| E, measured | 0.5 M NOK | 1.4 M Mark | 0.6 M £ |
| Starting capital today | 5.0 M = 10 E | 20.0 M = 14 E | 10.0 M = 17 E |

E is stored per campaign next to the tariff table. It must be measured again after the freight fix on Rhine and Tyne. Commendation texts print sums through the money formatter, so the euro display needs no second set of texts.

Yearly thresholds scale with `daysPerYear / 360`, so a company on the 60-day calendar needs a sixth of the yearly sum. "Year" means a calendar year of the company. Durations given in days are economic days.

### What the counters may read

Three existing facts make most money milestones safe against loan juggling:

- `operatingProfit` leaves out loan draws, repayments and grants (`isFinancing` in `accounting.ts`). Borrowed money never raises it.
- `companyValue` is cash plus assets at purchase cost minus debt. Buying a wagon or drawing a loan leaves it unchanged. It rises only with retained profit.
- No milestone in this paper reads the cash balance alone.

Three rules cover the other exploits named in the brief:

- Selling and rebuying. A stake counts from its 360th day of ownership, and only while the works is served (section 3). A sale resets the clock and returns 60 % of the price.
- Starving a town. Contract quantities count only units delivered after signing and above the town's average of the 90 days before. A town honour is void for a year in which that town had a site waiting for material for more than 30 days.
- Farming small contracts. Contract ladders count premium earned in E, and a streak counts only contracts with a premium of at least 0.05 E.

### Tiers

I: first year. II: years 2 to 5. III: years 5 to 15. IV: year 15 and later. Times are for the standard level on the 360-day calendar.

## 2. Catalogue

Counter: E exists in the state today, N is a new counter on existing data, F needs a feature that is decided but not built (contract board, stakes, rail share, era calendar). Ratings are fun to chase, clarity, exploit resistance, cost to build, each 1 to 5. For cost, 5 is cheap.

### Money

| id | German / English | Condition | Counter | Tier, time | Rewards | F/C/X/B |
|---|---|---|---|---|---|---|
| `eco.first-black` | Die erste schwarze Zahl / The First Black Figure | First accounting month with operating profit above zero | E `monthlyAccounts` | I, 1 to 3 months | Getting a train to earn | 3/5/4/5 |
| `eco.year-in-black` | Ein Jahr im Plus / A Year in the Black | A calendar year closes with operating profit minus interest above zero and at least two earning trains | E accounts, ledger interest | I, year 1 or 2 | A railway that carries itself | 4/5/4/5 |
| `eco.yield` | Ertragsstufen: Tragfähiger Betrieb, Einträgliche Linie, Perle der Provinz, Großer Abschluss / A Going Concern, A Paying Line, Pearl of the Province, The Grand Balance | Yearly operating profit of 1, 3, 10, 30 E | E | I to IV, years 2, 5, 12, 25 | Growth of the railway's own earnings | 4/5/5/5 |
| `eco.own-till` | Aus eigener Kasse / Out of Our Own Till | Open a line costing at least 2 E while debt is zero, and stay above zero cash for 90 days after | N project cost at build | II, years 3 to 5 | Saving up for a plan | 3/4/4/4 |
| `eco.last-farthing` | Auf Heller und Pfennig / To the Last Farthing | Repay in full a project loan of at least 2 E that ran 24 instalments or more without a missed one | E `monthsPaid`, N "ever missed" per loan | II, years 3 to 6 | Using the bank with intent | 4/5/4/5 |
| `eco.handshake` | Kredit auf Handschlag / Credit on a Handshake | Credit grade A for 36 months in a row | N streak on `creditRating` | II, years 4 to 6 | Steady instalments | 2/3/4/4 |
| `eco.house-grown` | Gewachsenes Haus, Festes Haus, Großes Haus / A House Well Grown, A House Well Founded, A Great House | Company value minus founding capital reaches 10, 40, 150 E | E `companyValue`, N founding capital stored | II to IV, years 6, 15, 30 | Retained profit. Works on every level because it ignores the start capital | 4/4/5/5 |
| `eco.clear-of-bank` | Schuldenfrei / Clear of the Bank | Zero debt at a New Year, after owing at least 5 E and carrying debt for 36 months | N peak debt, months in debt | III, years 8 to 12 | Finishing what the loans began | 4/5/4/4 |
| `eco.frugal-hand` | Sparsame Hand / A Frugal Hand | Operating cost at most 55 % of revenue over a year, with revenue of at least 3 E and not below the year before; once wear exists, no vehicle in the red band at year end | E accounts | II to III, yearly honour | Full trains and a fitting fleet | 3/3/3/5 |
| `eco.through-trough` | Durch das Tal / Through the Trough | Every year of an announced slump closes above zero after interest, no missed instalment | F era calendar | IV, 1929 to 1933 | Carrying debt through bad years | 5/4/5/2 |
| `eco.great-undertaking` | Das große Werk / The Great Undertaking | One project of at least 10 E opens, and its line earns its own instalments for 12 months | E loan `stationIds`, route report | III, years 8 to 15 | The tunnel or bridge that no single year pays for | 5/4/4/3 |

### Contracts

| id | German / English | Condition | Counter | Tier, time | Rewards | F/C/X/B |
|---|---|---|---|---|---|---|
| `con.signed-sealed` | Unterschrift und Siegel / Signed and Sealed | First contract fulfilled by its date | F | I, year 1 | Trying the board | 3/5/4/5 |
| `con.word-kept` | Wort gehalten / Word Kept | 5, 12, 25 contracts in a row fulfilled; a contract handed back breaks the row | F, N streak | II to III, years 2, 5, 10 | Taking only what the line can carry | 5/5/4/5 |
| `con.ledger` | Das Vertragsbuch / The Contract Ledger | Premiums earned reach 2, 10, 40 E | F, N sum | II to IV | Contract work as a steady trade | 3/5/5/5 |
| `con.ahead` | Vor der Zeit / Ahead of the Timetable | 10 contracts fulfilled in 60 % of their term or less | F | II, years 3 to 6 | Spare capacity where it is needed | 3/4/3/5 |
| `con.two-irons` | Zwei Eisen im Feuer / Two Irons in the Fire | Two contracts whose terms overlap by half and that share a station or a track section are both fulfilled | F, N overlap test | II, years 2 to 4 | The real contract problem: shared track and wagons | 5/3/4/3 |
| `con.mail-to-time` | Die Post geht pünktlich / The Mail Runs to Time | A mail contract kept for a full year without a late night | F, dispatch statistics | II, yearly honour | Journey time and priority on single track | 4/5/5/4 |
| `con.foundation-stone` | Grundstein und Richtfest / Foundation Stone and Topping-Out | Material for 3 named town buildings (school, church, gasworks) delivered by the date; void if the town had a site waiting over 30 days during the contract | F, `waitingSites` days | II, years 2 to 5 | A freight burst the player can later see standing in town | 5/4/4/3 |
| `con.great-contract` | Der große Abschluss / The Great Contract | One contract with a premium of at least 2 E fulfilled | F | III | Building capacity for one large customer | 4/5/4/5 |
| `con.charter-kept` | Die Charta erfüllt / The Charter Kept | All three signed pledges of a decade charter kept | F charters | III to IV, once per decade | Ten-year planning | 5/4/5/2 |

### Industry holdings

| id | German / English | Condition | Counter | Tier, time | Rewards | F/C/X/B |
|---|---|---|---|---|---|---|
| `ind.partner` | Teilhaber / A Partner in the Works | First stake held 360 days, served throughout (section 3) | F stakes, N shipped by rail per works | II, years 3 to 5 | Buying a works and then running trains to it | 4/4/5/4 |
| `ind.never-idle` | Kein Tag Stillstand / Never a Day Idle | An owned works is blocked for inputs or a full store on at most 10 of 360 days | N blocked days from `industryBlocker` | II to III | Feeding and clearing a works on time | 4/4/4/4 |
| `ind.works-grows` | Das Werk wächst / The Works Grows | An owned works is expanded and gets 90 % of its higher input need for 180 days | F expansion | III, years 6 to 10 | The second source, which means a new branch | 5/4/5/3 |
| `ind.two-trades` | Holz und Stein / Timber and Stone | Served holdings in two different kinds of works | F | III | Freight in more than one chain | 3/5/4/5 |
| `ind.raw-to-roof` | Vom Rohstoff zum Richtfest / From Raw Stuff to Roof | Within one year the player's trains bring the input to an owned works, take its output to a town, and that town finishes 5 buildings with it | N, `supplied` sites | III, years 5 to 8 | The whole chain on the player's rails | 5/3/5/3 |
| `ind.second-leg` | Das zweite Standbein / The Second Leg | Works result between 10 % and 25 % of railway operating profit in three years running, with two served holdings | F ledger category `works` | III, years 8 to 12 | Holdings that help the railway and stay smaller than it | 5/4/5/4 |
| `ind.leg-held` | Das Standbein trägt / The Leg That Held | In a year when fare revenue fell 15 % or more, works result is above zero and every instalment is paid | F, slump | IV | Keeping freight trains running when passengers stay away | 5/3/5/3 |
| `ind.rail-and-chimney` | Gleis und Schlot / Rail and Chimney | A served holding in every kind of works on offer in the region, including the minority stake in the largest one, with railway operating profit of at least 10 E | F | IV, years 15 to 25 | The capstone for "with industry holdings" | 5/4/5/4 |

### Towns

| id | German / English | Condition | Counter | Tier, time | Rewards | F/C/X/B |
|---|---|---|---|---|---|---|
| `town.market` | Vom Dorf zum Markt / From Village to Market Town | A served town rises one phase | E `phase` | I to II, years 1 to 3 | Serving a town with people and material | 4/5/5/5 |
| `town.roofs` | Richtfeste: 25, 100, 300 / Roofs Raised | Buildings finished on sites supplied by rail | E `buildings`, N supplied flag kept | II to IV | Material freight over the long run | 4/5/4/5 |
| `town.no-site-waits` | Keine Baustelle wartet / No Site Left Waiting | For a year no served town has a site waiting for material more than 10 days in total, and 8 buildings are finished | N waiting days | II, yearly honour | Regular freight. The direct counter to starving a town | 4/4/5/4 |
| `town.built-by-rail` | Die Stadt am Gleis / The Town the Railway Built | A town that started in phase 1 or 2 reaches phase 4 | E | IV, years 20 and later | Decades of service to one place | 5/5/5/5 |
| `town.freedom` | Ehrenbürgerbrief / Freedom of the Town | A town's satisfaction at the top band for three years, and 40 % of its buildings finished during the game with rail material. The town names a street after the company, shown on the station sign | E `satisfaction`, N year streak | III, years 8 to 12 | Quality of service to one town. Has a visible prize | 5/3/5/3 |
| `town.old-stones` | Alte Steine, neue Mauern / Old Stones, New Walls | 20 renewal buildings supplied after a town reached its building cap | E `replaces` | III to IV | Freight that continues after the cap | 3/4/5/5 |

### Region

| id | German / English | Condition | Counter | Tier, time | Rewards | F/C/X/B |
|---|---|---|---|---|---|---|
| `reg.opened` | Das Tal ist erschlossen / The Valley Opened | Every place opened so far is served and on one network (overlaps with the building paper; keep one of the two) | E `connectedCoveredTowns` | II | Finishing a ring | 3/5/5/5 |
| `reg.half-rides` | Die halbe Provinz fährt Bahn / Half the Province Rides | Rail share of the region's people and goods reaches 25, 50, 75 % in a year | F rail share | II to IV | The one score that can fall | 5/4/4/2 |
| `reg.every-works` | Jedes Werk am Gleis / Every Works on the Rails | Every works on the map ships half its output by rail for a year | N shipped per works | III | Freight beyond building material | 4/4/5/4 |
| `reg.gateway` | Tor zur See / Gateway to the Sea | The export harbour takes 5,000 units by rail in a year (Norway: lumber over the quay) | N delivered per destination | III | The steel chain on Rhine and Tyne, which players ignore today | 4/5/5/4 |
| `reg.decade` | Zehn Jahre Dienst an der Provinz / Ten Years' Service to the Province | A decade closes without receivership, with a higher rail share than at its start and every town larger | F, chronicle | III to IV, once per decade | Staying good, which a one-time goal cannot ask for | 5/4/5/3 |

That is 39 entries. Four further ideas were drawn up and dropped; they are listed here so that nobody proposes them again without the objection:

- "Eiserne Reserve" (hold six months of costs in cash all year): a loan fills the cash box, and it rewards hoarding in a game that is meant to have tight money.
- "Auf die letzte Minute" (fulfil a contract in its last tenth): easy to stage by holding a train back.
- "Wieder auf eigenen Rädern" (twelve good months after a rescue plan): a badge for failing first. Keep it as a chronicle entry.
- "Retter der Stadt" (bring a stalled town back to growth): rewards starving the town beforehand.

## 3. Industry magnate as a second leg

The expansion paper already sets the hard rules: a works earns only on what leaves by the owner's rails, pays wages every day, and no further stake can be bought while works income exceeds 25 % of railway operating profit. The milestones repeat those rules in what they praise.

A holding is "served" (bedient) in a given 360 days when at least 60 % of its output left on the player's trains and its result is above zero. Only served holdings count for any commendation. A works bought and left to its carts counts for nothing and costs wages.

No commendation reads works income as a sum. The keystone, `ind.second-leg`, praises a band: 10 to 25 % of railway operating profit for three years. Below the band the holding is a hobby; above it the railway has become the smaller business, and the badge is withheld until the railway grows again. The year report shows the ratio with the band drawn in.

The steps form a path with a railway task at each:

1. `ind.partner`: buy in and run the trains (a siding, freight wagons).
2. `ind.never-idle`: timing of input and output trains.
3. `ind.works-grows`: a second source, so a new branch.
4. `ind.raw-to-roof`: the chain ends in houses the player can see.
5. `ind.second-leg`: the ratio held for three years.
6. `ind.rail-and-chimney`: every kind of works, and railway profit of 10 E as a second condition.

Advice to the author of the rank ladder: the top rank should need `ind.second-leg`, and its "with industry holdings" form should need `ind.rail-and-chimney`. Both have a railway profit condition, so nobody becomes a tycoon through works alone. All ranks below the top should be reachable without owning anything, because stakes are optional play.

## 4. Top 15 with commendation texts

Chosen for a high sum of ratings, a spread over the five groups and over the tiers, and because each asks for a decision about track or trains. Each text is signed by someone in the region, which gives the year report a cast.

1. `eco.year-in-black`, from the bank. "Die Bücher des ersten vollen Jahres schließen mit einem Überschuss. Die Bank nimmt es mit Wohlwollen zur Kenntnis." / "The books of your first full year close with a surplus. The bank has taken note, and kindly."
2. `eco.yield` (step 2 shown), from the bank. "Eine Linie, die ihren Unterhalt dreifach verdient, nennt man in diesem Hause einträglich." / "A line that earns its keep three times over is what this house calls a paying line."
3. `eco.last-farthing`, from the bank. "Letzte Rate eingegangen, keine versäumt. Ihr Wort gilt an unserem Schalter fortan mehr als manche Sicherheit." / "Last instalment received, none missed. Your word now counts for more at our counter than some men's security."
4. `eco.great-undertaking`, from the chief engineer. "Man hat uns gesagt, das Werk trage sich nie. Es trägt sich seit zwölf Monaten." / "They told us the work would never pay for itself. It has done so for twelve months."
5. `con.word-kept`, from the chamber of commerce. "Zwölf Verträge, zwölfmal geliefert. Wer bei dieser Bahn bestellt, weiß, woran er ist." / "Twelve contracts, twelve deliveries. Whoever orders from this railway knows where he stands."
6. `con.two-irons`, from the traffic office. "Zwei Kunden, ein Gleis, beide Fristen gehalten. Der Fahrdienst bittet, das nicht zur Gewohnheit werden zu lassen." / "Two customers, one track, both dates kept. The traffic office asks that this not become a habit."
7. `con.foundation-stone`, from the mayor. "Schule, Kirche und Gaswerk stehen, und jeder Stein kam mit Ihrer Bahn. Die Gemeinde dankt." / "School, church and gasworks stand, and every stone came by your railway. The parish thanks you."
8. `ind.partner`, from the works manager. "Ein Jahr Teilhaber, und kein Brett ging mit dem Fuhrwerk. So war es gedacht." / "A year as partner, and not a plank left by cart. That was the idea."
9. `ind.raw-to-roof`, from the master builder. "Ihr Zug holte den Rohstoff, Ihr Werk machte daraus Baustoff, Ihr Zug brachte ihn her. Fünf Dächer sind gerichtet." / "Your train fetched the raw stuff, your works made it into material, your train brought it here. Five roofs are raised."
10. `ind.second-leg`, from the bank. "Drei Jahre lang trug das Werk seinen Teil und blieb doch der kleinere Teil. Die Bahn steht auf zwei Beinen." / "For three years the works carried its share and stayed the smaller share. The railway stands on two legs."
11. `ind.rail-and-chimney`, from the chamber of commerce. "Wo in dieser Provinz ein Schlot raucht, liegt Ihr Gleis davor und Ihr Name im Teilhaberbuch." / "Wherever a chimney smokes in this province, your track lies at the gate and your name in the partners' book."
12. `town.no-site-waits`, from the master builder. "Ein Jahr ohne wartende Baustelle. Die Maurer fragen, wann sie ausruhen sollen." / "A year without a waiting site. The bricklayers ask when they are meant to rest."
13. `town.freedom`, from the mayor. "Der Rat hat beschlossen, die Straße zum Bahnhof nach Ihrer Gesellschaft zu benennen." / "The council has resolved to name the street to the station after your company."
14. `reg.half-rides`, from the provincial governor's office. "Von zwei Reisenden und zwei Fuhren in dieser Provinz nimmt je eine die Bahn." / "Of every two travellers and every two loads in this province, one goes by rail."
15. `reg.decade`, from the provincial governor's office. "Zehn Jahre, keine Stadt kleiner, keine Rate offen. Die Provinz rechnet mit Ihnen für die nächsten zehn." / "Ten years, no town smaller, no instalment owing. The province counts on you for the next ten."

## 5. Yearly honours and personal records

Yearly honours are given in the year report and can be won again every year. Each shows a count on the badge ("zum 4. Mal").

| Honour | Condition for the year |
|---|---|
| Sparsame Hand / A Frugal Hand | `eco.frugal-hand` |
| Pünktlicher Zahler / Prompt Payer | Debt of at least 2 E all year and every instalment on time |
| Verlässlicher Vertragspartner / Reliable Contractor | Four contracts fulfilled, none failed or handed back |
| Die Post geht pünktlich / The Mail Runs to Time | `con.mail-to-time` |
| Keine Baustelle wartet / No Site Left Waiting | `town.no-site-waits` |
| Jahr des Wachstums / A Growing Year | Every place on the map is served and every town gained residents |
| Die Ernte ist eingefahren / The Harvest Is Home | The seasonal contract of the year kept (once seasonal contracts exist) |

At most three honours are shown in one report, best first, so that the page does not turn into a list.

Personal records are kept per region and per difficulty level, shown in the company album, and announced in the year report only when broken: best yearly operating profit, lowest share of costs in revenue, most freight units in a year, largest contract kept, longest row of kept contracts, most roofs raised in a year, highest rail share, and fewest days from founding to `eco.year-in-black`. A record is a comparison with the player's own past, which is the only rival this game has.

## 6. Difficulty levels

### Names

The levels are named after the line, so they cannot be confused with the ranks, which name the person.

| | German | English | Meant for |
|---|---|---|---|
| 1 | Ebene Strecke | Level Line | A first railway game |
| 2 | Hügelstrecke | Rolling Line | The standard game. Tight money starts here |
| 3 | Bergstrecke | Mountain Line | Players who know the genre |
| 4 | Steilrampe | Ruling Grade | Players who want to be able to lose |
| - | Eigene Regeln | House Rules | Any mix of the rows below |

### What each level changes

| | Level Line | Rolling Line | Mountain Line | Ruling Grade |
|---|---|---|---|---|
| Starting capital | today's value | 60 % | 30 to 40 % | about one first line's own share |
| Fares | × 1.10 | × 1.00 | × 0.92 | × 0.85 |
| Operating costs | × 0.90 | × 1.00 | × 1.10 | × 1.20 |
| Loan: own share | 20 % | 30 % (today) | 30 % | 35 % |
| Loan: income cover | 1.2 | 1.3 (today) | 1.4 | 1.5 |
| Loan: rate against today | - 0.5 points | as today | + 1 point | + 2 points |
| Project loans side by side | 3 | 3 | 2 | 2 |
| Debt against company assets | 80 % | 75 % (today) | 70 % | 60 % |
| Founder loan | 2 %, 12 months free | as today | 4 %, 6 months free | none |
| Contract term against the forecast | × 2.0 | × 1.5 | × 1.25 | × 1.1 |
| Penalty for a failed contract | none, premium lost | 50 % of premium | 100 % | 150 %, and a credit grade step at the second failure in a year |
| Handing a contract back | free | 25 % of premium | 50 % | full penalty |
| Events | gentle | normal | harsh | harsh |
| Wear rate | × 0.7 | × 1.0 | × 1.2 | × 1.4 |
| Adviser | offers with payback and a buy button; marks contracts it thinks the fleet can carry | offers with payback and a button; contracts get a forecast in days and no mark | a list on request, without buy buttons; it reports problems on its own | reports problems only |
| Guidance | guided start, next-step line, goal hints | guided start optional | none | none |
| Unpaid costs beyond the credit line | waived (today) | waived | waived | kept as arrears at the penalty rate |
| End of the company | never | only by choice after receivership | liquidation possible | liquidation possible, no rescue plan |

The levels differ in slack and in how much the game proposes. They do not differ in information: the planner's payback estimate, the bank's reasons, event warnings and the forecast stay on every level. That follows the rule in `DIRECTOR.md` 3.4, and it matters because both blind players stopped trusting figures the moment one was wrong.

The event row maps onto the existing setting. A player may lower events below the level's value or switch them off ("Verschleiß und Ereignisse: aus", as agreed in `CORE_REVIEW.md` 1.8), which turns the company into House Rules.

### First numbers per region

Starting capital in millions of the regional currency:

| | Level Line | Rolling Line | Mountain Line | Ruling Grade |
|---|---|---|---|---|
| Norway (NOK) | 5.0 | 3.0 | 1.5 | 0.3 |
| Middle Rhine (Mark) | 20.0 | 12.0 | 8.0 | 3.0 |
| Tyne and Wear (£) | 10.0 | 6.0 | 3.5 | 1.5 |

How they were derived:

- Level Line keeps today's capital, because a beginner reaching five profitable years has been observed with it (Norway, playtest round three). Changing it would throw that evidence away.
- Rolling Line pays for the starter network and leaves little. The red team critic spent about 2.4 M NOK on the whole Norwegian valley in year one; 3.0 M leaves 0.6 M, a little more than one year's profit. On the Rhine the first line alone was quoted at 5.64 M, so 12 M pays for the first line with its trains and about half of the second. On the Tyne the first day cost the critic 5.3 M for two lines.
- Mountain Line pays for the first line with a train and stations, and the second line needs the bank.
- Ruling Grade pays the own share of the first line. Norway's 0.3 M is the existing `bankStartCash` of the optional bank start. Rhine: 35 % of about 6.5 M for line, stations and train is 2.3 M. Tyne: 35 % of about 2.8 M is 1.0 M.

Expected yearly operating profit of the starter network. The diaries show operating costs near half of revenue (2,422 of 4,905 in the critic's first month; 197 k of 439 k on the Tyne). With that share, the fare and cost factors give profit multipliers of 1.30, 1.00, 0.74 and 0.50:

| | Level Line | Rolling Line | Mountain Line | Ruling Grade |
|---|---|---|---|---|
| Norway (M NOK) | 0.65 | 0.50 | 0.37 | 0.25 |
| Middle Rhine (M Mark) | 1.82 | 1.40 | 1.04 | 0.70 |
| Tyne and Wear (M £) | 0.78 | 0.60 | 0.44 | 0.30 |

On Ruling Grade the first line is financed at about 8 %, and a 36-month loan for 65 % of a Norwegian first line (about 0.5 M) costs close to 0.19 M a year in instalments against 0.25 M of profit from a network the player does not have yet. That is meant to be the point at which an experienced player has to choose between a second train and the next instalment.

Contract premiums, as a first size: 0.05 to 0.3 E each (25 k to 150 k NOK, 70 k to 420 k Mark, 30 k to 180 k £), three offers on the board. Two to three kept contracts a year then add about a third to the starter network's profit on Rolling Line, and one failure on Mountain Line removes a month's profit.

The freight fix comes first. Wagons on Rhine and Tyne pay back in about five months against a target of three to six years. No difficulty factor repairs that; a factor of 0.85 on a payback of five months gives six months. The base tariff or the wagon prices have to change, and E for both regions has to be measured again afterwards.

### To be verified by simulation

1. E per region after the freight fix, on both calendars.
2. The cost share of revenue (assumed 50 %) for the starter network in each region. The profit multipliers depend on it.
3. Level Line: a bot that presses only adviser offers ends year 5 above its starting company value in all three regions, with events on gentle.
4. Rolling Line: largest cash balance divided by the dearest item on offer stays below 3 through year 10 (today about 20).
5. Ruling Grade: a competent scripted player survives ten years in at least 7 of 10 seeds, and a player who only presses offers does not exist there, so an idle company must reach receivership before year 4.
6. Whether 0.3 M NOK, 3.0 M Mark and 1.5 M £ pass the bank's own share and the two-month reserve for the suggested first line.
7. Contract terms: on Rolling Line about one contract in five fails for a player who accepts everything the forecast calls feasible.
8. Yearly thresholds on the 60-day calendar.
9. Time to each tier against the "tier, time" column, for at least `eco.yield`, `eco.house-grown` and `town.roofs`.

## 7. What losing means

Today costs beyond the credit line are waived and the rescue plan takes half the profit, so a company cannot end. The steps below reuse what the bank already does.

| Step | Trigger | Effect | Levels |
|---|---|---|---|
| Mahnung / Reminder | one missed instalment | credit grade falls (exists) | all |
| Sanierung / Rescue plan | missed instalments in a row: 4, 3, 3 | the bank takes half the operating profit (exists); no yearly honours while it runs; the year report carries the stamp "unter Bankaufsicht" | Level, Rolling, Mountain; on Mountain only once per company |
| Zwangsverwaltung / Receivership | Rolling: 24 months in a rescue plan. Mountain: a second run of three missed instalments. Ruling: two missed instalments | no new construction and no new contracts; the bank sells stakes at 60 %; ends after six instalments paid in a row | Rolling, Mountain, Ruling |
| Konkurs / Liquidation | Mountain and Ruling: company value below zero during receivership, or 24 months (Ruling: 12) in receivership | closing screen with the chronicle, the network map and the commendations won | Mountain, Ruling |

What that means for the player on each level:

- Level Line: the company cannot end. Losing is a year without honours and a stamp in the report. A beginner sees that something went wrong and how to leave it, and keeps every train.
- Rolling Line: the worst case is receivership, a year or more in which the player can only operate. After it the player chooses to go on or to start again. Contract penalties are the everyday loss.
- Mountain Line: the bank helps once. After liquidation the player may reopen the company from its last New Year, and the company's seal (below) drops to House Rules.
- Ruling Grade: no rescue plan and no waived costs. With the option "Eiserne Chronik" (iron chronicle) the company has one save and liquidation ends it.

No single event may cause liquidation on any level; the director's hard limits already say so and stay in force.

## 8. Difficulty, ranks and commendations

Changing the level in a running game: allowed at New Year only, in both directions, and written into the chronicle. That is the rule the event setting already has. Capital is not adjusted afterwards.

No score multiplier. A multiplier tells the beginner that the same deed is worth less, and it invites a hunt for the best ratio of effort to factor. The level shows on the badge as the metal of its rim:

| Level | Rim |
|---|---|
| House Rules | enamel without a rim |
| Level Line | brass |
| Rolling Line | silver |
| Mountain Line | gold |
| Ruling Grade | gold with the winged wheel |

A yearly honour takes the rim of its year. A milestone takes the rim of the lowest level in force since its counter began, which for most means since founding. Starting rich on Level Line and switching to Ruling Grade therefore earns brass for everything built on that capital, and a later higher rim never replaces an earlier badge. A player who wants a gold set founds a new company on Mountain Line, which is also the better game to play.

Ranks count commendations and ignore rims, so every rank, including the top one, can be reached on Level Line. That keeps the easy level worth playing. The rank certificate names the level on which the rank was reached.

Four commendations exist only from Rolling Line up, because their condition means nothing without penalties or the risk of receivership: `eco.through-trough`, `ind.leg-held`, `reg.decade`, and the third step of `con.word-kept`. On Level Line they appear in the list with the note "ab Hügelstrecke", so the beginner sees a reason to move up. Advice to the rank ladder: no rank should require any of the four.

House Rules earn commendations without a rim and count for ranks, unless wear and events are off; then the wear and safety milestones of the other paper cannot be earned, and the setting screen says so before the player confirms.

## 9. Open questions

1. Is E per campaign acceptable as the single unit, or does the owner want round sums in each currency on the badges?
2. Should a rank ever fall (after receivership)? This paper assumes it never does.
3. Does Level Line keep today's capital, although "money piles up" then stays true for beginners, or should it drop to about 80 %?
4. Is liquidation with a reopened New Year save wanted on Mountain Line, or should only Ruling Grade be able to end a company?
5. `reg.opened` and `town.market` overlap with the building and operating paper. Which paper keeps them?
6. The commendation texts use senders (bank, mayor, works manager, chamber of commerce, governor's office). Are these to become named characters per region?
7. On the 60-day calendar a yearly honour comes six times as often per hour of play. Is that wanted, or should honours on the short calendar be given every second year?
8. Mountain Line and Ruling Grade share harsh events. If testers cannot tell the two apart by feel, Mountain Line should go to normal.
