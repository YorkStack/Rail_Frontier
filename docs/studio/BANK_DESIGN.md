# Bank and project loans

Design only, based on `7f71bf9`. The owner has not approved building it. Amounts are whole NOK. A month is 30 days, a year 360 days.

## 1. Assessment

The idea fits the game. A bank that checks a plan answers the question a beginner cannot answer alone: is this line worth its price? I would build it, but in this order:

1. **The forecast first, without a bank.** "This line should earn about 34,600 a month and pay for itself in 22 months." It is useful in every region and is the core of the later loan decision.
2. **Then the loan**, as an optional start with little money.
3. Everything else only if players use the first two.

### For

- It turns the plan itself into the challenge, which is what the owner wants from the game.
- The reasons for a rejection teach how a railway earns money.
- It gives a careful player a way to grow faster and a careless player a limit.

### Against

- **Nobody needs a loan today.** Norway starts with 5 million. After the first line 4.2 million is left, enough to pay for the line to Fjellhavn (3.8 million) in cash. A bank only matters with a smaller start or higher ambitions.
- **Terms feel long.** A year lasts 6 hours at 1x and 45 minutes at 8x. A five-year loan is 3.75 hours of play at 8x.
- **It adds finance terms** to a game that should stay simple. The words "Bonität", "Tilgung" and "Annuität" must not appear on the first screen.
- **The forecast can be wrong**, and players will blame the bank. It must be cautious, and its assumptions must be visible.
- **It exposes the Rhine problem.** The recommended opening there costs 5.72 million and earned about 8,500 a month in a 120-day simulation. That is a payback of about 56 years. An honest bank must reject the game's own suggestion. The Rhine needs a balance fix before a bank opens there.

### Existing safety nets

| Today | With the bank |
|---|---|
| Overdraft to -25,000, no interest | Keep. It guarantees that trains never stop. It is not a bank product |
| Starter aid, once, a gift | Keep for the normal start. In the start with a bank, a "Gründerkredit" takes its place, and the aid stays as a last resort after a failed loan |

I advise against replacing the starter aid everywhere. A beginner who is already stuck should not also owe money.

### Time

| Term | At 1x | At 8x |
|---|---|---|
| 1 month | 30 min | 3 min 45 s |
| 12 months | 6 h | 45 min |
| 24 months | 12 h | 1 h 30 min |
| 36 months | 18 h | 2 h 15 min |
| 60 months | 30 h | 3 h 45 min |

Instalments are monthly, so a player sees one regularly. Terms are 12, 24, 36 or 60 months. If the shorter calendar year from `TOWN_GROWTH_DESIGN.md` is added, loans still count 30-day months and stay unchanged.

## 2. The forecast

The forecast uses only data the game already has: the certified construction price, towns, demand rule, tariffs, the train and its costs. It has no random part.

For a shuttle between two covered towns:

```
runTime (s)   = length / (0.95 * vMax) + 28
trips / month = 1800 / runTime
gap (days)    = 2 * runTime / 60, at most 7
pax per trip  = average of both directions: min(seats, dailyDemand * gap)
mail per trip = average of both directions: min(mailSpace, dailyMail * gap)
income        = trips * (pax * passengerFare + mail * mailFare)
cost          = trips * km * runningCostPerKm + 30 * dailyUpkeep(train, stations, track)
forecast      = 0.9 * income - cost
```

`vMax` is in m/s, the lower of train and track speed. The formula was fitted to four simulated lines. The factor 0.9 makes it cautious on purpose.

| Line | Forecast per month | Simulated per month |
|---|---|---|
| Sundvik to Granli | 34,600 | 37,600 (months 2 and 3) |
| Granli to Fjellhavn | 27,600 | 27,500 (first month) |
| Newcastle to North Shields | 11,000 | 19,700 (month 2) |
| Boppard to St. Goar | 4,100 | 8,500 (months 3 and 4) |

It is close in Norway and too low on long lines, where one trip more or less changes the month. Before release, a test should compare it with the simulation for each region.

Special cases:

- **Towns that are already connected** add no income. A second line between them is forecast only from the passengers the first one leaves behind.
- **A longer route with more than two stops** uses the demand between all covered pairs, limited by the seats on the busiest section.
- **Freight** counts only when source, buyer and a suitable wagon exist, limited by daily production.
- **Town growth** is not included. The card may say "Orte an der Strecke können wachsen. Das ist hier nicht eingerechnet." / "Towns along the line may grow. This is not included."

## 3. The decision

### Inputs

- `cost`: track, stations and train of the plan.
- `project`: forecast per month.
- `company`: average operating profit of the last three complete months, or 0.
- `debt`: instalments already due each month.

### Rules

| Rule | Value |
|---|---|
| Own share | At least 30% of the cost, paid from cash |
| Cash left after building | At least two months of operating costs |
| Safety | (`project` + `company` - `debt`) / new instalment is at least 1.3 |
| Project on its own | `project` must be above 0 |
| All loans together | At most 75% of company value |
| Open loans | At most 3 |

The factor 1.3 means the railway earns 30% more than it has to pay. Real project lenders commonly use [1.2 to 1.3](https://breakingintowallstreet.com/kb/project-finance/debt-service-coverage-ratio/).

```
maxInstalment = (project + company - debt) / 1.3
maxBySafety   = maxInstalment * (1 - (1 + i)^-n) / i       i = yearly rate / 12, n = months
maxLoan       = min(0.7 * cost, maxBySafety, 0.75 * companyValue - openDebt)
instalment    = loan * i / (1 - (1 + i)^-n)
```

Company value is counted after the project is built. With 300,000 of starting cash and the first loan below, it is about 828,000, so the limit is 621,000. Loans are rounded down to 1,000. Instalments are rounded up to whole NOK, and the last one is adjusted.

### Interest

Rate = base rate of the year + risk surcharge.

| Years | Base rate |
|---|---|
| 1900 to 1914 | 4.0% |
| 1915 to 1939 | 5.5% |
| 1940 to 1959 | 3.0% |
| 1960 to 1979 | 5.0% |
| 1980 to 1994 | 11.0% |
| From 1995 | 6.0% |

The base rates follow the yields of Norwegian bearer bonds in [Statistics Norway table 24.23](https://www.ssb.no/a/histstat/tabeller/24-23-en.html): 4.0% in 1900, 5.4% in 1920 and 1930, 2.5% in 1950, 5.1% in 1960, 10.0% in 1980 and 11.9% in 1990. The value from 1995 is a game value without a source.

| Rating | Condition | Surcharge |
|---|---|---|
| A | One loan repaid, or 12 months of profit, and none missed | 1.5 |
| B | Start value | 2.0 |
| C | One instalment missed in the last 12 months | 3.5 |
| D | In rescue plan | No new loans |

The rate is fixed for the whole term. It never changes under a running contract.

### Results

- **Approved.** The requested amount and term meet every rule.
- **Counter-offer.** `maxLoan` is at least 40% of the request, or a different term or cheaper route meets the rules. The bank tests, in this order: a longer term, a smaller amount, then the other routes already in the planner's list. It names the first that works.
- **Rejected.** It gives one main reason and one change that would help.

## 4. Worked examples

All in 1900, with rating B (6.0%) unless noted.

### Norway, first line

| | |
|---|---|
| Cost | 754,331 |
| Forecast | 34,600 a month |
| Maximum by own share | 528,000 |
| Request | 528,000 over 36 months |
| Instalment | 16,063 |
| Safety | 34,619 / 16,063 = 2.2 |
| Total interest | 50,260 |

**Approved.** The player needs 226,000 of their own plus about 24,000 as a reserve. Over 12 months the bank could lend only 309,000, because the instalment would be too high.

### Norway, second line to Fjellhavn

Cost 3,784,274, forecast 27,600 a month. The first line earns 37,600. Rating A, 5.5%.

| Term | Maximum loan | Instalment |
|---|---|---|
| 36 months | 1,661,000 | 50,179 |
| 60 months | 2,627,000 | 50,179 |

- A request for 2.6 million over 36 months gets a **counter-offer**: the same amount over 60 months, at 49,663 a month.
- Without the first line the bank would lend at most about 1.1 million over 60 months, at 6.0%. The first line makes the second possible.

### Rhine opening

Cost 5,721,595, forecast 4,100 a month. The most the bank could lend is 163,000 over 60 months.

**Rejected.** The player has 20 million and can build without the bank, but the bank says openly that the line will not pay for itself. This is correct under today's rules and bad for the game. Fix the Rhine first.

### The tunnel plan

Sundvik to Granli as a first line, through a 9 million tunnel. Cost with train and stations 9,230,000. The forecast falls to 21,900 a month, because track upkeep rises by about 12,700 a month.

- The bank could lend at most 873,000 over 60 months. The request is 6.4 million.
- The planner also has the ground route for 524,331, and that plan is fundable.

**Rejected, with an alternative:** "Ohne den Tunnel würde die Strecke 524.000 NOK kosten. Dafür bekommst du Kredit."

## 5. When money is short

Instalments are taken on the first day of each month, after daily costs. They use cash only and never the overdraft.

| Situation | Result |
|---|---|
| First missed instalment | A friendly notice. The amount moves to the next month without a fee |
| Second in a row | The open amount costs 2 points more interest. No new loans |
| Third in a row | Rescue plan starts automatically |

**Rescue plan**

- The bank takes half of each month's operating profit until the arrears are paid. If there is no profit, it takes nothing.
- The remaining term is extended as needed. Interest stays at the contract rate, without a surcharge.
- The player can still buy trains and build with their own cash. New loans are blocked.
- When the arrears are paid, the normal contract continues with rating C.

There is no game over, no forced sale and no seizure of tracks. The game has no way to sell assets today, and losing a line would punish a beginner for a wrong forecast. If the line never makes a profit, the debt stays and does not grow beyond 1.5 times the original loan.

**Early repayment** is possible at any time without a fee, in full or from 10,000. The instalment stays the same and the term gets shorter.

**Credit line.** A small working loan for bridging gaps would duplicate the overdraft. I recommend leaving it out of version 1. If it is added later, the limit should be one month of average operating profit, with interest only on the amount used.

## 6. Technical design

### State

```ts
interface Loan {
  id:Id<'loan'>;
  principal:Money; balance:Money; arrears:Money;
  rateBp:number;            // yearly rate in basis points, fixed
  termMonths:number; instalment:Money;
  startTick:number; monthsPaid:number; missedInRow:number;
  rescue:boolean;
  stationIds:Id<'station'>[];   // the financed line, for display
}
// company.loans: Loan[]      company.loansRepaid: number      company.lastMissedMonth: number | null
```

- This needs a new save schema with one migration that adds empty values. If town growth ships first, it is schema 14.
- `EntityKind` gains `loan`.
- Interest uses integers: `floor(balance * rateBp / 120,000)`.
- The annuity formula uses floating point once, at signing. The rounded instalment is saved, so loading never recalculates it.

### Commands

| Command | Effect |
|---|---|
| `acceptLoan {plan, amount, termMonths, expectedInstalment}` | Recalculates the whole decision against current state and terrain. Pays the money only if the result still matches |
| `repayLoan {loanId, amount}` | Early repayment |

There is no `applyForLoan` command. The application is a pure function, `evaluateLoan(state, terrain, plan)`, which the UI may call as often as it likes. Nothing needs to be saved until the player signs.

`plan` contains the curves, stations and train, in the form used by `buildAlignment` and `purchaseTrain`. The bank recalculates the price itself and does not trust the UI.

After `acceptLoan`, the UI builds the line in the next command. If the build fails, the UI repays the loan in full at once. No interest is due on the same day.

### Ledger

| Category | Sign | In reports |
|---|---|---|
| `loan-draw` | + | Not revenue |
| `loan-repayment` | - | Not a cost |
| `interest` | - | Own line "Zinsen", below operating profit |

The operating profit, and with it the goals, stays unaffected. `postTransaction`, `accounting.ts`, `ledger-compaction.ts` and the save schema need the new categories. `loan-draw` entries are never merged.

### Order at the day boundary

Maintenance, then instalments on the first day of a month, then ledger compaction and monthly accounts. Same state, same result; there are no random events.

## 7. Interface

### Where it appears

1. **Track tool.** Below the price: "Bringt etwa 34.600 NOK im Monat. Bezahlt sich in 22 Monaten." / "Earns about 34,600 NOK a month. Pays for itself in 22 months."
2. The second button beside "Bauen" is **"Mit Kredit bauen"** / **"Build with a loan"**. It appears only when the player chose the start with a bank, or when cash is too short.
3. **Offer card.** Amount, monthly instalment, last month. A slider for the own share and four term buttons. "Wie rechnet die Bank?" / "How does the bank decide?" opens the details.
4. **Betrieb, section "Kredite" / "Loans".** For each loan: remaining amount, next instalment, months left, "Früher zurückzahlen" / "Repay early".

### Texts

| Case | DE | EN |
|---|---|---|
| Approved | Die Bank ist dabei. Du bekommst {amount} und zahlst {months} Monate lang {instalment} im Monat zurück. | The bank agrees. You receive {amount} and repay {instalment} a month for {months} months. |
| Safety note | Deine Bahn verdient voraussichtlich {income} im Monat. Nach der Rate bleiben dir etwa {rest}. | Your railway should earn {income} a month. After the instalment you keep about {rest}. |
| Counter, term | Bei {months} Monaten wäre die Rate zu hoch. Mit {longer} Monaten klappt es. | Over {months} months the instalment would be too high. Over {longer} months it works. |
| Counter, amount | So viel kann die Bank nicht geben. {amount} sind möglich. | The bank cannot lend that much. {amount} is possible. |
| Counter, route | Ohne {structure} kostet die Strecke nur {cost}. Dafür bekommst du Kredit. | Without {structure} the line costs only {cost}. The bank will finance that. |
| Rejected, income | Die Strecke bringt zu wenig ein. Verbinde größere Orte oder baue günstiger. | The line earns too little. Connect larger towns or build more cheaply. |
| Rejected, own share | Du brauchst mindestens {amount} eigenes Geld. Dir fehlen {missing}. | You need at least {amount} of your own money. You are {missing} short. |
| Rejected, debts | Du zahlst schon mehrere Kredite ab. Zahle zuerst einen zurück. | You are already repaying several loans. Repay one first. |
| Missed once | Die Rate konnte nicht bezahlt werden. Die Bank wartet bis zum nächsten Monat. | The instalment could not be paid. The bank will wait until next month. |
| Rescue plan | Die Bank hilft dir: Du zahlst nur noch die Hälfte deines Gewinns, bis der Rückstand weg ist. | The bank helps you: you pay only half of your profit until you have caught up. |
| Repaid | Kredit zurückgezahlt! Der nächste wird günstiger. | Loan repaid! The next one will be cheaper. |

### Start with a bank

A third choice under "Neues Spiel", Norway only at first: "Mit Bankkredit gründen: wenig eigenes Geld, dafür ein Kredit für deine erste Strecke." / "Start with a bank loan: little money of your own, but a loan for your first line."

- Starting cash is 300,000. The first line needs 226,000 of it plus a reserve of about 24,000.
- The Gründerkredit is the first example above, with the same rules.
- The tutorial start stays without a bank.

## 8. Version 1 and effort

| Slice | Content | Effort |
|---|---|---|
| 0 | Forecast function, tests against the simulation, display in the track tool | M |
| 1 | `evaluateLoan`, `acceptLoan`, monthly instalments, `repayLoan`, ledger, migration, missed payments and rescue plan | L |
| 2 | Offer card, loan list, texts, start with a bank | M |
| 3 | Ratings and interest by era | S |
| 4 | Counter-offers that name another route | M |
| 5 | Credit line | M, not recommended |

S is a local change, M spans several files and their tests, L also changes the save format.

**Recommended version 1:** slices 0 to 2, Norway only, one loan at a time, a fixed rate of 6%, terms of 12, 24 and 36 months. Counter-offers for amount and term are included, other routes are not. That covers the owner's idea: submit a plan, have it checked, get a matching instalment or a clear no.

### Tests

- The four forecasts stay within 0.5 to 1.1 times the simulated profit, for every region the bank serves.
- The worked examples produce exactly these results.
- Every rejection names a change, and applying that change leads to an offer.
- The balance reaches exactly 0 after the last instalment.
- Loan, instalments and early repayment keep cash equal to the ledger; a repeated command pays once.
- Save and load in the middle of a term continues identically.
- A company with no income goes through all stages, never stops its trains and can still recover.
- A loan accepted against an outdated price is refused without a change.

### Risks

| Risk | Answer |
|---|---|
| Players use the loan for something else | Accepted. Money is paid only for a plan that builds at once, and the instalments stay |
| Loans make the start too easy | The own share of 30% limits them |
| The forecast is wrong after a balance change | The comparison test fails |
| The bank rejects what the game recommends | Do not open it on the Rhine until the opening earns more. Check Tyne first as well: its opening has a payback of about 10 years |

## 9. Decisions for the owner

1. Build the forecast now, independent of the bank? I recommend yes.
2. Offer the bank as an optional start, or for everyone? I recommend optional, because the normal start has enough cash.
3. Is a game without bankruptcy right? I recommend it, with the rescue plan as the worst case.
