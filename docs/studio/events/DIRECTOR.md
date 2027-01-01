# Event director: when, how often, and how it is proven

Specification for the part of the event system that decides timing, frequency and choice of events in Rail Frontier. It does not invent events. The three designers' events plug into it as data, and section 6 is the checklist each one must pass.

Sources: `playtest/events/BRIEF.md`, `rf/docs/studio/EXPANSION_DESIGN.md`, `rf/ECONOMIC_CONTRACT.md` (it sits in the repository root, not in `docs/studio`), `rf/src/simulation/calendar.ts`, `rf/src/domain/model.ts`, and the diaries of blind players A and B. No code was run. Every number below is a starting value. Section 2.11 lists which ones must be set by measurement.

One conflict to settle first. `EXPANSION_DESIGN.md` item 16 says "Random accidents: never" and allows weather only where the risk was announced at build time. The owner now wants accidents. This specification reconciles the two with one rule: no event fires without a cause that was on screen beforehand. An accident in this game is a visible risk that came due, never a die the player could not see.

## Terms and units

- Day: one economic day (1,200 ticks). All rates and durations are in economic days, because money, upkeep and play time per day are the same in both calendars.
- Operating year, written Y: 360 economic days, in both calendars. In a 60-day company this is six calendar years. Felt frequency depends on play time, and a day lasts the same real time in both calendars, so rates per Y are the honest unit.
- P30: average operating profit per 30 days over the last 90 days (the figure the bank already uses), never below the forecast of the region's recommended first train (about 33,000 in Norway).
- L: liquid means. Cash plus the unused part of the working-capital line.
- Impact I of an event: direct cost plus forecast lost net revenue if the player takes the default response, computed with `forecastRun` for the trains whose path uses the site. Expressed as a fraction of P30.
- Negative event: any event with I > 0. Good event: a windfall or an opportunity.
- Site: the thing an event happens to. A span, an edge, a station, a train, a works siding.

## 1. Failure modes

Each entry has the symptom in play data and the rule that prevents it. The check numbers refer to section 5.

### 1.1 The metronome

Something happens every N days and the player learns the beat. It comes from fixed timers, from "once a year" rolls, and from a budget that refills at a constant rate and fires the moment it is full.

Detection: coefficient of variation of gaps between negative onsets below 0.75; a peak in the autocorrelation or periodogram of monthly event counts; one narrow gap bin holding more than 22% of all gaps; the same event type in the same calendar month three years running (checks P1 to P4).

Rule: timing comes from a daily hazard roll (2.3), never from a timer. The trouble budget (2.5) is a ceiling and never a trigger. If the budget vetoes more than 20% of rolls, its refill rate is setting the rhythm and the design has failed (P5).

### 1.2 The tax

Small losses the player can only pay. They read as upkeep with a popup.

Detection: share of negative events where the best and worst response differ by less than the margin in P9; share of cards with a single button; median impact below 0.03 P30.

Rule: no negative event below 0.03 P30 exists as an event. Small wear belongs in the upkeep figures. Every negative event has at least two responses that differ in a railway way (time against money, this line against that line, now against later).

### 1.3 The pile-on

Three at once. Independent rolls per event type produce this by themselves, because sums of independent hazards cluster.

Detection: more than two negative events active on any day; three onsets inside 60 days; two events of class S2 or higher inside 45 days (P12).

Rule: one roll per day for the whole company (2.3), hard concurrency limits (2.7), and weather fronts told as one compound event with one card (2.7).

### 1.4 The early death

A beginner loses the company, or just the will to play, in the first year. Both blind players slept through most of their first two years and pressed whatever was offered. Player A lost three months of benefit because a button did not do what its label said. A flood in that state is not a challenge.

Detection: any negative onset during the grace period; first event above class S1; an event while the 30-day operating profit is negative; a rescue plan at the bank that an event caused (P11, P13).

Rule: grace period and staged severity (2.6, 3.1). The first event of each category in a career is capped at S1 and carries a longer explanation.

### 1.5 The invisible dice

No cause, no warning. Player A on demolished houses: "nobody told me". Player B could not find out why a hand-drawn line needed tunnels. Both gave up at exactly the points where the game acted without showing why.

Detection: share of events with no standing risk badge at the site 30 days earlier; share with no forecast at the required lead time; playtest answers to question 2 in section 7 (P7, P8).

Rule: hazard is a product of factors that are each shown on the site's card (2.2). Every event of class S2 or higher is committed at warning time with the lead in 2.8.

### 1.6 The solved problem

One purchase and events never matter again. The opposite failure sits right beside it: a director that holds the event rate constant whatever the player does, so preparation buys nothing.

Detection: compare a prudent policy bot against a negligent one over the same seeds. A loss reduction above 85% means solved. Below 40% means preparation is pointless (P10).

Rule: each mitigation covers one category or one site, costs upkeep, and multiplies hazard by no less than 0.5. The product of all mitigations at a site has a floor of 0.25. The company's total rate follows risk with an elasticity of 0.6 (2.3), so care is rewarded and never finishes the job.

### 1.7 Save-scumming

Reload until the flood misses.

Detection: replay test. Load the same save 1,000 times with different harmless actions (camera, speed, an unrelated purchase) and count changed outcomes (P15).

Rule: counter-based randomness (2.1) and commitment at warning time (2.8). A reload changes the outcome only through a mitigation the card itself names.

### 1.8 The same event three times in a row

Detection: consecutive events of the same type; three in a row of one category; one type above 12% of all events in a region (P14). Also the opposite: a rotation so strict that the player can predict "machines are next" (P14d).

Rule: cooldowns per type, site and category (2.6).

### 1.9 Always the best line

Two causes. The legitimate one is that the busiest line has the most train-kilometres. The illegitimate one is a selection weight that reads revenue.

Detection: events per 1,000 train-km on the top-revenue line divided by the same figure for all other lines, outside 0.7 to 1.4 (P16).

Rule: site weights may read physical exposure only: length, structures, tonnage, train-km, geography, condition. Revenue enters once, as a cap on impact (3.2), and the cap shortens the event. It never removes the site from selection, or the trunk bridge would become the one safe place on the map.

### 1.10 Three more that the list did not name

The cried wolf: warnings that always come true are countdowns, and warnings that rarely come true get ignored. Stated likelihoods must be calibrated (P8c).

The pity gift: a good event placed right after a bad one. Players notice within two occurrences and it turns misfortune into a transaction. Good events are drawn independently (2.9, P17).

The sleeping player: at 8x a day lasts 7.5 seconds, so a three-day warning is 22 seconds, and both blind players advanced 90 days at a time. A warning nobody saw is an invisible die. Rule in 4.1: decision cards stop the clock.

## 2. The selection model

### 2.1 Randomness

The director uses no stream that other systems share. It derives every random number from a counter:

```
u(day, channel, index) = hash32(eventSeed, day, channel, index) / 2^32
```

`eventSeed` is derived once from `world.seed` at founding and stored in the save beside `rngState`. The existing `rngState` is not touched. Because the number for a given day and channel does not depend on how many draws happened before, player actions cannot shift it and a loaded game continues identically. Channels: 0 open an incident, 1 choose the candidate, 2 magnitude, 3 strike, 4 good event, 5 weather.

The director is a pure function, `stepDirector(directorState, riskSnapshot, day)`, which returns warnings, onsets and endings. It reads the game state only through the snapshot. That makes section 5 cheap to run without the renderer or the full simulation.

### 2.2 Hazard from visible risk

For each event type e and each eligible site s, per day:

```
h(e,s) = b_e × X(s) × C(s) × S_e(day of year) × W_e(weather) × E_e(year) × M(s)
```

| Factor | Meaning | Range and start value | Where the player sees it |
|---|---|---|---|
| b_e | base rate of the type | set by measurement so that all types share the total as P14 demands | not shown |
| X | physical exposure: km of that span type, number of structures, train-km per day, tonnes per year | normalised per type so the regional median site is 1; capped at 4 | site card: "3 bridges over the Rhine" |
| C | condition | 1 + 3 × (1 − condition)²: 1.0 when new, 1.75 at 0.5, 2.9 at 0.2 | condition bar on train and track cards |
| S_e | season | twelve monthly values with a mean of 1 and a maximum of 4 | season shown in the date line |
| W_e | regional weather state | 0 unless the state enables the type, then 1 to 3 | weather glass in the top bar |
| E_e | era | 0 outside the type's era, ramping over five calendar years at each end | not needed; steam events end when steam does |
| M | mitigations in force | product of factors, each at least 0.5, floor 0.25 | site card lists each measure and its effect |

The risk badge on a site card (low, raised, high) is computed from the same h that the director uses, with thresholds at the 50th and 85th percentile of sites in the reference careers. A badge that shows one number while the director uses another is the invisible dice again. The planner shows the badge for a proposed alignment before building, as `EXPANSION_DESIGN.md` asks.

Weather is a small regional state machine with three levels (calm, unsettled, severe) and a kind for the severe level (spate, storm, frost, drought, fog, by region). Transition chances per day depend on the month. A state lasts at least 3 days, and a severe state is announced at least 3 days before it begins. This is where honest clustering comes from: storms arrive in groups because the state persists, and the player can see the state.

### 2.3 One roll a day

The company's risk index is R = Σ h(e,s) / H_ref(stage). H_ref is the median of that sum in the reference careers at the same stage, so an ordinary company has R near 1. R is shown as a gauge in the operations panel.

```
λ_neg = rate(stage) / 360 × clamp(R^0.6, 0.4, 1.8) × Wt × Q × D
p_open = 1 − exp(−λ_neg)
an incident opens today if u(day, 0, 0) < p_open
```

`rate(stage)` is the target number of negative events that strike per Y on normal difficulty:

| Stage | Definition | Negative per Y | Good per Y |
|---|---|---|---|
| 0 Founding | grace period (2.6) | 0 | 0.5 after day 90 |
| 1 Small | at most 2 lines or 4 trains | 1.2 | 0.8 |
| 2 Medium | up to 12 trains | 2.0 | 1.0 |
| 3 Large | more than 12 trains and at least 5 lines | 2.8 | 1.2 |

Not every opened incident strikes (2.8), so the open rate is the strike rate divided by the mean strike chance, about 0.55 at the start. Wt is the weather multiplier for the total rate (0.7 calm, 1.0 unsettled, 2.5 severe, scaled so its long-run mean is 1). Q is the quiet gate (2.6). D is the difficulty multiplier (3.4).

The exponent 0.6 is the answer to the solved problem. A company that halves its risk has about a third fewer events and milder ones. A company that lets everything rot at R = 3 reaches the clamp at 1.8 times the base rate and no further.

When an incident opens, the candidate is drawn with u(day, 1, 0) from all (e,s) pairs with weight

```
w(e,s) = h(e,s) × coolType(e) × coolSite(s) × coolCategory(e)
```

after removing candidates that the stage, the severity caps (3.1) or the budget (2.5) forbid. If none remains, nothing happens that day and the veto is logged by reason.

### 2.4 Severity classes

Caps on normal difficulty. An event must satisfy every column of its class.

| Class | Impact I | Direct cash | Full blockage | Earliest |
|---|---|---|---|---|
| S1 minor | 0.03 to 0.10 P30 | at most 5% of L | 1 day, or 5 days slowed | end of grace |
| S2 moderate | up to 0.35 P30 | 12% of L | 4 days | day 360, and 60 days after the first S1 |
| S3 severe | up to 0.9 P30 | 25% of L | 10 days | stage 2 and day 1,080 |
| S4 disaster | up to 2.0 P30, spread over at least 90 days, no 30-day window above 1.0 | 35% of L | 20 days, with provisional working from day 3 | stage 3 only, once per 1,800 days |

Target mix of struck negatives: about 70% S1, 24% S2, 5% S3, 1% S4. With that mix the mean event at stage 2 costs about 0.13 P30 and a year costs about 2% of yearly operating profit with default responses. The month in which an S3 lands loses most of its profit. That is the intended shape: light over the year, heavy in the moment.

The magnitude draw u(day, 2, 0) places the event inside its class. If the chosen site would exceed a cap (a bridge on the only trunk), the director shortens the duration or substitutes provisional working until the cap holds. It never skips the site.

### 2.5 The trouble budget

An account T, in units of P30, limits how much trouble may land in a period.

- Accrual: β × 12 / 360 per day, with β = 6% on normal. That is 0.72 P30 per Y.
- Ceiling: 1.0 P30 in stages 1 and 2, 2.2 in stage 3.
- Opening balance at the end of grace: 0.1.
- An incident may open only if its planned impact I is at most T. At strike, T falls by I. A false alarm costs nothing.
- T is denominated in P30, so it grows and shrinks with the company without further scaling. If P30 falls by more than 30% within 90 days, T is cut in the same proportion.

The budget is about three times the expected spend. That is deliberate. It must almost never bind. It exists to stop the rare bad run, and P5 fails the build if it vetoes more than 20% of rolls.

### 2.6 Quiet periods, grace and cooldowns

Q is 0 or a ramp between 0 and 1. It is 0 while any of these holds:

- Grace period. All of the following must be true to leave it: day 180 reached, at least two earning trains, positive operating profit over the last 30 days, guided introduction finished, no rescue plan at the bank. A company that falls back below two earning trains re-enters grace.
- The 30-day operating profit is negative, or the company has missed two instalments in a row.
- A decision card is open.
- Refractory time: 10 days after any negative onset. Q then rises linearly to 1 at day 40.
- After S2: 45 days. After S3: 120 days with nothing, then S1 only until day 240. After S4: 360 days with nothing, then S1 only until day 540.

During an announced slump in the era calendar (1929 to 1933) the negative rate is halved. The slump is the event.

A newly built line has a builder's warranty: its sites are not eligible for 90 days. Otherwise the first thing a new bridge does is fail, and the player learns not to build.

Cooldowns multiply the selection weight:

| Scope | Hard part (weight 0) | Soft part |
|---|---|---|
| Event type | 360 days after it struck, and always if it was the previous event | rises linearly from 0 to 1 over the next 360 days |
| Site | 180 days for any negative event at the same site, except one declared follow-on named on the first card | none |
| Category (nature, machine, people) | a category that supplied the last two events | 0.25 after an event, back to 1 over 120 days |
| Line | none | 0.5 for 90 days for other sites on a line that was just hit |

### 2.7 Irregular without cruelty

Real randomness has streaks, and a schedule with no streaks reads as a schedule. So pairs are allowed and triples are not.

- At most two negative events active at once, and at most one of class S2 or higher.
- At most two negative onsets in any 60 days. The second must be S1 and, where the company has more than one line, on a different line.
- Onsets of class S2 or higher are at least 45 days apart.
- No onset within 5 days of another.
- A severe weather state may produce one compound event: one card, one chronicle entry, up to three sites, total impact inside one class cap. "The storm of March 1911 brought down trees at three places" is one story. Three cards would be harassment.

Long gaps need no rule. With about two events per Y a stretch of two quiet years will occur by chance in most careers, and P6 checks that it does.

### 2.8 Warnings, commitment and false alarms

Three layers, each with its own lead.

1. Standing risk. The badge on the site card, live from h. It must have shown "raised" or "high" for at least 30 days before any event at that site, and for 180 days before an S4. A site whose risk jumped yesterday is not eligible today.
2. Forecast. When an incident opens, the director commits it: type, site, onset day, magnitude draw and strike draw are written into the save. The player is told at once. Minimum lead between warning and onset: S1 1 day (or an enabling weather state visible for 2 days), S2 3 days, S3 7 days, S4 14 days. Machine events use an inspection report in place of weather: condition under 0.5 and a report card at the same lead.
3. Onset. The event strikes if u(onsetDay, 3, 0) < p_strike.

The warning names a likelihood band. "Likely" means p_strike = 0.7 and "possible" means 0.3. Actions named on the warning card lower p_strike or the magnitude by a stated amount, for example a track walker moves a tree fall from likely to possible. Because the strike draw is fixed at commitment, the same preparation always gives the same result after a reload, and no preparation never does better than preparation.

About 45% of warnings therefore end with "the river stayed under the bridge deck". Those endings are told too, in one line, and cost nothing. They make the warning a forecast and not a countdown. P8c checks that the bands are honest.

### 2.9 Good events

Good events use their own daily roll on channel 4 at the rates in 2.3, with their own cooldowns. They ignore the trouble budget and the quiet gate, with two exceptions: none in the 30 days after a negative event of class S2 or higher (no pity gifts), and none while a decision card is open.

Money is already too plentiful after year two, so a good event should be traffic that must be carried, and only rarely cash: a fair that needs extra trains for ten days, a record harvest, a mild winter that lengthens the building season. A cash windfall is capped at 0.25 P30 and all windfalls together at 3% of yearly operating profit. Target share of good events among all cards: 25 to 35%.

### 2.10 Order within a day

At the day boundary, after upkeep, bank, compaction and monthly accounts: advance weather; end events that are due; resolve strikes that are due; update T and Q; roll for a negative incident; roll for a good event; write chronicle entries. The order is fixed, and the count of draws per day is fixed by the channel scheme.

### 2.11 Numbers that must be tuned by measurement

Fix by design and do not tune: the hard limits in 2.7, the grace conditions, the lead times, the class caps in 2.4, the mitigation floors, the 12% and 22% thresholds.

Tune with the harness in section 5: every b_e (until P14 holds), H_ref per stage, the mean strike chance and so the open rate, the weather transition tables and Wt values (until gap variation lands in range), the refractory ramp (10 and 40 days), β, the season curves, the exponent 0.6 (until P10 holds), and the stage rates. The stage rates are the ones most likely to be wrong, because the harness cannot measure how often feels too often. Section 7 settles that.

## 3. Severity and scaling

### 3.1 By stage

| Stage | Classes allowed | Worst 30 days, default response | Worst Y |
|---|---|---|---|
| 0 Founding | none | 0 | 0 |
| 1 Small | S1; S2 from day 360 | 0.45 P30 | 8% of yearly operating profit |
| 2 Medium | S1 to S3 | 1.0 P30 | 12% |
| 3 Large | S1 to S4 | 1.0 P30 | 15% |

The first event of a career is always S1, with at least 5 days of lead, at a site whose badge the adviser has pointed to once before.

### 3.2 Never allowed

- Bankruptcy, a rescue plan or a missed instalment caused by a single event. Direct cost is capped against L, and every event has one response that needs no cash today (slow repair by the company's own gang, or repair financed by the bank as a project loan).
- Loss of the only line, or of a section that carries more than 60% of revenue, for more than 3 days without provisional working. Provisional working must be available within 1 day: a speed limit, single-line working past the site, or passengers walked round it, at 30% capacity or better.
- Permanent loss. Nothing an event destroys is gone for good unless the player chooses not to rebuild. No train is deleted. A wrecked locomotive goes to the works.
- Death counts, or blame on the player for casualties. Era tone stays with delays, damage and inquiries.
- An event during grace, during a rescue plan, or on a site under builder's warranty.
- An event whose only response is to pay.
- A cost that differs from the figure on the card by more than 15%. Player B caught an adviser estimate that was 3 million off and stopped trusting it.
- Anything that alters the player's timetable, routes or purchases without the player choosing it on a card.
- Selection by revenue, by cash balance or by recent success. The director never reads whether the player is "doing too well".

### 3.3 Scaling by era and calendar

Amounts are fractions of P30 and L, never absolute, so the coming rebalance of year-two income does not change this document. Mitigation prices must follow the same logic: upkeep in proportion to the value of what is protected. A flat price would be trivial by 1902 at today's incomes, and the problem would be solved by one purchase.

In a 60-day company a season lasts 15 days. Lead times stay in economic days, so an S4 warning covers nearly a whole season. That is acceptable. Season curves are defined per calendar month and need no change.

### 3.4 Difficulty settings

| | Off | Gentle | Normal | Harsh |
|---|---|---|---|---|
| Negative events | none | yes | yes | yes |
| Rate multiplier D | 0 | 0.6 | 1.0 | 1.4 |
| Impact caps | not applicable | S1 0.08, S2 0.25, S3 0.6 and only in stage 3, no S4 | table 2.4 | S2 0.45, S3 1.2, S4 2.5 |
| Budget β | not applicable | 3% | 6% | 10% |
| Grace, minimum days | not applicable | 360 | 180 | 120 |
| Lead times | not applicable | × 1.5 | table 2.8 | table 2.8 |
| Quiet after S3 | not applicable | 180 days | 120 | 90 |
| Mitigation floor | not applicable | 0.25 | 0.25 | 0.35 |
| Sole-line blockage | not applicable | 1 day | 3 days | 3 days |
| Likelihood shown | not applicable | as a percentage | as a band | as a band |
| Wear, weather pictures, good events | stay on | stay on | stay on | stay on |

Harsh never removes warnings, the grace period, the concurrency limits, provisional working or the ban on bankruptcy by one event. A harder game means larger stakes and less slack. It does not mean less information. The setting can be changed at the start of a calendar year and the change is written into the chronicle. The guided start uses gentle and says so.

## 4. Telling

### 4.1 Four moments

| Moment | The player must be told | Form |
|---|---|---|
| Warning | where (a button that flies the camera there), what may happen, why here (the two largest factors of h in plain words: "old timber bridge, river in spate"), how likely (band), when (day), what it would cost under the default response, what can be done now with price and effect for each action, and what happens if nothing is done | decision card; the game pauses |
| Onset | what happened, what is blocked and for how long, which trains are held, the cost already booked, the responses (two or three) each with cost, duration and effect on service, and the default with its deadline | decision card; the game pauses |
| During | days left, cost so far against the estimate, which trains are affected, one button to the site | one line in the event strip; marker and tinted span on the map |
| End | total cost and lost revenue, the choice the player made, what the alternative would have cost by the same estimate, and one sentence on what would lower the risk next time | closing card, no pause for S1; chronicle entry |

A warning that did not strike gets a one-line ending in the strip and a chronicle entry at the lowest rank.

Pausing: warnings and onsets of class S2 and higher pause the simulation and interrupt any fast-forward or sleep. S1 drops the speed to 1x and interrupts sleep. A setting offers "pause for every event", "pause for serious events" (the default) and "never pause". With "never", defaults apply at their deadlines.

### 4.2 Card rules

These come straight from the diaries.

- Two sentences of text, then the figures. Player A skipped every sentence with more than two numbers in it.
- No railway term without a gloss of six words or fewer the first three times it appears. "Ausweiche" and "Weiche" lost player A.
- Responses are equal buttons with no highlighted one. Both players pressed whatever was yellow. Each button states cost, duration and result on its face.
- The default is named on the card: "Without a decision by day 214: the gang repairs it in 6 days for 18,000." The default is the middle option, never the worst.
- One verb means one thing. No sequence of two buttons that both say "repair" where the first only shows a preview.
- Every figure on the card equals what is later booked, within 15%.
- A card never claims to be new when it is not. Player A: "the bulb button lies a bit."

### 4.3 How many at once

- One decision card visible. A second waits in a queue of at most two. The concurrency limits in 2.7 keep the queue that short.
- An event strip with at most three lines for running events. Events never use toasts. Both diaries list stacked, unreadable toasts.
- While a decision card is open, the adviser makes no offers and shows no bulb. Events never arrive as adviser offers, because that would turn them into more yellow buttons.
- At most three event markers on the map, at the sites.

### 4.4 The chronicle

Each event writes one record when it ends:

```
{ id, type, category, class, siteId, siteName, regionSeason, year, dayOfYear,
  weatherKind, warnedOnDay, onsetDay, endDay, struck, choiceId, defaultUsed,
  costBooked, revenueLostEstimate, alternativeEstimate, mitigationsInForce,
  title, text, cameraPose }
```

`title` and `text` are composed and frozen when written, because names change later. The title follows season, place and deed: "Der Winter, in dem der Granli-Tunnel volllief". The text is two sentences and includes the player's decision: "Du hast die Züge vier Tage über Sundvik umgeleitet."

Where it appears:

- The year report lists the year's events with cost and choice. Both players asked for a year report, and events give it something to say.
- The decade review names the three largest.
- The site card keeps a plaque line ("1907: Hochwasser, Brücke neu gebaut"). An old bridge with three lines of history is the story the brief asks for.
- The company album stores the camera pose, so the place can be revisited.

The chronicle is also the log that section 5 reads.

## 5. Proof

### 5.1 Harness

Two layers, because the full browser suite costs 45% of a battery per run.

Layer A, director only. A Node script (proposed: `tools/events/prove-director.ts`) runs `stepDirector` against recorded risk snapshots. 200 seeds × 3 company sizes × 3 policy bots × 50 operating years (18,000 days), run once more with the 60-day calendar's season mapping. It writes one CSV of chronicle records and one of daily state, and a report with pass or fail for each check.

- Sizes: small (1 line, 2 trains, held constant), medium (4 lines, 10 trains), large (10 lines, 30 trains), plus a growing company that follows the build order of blind player A and crosses all stages.
- Bots: absent (never answers a card, so every default applies; this is the sleeping player), negligent (answers with the cheapest option today, buys no mitigation), prudent (buys the named mitigation when a badge shows high, takes the response with the best 90-day estimate).

Layer B, full simulation. 12 headless careers of 10 operating years with events on, to confirm that real snapshots give rates within 20% of layer A and that booked costs match the cards.

A release needs every hard check at zero violations and every statistical check inside its range, on all three difficulty settings with events on.

### 5.2 Checks

Gaps are measured between onsets of struck negative events, per career, in days.

| # | Measurement | Pass |
|---|---|---|
| P1 | Coefficient of variation of gaps, pooled per size | 0.75 to 1.35. Below is a metronome, above is feast and famine |
| P1b | The same per career, for careers with 20 or more events | 90% of careers within 0.6 to 1.6 |
| P2 | Autocorrelation of event counts in 30-day bins, lags 1 to 36, all categories pooled | every lag within ±0.12. Nature events alone may reach 0.25 at the lag of one calendar year, since seasons are meant to be felt. Machine and people events alone: ±0.10 at every lag |
| P3 | Periodogram of the same series, annual frequency removed: Fisher's g test for a dominant period | p > 0.01 in at least 95% of careers, and the largest peak under 4 times the median power |
| P4 | Gap histogram with bins 0.2 mean gaps wide | no bin above 22% of gaps. Same event type in the same calendar month three years running: under 1% of careers |
| P5 | Share of daily rolls vetoed by the trouble budget | at most 20% |
| P6 | Longest gap per career, relative to that career's mean gap | between 2.5 and 8 in 90% of careers. Share of gaps under 30 days: 3 to 15% |
| P7 | Standing badge "raised" or "high" at the site for 30 days before onset | at least 95% of site events; 100% for S2 and higher |
| P8 | Forecast at the required lead | 100% for S2 and higher; at least 90% of all negative events |
| P8c | Calibration: observed strike share per stated band, no mitigation taken | "likely" 0.60 to 0.80; "possible" 0.20 to 0.40 |
| P9 | Share of events where the best and worst response differ by at least 30% of the event's impact and at least 0.02 P30 over 90 days | at least 80% for S2 and higher, 50% for S1. No single response is the best in more than 70% of occurrences of a type |
| P10 | Yearly event loss, prudent bot against negligent bot, same seeds | prudent is 40 to 85% lower |
| P11 | Negative onsets during grace; first event above S1; S3 before stage 2 and day 1,080 | 0 in all careers |
| P12 | More than 2 active negatives; 3 onsets in 60 days; two of S2 or higher within 45 days; onsets under 5 days apart | 0 in all careers |
| P13 | Worst 30-day window of event loss, negligent bot | never above the stage limit in 3.1. Worst Y: 95th percentile under 12% of yearly operating profit. Median Y for negligent between 2 and 6%. Rescue plans or missed instalments caused by an event: 0 for prudent and absent, at most 1% of careers for negligent |
| P14 | Variety across the set, per region and era where a type is eligible | every shipped type at least 5 times; no type above 12% of events; no category above 50% or below 20%; same type twice running: 0; same category three times running: 0 |
| P14d | Same category twice running | in 12 to 35% of consecutive pairs, so the order is not a visible rotation |
| P15 | Determinism: same seed and inputs twice; save and load in the middle of a warning; 1,000 reloads with actions that are not named mitigations | identical chronicles, byte for byte; 0 changed outcomes |
| P16 | Events per 1,000 train-km on the top-revenue line against the other lines | ratio 0.7 to 1.4. Share of events on one line never above its share of physical exposure times 1.5 |
| P17 | Good events: share of all cards; good events within 30 days after a negative S2 or higher | 25 to 35%; 0 |
| P18 | Sole-line rule: days without any possible service on a section carrying over 60% of revenue | never more than 3 |
| P19 | Layer B: booked cost against the card figure | within 15% for every event |
| P20 | Struck negatives per Y by stage, absent bot, normal | within 15% of the table in 2.3 |

P2 and P3 look redundant. They are not: autocorrelation catches a beat at a whole number of months, and the periodogram catches one between bins.

## 6. Review checklist for each proposed event

Ten yes or no questions. Nine or ten: accept. Seven or eight: send back with the failed points. Fewer, or a no on 1, 2, 3 or 6: reject.

1. Can the player see the risk at the site at least 30 days beforehand, through factors that are on a card (exposure, condition, season, weather state)?
2. Is there a forecast with the required lead for its class, and can the designer write the warning in two sentences that name place, cause and day?
3. Are there at least two responses that differ in a railway way, and is the gap between best and worst at least 30% of the impact? "Pay now or pay more later" alone counts as no.
4. Is there a way to prepare that costs something, lowers the risk by no more than half, and does not cover any other category?
5. Does the impact fit a class in 2.4 at every company size, with a stated way to shorten it on a sole line?
6. Is there a response that needs no cash today, and provisional working where a line is blocked?
7. Does it belong to a region, a season and an era, so that it cannot be mistaken for an event from another map?
8. Can it be shown with the existing means (a marker, a tinted span, a few instanced props, existing smoke) and told without a new panel?
9. Does it leave a chronicle line worth reading in 1950: a named place, a deed, a consequence?
10. Is it still interesting the third time, because site, season or the player's options differ? An event that plays out the same every time fails here.

The designer also states: category, eligible site kinds, b_e guess, season curve, enabling weather kind, era, class range, lead, likelihood band, mitigations with factors, responses with costs as fractions of P30, and the default response. An event without these cannot be put through section 5.

## 7. Questions for blind playtesters

Ask after a career of at least six operating years with events on normal. Do not say the word "event" before question 1. The tester keeps the usual diary with LOST, SURPRISE and GIVE UP marks.

1. Tell me about something that went wrong on your railway. (Count how many they recall unprompted, and whether they name the place. A story with a place is the goal.)
2. Before it happened, did you know it could? What told you? (Checks 1.5.)
3. What did you decide, and what else could you have done? Would you decide the same way again? (A tester who cannot name the alternative saw a tax.)
4. Was there a moment you thought "that was unfair"? What exactly? (Classify the answer: no warning, no choice, too expensive, too soon after the last one.)
5. How often did things go wrong: too often, about right, too rarely? Could you tell when the next one was due? (Anyone who says "about every year" has found a metronome, whatever P1 says.)
6. Did you change anything on your railway because of what happened, or to prevent it? What? (The desired answer is a railway action: a gang, a stronger bridge, a loop, a relief engine.)
7. After you prepared, did it feel worth the money? Did trouble stop completely? (Checks 1.6 from both sides.)
8. Did a warning ever come to nothing? How did that feel? (Checks 1.10, cried wolf.)
9. Did you ever reload to avoid something? Did it work?
10. If you could switch these happenings off, would you? Why? (The plainest measure of challenge against harassment.)

From the diary and the save, without asking: time from card to decision; share of defaults used; whether any event struck while the tester was fast-forwarding; SURPRISE and LOST marks within two minutes of an event card; whether the tester opened the chronicle or the site plaque unprompted; the game year in which they stopped and whether an event came just before.

Pass for a blind round of three testers: at least two tell a story with a place in question 1; nobody answers question 4 with "no warning" or "no choice"; nobody answers question 5 with a period; at most one would switch events off; no GIVE UP mark within two minutes of an event card.
