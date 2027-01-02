# Review of the events core (branch studio/events-core)

Reviewed read-only in `~/RailFrontierStudio/rf-events`: `docs/studio/events/CAREER_RESULTS.md`, `UI_HANDOVER.md`, `TEXTS.md` (event sections), `tests/event-director.test.ts`, `tools/event-careers.ts`, `tools/events/career-model.ts` and `checks.ts`, and under `src`: `simulation/director.ts`, `risk.ts`, `hazard.ts`, `events.ts`, `event-plans.ts`, `weather.ts`, `event-hash.ts`, `content/director.ts`, `content/events.ts`, and the save migration.

I also ran the career model myself, without writing to the worktree: 60 seeds, four sizes, two bots, 30 years, on each setting (480 careers per setting), with a throwaway script that computes what the shipped checks leave out. Figures marked "my run" come from it. The script is not in the repository; section 2 says which of its measurements should move into `tools/events/checks.ts`.

The director itself is sound work. The hard limits hold, randomness is counter-based as specified, the harness shares its code with the game, and the programmer reported his deviations and failures without dressing them up. My starting formula was wrong for six weather-bound types, and he was right to change it. The problems I found are mostly in the event plans (what things cost and which answer is right), and the statistics pass over them because the model mixes companies.

## 1. The deviations

### 1.1 Forecast horizon of 14 days in place of Wt: accept with conditions

An incident that opens today is pinned to the first day in the next fortnight with the weather its type needs. For the player this is better than my version: more time to act and no roll wasted on a calm day. It does not make events more regular; gap variation is 1.06 to 1.21 on normal.

Two conditions.

The warning now comes far earlier than the weather strip can explain. My run: a tree warning comes a median of 7 days before the gale and up to 19; snowdrift a median of 8; flood and grass fire up to 19. The strip shows three days. A card that says "a gale is forecast for the 14th" while the strip shows calm is two forecasts that disagree. Either the strip marks the committed day ("Sturm erwartet am 14.") as soon as the card exists, or the horizon shrinks to the strip's range plus the class lead.

A warning action that slows trains runs from the click to the onset (`prepareEvent`: `fromDay: day, untilDay: record.onsetDay`), while its price on the card counts two days (`PRE_DAYS = 2` in `event-plans.ts`). With a median lead of 7 days a player who orders caution at once pays three to four times what the button said, and the chronicle then reports the two-day figure as lost revenue. Fix: the order takes effect at `max(today, onsetDay - 2)`, and the button says so ("ab dem 12.").

### 1.2 Found-share divisor (MEAN_FOUND 0.62, MEAN_STRIKE 0.65): accept with one condition

Both are constants measured on the model. They raise the roll rate for everyone and leave the rhythm alone. The condition: they stay constants. If someone later replaces them with a running estimate per company, the director will compensate a well-protected company with more rolls, and preparation will buy nothing. Write that into the comment. Re-measure both in the full simulation, because the model's companies have hazards on a third of their edges by construction and real lines will differ.

### 1.3 Acceptance by hazard ("a hazard below 1 is a chance"): accept with a condition

Tying frequency to visible risk is what the design asked for. But a measure now enters three times: it halves the selection weight, it halves the acceptance chance, and it can push the site below the badge line, after which the site is never eligible again (`badge: standing >= BADGE.raised`, where `standing` already includes the measure; `risk.ts`). A forest stretch with exposure 0.9 and a felled strip has standing 0.45 and cannot lose a tree for the ten years the strip lasts. With two measures this covers every site below exposure 2.0. `UI_HANDOVER.md` 7 tells the player "a measure halves its risk". The code gives a quarter or nothing.

Fix: the badge and the eligibility read exposure before measures; the measure factor multiplies the selection weight only; acceptance uses base, exposure and weather. Then the sentence on the card is true. The prudent bot's loss is already 63 to 75% below the absent bot's on normal (my run, check P10, inside the 40 to 85% band), so this correction will not make care worthless.

### 1.4 Refractory ramp 10/40 to 5/5 days: accept

It was on the tuning list. The hard limits of 2.7 do the protecting. My run: 5.6% of gaps are under 30 days on normal (allowed 3 to 15%), no pile-on.

### 1.5 Type cooldown 360 to 90 days: accept for wave 1, with a condition

He is right that with two or three reachable types a 360-day cooldown becomes the clock. The condition concerns the soft ramp. It only scales the selection weight, so when a type is the only candidate of the day it wins at any weight above zero and the ramp does nothing. Multiply the acceptance chance by the ramp as well, so that a second tree 100 days after the first is rare even for a company that has nothing else. Back to 360 days when wave 2 is in, as he proposes.

### 1.6 Repeat rules only when another type is on offer: accept, and the rule is rewritten in section 2

My absolute rule was wrong for a small set of types. Applied strictly it either ends events or produces A, B, A, B, which is a rotation a player can read.

### 1.7 Machine autocorrelation held to ±0.10 only from lag 4: accept

The threshold was mine and it contradicted my own rule of 90 days between machine incidents. A negative value at short lags means "after a breakdown there is a pause", which is spacing. Rhythm and clumping show as positive values, and the upper bound of +0.10 is kept at every lag. See 2.1 for the corrected form.

### 1.8 Difficulty "off" also stops wear: accept with a condition

"Off" as "the game as it was" is easier to explain than my table. The condition is the name. The setting must say what it switches: "Verschleiß und Ereignisse: aus". A player who picks "events off" and later wonders why engines never age has been told something false.

### 1.9 Fees as shares of the event's damage (change 8 in the results): reject

This is the one deviation that changes what the player feels, and it was reported as a tuning step.

The plans take the impact the director committed, subtract the revenue the closure loses, and turn the remainder into the fee (`keep.cost = money(rest * ...)` and the same pattern in every case of `courses()`). Three consequences.

The same tree costs more the richer the company is. My run, mean loss of one tree event: 2,489 currency units on a small company, 13,699 on a medium one, 50,377 on a large one. A locomotive costs 120,000. The machines paper priced the gang at 2,000.

The fee is larger where the closure hurts less. On a quiet branch the closure loses little, so the remainder, and with it the fee, grows until the total reaches the committed figure. A contractor charges more to clear a tree on the branch than on the trunk.

Where it happens stops mattering. Every tree costs 0.04 to 0.10 of a month's profit wherever it falls. That is a levy on profit with a picture of a tree on it, which is failure mode 1.2 of `DIRECTOR.md`, the tax.

The fix I require: a fee is a share of an asset price (ground cost of the stretch, price of the engine), as `SELECTION.md` 4.11 says, and does not grow with P30. The impact of an event is then the result: fee plus the revenue the closure really loses at that site. The director admits the candidate if that result lies inside its class, shortens the closure if it lies above, and drops the candidate if it lies below 0.03 P30. A large company then has no "tree on a branch" events at all, which is correct: for it a tree on a branch is upkeep. It gets its events from having more exposed track, bigger structures and busier sections.

### 1.10 Not reported as deviations, found in the code

- Migrated saves start on "gentle" (`save.ts`, schema 19). A company in its third year leaves grace on the day it is loaded and can receive its first warning with no introduction. See gate 5.
- The category rule ("never a third from one category") is effectively off in wave 1: 41% of consecutive pairs are the third of a category in my run, because four of six types are nature. Acceptable until wave 2 brings the people events; the category shares of P14 apply from then.

## 2. The failing checks

### 2.1 Harsh: lag-1 autocorrelation of -0.142 against ±0.12: the check is wrong

The symmetric bound treats a pause after an event like a beat. The pause comes from the limits I set (5 days after any onset, 45 after a serious one, the second event in 60 days only if minor), and harsh has the most events for them to act on. Corrected threshold: lags 1 and 2 between -0.20 and +0.12, all later lags within ±0.12. The lower bound stays because a value below -0.20 would mean "the month after an event is always safe", which players would learn and stop preparing. If harsh ever falls below -0.20, loosen the 45-day rule on harsh and leave the check alone.

### 2.2 Gentle: 46.8% of minor events with a wide choice against 50%: the check is wrong in one part, and hides a larger failure

The absolute floor of 0.02 P30 ignores that gentle caps a minor event at 0.08. Corrected: the floor is a fifth of the class cap of the setting (0.016 on gentle, 0.02 on normal and harsh).

The larger failure is in the second half of P9, "no response best in more than 70% of a type". It passes because it pools all companies. Inside one company the answer is nearly always the same. My run on normal: of 1,630 pairs of career and event type with at least five events, 1,281 (78.6%) have one response that is best more than 80% of the time. For the tree it is 453 of 460, for the grass fire 179 of 189, for the flood 327 of 402. The plans explain it: the gang course costs a fifth of the damage with a works in reach and all of it without, and the patient course costs 0.6, so a company with a works always sends the gang and a company without one never does. Half the model companies have a works, and the pooled figure lands near 55%.

For the player this is the reflex I warned about: after the second tree they know the button. The real game will be somewhat better than the model, because reach depends on where the site lies, but every beginner has no works and so has one fixed answer per type.

New check P9b: per career and type with at least five events, one response is best in more than 80% of them in at most 40% of such pairs. Today: 79%. The fix belongs in the plans and comes almost for free with 1.9: once fees come from asset prices and losses from the site's real traffic, "keep the timetable" is right on a quiet branch and wrong on the trunk, the flood transfer is worth it where passengers dominate and pointless on a freight line, and the answer depends on the railway.

### 2.3 "Same type twice running" on every setting: the check is wrong, and a narrower one is needed

Repeats are 8.8% of consecutive pairs (my run, normal). Chosen blindly among three equally likely types it would be 33%, so the director already avoids repeats strongly. On small companies the figure is 22%, with three in a row at 7.9% of pairs, because a one-line company often has one or two types it can meet at all. The median distance between the two events of a repeat is 285 days, and 28.5% of repeats are less than 180 days apart.

With eight types (six negative) a zero rule cannot hold, and a strict alternation would be worse. Rule for wave 1:

- Two in a row of one type are allowed when no other type could strike on that day, as implemented.
- Never twice within 180 days. That removes the 28.5%.
- Never three in a row while the company has had a second eligible type at any time in the last 360 days.
- Check: repeats at most 12% of consecutive pairs per company size, and three in a row 0 for companies with two or more eligible types.

A company with a single eligible type gets that type again and again, at least 180 days apart. That is a content gap and the honest answer to it is fewer events, which is what happens (see 2.4).

With twenty types: repeats at most 5% of pairs, never twice within 360 days, three in a row 0 without exception, and the category rule back in force (no third from one category while another is on offer, same category twice running in 12 to 35% of pairs).

Also needed, because the checks count only struck events: warnings. In my run 26.6% of warnings are of the same type as the warning before, since a false alarm sets neither `lastType` nor any cooldown. To the player a warning is the event. A warning, struck or not, must count as the last type and start a 60-day cooldown on its site.

### 2.4 Small companies get 0.78 events a year against 1.2: the check is wrong

1.2 was my starting number and I flagged the stage rates as the ones most likely to be off. A one-line company that meets two minor types and gets an event every fifteen months is not under-served, and raising the rate would have to come from more rolls on the same two types, which is repetition. Do not tune it up.

Corrected P20: measure against a third bot of ordinary care (overhauls in the orange band, buys no measures, takes the default), because the absent bot drifts above the table as its railway rots (1.57, 2.47, 3.08 over 50 years) and the prudent bot sits at half of it. Bands on normal: small 0.6 to 1.3, medium 1.5 to 2.5, large 2.1 to 3.4 struck events per 360 days. Add a floor on what the player sees: at least 1.0 cards a year (warnings, struck or not, plus duties and offers) on a small company, so the world is not silent. Whether 0.6 struck events a year on a careful small company is too few to feel is a question for the blind test, not for the harness.

### 2.5 Checks he did not compute; my figures

| Check | My run, normal | Verdict |
|---|---|---|
| P4, largest gap bin | 19.4 to 20.0% (limit 22%) | passes |
| P4, same type in the same calendar month three years running | 21.5% of careers (limit 1%); harsh 36.7% | my threshold was miscalibrated: seasonal types with a four-month season reach about 20% in 30 years by chance alone. New form: at most 1.5 times the value the same events give when each event's year is shuffled within its type |
| P6, longest gap 2.5 to 8 mean gaps | 91.5% of careers (needs 90%); gentle 87.2% | passes on normal; on gentle widen the band to 2.5 to 10, since fewer events make longer tails |
| P6, gaps under 30 days | 5.6% | passes |
| P10, prudent against absent, yearly loss | 63 to 75% lower | passes; repeat after fix 1.3 |
| P16, top line against others | 1.01 | passes in the model, which gives every line the same length and hazards; only layer B can test it |
| P3, periodogram | not run | later |

P4 (with the shuffled form), P6, P9b and P10 should move into `checks.ts`. They cost nothing extra.

## 3. Fairness bugs the statistics cannot see

Asked for specifically:

A span whose hazard the quote never showed. New track is covered: the quote lists all four hazards and the director can use no other. Old saves are not covered: `surveyMissingHazards` surveys existing edges on load, the badge counts its 30 days from the day the track was built (`badgeDays: edge.standingDays`), so every old stretch is eligible the moment the save opens, though the player never saw a quote or a badge for it. The same applies when a felled strip lapses after 3,600 days: the risk doubles silently and the site is eligible at once. Fix: badge days count from the day the badge became visible to this player (load day for migrated saves, lapse day for a strip), and a lapse gets a one-line notice.

A choice that is always best. Yes, per company: section 2.2.

A warning with no time to act at the fastest speed. The simulation does not pause (`UI_HANDOVER.md` 2 leaves it to the interface) and sets `decideByDay = day + 1` on every onset card. By the pause rules the interface only drops to 1x for class 1. The grass fire and the broken rail are class 1 with an onset decision, so the player has 60 seconds at 1x, or 7.5 seconds if the interface is late or set to "never pause", before the default answers for them. Fix: every card with `needsDecision` pauses, whatever its class; with pausing switched off, the deadline is three days.

An event that repeats on the same place. Three ways. The compound gale marks only its first site for the 180-day cooldown (`director.siteDay[onset.siteId]`), so the second and third stretch can lose a tree again next week. A false alarm starts no cooldown, so the same stretch can be warned again at the next roll. And sites are whole edges, so the neighbouring edge in the same forest is a different site with only the 90-day line factor of 0.5 between them.

Anything inside the grace period. The director opens nothing in grace; I found no path round it. Two edges: a warning already committed still strikes after the company has fallen back into grace or into a rescue plan (pending records are resolved regardless of the gate), and the harness never exercises the gate's conditions, since its snapshot sets `profitPositive: true`, `rescuePlan: false`, `missedTwo: false` and counts every train as earning. Fix: a pending warning is withdrawn ("the gale passed") when the company enters a rescue plan or re-enters grace, and each gate condition gets a unit test.

A cost not capped by the severity rule. `money()` caps each term at the class's share of liquid means, but a course adds several: the failed-engine courses sum the repair, the help and a half-day refund, and the flood books the daily transfer fee beside the repair. A course can therefore take about twice its class's cash limit. Cap the sum. More basic: `revenueLost` is a formula (`share × p30 / 30` per closed day), not the revenue the trains really lost. A closure stops fares while costs run on, so the real loss is larger than a share of profit, and on single track everything behind the closure stops too. No check has compared the card with the ledger over a whole event in the running game.

Found besides:

- A committed engine failure can be dodged for nothing. At the onset the code tests only whether the train is in service (`inService(...)` in `advanceEvents`), so putting it in reserve for the day cancels the failure. An overhaul in time should cancel it and should be named on the warning card as an action; any other withdrawal should postpone the failure to the train's return.
- `sized(type, severity, _share)` ignores the share of traffic over the site. This is the root of 1.9.
- Snow fences and firebreaks are bought once and last for ever (noted in the handover). With 1.3 fixed they halve; without upkeep or a lapse they are still the one-time purchase the rules forbid.
- The boiler default is the extension, which comes due again after two years. A player who never answers gets the same card every second year per engine. That is acceptable for a duty, but the card must say "again in two years" on the default.
- Hazards per edge: "show the place" flies to the middle of the edge, not to the forest or the low stretch. Store the offset of the exposed stretch.

## 4. Gate

The core may go behind the interface work now. It may not reach players, blind testers included, until these hold:

1. Fees come from asset prices, and impact is computed from the site's traffic (1.9). A tree costs a large company what it costs a small one to clear.
2. P9b passes: per company and type, no single answer is best more than 80% of the time in more than 40% of cases, and in particular not for a company without a works.
3. Speed orders from a warning start two days before the onset, and the weather strip shows every committed day (1.1).
4. Every decision card pauses the game; with pausing off the deadline is three days (section 3).
5. Migrated saves do not start events silently: they load with events off and an offer to switch them on, or on gentle with one explaining card and a fresh grace of 180 days from the load. Badge days count from when the player could see the badge.
6. A measure enters the chance once, and the text about it is true (1.3).
7. Warnings count for the repeat rule and the site cooldown; all sites of a compound event are marked; no type twice within 180 days (2.3).
8. Layer B: twelve full careers of ten years, with booked cost and really lost revenue within 15% of the card for every event (P19), worst 30 days inside the stage limit measured on the ledger (P13), and rates within the bands of 2.4.
9. Unit tests for each condition of the quiet gate; a pending warning is withdrawn on a rescue plan.
10. The course sum is capped by the class; a committed failure cannot be dodged by a day in reserve.

May follow later: P3 and P16 on real networks; the grace distance of the machines paper (the condition band plus the three-day card is enough warning for wave 1); sites per span; the "out" and "temporary" states; upkeep on fences and firebreaks (before wave 2); the type cooldown back to 360 days and the category rule with wave 2; a second opportunity type so that P17 can be measured; the ordinary-care bot.

## 5. The blind playtest after the interface is built

Setup: two testers new to the game, one who played the earlier blind round. Norway and the Rhine. Gentle for the newcomers, normal for the returning player. At least six operating years, no sleeping more than 30 days at a time. Nobody mentions events, weather or wear beforehand. The diary keeps its LOST, SURPRISE and GIVE UP marks.

What the round has to find out, with the question that answers it. Ask in this order and do not explain anything in between.

1. Do events become stories? "Tell me about something that went wrong on your railway." Count what they recall unprompted and whether they name the place and the year.
2. Did the warning reach them, and in time? "Before it happened, did anything tell you it might? What, and how long before?" Then: "Was there time to do what you wanted?"
3. Do card and weather strip agree? "Did the forecast at the top and the warning card ever say different things?"
4. Is there a decision, or a reflex? "The second time a tree fell, how did you decide? Did you read the card?" And: "Is there an answer you would now give every time without looking?" If yes for a type, that type has failed, whatever P9b says.
5. Are the prices believable? "Was any price on a card odd, too high or too low for what it bought?" Note every figure they quote.
6. Did the card keep its word? "Did anything cost more or take longer than the card said?"
7. Is the frequency right, and is there a beat? "How often did things go wrong: too often, about right, too rarely? Could you tell when the next one was due?" An answer with a period ("every autumn", "about once a year") is a finding even if they liked it.
8. Unfairness. "Was there a moment you thought: that was not fair? What exactly?" Classify: no warning, no choice, too dear, too soon after the last, same thing again, happened while I was away.
9. Do they prepare? "Did you buy or change anything to prevent trouble? Did it feel worth it? Did the trouble stop completely?" A tester who says it stopped completely has found the solved problem.
10. Wear. "What do the coloured bars on your trains mean? Did you ever send a train for overhaul, and why then?" And for the boiler card: "What did you choose for the certificate, and what will happen in two years?"
11. The works. "Did you build a works? Where, and why there?" If not: "What would have made you build one?"
12. The good event. "Tell me about the exhibition. Did you do anything for it? What did the closing card tell you?"
13. False alarms. "Did a warning ever come to nothing? How did that feel? Did you stop believing warnings?"
14. The switch. "If you could turn all of this off, would you? What would you lose?"

From the diary and the save, without asking: seconds from card to answer; share of defaults; whether any default applied while the tester was reading another panel; whether a speed order ran longer than two days; warnings of the same type back to back; every LOST or SURPRISE mark within two minutes of a card; whether the chronicle or a site's history was opened unprompted; the game year in which they stopped and what happened just before.

The round passes when at least two of three tell a story with a place in question 1; nobody names a fixed answer for more than one event type in question 4; nobody reports a price as absurd in question 5 or a broken promise in question 6; nobody gives a period in question 7; no answer to question 8 is "no warning" or "happened while I was away"; at most one would switch it all off.
