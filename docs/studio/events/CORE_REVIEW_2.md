# Second review of the events core (branch studio/events-gate, HEAD 1bc8fea)

Read in `~/RailFrontierStudio/rf-gate`, read-only: `docs/studio/events/CAREER_RESULTS.md`, the changed `content/director.ts`, `simulation/risk.ts`, the texts, `tools/events/checks.ts` and the save migration. I ran the career model once more for two figures the results do not give (40 seeds, 40 years, gentle, ordinary bot; "my run" below).

The gate work is good. Fees come from asset prices, the reflex answer fell from 78.6% to 28%, old saves load with events off and an offer, and the results page reports what fails without softening it. Layer B did what it was for: it showed that the model flatters the real game in two places, rate and lost revenue.

## 1. Rate

### Is 0.2 to 0.6 struck events a year too few?

Yes, for a small company. A blind career of six years would contain one to three struck events and perhaps none of class 2. That is too thin to learn whether events feel like challenges.

The worse figure is beside it. The company sees 0.6 to 1.8 cards a year and about six warnings in ten pass without a strike (my run: 38 to 43% of warnings strike; `MEAN_STRIKE` is 0.42). A beginner's experience of this system is therefore a card that stops the game about once a year and usually comes to nothing. After the third one they stop reading. That is the cried wolf of `DIRECTOR.md` 1.10, and it arrived through a sensible change: reading the likelihood from the weather made most warnings "possible".

### Is a large company with almost no events acceptable?

For the first blind playtest, yes: no tester will own thirty trains. For a release, no. The late game is where this game has least to do, and 0.23 events a year there means the system is absent exactly where it is needed. The cause is right, though, and must not be undone: a tree on a branch is upkeep for a company of that size.

### Targets with eight types

Lower than my first table. With six negative types and a rule of 180 days between two of the same type, a company that can meet two or three types cannot carry more than about one event a year without repeating itself.

| | Struck negative events per 360 days, ordinary care, measured in the full simulation | Cards per year, all kinds |
|---|---|---|
| Small (starter network) | 0.5 to 0.8 | 1.5 to 2.5 |
| Medium | 1.0 to 1.6 | 2 to 4 |
| Large | 1.4 to 2.2 | 3 to 5 |

And one new target that matters more than the rates: of the warning cards that interrupt the player, at least half strike.

### How to get there: three changes, in this order

1. Only a likely incident gets a card. An incident of class 1 whose band is "possible" appears as a line in the weather strip with a marker on the stretch ("Sturm am 14.: Bäume möglich bei Granli"). It does not pause. Clicking the line opens the same card with the same actions. It can still strike, and then the onset card comes as now. This is within the warning rule for class 1 (an enabling weather spell shown two days ahead). Class 2 and higher always get the card. Effect: the cards that stop the game are the 70% kind, and the player still sees every risk.

2. Measure the two constants where the game is played. `MEAN_FOUND` (0.30) and `MEAN_STRIKE` (0.42) were taken from the model, whose lines have hazards on a third of their edges by construction. Take them from layer B on the three starter networks with the ordinary bot, per setting, until a small company lands in 0.5 to 0.8. They stay constants. I expect roughly a doubling of the roll rate. The 180-day rule and the limits of 2.7 keep that from becoming a beat, and checks P1, P2 and P14 will say so if I am wrong.

3. For medium and large companies, one weather event covers every place it reaches. A flood is the river, not one stretch: every low stretch along it goes under on the same card. A gale fells trees at several places of the network, a blizzard fills several cuttings. The card lists the places; the impact is the sum of the fees and of the traffic lost at each; the director admits the whole if the sum lies inside the class. Places per event: up to 3 in stage 1, 6 in stage 2, 10 in stage 3. This is how a large company's exposure becomes an event again without raising any fee: it has more forest, more riverside and more cuttings, and the storm finds more of them. Every place gets the site cooldown.

What must not be done: lower the floor of 0.03 P30 (that readmits the tax), scale fees with size, or make the constants follow the company.

The rest of the large company's share has to come from wave 2, whose events sit on structures and busy sections (scour, derailment, turnout, bridge assessment). Until then, say openly that the late game is quiet.

## 2. Lost revenue on the card

The ledger matched the card's cost in 35 of 35 events and the lost revenue in none. On the Rhine the measured loss was five to ten times the card, in Norway half of it. Part is noise in the measurement, as the programmer says. Part is real: waiting passengers queue for seven days, so a short closure loses little, while on a full single line everything behind the closure stops and the backlog is never carried.

Rule for figures on cards: a figure may be printed if the game sets it, or if it has been shown to predict.

- Always allowed, exact: fees, days closed, days at reduced speed, the speed, the stated chance, which trains are held.
- A predicted money figure, exact: only when it lies within 15% of the measured value in at least 90% of events in the full simulation, on at least 30 events.
- The same with "etwa": within 30% in at least 80%.
- Otherwise no money figure.

Lost revenue meets none of these today, so `{lost}` comes off every button and out of every chronicle text (`event.tree.caution`, `event.brokenrail.plate`, `chronicle.*.…` and the rest). In its place the card states what is known:

"Strecke 2 Tage gesperrt. Es stehen: Zug 1, Zug 3. Diese Strecke hat in den letzten 60 Tagen rund 1.500 am Tag eingenommen."

The last sentence is a fact about the past, rounded to two digits, and makes no promise. The player multiplies if they want to. The chronicle gives the booked cost and the days, and no revenue.

Inside the simulation the estimate still decides class, admission, the 30-day limit and which course the bots call best, so it has to be made right even though it is no longer shown. Replace `share × P30 × 1.5` by the measured revenue of the last 60 days of each route that crosses the place, and validate it with paired runs: the same seed with and without the event, difference in revenue over the closure plus ten days. That removes the lumpy-fare noise the programmer describes. P19's revenue half is met when the paired difference is within 30% of the estimate in 80% of events.

## 3. The remaining failures

| Check | Fault | Decision |
|---|---|---|
| P1 taken per size and bot | check | Accepted. Pooling bots with different rates inflates the figure for pure chance, as he argues. |
| P1 above 1.35: large 1.36 and 1.75, prudent growing 1.61, harsh prudent small 1.45 | both | The lower bound of 0.75 is the one that guards against the metronome and it holds everywhere. For groups whose mean gap is longer than 360 days raise the upper bound to 1.6: rare events may come in bursts, and P12 and P13 guard the burst. The large company at 1.75 is a system fault and is the starvation of section 1; change 3 and wave 2 answer it. |
| P9, minor events with a wide choice: 28% | check, then system | With fees from asset prices a minor event costs 0.03 to 0.05 P30, so an absolute floor of 0.02 is half the event. Drop the absolute floor for class 1 and keep the relative one (30% of the impact, in half of minor events, per company size). My run on gentle with that form: small 65%, medium 36%, large 46%. So small passes, and medium and large have a real weakness: their minor events offer courses that differ too little. Fix with change 3, since a storm over several places gives "caution on the whole line" and "keep the timetable" very different prices. Not a blocker for a test on small companies. |
| P14, repeats on large companies 21% | system | The large company can meet two or three types (my run: snowdrift, flood, failed). No change of threshold. Known defect until change 3 and wave 2. |
| P20, medium 1.06 and large 0.23 | both | Bands replaced by the table in section 1 and measured in the full simulation, where the model is known to run two to three times too high. |
| P6, longest gap in band for 86.8% of careers | check | The ratio is unstable for careers with few events. Apply it to careers with at least 20 gaps, upper bound 10. |
| P4, fullest gap bin 28.8% | check, probably | My run per size shows a smoothly falling histogram with no peak at 180 or 360 days and a fullest bin of 20 to 21%. The 28.8% looks like the same pooling effect as P1. Compute it per size and bot with at least 100 gaps. If a group still exceeds 22%, it is a system fault and I want to see the histogram. |
| P10 on harsh small (37.2%) and gentle large (85.9%) | tolerance | Within two to three points of the band on groups with few events. Accepted; look again after the rate change. |
| Planning margin of a tenth on the 30-day limit | none | Accepted. The director plans to nine tenths and the check keeps the full limit. That is how a limit should be held. |
| Layer B, five careers over the 30-day limit on measured revenue | unknown | Cannot be judged until the paired runs of section 2 exist. See the gate. |

## 4. Verdict

The interface may be built on this core now, and the first blind playtest may run on it with events on gentle, after three things are fixed. Each would otherwise make what a blind player experiences misleading.

1. No predicted lost-revenue figure on any card or in the chronicle; the card states days, trains held and the line's past daily takings (section 2).
2. Only likely incidents interrupt; "possible" ones of class 1 go to the weather strip. The two constants are re-measured on the starter networks so that a small company with ordinary care gets 0.5 to 0.8 struck events a year, and at least half of the interrupting warnings strike (section 1, changes 1 and 2).
3. Paired runs on the three starter networks on gentle, for every struck event of the layer-B careers. No event of class 1 may truly cost more than twice the cap of its class. Where one does, its closure is shortened on gentle. Without this a tester on the Rhine may meet a "minor" tree that costs a fifth of a month's profit, and we would not know whether the complaint is about the design or about a wrong estimate.

Known defects to state openly to whoever reads the playtest results:

- Large companies have almost no events, and their few repeat (P1, P14, P20 on large). The test says nothing about the late game.
- Medium companies' minor events offer too little difference between courses.
- All rates were tuned on a model that runs above the real game; the figures in the results tables for medium and large are not what a player will get.
- One opportunity type only, so the balance of good and bad cannot be judged.
- P3 and P16 have not been run on real networks.
- The internal revenue estimate is unvalidated until the paired runs are done for normal and harsh as well.

The playtest questions of `CORE_REVIEW.md` section 5 stand. Add one after question 13: "Some warnings showed only in the weather line at the top and did not stop the game. Did you notice them? Did one of them strike without your having seen it?" If a tester says yes to the second, the strip line is too quiet and change 1 needs a sound or a brief highlight, not a return to pausing cards.
