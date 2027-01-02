# Event careers: results

Layer A of the proof in `DIRECTOR.md` 5.1: the director, the risk model, the weather and the event plans are the game's own code, and the company around them is invented from a seed (`tools/events/career-model.ts`). Run it with `node_modules/.bin/tsx tools/event-careers.ts 100 50 all --write`. The CI form (30 seeds, three sizes, 20 years, three bots) is `tests/event-director.test.ts`.

Layer B is `tools/event-layer-b.ts`: full careers in the real simulation on the beginner's network. Its table is at the end.

This page was rewritten after the review in `CORE_REVIEW.md`. Section 1 says what the review changed and what the figures were before and after. Section 2 lists what still fails.

## The company model

A career has one, four or ten lines of 8 km, or grows from one to eight. Each line is 20 edges with hazards drawn from the seed and weighted by region, and each edge has its own ground cost between 0.3 and 3 times the usual. Line k carries a share of 1/(k+1) of the traffic. A closed day loses revenue, taken as 1.5 times the operating profit. Half of the companies with four or more trains have a works; it stands on the trunk and its gang reaches the first two lines.

Three bots. The absent bot answers nothing and keeps nothing up. The ordinary bot overhauls a train in the orange band, renews track in the red band, buys no measure and takes the defaults. The prudent bot overhauls at 70, renews at 50, buys a measure when a badge reads high and takes the cheapest course by estimate.

## 1. What the review changed

### Fees and impact (gate 1)

Before, the director committed an impact as a share of P30 and the plans fitted the fee to it. The reviewer measured what that did: one tree cost 2,489, 13,699 or 50,377 by company size.

Now a fee is a share of an asset price. A gang day is 3.5 % of what an engine shed costs (2,100, or 3,150 from a contractor), claims and rails are shares of what the stretch cost to build, repairs are shares of the engine's price. Clearing a tree costs the same at every company. The impact is a result: the fee plus the revenue the company's own traffic loses at that place, with the stated risk come true. The director admits a candidate only where that lies between 0.03 P30 and the cap of its class. Where it lies above, the event is made milder in two steps (a lighter stated risk, then no full closure); where it still does not fit, or lies below 0.03, the site is no candidate.

The consequence the reviewer predicted is in the tables: a company of ten lines and thirty trains has almost no events in wave 1 (0.23 a year with ordinary care against 2.74 before). A tree on one of its branches is upkeep. Its events would have to come from bigger structures and busier sections, and wave 1 has none of those.

### No reflex answer (gate 2, check P9b)

P9b: of the pairs of career and type with five or more struck events, how many have one response that is best more than 80 % of the time. The reviewer measured 78.6 % on the old plans. After the change, on normal over 50 years:

| Type | Pairs with a reflex answer | Share |
|---|---|---|
| tree | 224 of 814 | 27.5 % |
| snowdrift | 113 of 350 | 32.3 % |
| flood | 249 of 853 | 29.2 % |
| grass fire | 77 of 294 | 26.2 % |
| failed in section | 90 of 308 | 29.2 % |
| broken rail | 83 of 365 | 22.7 % |
| all | 836 of 2,984 | 28.0 % |
| companies without a works | 606 of 1,968 | 30.8 % |

The limit is 40 %. Gentle has 32.7 % (37.0 % without a works). The harsh figure is in the table below.

What makes the answer vary inside one company now: how likely the warning is (read from the weather of the onset day, so a severe gale is "likely" and an ordinary one "possible"), how much of the line a speed order covers, how big the tree is (a small one is cleared the same day, a big one shuts the line), what the stretch cost to build, how far the gang is, how much of the line's traffic is passengers, and how far the nearest train of one's own is from a failed one.

### The other gate items

- Speed orders start two days before the onset (gate 3). The price on the button is for those two days.
- A measure multiplies the selection weight of its site and nothing else; badge and acceptance read the exposure (gate 6). Care lowers the rate through the company's risk index.
- A warning counts as the last type whether it strikes or not and starts the type's cooldown; a false alarm rests its places for 60 days; every place of a storm rests for 180 (gate 7).
- Repeat rule as rewritten by the reviewer: the same type never within 180 days, never while the day offers another type, never a third time running once the company has had another type on offer. A repeat the rule allows is taken only three times in ten by a company that has another type.
- The soft ramp after the type cooldown multiplies the acceptance chance too (review 1.5).
- The whole of what a course books is capped by the class's share of liquid means; a committed failure waits for an engine that is merely out of traffic (gate 10).

### Constants measured again

`MEAN_STRIKE` 0.65 became 0.42, because most warnings now say "possible". `MEAN_FOUND` 0.62 became 0.30, because admission by cost leaves fewer candidates. Both are constants and stay constants (review 1.2). Base rates: tree 0.21, snowdrift 8, flood 0.35, grass fire 6, failed in section 0.12, broken rail 1.5.

### Thresholds corrected by the reviewer

P2: lags 1 and 2 between -0.20 and +0.12, later lags within ±0.12; machine events alone at most +0.10 at every lag. P9: the absolute floor is a fifth of the setting's cap for a minor event. P14: repeats at most 12 % of consecutive pairs per size, none within 180 days, none three running. P20: bands for the ordinary bot, and at least one card a year on a small company. New in `tools/events/checks.ts`: P9b, P6, P10 and the gap-bin half of P4.

One change of measurement is mine. P1 is now taken per company size and bot, and judged on the ordinary and the prudent bot. Pooled over the bots of one size it measures the mixture of three rates, which exceeds 1.35 even for pure chance, and the absent bot's rate climbs over a career as its railway rots.

### Before and after, normal, 50 years

| Measure | Before the review (200 seeds, two bots) | After (100 seeds, three bots) |
|---|---|---|
| Gap variation | 1.06 to 1.21 pooled per size | small 1.27 and 1.35, medium 1.10 and 1.33, large 1.36 and 1.75 (ordinary, prudent) |
| Largest autocorrelation | -0.116 at lag 1 | -0.078 at lag 1 |
| Warned at the lead of the class | 100 % | 100 % |
| Pile-ons | 0 | 0 |
| Worst 30 days | 0.66 P30 | 0.48 P30 |
| Worst year, 95th percentile | 10.0 % | 6.5 % |
| Wide choice, serious and minor events | 93.0 % and 56.6 % | 92.3 % and 28.0 % |
| Reflex answer inside one company (P9b) | 78.6 % (reviewer's run) | 28.0 % |
| Prudent against absent, yearly loss (P10) | 63 to 75 % lower (reviewer's run) | 43 to 85 % lower |
| Struck events a year, small, medium, large | absent 1.57, 2.47, 3.08 | ordinary 0.82, 1.06, 0.23; absent 1.15, 2.48, 0.34 |
| Same type twice running | 11,831 cases | 4.2 to 21.0 % of pairs by size, none within 180 days, none three running |

## 2. What does not pass

- P1 on large and growing companies: 1.36 (ordinary) and 1.75 (prudent) on ten lines, 1.61 for the prudent growing company. A large company has one or two types it can meet at all, and they come in their season or not for years. Small and medium companies pass.
- P9, minor events: 28.0 % have a choice that differs by 30 % of the impact and by 0.02 P30, and 50 % are required. With fees from asset prices most admitted minor events cost between 0.03 and 0.05 P30, so a difference of 0.02 P30 is half the event. The pooled half of P9 and all of P9b pass.
- P14: repeats on large companies are 21.0 % of consecutive pairs against a limit of 12 %, for the same reason as P1. The type shares, the 180 days and the three in a row pass.
- P20: the ordinary bot gets 0.82, 1.06 and 0.23 struck events a year against bands of 0.6 to 1.3, 1.5 to 2.5 and 2.1 to 3.4. The small company is inside. The medium one is short and the large one has almost none, which follows from gate 1. A small company sees 2.84 cards a year.
- P6: the longest gap lies between 2.5 and 8 mean gaps in 86.8 % of careers (90 % required). P4: the fullest gap bin holds 28.8 % (22 % allowed).
- P17 (share of opportunities) cannot be met with one opportunity type. P3, P16 and the calendar-month half of P4 are not computed.
- Layer B: see the table. Booked costs equal the card in every event. Rates in the real simulation are far below the model's, and measured lost revenue does not match the card.

## 3. Five years on the beginner's network

Two lines, two trains, nobody overhauling anything. `node_modules/.bin/tsx tools/probe-five-years.ts <region> 2 5 <setting>`.

| Region | Setting | Cash after five years | Result of year 5 |
|---|---|---|---|
| Norway | before the events branch | 7,531,148 | 859,729 |
| Norway | off | 7,531,148 | 859,729 |
| Norway | normal, before the review | 7,431,045 | 785,489 |
| Norway | normal, after | 7,429,871 | 785,486 |
| Middle Rhine | off | 17,146,493 | 2,285,514 |
| Middle Rhine | normal, before the review | 16,784,953 | 2,051,141 |
| Middle Rhine | normal, after | 16,906,069 | 2,050,262 |
| Tyne | off | 10,030,025 | 1,007,675 |
| Tyne | normal, before the review | 9,928,948 | 914,611 |
| Tyne | normal, after | 9,925,160 | 911,278 |

The "off" rows for the Rhine and the Tyne were measured before the review and not run again; nothing on that path changed, and Norway on "off" was run again and matches to the unit. The fall in year 5 is wear: both engines are in the poor band by then.

<!-- tables below are written by tools/event-careers.ts -->
