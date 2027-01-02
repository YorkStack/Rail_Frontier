# Playtest protocol

Why this exists: three rounds of "naive" playtests missed dead ends a person hits within minutes. The
testers read the page text (also what is hidden or off screen), were told the way in their brief (menu
items, town names, order of steps), and kept trying eight times where a person gives up after two. One dead
end was reported and then "fixed" by rewording a message without checking that a newcomer could go on.

## 1. Dead-end audit (cheap, run after every change to a tool or panel)

`node tools/playtest/situations.mjs <folder> <norway|rhine|tyne>` photographs every tool in every stage of
a first game: nothing built, one station, two stations, a suggested line, a line without a train, a train,
forty days later. Pictures get neutral numbers; the key stays in a folder the judges are told not to open.

Since blind test 1 the script goes on to the situations those players met and the stages did not reach: a works
sign clicked, a line drawn by hand with three clicks, the station tool once every town has a station, a fourth
station beside the line (before building, built, track tool, suggestion taken, own line square onto the track),
the first New Year, the company report, every goal reached. A situation the script cannot set up is listed in
the key with `picture: null` and the reason, so a missing picture is never mistaken for a clean one.

Since blind test 2 a second part (`tools/playtest/situations-blind2.mjs`, run with everything else or alone with
`blind2` as the fourth word) starts a fresh game and photographs what those players met: the station tool at a works
that a station already serves, seen from far away and close (what the place would serve, the ground tint, the reach
rings), the train card for a halt of the player's own, the train form with a list in focus and Enter pressed (the key
notes the number of trains before and after), a train bought without a line, the adviser seventy days later, and in
the Rhine valley a line drawn by hand while drawing, as a draft, after "adapt to the ground" and drawn a second time.

A judge is a fresh agent that gets only the pictures and `TASK.md` (see playtest/audit1): "You have never
seen this game. What is going on, what is the one thing you do next and where do you click, what do you
need to know that the picture does not tell you, how sure are you (1-5)?" No repository, no page text, no
other pictures as context. One judge per region.

Read the result as numbers first: pictures marked STUCK, pictures with trust 1-2, and the judge's five
worst. Audit 1 (2026-12-31): Norway 6 of 34 unsure, Rhine 9 of 34. Audit 2 after fixes: Norway 4, Rhine 9.

## 2. Blind play (whole games)

`node tools/playtest/hands.mjs <folder> [port] [url]` holds one browser and offers only what a person has:
`/look`, `/click`, `/drag`, `/wheel`, `/key`, `/type`, `/wait`. It returns the path of a screenshot and
nothing else: no page text, no element names, no game state. `/sleep?days=` passes game time and is refused
until a train exists. Every action goes to `actions.log`, so hesitation and misclicks are counted by the
examiner, not reported by the tester.

Brief for a blind player: a goal and a persona, nothing else. "You bought this game. Build a railway that
earns money. Stop when you would stop as a person." No menu names, no town names, no order of steps, no
target such as "three stations". Tools allowed: curl to the hands server, Read on its screenshots, Write
for notes. Rules for the player: say before each action what you expect to happen; when the result differs,
note it; after two failed tries at the same thing write "a person would give up here" and say what you
would have needed; do not read the repository.

One player at a time. Vary the persona between runs: impatient, careful with money, never played a
management game, does things in the wrong order on purpose.

## 3. A finding is closed only by a second look

A finding is fixed when a fresh judge or player meets the same situation again and goes on without
hesitation. Rewording a message is not a fix until that has happened. Keep the before and after numbers.

## 4. What the examiner must not do

Do not put the answer into the brief. Do not let a tester use page selectors, text dumps or the test probe
to act. Do not run several browser players at once on the owner's laptop: they starve each other and the
timings become meaningless.
