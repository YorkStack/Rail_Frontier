# Career ladder: ranks, promotion, unlocks

Written 2027-01-02 from the repository at `~/RailFrontierStudio/rf` (read only) and the studio papers (`EXPANSION_DESIGN.md`, `redteam/fun-notes.md`, `redteam/veteran-notes.md`, `events/DIRECTOR.md`, `events/SELECTION.md`, `HANDOFF.md`). No code was run. All numbers are proposals to be measured in the balance harness and in blind play.

This paper defines the spine only. The two milestone catalogues (building, operating, engineering, safety; money, industry, towns, difficulty levels) plug into the interface in section 2.3.

## 1. What the ladder has to fix

The fun red team rated "reason to come back" 2 of 10. Their notes name the causes: goals that complete while the player sleeps, a toast that says the same sentence every time, a goal box that sits at 5/5 with nothing after it, and "nothing is locked, so nothing can be unlocked" (electrification is on sale in 1900).

The ladder answers with four things the game lacks today: a title the player holds and can name, a next step that is always visible, equipment that arrives with the step, and a board that judges each year. The fiction is simple. The player is hired as manager of a small local railway. A board of directors (Verwaltungsrat) sits at each New Year, reads the year's figures and decides on promotion.

## 2. The ladder

### 2.1 Nine ranks

Titles are generic period job titles, chosen to fit a Norwegian, a Prussian and a North Eastern English company alike. The word "tycoon" does not appear in any title, because it is the name of a commercial game series.

| # | German | English | What the player is by then |
|---|---|---|---|
| R0 | Betriebsleiter auf Probe | Manager on Trial | Hired to open the first line |
| R1 | Lokalbahnleiter | Branch Line Manager | One line earns its keep |
| R2 | Bahninspektor | District Inspector | A small network, first freight |
| R3 | Betriebsdirektor | Traffic Manager | All first towns joined, contracts kept |
| R4 | Eisenbahndirektor | General Manager | A network with branches, punctual |
| R5 | Generaldirektor | Managing Director | Main line standard, sound finances |
| R6 | Direktor für Bahn und Werke | Director of Railway and Works | First works stake that lives from the railway |
| R7 | Präsident der Gesellschaft | Company President | Several works, towns that have grown up |
| R8 | Eisenbahn- und Industriemagnat | Railway and Industry Magnate | The region's railway and a partner in its industry |

R0 to R5 are a pure railway career. R6 is the first rank that requires an industry holding, so a player who never buys a works still has six promotions.

### 2.2 Promotion rule

A promotion needs three things: the hard gates of the rank, a number of commendation points from the catalogues with a minimum share from railway categories, and from R3 on a number of good board reviews held at the current rank. The gates make sure the railway is real. The points are the free choice. The reviews stop a player from rushing through on one good month.

Money gates use a regional unit P₀, the 30-day operating profit of a sound first line with one train on Normal difficulty. Norway today: about 33,000 NOK (figure from `EXPANSION_DESIGN.md`). Rhine and Tyne must be measured after the freight rebalance named in the handoff. "P30" below is the average operating profit of the last three 30-day periods, which `recentPeriodProfit` in `bank-credit-line.ts` already computes. All durations are economic days, so the rules hold in both the 360-day and the 60-day calendar.

| To reach | Hard gates (all) | Points (total / of which railway / of which industry) | Good reviews at current rank |
|---|---|---|---|
| R1 | 2 towns joined; 200 passengers delivered; one 30-day period with positive operating profit | none | none |
| R2 | P30 ≥ 1.5 P₀; 2 trains running; 100 freight units delivered | 3 / 2 / 0 | none |
| R3 | 3 towns in one network; P30 ≥ 3 P₀; credit grade B or better; 3 contracts kept | 8 / 6 / 0 | 1 |
| R4 | 5 places served (towns, villages or works sidings); 6 trains; P30 ≥ 6 P₀; punctuality ≥ 80% over 90 days; 10 contracts kept at a kept rate ≥ 70% | 14 / 10 / 0 | 1 |
| R5 | P30 ≥ 10 P₀; debt below 50% of company value; one town raised by a phase; at least one line rebuilt or built to regional class or better | 21 / 14 / 0 | 2 |
| R6 | P30 ≥ 15 P₀; stake in one works held for 360 days with ≥ 70% of its output leaving on the player's trains and a positive works result | 29 / 18 / 3 | 2 |
| R7 | P30 ≥ 22 P₀; two stakes, or one stake expanded to level 2; credit grade A; two towns at phase 3 or higher | 38 / 22 / 6 | 3 |
| R8 | P30 ≥ 30 P₀; stakes in at least half of the region's stakeable works (minimum 2); every town on the map served; punctuality ≥ 90% over 360 days; no probation in the last 720 days | 48 / 26 / 10 | 3 |

R1 has no choice in it on purpose. The first promotion must be impossible to miss and must arrive while the tutorial is still fresh.

What the simulation can already measure, and what is new:

| Quantity | State today |
|---|---|
| Towns joined in one network | Exists: `connectedCoveredTowns` in `objectives.ts` |
| Passengers and freight delivered | Exists: `operations.delivered` |
| Operating profit per 30 days | Exists: `monthlyAccounts`, `recentPeriodProfit` |
| Company value, debt | Exists: `companyReport`, `companyDebt` |
| Credit grade | Exists: `creditRating` in `bank.ts` |
| Trains, lines, town phase, finished buildings | Exists in state |
| Punctuality | Cheap new counter: share of departures per 30 days without a hold longer than a set limit, from `lineStats.heldTicks` and `stationStats.platformWaitTicks` |
| Track class of a line | Exists per edge; needs a small helper "whole route at class X" |
| Good reviews, probation, rank | New career state (section 6.4) |
| Contracts kept and failed | Needs the contract board |
| Works stake, share carried by own rail, works result | Needs stakes and the `works` ledger category |
| Places served beyond three towns | Needs the extra places from the expansion paper; until then the R4 gate reads "all towns and two works sidings" |

Until the contract board ships, the contract gates fall back to freight delivered (500 units for R3, 2,500 for R4). Norway has two works today, so the R8 stake gate is written as a share of what the region offers.

### 2.3 What the catalogues plug into

Each milestone in a catalogue is a commendation (Belobigung) with these fields:

```
{ id, category, tier, scope, kind, measure, threshold, text }
category: bau | betrieb | technik | sicherheit      (railway)
          finanzen | staedte                        (neutral)
          industrie                                 (industry)
tier:     1 bronze, 2 silver, 3 gold  = points
scope:    company (once per save) | year (repeatable, see 5.2)
kind:     active | passive
```

Rules for the catalogue authors:

- Railway categories should offer at least 60 points in total, neutral and industry categories at least 40. R8 asks for 48, so under half of what is on offer, and no single milestone is ever required.
- `passive` marks anything that completes by waiting (cumulative passengers, years in service). At most one third of the points counted for a promotion may be passive. The red team watched three of five goals tick while asleep; this cap is the answer.
- Industry points never count towards the railway minimum, and at most one quarter of the points counted for a promotion may be industry points. Neutral points fill the remainder.
- Only `company` scope counts for promotion. `year` scope feeds the honours in section 5.2.

## 3. What each rank unlocks

The first-hour loop stays whole at R0: halt and small station, local track, second platform track, passing loop, works siding, every vehicle of the current year, the founder loan and one project loan. The red team and the blind players used exactly these in their first hour. Everything locked below is something no tester touched or needed before year two.

| Rank | Railway | Bank and contracts | Works and regions | Cosmetic |
|---|---|---|---|---|
| R0 | Rural halt, small station, local track (80 km/h), loops, sidings, all stock of the year | Founder loan, 1 project loan at a time, 1 contract held (local class) | none | Plain company seal |
| R1 | Town station, goods shed | 2 contracts held | none | Choice of 3 house colours for locomotives |
| R2 | Regional track class (110 km/h) | 2 project loans in parallel; mail contracts | none | Name lines and trains |
| R3 | City station | 3 contracts held; town building contracts | First works stake; a second region may be opened in career mode | Seal with regional emblem |
| R4 | Main line class (140 km/h), freight terminal; new locomotive classes may be ordered 2 calendar years before their general date | 3 project loans in parallel | none | Coach livery choice |
| R5 | Electrification (when the region's first electric class is on sale), major terminal | 120-month term; rate 25 basis points lower | Third region in career mode | Gilded seal |
| R6 | Express and heavy freight contract classes | 4 project loans in parallel | Second stake; expand a works to level 2 | Works carry the company sign |
| R7 | Megaproject (base tunnel, great bridge) when that system exists | Megaproject loan | Third stake; minority stake in the steelworks; found a works on an offered site | Named director's saloon coach |
| R8 | none needed | none | none | Magnate's seal, a special train in company colours, entry at the head of the hall of fame |

Notes:

- The bank today allows three project loans in parallel and terms up to 60 months (`content/bank.ts`). The table lowers the start to one and gives the rest back by rank. This is a change to a tested system and fits the decided "tight money". The 75% debt rule is not touched.
- Locked items stay visible in their menus, greyed, with the line "ab Bahninspektor" and one click to the career page. A hidden lock cannot motivate anyone.
- Region locks apply only in career mode and only in the menu. "Freies Spiel" keeps all regions and all equipment open and earns no rank. The first region is a free choice among the three.
- With only one steam class per region before 1906 (Norway: before 1922), locking locomotives by rank would be an empty promise. Early ordering at R4 is the honest form.

## 4. Can a rank be lost?

The title cannot. The privileges can, for a time.

Against demotion: taking back a rank would have to take back its unlocks, and the player has already built a city station or wired a line with them. The title is also the one thing the player carries home from a bad decade. The event director forbids permanent loss for the same reason. And a player who drops two ranks at hour ten stops playing.

What the player risks is probation (Bewährung). The board puts the manager on probation at a review when one of these is true:

- the bank's rescue plan ran during the year, or the credit grade is D
- operating profit was negative in two reviews in a row
- more than half of the contracts that fell due in the year failed, with at least four due

While on probation no promotion is possible, the perks of the current rank in the bank and contract columns fall back to the previous rank, no new stake can be bought, and the seal carries a black ribbon in the HUD and the year report. Everything built stays and keeps working. Probation ends after two reviews in a row with positive operating profit and no missed instalment. In the 360-day calendar the board also sits at mid-year, so the way out is never longer than 360 days.

On the hardest difficulty a third failed review during one probation ends the career: the board dismisses the manager, the company carries on as free play without rank, and the hall of fame records the dismissal. This is the one real "game over" and it belongs to the colleague who defines the difficulty levels; I recommend it for the top level only.

## 5. Pacing, and why it does not end after five hours

### 5.1 Expected pace

Assumptions: Normal difficulty, a player who builds with the game paused and runs at mixed speed, about 15 s per economic day in the first hour and 10 s later. The year column is for the 60-day career calendar proposed in the expansion paper; in the 360-day calendar divide the years by six.

| Rank | Economic day | Play time | Calendar year (60-day) |
|---|---|---|---|
| R1 | 80 to 120 | 20 to 30 min | 1901 |
| R2 | about 300 | 1 h 15 | 1905 |
| R3 | about 600 | 2 h 15 | 1910 |
| R4 | about 1,000 | 3 h 30 | 1916 |
| R5 | about 1,500 | 5 h | 1925 |
| R6 | about 2,200 | 7 h | 1936 |
| R7 | about 3,000 | 9 h 30 | 1950 |
| R8 | about 4,000 | 12 to 14 h | about 1966 |

R1 and R2 are granted on the day their conditions are met. From R3 the board promotes at its next sitting, which makes the New Year a date the player waits for. Thresholds are to be calibrated so that a reference bot career reaches each rank within 20% of the day in the table.

The fun red team reached five of five goals at day 129 with 5 million in the bank. Under tight money R1 at day 80 to 120 is plausible but unproven.

### 5.2 What stays after R8, and between ranks

1. **Board review every year.** Each New Year the board grades the year from A to D on four figures: operating profit against the year before, punctuality, contracts kept, and town growth (rail share once it exists). A or B is a "good review". The grade is the recurring stake: it feeds promotion and probation, and it can be bad.
2. **Yearly honours.** Milestones with `year` scope can be won again each year, for example a year without a failed contract or a year above 95% punctuality. Three in a row upgrade the ribbon. They are shown on the career page as a row per year, so a gap is visible.
3. **Company records.** Best year's profit, most tonnes in 30 days, longest run of punctual days, fastest time between the two largest towns, heaviest train. The year report says which fell. Cost: one stored maximum each.
4. **Regional seals.** A career is per company and per region. The profile keeps, for each region, the highest rank reached on each difficulty, as a bronze (R3), silver (R6) or gold (R8) seal. Nine gold seals exist (three regions, three rated difficulties). The Tyne with six works and Norway with two play differently at R6 and above.
5. **Hall of fame across saves.** When a company is retired, dismissed or reaches 1990 the profile stores one line: company name, region, difficulty, calendar, final rank, year, company value, best review streak. Sorted per region.
6. **Letter of recommendation.** A profile that has reached R4 anywhere may start a new company at R2. Starting a second region then skips the hour that would only repeat the first.

A single company gives about 12 to 14 hours to R8. Three regions with the letter give roughly 30. The yearly review and records carry a company from R8 to 1990.

## 6. How it is shown

### 6.1 Promotion moment

One paused card, the certificate (Ernennungsurkunde): the company seal, the new title in both the player's language and period lettering, two sentences taken from the ledger ("Sie haben 1904 drei Orte verbunden und 11 von 12 Aufträgen gehalten"), a list of what is now available with a "Zeig mir" button each, and one button to close. A station bell and one whistle. It is never a toast; the red team felt nothing at every toast. At most one certificate per sitting. Single commendations are collected into the year report, except the first three of a career, which get a small card so the player learns they exist.

### 6.2 Career page

One new tab, "Laufbahn", which replaces the goal box once it reaches 5/5:

- the nine steps with the current one marked
- the next rank: each gate with a bar, points as "9 of 14, 7 of 10 railway", reviews as filled dots, and the date of the next sitting
- commendations as a grid by category (content from the catalogues)
- review history, one row per year with its grade and honours
- records

In the HUD the seal sits beside the company name with a ring that fills towards the next rank. Clicking it opens the page.

### 6.3 Year report

The New Year note that `studio/after-blind` already shows gets a board section: grade, the four figures behind it, commendations and honours earned, records broken, rank progress, and on probation the conditions for leaving it. If a promotion is due the certificate follows the report.

The seal is one SVG assembled from parts: rim by rank, centre by region, ribbon by difficulty or probation. No 3D work.

### 6.4 Where the data lives

Rank changes what commands the simulation accepts, so it must be in the save and never read from outside.

- **Save (next schema step after 18):** `career: { rank, rankSinceDay, startRank, lowestDifficulty, probation: { sinceDay, failedReviews, cleanReviews } | null, commendations: Record<id, { tier, day }>, reviews: [{ year, grade, profit, punctuality, contractsKept, contractsDue }], honours: Record<year, id[]>, records: Record<id, { value, day }> }`. Reviews are capped at 100 rows. Promotion and review run inside the deterministic daily step.
- **Profile (its own IndexedDB store, outside any save):** highest rank, seals per region and difficulty, hall of fame (50 lines), cosmetic choices. The simulation never reads it. The menu reads it for region locks and for the start rank of a new company, which enters the save as a founding parameter like the calendar. The profile is written at each review and on retirement, and can be exported and imported as JSON.
- **Old saves:** on first load the gates are evaluated once and the company receives the rank it has earned, at most R3, with a single card and no backlog of certificates.

## 7. Five ways this fails, and the answer to each

1. **It rewards waiting.** If ranks come from cumulative totals, the ladder is the old goal box with nicer lettering, and promotions arrive during sleep. Answer: gates from R2 up are rates and quality (P30, punctuality, kept rate, share carried by rail), the passive cap of one third, and good reviews that need a year actually run well.
2. **Locks feel like things taken away.** A beginner blocked in the first hour quits; a veteran who wants the main line at once is annoyed. Answer: the whole first-hour loop is at R0, locks sit only on equipment no tester reached, locked items are visible with their rank, free play is open, and the letter of recommendation shortens repeat careers.
3. **It is a checklist that runs out.** Answer: the yearly review with a grade that can be bad, yearly honours, records, per-region seals on three difficulties, the hall of fame. None of these has a last item within one company's ninety years.
4. **Players optimise the wrong thing.** Works and contracts could become the fast road and the trains a chore, which the expansion paper names as its worst outcome. Answer: a railway minimum in every rank, industry required only from R6 and capped at a quarter of the counted points, stake gates that count only output carried on the player's trains, and the existing rule that works income stays under 25% of railway profit.
5. **The stakes feel fake or unfair.** If nothing can be lost the "nothing at stake" verdict stands; if a flood costs a rank the player blames the dice. Answer: probation with stated triggers, all of them the player's own figures over a full year; the event director already forbids a rescue plan caused by one event; the way out is two clean reviews and is printed on the report; the title itself is never taken.

## 8. Build order

1. **First slice (about a week, no dependency on other new systems).** Career state in the save; R0 to R3 with the gates that exist today (towns joined, passengers, P30, trains, credit grade, freight delivered in place of contracts); the certificate card; the seal in the HUD; a career page with the ladder and the next rank's gates; the board section in the New Year note with grade A to D. Three real unlocks by moving what is open today: town station and goods shed to R1, regional track to R2, city station to R3, and electrification out of 1900. This slice alone gives the player a title, a next step and a judged year.
2. **Commendations.** The ledger and points, the two catalogues, yearly honours, records, probation.
3. **Profile.** Seals, hall of fame, region locks in career mode, letter of recommendation.
4. **With the contract board.** Contract gates and contract slots by rank; R4 and R5; loan slots by rank.
5. **With stakes and wear.** R6 to R8, the industry leg, dismissal on the hardest difficulty.

Blind-play measures for slice 1: does the diary name the title; does the player open the career page unprompted; day of R1 (target 80 to 120); does anyone mention the board's grade; and the red team's "reason to come back" score, today 2 of 10.
