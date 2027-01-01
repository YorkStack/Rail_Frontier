# Events from people, towns, industry and the times

Seventeen events that come from the world around the railway. None of them is weather or a machine failure. Six are opportunities with a deadline (4, 6, 7, 14, 16, 17), six are mixed (1, 3, 9, 10, 12, 15) and five are misfortunes (2, 5, 8, 11, 13).

Read against the repository as it stands: three towns per region, works with recipes and stores, nine cargo kinds (no farm produce), project loans at a rate fixed for the term, a credit line with a surcharge, base rates that step in 1915, 1940, 1960 and 1980, a seeded `rngState` in the save, and no contract board yet although EXPANSION_DESIGN.md plans one. That paper also says "Random accidents: never" and "seasonal traffic as contracts only". I agree with both, and most of what follows is a contract or an announced change with a date.

All lead times and durations are in economic days. A career may run at 60 or 360 days per year, so nothing here is stated in months.

## What I threw away first

- Theft of freight, vandalism, a new tax. Each is a deduction with a story attached. The player can only read and pay.
- The drunken signalman and livestock on the line. These are accidents and belong to the operations list, and the first one blames a working man for a cheap laugh.
- Emigration from a valley. True to Norway around 1900 and sad, but the player can only watch a number fall. One emigrant special does not make a decision.
- Nationalisation talk. An offer to buy the whole company ends the game, and an offer to buy one branch needs track removal, which the game lacks. It comes back as rationalisation after 1960, not as an event.
- A famous passenger. It became the state visit (a path to keep clear) and the film (an old engine worth keeping).
- A works fire. It duplicated the pit accident as "a works is shut", so only one of them stays.
- A separate oil shock and a separate relief works programme. They are folded into the fuel crisis and the bank panic as their late variant and their upside.

## Shared parts the events need

Every event below names what the simulation lacks. These five pieces recur, and building them once pays for most of the list.

1. An event record in the save: kind, place, announced day, start day, end day, state, chosen answer. Drawn from the seeded generator only.
2. A contract record: cargo or passengers, from, to, quantity, deadline, premium, penalty, progress. The contract board of the expansion paper is the same thing.
3. Timed modifiers: a demand factor on a town or a town pair, a "shut" flag or output factor on a works, a cost factor on a traction type, a factor on building cost.
4. The event card: two sentences, the figures, two or three buttons, and "Show the place". The game pauses when the card opens. The adviser keeps a line for every running event until it ends.
5. A standing value per town (call it Ansehen, 0 to 100). Several rewards would otherwise be cash gifts. Standing raises the town's growth cap a little and is shown on the town card.

---

## 1. The town fire and the rebuilding / Der Stadtbrand und der Wiederaufbau

**Story.** A fire in a dry, windy night burns a quarter of a wooden town, and the town decides to rebuild in brick and needs the material before winter.

**Where and when.** Any town under about 6,000 people that is still mostly timber built. Norway first, then the older quarters on the Rhine. 1900 to 1930. Once per career, late summer or autumn.

**Likelihood the player can see.** The town card carries a line "Timber built, no water main: fire risk". The risk falls to nil once the town has taken a set amount of `materials` (brick) through normal growth, or once it passes the size where it builds a waterworks. A dry summer raises it. A player who supplies brick early has a town that does not burn.

**Warning.** None for the night itself. The risk line stands on the town card for years, and the adviser mentions it once when the town first grows.

**Effect.** Population falls by 15 to 20% at once. Passenger demand from the town falls with it. A rebuilding contract appears: a stated quantity of `materials` and `lumber` to this station within 90 days, paid at the normal freight rate plus a premium by the insurers.

**Choices.**
- Carry the rebuilding at the normal rate with the premium. Met in time: the town regains its people within a year and its growth cap rises, because brick streets hold more. Late: it recovers slowly and the premium is lost.
- Carry the first third free as relief. The company earns less now, the town's standing jumps, and the next station extension there costs nothing in land.
- Decline. The town rebuilds by cart over three years. No penalty beyond the lost traffic.

**Telling and showing.** Card: "Fire in Granli. A quarter of the town has burned in the night; no train was involved. The town will rebuild in brick and needs 240 wagonloads by the first snow." Cheap picture: the existing chimney smoke particles over one block for a day, that block's houses swapped for scaffold props or simply hidden, then the brick house variants when the contract completes.

**What the simulation lacks.** Contract record, a population step down, a per-town "brick share" counter, standing.

**Scores.** Railway decision 4, fairness 4, story 5, fit 5, cheap 3, low annoyance 4. Total 25.

**Weakness:** the fire itself is unanswerable on the night, and a beginner who never opened the town card will feel it came from nowhere. It is only fair if it can never strike a town the player has had under three years.

## 2. The pit accident / Das Grubenunglück

**Story.** An explosion underground closes a colliery while the rescue is under way and the inspectors do their work.

**Where and when.** A coal mine or iron mine. Tyne first, then any region with a mine. 1900 to 1960, rarer after 1930 as the safety laws bite. At most once in thirty years.

**Likelihood the player can see.** Low. The mine card shows "deep, gassy seams" from the start for the mines that can have it, and the risk is higher when the mine runs at full output for years. This is the least visible event in the list and that is its weak side.

**Warning.** None. Telling it as foreseeable would be false to the subject.

**Effect.** The mine is shut for 20 to 40 days. Its store can still be cleared. The steelworks that depends on it runs on its own stock and then stops, and its steel traffic stops with it. A rescue train with men and apparatus from the next town runs as a matter of course and takes the next free path. The game runs it. It is not a button, because "send help?" is not a real question.

**Choices.**
- Feed the steelworks from the other source (the coal wharf or terminal) for the length of the closure. It is the longer haul and needs wagons taken from somewhere else. The works keeps running and the steel traffic stays.
- Let the works run down and lay the coal and steel trains up. Running costs are saved and income is lost. The works needs ten days to come back into blast afterwards.
- Beforehand: keep the works' coal store high. A player who delivers more than the works burns has bought a buffer without knowing it, and the card says so afterwards.

**Telling and showing.** Sober and short, with no number of dead and no picture: "Explosion at the Hetton pit. The rescue is under way and the pit is closed until the inspector allows work again, perhaps a month. The steelworks has coal for nine days." A black marker on the pithead and the winding wheel stopped. No smoke effect, no sound.

**What the simulation lacks.** A shut flag on a works, a restart delay, a relief train outside the player's fleet (or no train at all and one sentence).

**Scores.** Railway decision 3, fairness 3, story 4, fit 5, cheap 4, low annoyance 3. Total 22.

**Weakness:** the player's answer is about coal logistics while the card is about men underground. That mismatch can feel cold however carefully it is written, and a game for beginners can do without it.

## 3. The pit closure, announced / Die angekündigte Zechenschließung

**Story.** The coal board announces that the colliery will shut in three years, and the branch that lived on it has to find other work or go.

**Where and when.** Tyne, and the coal terminal's customers on the Rhine. 1958 to 1985. Part of the era, with the year drawn from a window. Certain to happen once.

**Likelihood the player can see.** Total. From 1955 the mine card shows output falling a little every year.

**Warning.** 1,080 days on the long calendar and 180 on the short. The card returns at every year report: "Two years left."

**Effect.** Output steps down each year and ends on the day. Coal traffic on the branch ends. The pit village loses a third of its people over the following five years unless something replaces the work.

**Choices.**
- Bid for the ore imports. From 1960 the steelworks can take ore and coal from the harbour. That needs the harbour line brought up to heavy wagons before the closing day, and the contract runs ten years.
- Turn the branch into a passenger line for the village: a halt, a railcar, and a state payment per train for as long as four trains a day run.
- Run the branch down. Withdraw the trains, stop renewing the track and take the scrap value. Cheapest, and the village shrinks.

**Telling and showing.** Card with a small line chart of output by year. On the map the pit's chimney smoke thins each year and stops. After the closure the winding gear stays as a ruin prop. It should stay visible for the rest of the career.

**What the simulation lacks.** Output factor by year on a works, a subsidy per train, a second recipe for the steelworks, and track removal for the third choice. Without removal the third choice is "stop the trains" and upkeep continues, which is wrong.

**Scores.** Railway decision 5, fairness 5, story 4, fit 5, cheap 2, low annoyance 4. Total 25.

**Weakness:** it is an era mechanic wearing an event's coat. It needs three systems the game lacks, and if only the closure ships without the answers it is a fine spread over three years.

## 4. The harvest year / Das Erntejahr

**Story.** The growers have the best vintage in thirty years and no way to get it to the city before it spoils, or the harvest has failed and the town needs bought grain from the harbour before winter.

**Where and when.** Rhine (wine and fruit), Norway (the autumn herring and fruit from the fjord farms), Arizona (cattle). Any era. Decided in summer, run in autumn. About one year in six is a bumper year and one in ten a poor one.

**Likelihood the player can see.** The adviser gives a crop note at midsummer: "The vines stand well" or "A cold, wet June". The note is right four times in five.

**Warning.** 40 to 60 days between the note and the start of the contract.

**Effect.** Bumper year: a contract from the town's goods shed to the largest town or the harbour, a stated number of wagonloads inside 45 days, at a rate well above ordinary freight, with a bonus if all of it moves. Poor year: the same contract in the other direction at the normal rate, paid by the district, and the town's passenger demand is down by a tenth until the next harvest.

**Choices.**
- Take wagons and an engine off another flow for six weeks. The other customer's store fills and its own traffic waits.
- Buy or hire stock for the season. Hired wagons cost a daily fee and go back afterwards.
- Take half the contract. Each contract states a half quantity with a smaller premium and no bonus.
- Ignore it. Carts and barges move what they can.

**Telling and showing.** Card: "A great vintage at Bacharach. The growers offer 180 wagonloads to Koblenz by 15 November at one and a half times the rate." Crates or barrels as instanced props on the goods shed platform, fewer as the contract progresses.

**What the simulation lacks.** A cargo kind for produce (or the honest shortcut: `materials` wagons under another label), wagon hire, the contract record.

**Scores.** Railway decision 4, fairness 5, story 3, fit 4, cheap 3, low annoyance 5. Total 24.

**Weakness:** without a produce cargo it is a coloured freight contract, and after the third autumn the player reads the card as "the wagon thing again".

## 5. The epidemic and the quarantine / Die Seuche und die Sperre

**Story.** Fever has broken out in one town, the district doctor closes it to travellers for some weeks, and the railway must decide what still runs.

**Where and when.** Any town. 1900 to 1925, with a near certain occurrence in 1918 or 1919. Very rare afterwards. Winter and spring.

**Likelihood the player can see.** Low for the ordinary case. The 1918 wave is on the era calendar and the adviser says so a year before.

**Warning.** 10 days: "Cases of fever at Sundvik. The district doctor is considering closing the town."

**Effect.** For 25 to 40 days passenger demand to and from the town falls by four fifths. Mail and freight continue. The town does not grow that year. The card gives no death toll.

**Choices.**
- Pass through without stopping. Trains between the other towns keep their passengers and the town keeps mail and goods by one daily train.
- Keep the full timetable. Running costs stay and the coaches are empty. The town's standing rises because it was not cut off.
- Carry doctors and medical stores free with priority. A small cost, and demand returns in half the time after the closure ends.

**Telling and showing.** A yellow flag marker on the station and a thinner platform crowd. Two plain sentences and no image of the sick.

**What the simulation lacks.** A demand factor on a town with an end date, a "no passenger stop" flag on a station for through trains.

**Scores.** Railway decision 3, fairness 3, story 4, fit 4, cheap 4, low annoyance 3. Total 21.

**Weakness:** for a player with one line and three towns, closing the middle town is just 30 days of lower income with a button to press. The choices only bite on a network, which a beginner does not have.

## 6. The regional exhibition / Die Gewerbeausstellung

**Story.** One of the towns is chosen to hold the district's trade and industry exhibition next summer, and for five weeks everyone in the region wants to go there.

**Where and when.** The second largest town of the region, so that it is never the terminus the player built first. All regions. 1900 to 1960, at most once in fifteen years, always in summer. After 1960 the same card is a garden show or a sports championship.

**Likelihood the player can see.** Announced in full. It only happens when the town has a station and a train calls.

**Warning.** 300 days on the long calendar, 50 on the short.

**Effect.** For 35 days passenger demand into the town triples, with a return wave each evening in the form of more demand outward. The station crowd builds visibly. Passengers left waiting more than four days give up, and the card at the end counts them.

**Choices.**
- Add a second platform track or lengthen the platform before opening day. It costs money and stays useful afterwards.
- Hire coaches and an engine for the five weeks and run specials. Cheaper, and nothing remains.
- Do nothing. Income still rises because every train is full, but the closing card reads "4,300 visitors could not get a seat" and the town's standing falls.
- Refuse a freight contract that falls in the same weeks to keep the line clear. This only arises when one is on offer, and that is where it gets interesting.

**Telling and showing.** Announcement card with a countdown in the adviser. During the show: a few flag poles and a striped tent as instanced props beside the town, and the existing waiting crowd on the platform. Closing card: visitors carried, visitors left behind, income.

**What the simulation lacks.** A timed demand factor on a destination, stock hire, a count of passengers who gave up. The platform crowd and the "train full" growth limit already exist.

**Scores.** Railway decision 5, fairness 5, story 4, fit 4, cheap 4, low annoyance 5. Total 27.

**Weakness:** the player who does nothing still earns more than in a normal month, so the penalty for ignoring it is a sentence on a card. It needs standing to mean something, or it is a gift.

## 7. The state visit / Der Staatsbesuch

**Story.** The head of state will travel the line on a named day to open a bridge or a hospital, and the special train must leave on time, run without a stop and arrive on time.

**Where and when.** A line of at least two stations that has run for three years. All regions, any era (a monarch, a president, a minister, never a named person). At most twice in a career.

**Likelihood the player can see.** Announced. More likely after the player completes a large structure.

**Warning.** 60 days, with the date, the two stations and the required arrival time.

**Effect.** One train, supplied by the player, must run from A to B on the day inside a stated time. The game offers a "clear the line" order for that day, which holds every other train at its station for the hours needed. A worn engine may fail on the way once wear exists.

**Choices.**
- Give it the best engine and clear the line. Regular trains lose most of a day, and freight under contract may run late.
- Give it a good engine and thread it through the timetable without clearing. No income is lost and there is a real chance of a meet on single track and a late arrival.
- Decline the honour. Nothing happens, and the next visit goes to another region.
- Reward for an arrival on time: the bank raises the company one credit grade for five years, and the town's standing rises. Late by more than fifteen minutes: the newspapers have their fun and nothing else happens.

**Telling and showing.** Two flags on the engine (a tiny prop) and a denser crowd at both stations. The arrival card gives the minutes early or late. This is the one event where watching the train in real time is the fun, so the card offers "Follow the train".

**What the simulation lacks.** A one day "hold all other trains" order, a one off timed run with a measured arrival, the credit grade as something an event can move.

**Scores.** Railway decision 4, fairness 5, story 4, fit 4, cheap 4, low annoyance 4. Total 25.

**Weakness:** with one line and one train there is nothing to clear and it is a free reward. It must not be offered before the player has at least three trains on shared track.

## 8. The railwaymen's strike / Der Eisenbahnerstreik

**Story.** Prices have risen for years and wages have not, the drivers and firemen stop work, and only some crews report for duty.

**Where and when.** The player's own company. Windows with rising prices: 1910 to 1913, 1919 to 1923, 1947 to 1949, 1970 to 1975. At most once per window and not in the first five years of a career.

**Likelihood the player can see.** The year report carries a line "Wages against prices" with a bar. The player can grant a rise at any year report, which raises train upkeep and empties the bar. If the bar is left full through an inflation window, the strike becomes likely.

**Warning.** 20 days: the union hands in its demand, and the card states it as a percentage on train upkeep.

**Effect.** If it comes to a strike, half the crews work for 10 to 25 days. The player has as many running trains as half the fleet, rounded up.

**Choices.**
- Settle at once. Train upkeep rises by the demanded share for good. No lost days.
- Go to arbitration. Fourteen days of uncertainty, then a settlement at about two thirds of the demand, with a one in three chance of a short strike first.
- Hold out. The strike runs its length and ends at half the demand. During it the player chooses which trains run. The contract freight, the mail or the busy passenger line: the whole railway is now a question of priorities.

**Telling and showing.** Card with the demand, the cost per year of each answer, and the list of trains with checkboxes during the strike. Laid up trains stand at their stations with no smoke. The card's text never takes a side and carries no picket line caricature.

**What the simulation lacks.** A wages bar (one number rising with a price index and reset by a rise), a cap on active trains, a price index by year.

**Scores.** Railway decision 5, fairness 4, story 4, fit 5, cheap 3, low annoyance 2. Total 23.

**Weakness:** it punishes a player for not pressing a "raise wages" button that nothing in the first hours explains. Players remember an unexplained bar that later stops half their trains as the game being spiteful.

## 9. The fuel crisis / Die Kohlennot (later: die Ölkrise)

**Story.** The miners are out across the country and locomotive coal costs three times what it did. Sixty years later the same card is written about oil.

**Where and when.** All regions. Coal: windows 1912, 1919 to 1921, 1926, and the winter of 1946 to 1947. Oil: 1973 to 1974 and 1979. One or two per career.

**Likelihood the player can see.** Low for the date, high for the exposure. The fleet screen shows the share of train kilometres by steam, diesel and electric, and from the first crisis onward a line "Fuel stock: 12 days".

**Warning.** 15 days of rising prices before the peak.

**Effect.** Coal crisis: running cost of steam engines times three for 30 to 50 days. Electric trains are untouched. Oil crisis: diesel cost doubles for a year, and passenger demand on every line rises by a fifth for the same time because petrol is short.

**Choices.**
- Thin the timetable. Choose which trains to lay up until prices fall, and protect the ones under contract.
- Buy imported coal through the harbour at twice the price. That only works if the harbour has a rail connection, and the coal has to be fetched by the player's own trains.
- Run as before and pay.
- Before the crisis: a coal stage at the works or depot holds 60 days of fuel at the old price. It costs upkeep every year in which nothing happens.
- In the oil crisis the question turns round: find coaches fast for the extra passengers, and decide whether the wire over the main line is now worth its price.

**Telling and showing.** Card with the fuel price as a small bar against normal, and the cost per day of the present timetable. Coal stacks at the depot shrink (instanced props, three states).

**What the simulation lacks.** Running cost split by traction type with a factor, a fuel stock, and the depot or works as a place.

**Scores.** Railway decision 4, fairness 4, story 4, fit 5, cheap 4, low annoyance 3. Total 24.

**Weakness:** if money is as plentiful after year two as the brief says, everyone takes "run as before and pay" and the event is a fine. It is only worth building after the rebalance.

## 10. The bank panic and the cheap builders / Die Bankenkrise

**Story.** A large bank in the capital has closed its doors, credit is short everywhere, and the contractors who had work for years now have none.

**Where and when.** All regions. Windows 1907, 1921, 1929 to 1932, 1974. One or two per career.

**Likelihood the player can see.** The bank screen shows a "money market" word that moves from calm to tight over some weeks.

**Warning.** 30 days: "The money market is tightening." Inside these days the player can still draw a project loan on the old terms.

**Effect.** For 120 to 240 days the bank makes no new project loans and the credit line surcharge doubles. Loans already running keep their fixed rate, as the bank rules promise. Through the same period building costs for track and structures are a fifth lower, because contractors are hungry. Passenger and freight demand fall by a tenth.

**Choices.**
- Draw the loan during the warning and build through the slump at the low price. The player pays interest on money not yet needed and gets the cheapest line of the career.
- Build from cash. The player with reserves buys a bridge at a discount.
- Take the state's relief works grant, available in 1930 to 1933 only: the district pays a third of one earthwork heavy project (an embankment, a second track) if work starts within 60 days.
- Wait it out. Nothing is lost except the cheap months.

**Telling and showing.** Card with three figures: the new surcharge, the building discount, the number of days. The building menu shows prices in green with the old price struck through while it lasts. That one detail does the teaching.

**What the simulation lacks.** A lending stop flag and a surcharge factor at the bank, a building cost factor, a one project grant.

**Scores.** Railway decision 4, fairness 5, story 3, fit 5, cheap 4, low annoyance 3. Total 24.

**Weakness:** a beginner in debt who gets the lending stop on top of the demand dip may be unable to act at all. It must never fire while the company is on a rescue loan.

## 11. The bus across the hill / Der Überlandbus

**Story.** A carrier announces a motor bus between two of the player's towns, by the direct road that the railway goes around.

**Where and when.** A town pair where the rail journey takes much longer than the road or fewer than four trains run a day. All regions. 1924 to 1960. Up to three times a career, on different lines.

**Likelihood the player can see.** The line card shows journey time against the road from 1920 onward, and the slow lines are marked amber.

**Warning.** 180 days on the long calendar: "A bus service from Granli to Fjellhavn will begin on 1 May."

**Effect.** From the start day the pair loses a fifth to two fifths of its passengers, more where the train is slower. Freight is untouched until lorries come in the 1950s.

**Choices.**
- Answer with service: more trains a day or a railcar. The loss shrinks with each step and the card states by how much.
- Straighten the worst curve or cut the long loop. The expensive answer that lasts.
- Buy the bus licence. A fixed fee every month, and the bus then feeds the nearest station from a village outside its reach. A rival becomes a feeder.
- Give the pair up to the bus and keep the line for freight.

**Telling and showing.** A bus on the existing street graph between the two towns (the era vehicles exist as scenery). Card with a small table: journey time by train and by bus, passengers per day now and expected.

**What the simulation lacks.** Service sensitive demand (item 8 of the expansion paper). Without it the event can only apply a flat cut, and the first two choices have nothing to act on.

**Scores.** Railway decision 5, fairness 5, story 3, fit 5, cheap 2, low annoyance 3. Total 23.

**Weakness:** it is the doorway to the largest system the game still lacks. Built before that system, it is a permanent income cut with a bus model.

## 12. The brake law / Das Bremsgesetz

**Story.** After a runaway on another railway, far away, parliament orders continuous brakes on every passenger train within three years.

**Where and when.** All regions. The brake law between 1903 and 1910. A second law of the same shape for train protection signalling between 1930 and 1955. One of each per career, year drawn from the window.

**Likelihood the player can see.** Certain, with only the year unknown. Coaches built before the law are marked "hand brake only" on the vehicle card from the start.

**Warning.** The law itself is the warning: 1,080 days on the long calendar, 180 on the short.

**Effect.** After the deadline a passenger train with unfitted coaches may not exceed 40 km/h. Freight is exempt in this era. The state pays half the refit cost for coaches converted in the first year.

**Choices.**
- Refit early with the grant. Coaches are out of service for some days each, so the player staggers them.
- Replace the oldest coaches with new ones instead of refitting them. Dearer, and it resets their age, which matters once wear exists.
- Leave a quiet branch at 40 km/h and spend the money elsewhere. Legal, slow, and it weakens that line against the bus later.

**Telling and showing.** Card with the count of affected coaches, the cost with and without the grant, and the two dates. A small brake hose icon on fitted coaches in the vehicle list. Nothing in 3D.

**What the simulation lacks.** A per vehicle fitted flag, a speed cap by train, a refit order with days out of service. The story must stay "elsewhere": an accident on the player's own line is the other team's subject.

**Scores.** Railway decision 4, fairness 5, story 3, fit 5, cheap 3, low annoyance 3. Total 23.

**Weakness:** a player with four coaches refits four coaches. It is a fee unless the fleet is large or wear makes "refit or replace" a real sum.

## 13. Wartime traffic / Der Kriegsverkehr

**Story.** War has begun in Europe, the state claims the trunk line for its own trains and a share of the engines, and nothing new can be bought until it is over.

**Where and when.** Rhine and Tyne 1914 to 1918 and 1939 to 1945. Norway: shortage and dear coal in 1914 to 1918 as a neutral, and the full event in 1940 to 1945. Arizona: heavy transit traffic 1942 to 1945 only. Fixed dates.

**Likelihood the player can see.** Certain. The era bar shows the years in grey from the start of the career.

**Warning.** One year out the adviser says: "Buy what you will need. Deliveries may stop."

**Effect.** The state runs a stated number of its own trains per day over the trunk, with priority over everything, at a fixed low payment per train. One engine in five is requisitioned for the duration and returned worn. No new vehicles are delivered. Building costs rise. Civil passenger demand falls and freight demand rises.

**Choices.**
- Which engines to hand over. The newest keep the state's goodwill and earn a higher payment. The oldest keep the player's own service alive.
- Where the state trains run, if the network offers two routes: the player assigns them, and the other route stays free for paying traffic.
- Build a passing loop now at the wartime price, or run fewer trains of their own for four years.
- Before the war: buy ahead, or enter it with an old fleet.

**Telling and showing.** State trains in one plain dark livery, with no weapons on flat wagons. The text speaks of troop trains out and hospital trains back, of shortage and of worn rails. No victories, no enemies, no flags. At the end one sentence on the card: "The engines come back. Not everyone who rode behind them does."

**What the simulation lacks.** Trains that do not belong to the player, a purchase stop, a priority rule in block reservation, wear (or the returned engines are no different).

**Scores.** Railway decision 4, fairness 4, story 4, fit 5, cheap 3, low annoyance 2. Total 22.

**Weakness:** four to six years in which the player may not buy is a long time to take a toy away, twice per career. As an era rule it may belong in the charter for that decade and not among the events at all.

## 14. The hotel on the mountain / Das Hotel am Berg

**Story.** An investor will build a grand hotel at a place with a view and no railway, if a train reaches it before the building season ends.

**Where and when.** A marked spot away from every town: a spa spring above the Rhine, a winter sports slope in Norway (from 1925), a stretch of coast on the Tyne, a canyon rim in Arizona. From 1900. Up to twice per region.

**Likelihood the player can see.** Two or three spots per map carry a small sign from the start: "Spring. Someone will build here one day." The offer comes once the player's network passes within a few kilometres.

**Warning.** The offer stays open 90 days for an answer. On acceptance the player has 360 days (60 on the short calendar) to open a station and run three trains a day.

**Effect.** Met in time: the hotel is built and becomes a small destination with strong passenger demand in its season and little outside it, growing over decades if served well. Missed: the investor builds at a rival resort off the map and the spot is gone.

**Choices.**
- Accept and build the branch. Usually steep, often needing a bridge or a loop of track. The planner shows the cost before the player answers.
- Accept with a halt on the existing line and a road from there, where the spot lies near enough. Cheaper, and the hotel stays a third smaller for good.
- Ask for a share: the investor pays a quarter of the branch, and the hotel's traffic pays a lower fare for ten years.
- Decline.

**Telling and showing.** Card with "Show the place" and the planner's cost estimate already worked out from the nearest station (`estimateLine` exists). One building model per region, reused. Scaffolding while the deadline runs, so the player sees the clock on the map.

**What the simulation lacks.** A destination that is not a town (an edge case of town with no residents), seasonal demand on it, the contract record.

**Scores.** Railway decision 5, fairness 5, story 4, fit 5, cheap 3, low annoyance 5. Total 27.

**Weakness:** it needs a new kind of place and one building per region. If the hotel's traffic is tuned low, the branch never pays, and experienced players learn to press "Decline" unread.

## 15. The steamer's rate war / Der Frachtkrieg mit dem Dampfer

**Story.** The shipping line on the river or fjord cuts its rates by a third to win back the works' traffic, and the works manager lays the offer on the player's desk.

**Where and when.** A freight flow between two places that both lie on navigable water. Rhine and Norway first, coastal coal on the Tyne. 1900 to 1950. At most twice per career.

**Likelihood the player can see.** The freight card of such a flow shows "Also reachable by water". A flow to an inland works never has the problem, which is a reason to value inland customers.

**Warning.** 30 days to answer.

**Effect.** For one year the flow is contested. What the railway keeps depends on the answer.

**Choices.**
- Match the rate. The flow stays and earns a third less per tonne for a year. Sound if the train runs full anyway.
- Keep the rate and lose half the tonnage. The freed wagons can go to another customer, if there is one.
- Offer a guarantee in place of a discount: delivery inside a stated number of days or the haul is free. Full rate is kept, and now lateness costs real money on that flow.
- The war ends early if the river falls too low for barges or the fjord ices. Then the works needs every wagon at once.

**Telling and showing.** A steamer at the quay (the harbour ships of the design exist as a plan). Card with three columns of figures, one per answer. The adviser shows the flow's result each month while the year runs.

**What the simulation lacks.** A rate factor per flow, a share split per flow, a delivery time guarantee (the dispatch statistics measure the time already).

**Scores.** Railway decision 4, fairness 4, story 3, fit 5, cheap 3, low annoyance 3. Total 22.

**Weakness:** it is a choice between three sums the card has already worked out. The player picks the largest number and nothing about the railway changes.

## 16. A works looks for a site / Ein Werk sucht einen Standort

**Story.** A manufacturer wants to build a new works in the region and will put it in whichever of two towns can show a goods siding and a daily goods train first.

**Where and when.** All regions. The works fits the place and the time: a cannery or a paper mill in Norway, a cement works or a bottle works on the Rhine from 1920, a shipyard supplier or a chemical works on the Tyne, a smelter in Arizona. Once every ten to fifteen years.

**Likelihood the player can see.** Announced. More likely when the region's towns have grown and when the player has delivered freight on time (a count the game already could keep).

**Warning.** The manufacturer names two towns and a date 240 days ahead (40 on the short calendar). The card states what the works will take in and send out and how many wagons a week that means.

**Effect.** The first town to have a goods shed or yard and one daily freight train gets the works. It opens a year later, draws workers and gives a steady flow in and out for the rest of the career. If neither town qualifies, the works goes to a town off the map.

**Choices.**
- Which town. One is near and on the main line, where the new flow will compete for paths with the passenger trains. The other is remote and needs a branch, which also opens that corner of the map.
- How much to build for it: the minimum to win, or a yard and loop sized for the flow the card promises.
- Let it pass and keep the capital for a line the player already wants.

**Telling and showing.** Card with both towns marked and "Show" for each. A survey stake prop at both sites during the deadline. The winning site gets one of the existing works buildings.

**What the simulation lacks.** Adding an industry during play with its grounds (the siting code for regional industries exists at game start), new recipes where the cargo kinds allow, the contract record.

**Scores.** Railway decision 5, fairness 5, story 4, fit 4, cheap 3, low annoyance 5. Total 26.

**Weakness:** with nine cargo kinds the new works is another taker of coal, timber or materials. Once the player sees that the cannery is a sawmill with a different roof, the excitement is spent.

## 17. A film on the line / Filmaufnahmen auf der Strecke

**Story.** A film company wants a steam engine of the old kind and three days on a scenic stretch, and hardly anyone has kept such an engine.

**Where and when.** A line with a bridge, a cliff section or a tunnel mouth, which every region has. 1935 to 1990. Once or twice per career.

**Likelihood the player can see.** The offer comes only if the player still owns a locomotive at least thirty years old in running order. From 1930 the vehicle card of such an engine says "Old enough that somebody may want it one day".

**Warning.** 45 days to the shooting days.

**Effect.** For three days one section is closed to ordinary trains for eight hours a day, and the old engine with two coaches runs back and forth on it. The fee is modest. A year after the film is shown the region's summer passenger demand rises a little for five years, most on that line.

**Choices.**
- Agree and hold the regular trains. Freight under contract may run late.
- Agree only to night hours. The fee is halved and nothing is delayed.
- Decline.
- The long choice, taken years before: scrap the old engine for its value, or keep it in the shed at a small yearly cost. After 1970 the same engine earns on a heritage service.

**Telling and showing.** The old train shuttling on the section is the whole effect, and the player will watch it. One card before and one a year later: "The film with your viaduct is in the picture houses."

**What the simulation lacks.** A timed closure of a section for the player's other trains (block reservation by a scripted train would do), a regional demand factor with an end date, a "laid up" state for a kept engine.

**Scores.** Railway decision 3, fairness 5, story 4, fit 3, cheap 4, low annoyance 5. Total 24.

**Weakness:** it is charming and small. A studio short of time builds the other sixteen first, and nobody will miss this one.

---

## Ranking

### My top eight

1. The regional exhibition (27). Announced in full, answered with things the game already has, and the crowd on the platform does the telling.
2. The hotel on the mountain (27). The only event that makes the player build track to a place they would never otherwise go.
3. A works looks for a site (26). A choice between two towns shapes the network for decades.
4. The town fire and the rebuilding (25). The one misfortune I would ship first, because the bad night turns into a job the player can do well.
5. The state visit (25). One train, one day, and a reason to watch it run.
6. The fuel crisis (24). It rewards the wire over the main line and the coal stage, so two investments the game already wants get a payoff.
7. The bank panic and the cheap builders (24). A bad event with a real upside for the player who prepared, and it fits the bank's existing promise that running loans keep their rate.
8. The pit closure, announced (25 on points, eighth because of its cost). It belongs to 1960 to 1990, the period that most needs something to do.

### The three I would cut

- The epidemic and the quarantine (21). On a three town line it is a month of lower income. The subject is heavy and the play is thin, and that is the wrong way round.
- The pit accident (22). The least visible and the least answerable, on the hardest subject. The announced closure tells the story of coal better.
- The steamer's rate war (22). A sum to compare, with no change to how the railway is run.

Wartime traffic stays on the list but should move out of the event deck and into the decade charters for 1910 and 1940, as the expansion paper already suggests.

## Balancing good and bad over a career

A world feels hostile when the player learns that a card means a loss. It feels alive when a card means "something has changed, what will you do". The first thing to get right is therefore the proportion. Over a ninety year career I would aim for 25 to 30 events from this list: about half opportunities, a third mixed, and no more than a sixth plain misfortunes. That is one event every three to four years on average, drawn irregularly from the seeded generator, with gaps of seven quiet years allowed and two events in one year allowed only when at least one is an opportunity.

The first five years of a company are protected. Nothing bad fires, and the first event a new player ever meets is always an announced opportunity (the exhibition or the harvest), so that the first lesson is "cards bring work" and not "cards take money". The hard events are also gated on the company's health: no lending stop during a rescue loan, no strike while a fire contract is running, never two events that both close something.

Bad events draw from a budget, not from dice alone. Each decade has a hardship allowance that a misfortune spends, and a spent allowance refills slowly. The player never sees the number, but it guarantees that bad luck cannot cluster. Good events have no budget. They have preconditions the player can work towards (a kept engine, a network near the spring, freight delivered on time), so that good fortune feels earned.

Every misfortune should leave something behind that is better than before: the brick town, the wired main line, the loop built in the war. Every opportunity should cost something real to take: wagons pulled off another job, a loan drawn early, a line cleared for a day. If the bad ones have an upside and the good ones have a price, the two kinds meet in the middle, which is where decisions are.

The era carries the large tides (war, slump, the bus, the pits) on a calendar the player can read from the first day. Those are not luck and should not be presented as events that "happen to" the player. The event deck adds the local and personal on top: this town, this works, this summer. When both layers run, one decade differs from the next and one career from another, and no player can say they were ruined by a card.

The rule I hold above the others: an event is announced with a date and ends in a railway job the player can do with what the game already teaches. Anything that cannot be written that way is a fine or a gift, and should be cut.
