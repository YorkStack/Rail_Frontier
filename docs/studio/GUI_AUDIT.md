# Rail Frontier: interface audit and redesign spec

Captured 2026-12-25 from `http://127.0.0.1:5173`, German UI, 100% UI scale, headless Chrome.
Screenshots are in `studio/gui/`, named `<width>-<nn>-<state>.png`. Capture scripts: `rf/artifacts/studio/gui/shot.ts` and `probe.ts`.

**Coverage.** 1440×900 and 1210×900 ran the whole guided game to first revenue, plus finance and game menu. 390×844 was captured up to the bought train and finance; no running train at that size. The menu's "Continue" state, 125/150% scale, true station and track rejection states, and the Arizona page were not captured. Contrast ratios are computed from CSS colours. For text on translucent panels they assume a dark green backdrop, so treat them as approximate there.

**Verdict.** The identity is good and the guided flow works. Three things hold it back: panels take too much of the world, several texts were left at 7 to 10 px, and success is reported by a grey toast. The main menu also hides its start button below the fold.

## 1. Findings

Screen area covered by HUD, from measured bounding boxes (union approximated by sum, overlaps ignored):

| State | 1440×900 | 1210×900 | 390×844 |
|---|---|---|---|
| Fresh guided HUD | ~22% | ~26% | not measured |
| Station panel open | ~37% | ~44% | ~80% |

### P1: fix first

| # | Finding | Evidence |
|---|---|---|
| 1 | **Every side panel is stretched to full height**, 390×687 px, whatever it contains. Town, overlays and track start are one third to half empty. The cause is `top` plus `bottom` on `.floating-panel`. | `1210-07-town-card`, `1210-08-overlays`, `1210-11-track-start` |
| 2 | **The tutorial card and the tool panel show two instructions and two gold buttons at once.** With the station panel open, the card still says "Öffne Bahnhöfe" and offers "Bahnhofsplanung öffnen". At 1210 only about 430 px of world remain between them. | `1210-09-station-panel-1`, `1210-14-office-buy` |
| 3 | **The menu's start button is at or below the fold.** At 1440 it is cut off at y=829, at 390 it is off screen. Starting takes scroll, click, scroll, click. | `1440-01-menu-top`, `390-01-menu-top`, `1440-05-new-game-options` |
| 4 | **The menu does not sell the game.** No train, track or station is visible. The hero is an empty hill with a sawtooth cliff, region cards are radio buttons without pictures, and choosing "Mittelrhein" still shows Norway. | `1440-01-menu-top`, `1210-23-menu-rhine` |
| 5 | **First revenue, the payoff of the whole tutorial, is a grey two-line toast.** It covers "Kartenebenen", and money shows no income tick. | `1210-18b-after-revenue`, `1440-18-first-revenue` |
| 6 | **Unreadable small text.** Town metrics labels 7 px (4.3:1), overlay names 10 px and descriptions 8 px (3.5 to 4.3:1), "Spielstand importieren" 8 px at 1.1:1, "Neuer Spielstand" 2.5:1. | `1210-07-town-card`, `1210-08-overlays`, `1210-04-saves-empty` |
| 7 | **The active toolbar icon disappears**: pale green on gold, 1.14:1. | `1210-12-track-proposal`, `390-09-station-panel-1` |
| 8 | **The railway office is a form.** Buying the first train means five dropdowns, four of them truncated. The buy button is below the fold (content 1480 px in 687 px). The step label "Zug zusammenstellen" collides with step 2. | `1210-14-office-buy`, `390-14-office-buy` |
| 9 | **On phones the panel hides the map** (366 of 390 px wide, 553 px high), so drawing a track is impossible while the planner is open. Only the "Von/Nach" list works. | `390-11-track-start`, `390-12-track-proposal` |

### P2

| # | Finding | Evidence |
|---|---|---|
| 10 | **"Betrieb" opens on electrification.** Cash, revenue and result sit below 2117 px of content, and the metrics grid is cut off at the right edge. | `1210-19-finance`, `1210-20-finance-scrolled` |
| 11 | **The ledger shows rows of "−0 NOK Train running cost".** Sub-unit costs round to zero and bury the first fare. | `1210-20-finance-scrolled` |
| 12 | **Mixed German and English**: "catchment", "stored", "cost 0 NOK · result", "idle", "maintenance", "activity", "Northern Line · Day 1", "Sundvik Sawmill", "Terrain data". | `1210-16-office-running`, `1210-19-finance`, `1210-22-credits` |
| 13 | **Camera controls are not taught in the HUD.** The hint line `.world-caption` is `display:none`. What remains is a line in settings and one in the track planner. WASD, R, F and Space are never mentioned. | `1440-06b-hud-settled`, `1440-03-settings` |
| 14 | **Unicode glyphs as icons** (⌑ ⌁ ▰ ▤ ⌖ ◉). Tracks look like lightning, trains like a parallelogram. Rendering depends on the system font. | `1440-06b-hud-settled` |
| 15 | **The ⌘ button opens an English developer panel** in the most prominent corner, and the panel has no close button. | `1210-30-diagnostics` |
| 16 | **Empty states look broken**: blank "Kaufen in" and "Bahnhof" selects; "Oberleitung bauen" looks fully enabled with no line. | `1210-27-office-empty`, `1210-29-finance-empty` |
| 17 | **Goals disappear while a panel is open**, and "Siedlungen verbinden" stays 0/2 after the track is built because objectives are evaluated only when time runs. | `1440-13-track-built`, `1210-14-office-buy` |
| 18 | **Toasts collide** with the tutorial action (390), camera buttons and panels, and cover the menu's facts row at start. | `390-10-station-built-2`, `1210-19-finance`, `1210-01-menu-top` |
| 19 | **Map labels overlap** ("SUNDVIK" under "SUNDVIK SAWMILL") and run beneath the town list. | `1210-14-office-buy`, `1440-13-track-built` |
| 20 | **The town card lists nine equal statistics** and its gold action only moves the camera. The useful next step is "Bahnhof hier bauen". | `1210-07-town-card` |
| 21 | **The left vignette darkens a third of the world** (`#152f27c9` at the edge) although only the small town list needs it. | `1440-17-running` |

### P3

| # | Finding | Evidence |
|---|---|---|
| 22 | Buttons mix styles: uppercase tracked "BAHNHOF BAUEN", sentence case "Für 524.331 NOK bauen", radii of 0, 3, 4 and 5 px. | `1210-09-station-panel-1`, `1210-12-track-proposal` |
| 23 | The close "×" is about 7 px inside a 44 px target. | `1210-07-town-card` |
| 24 | The station panel always says "Beginne mit einem Bahnhof.", even for the second station. | `1210-09-station-panel-2` |
| 25 | Browser-default blue link on dark green in the credits. | `1210-22-credits` |
| 26 | The track panel repeats itself: price three times, and "Vergleichspreis" explains nothing. | `1210-12-track-proposal` |
| 27 | While paused, the water stands still because its shader time follows the simulation tick. The whole building phase looks frozen. This one belongs to the graphics team. | `fjord-renderer.ts` `update()` |

## 2. Redesign spec

Files: **CSS** = `src/ui/game-shell.css` (loaded overrides) and `src/ui/study.css`; **DOM** = template in `src/main.ts` lines 63 to 252; **i18n** = `src/i18n/locales/*.json`.
Keep all existing IDs and English accessible names, because the Playwright specs select by them.

### (a) HUD layout

```
┌ brand · towns ▾ ────── money · date ────── [Speichern] [Menü] ┐
│                                                  goal chip    │
│                     WORLD                      context panel  │
│                                               (content height)│
│ guide strip (one line + action)                               │
└ [Bahnhof][Gleise][Züge][Firma]   [camera ×3]   [⏸ 1× 2× 4× 8×]┘
```

| Region | 1440 px | 1210 px | ≤ 800 px |
|---|---|---|---|
| Top bar `.masthead` | 44 px high; cash moves here from `.company-strip` | same, brand mark only | cash and menu icon only |
| Context panel `.floating-panel` | width 352, max-height `min(620px, …)`, **height auto** | width 320, max-height 560 | bottom sheet, max 45dvh, full width |
| Guide `#tutorial-card` | 340 wide, max 180 high | 300 wide | one line above the toolbar |
| Goals `.objective-card` | 220 wide, next goal only | chip "Ziel 1/3", expands on click | chip in top bar |
| Towns `.field-notes` | list, 200 wide | button "Orte" with popover | hidden, as today |
| Tools `.control-deck` | bottom left, 52 px high | same | 4 icons with label, 64 px high |
| Camera `.view-controls` | icon buttons right of the tools | same | icons above the toolbar |

Target: with a panel open, HUD covers at most 25% at 1440, 30% at 1210 and 55% at 390.

Collapse rules:
1. One gold button on screen. While a tool panel is open, add `body.tool-open`; the guide shrinks to step number and title and hides `.tutorial-actions`.
2. The panel body scrolls; title and purchase bar stay fixed. `#station-planner` and `#planner` already do this. Give `#operations-panel` the same structure.
3. On phones, once a start is chosen in the planner, collapse the sheet to its purchase bar so the map is free for drawing.
4. Opening a panel shifts the camera target by half the panel width, so the selected object stays visible.

```css
.floating-panel,#planner{bottom:auto;height:auto;width:min(calc(352px*var(--ui-scale)),calc(100vw - 48px));
  max-height:min(620px,calc(100dvh - var(--clock-deck-height,84px) - 120px));padding:18px 20px}
@media(min-width:801px) and (max-width:1300px){.floating-panel,#planner{width:calc(320px*var(--ui-scale));max-height:min(560px,calc(100dvh - var(--clock-deck-height,84px) - 120px))}}
body.tool-open #tutorial-card :is(.tutorial-actions,#tutorial-instruction,#tutorial-hint-copy){display:none}
.build-tools .icon-button[aria-expanded=true] span{color:inherit}
```
Place these after the existing `min-width:801px` rule in `game-shell.css`, which sets `bottom` and `max-height` again.

| Item | Selectors / files | Effort |
|---|---|---|
| Content-height panels, new widths | `.floating-panel`, `#planner` (CSS) | S |
| Guide strip and `tool-open` class | `#tutorial-card`; `toggleStation`, `togglePlanner`, `toggleOperations`, `toggleContext`, `toggleOverlays` | S |
| Active icon colour | `.build-tools .icon-button[aria-expanded=true] span` | S |
| Cash and date in the top bar, goal chip | `.company-strip`, `.objective-card`, `.masthead` (DOM, CSS) | M |
| Phone bottom sheet | `@media(max-width:800px)`, `route-planner-controller.ts` | M |
| Camera offset for panels | `fjord-renderer.ts` `focus()`, `followTrain()` | M |
| Lighter vignette (limit to top and bottom 90 px) | `.vignette` | S |
| Label collisions: hide the industry label when it overlaps a town | label loop in `frame()` | M |

### (b) Design tokens

`--ink`, `--muted`, `--gold`, `--panel`, `--line`, `--ease`, `--ui-scale` exist in `study.css :root`. The deck heights are set from `main.ts`. Everything marked new replaces hard-coded values.

| Token | Value | Status / use |
|---|---|---|
| `--ink` | `#eef0de` | exists; primary text |
| `--muted` | `#b9c8b5` | exists; secondary text. Replaces `#91a596`, `#75867d`, `#8fa397` |
| `--gold` | `#e0c58d` | exists; one primary action, active state |
| `--on-gold` | `#20372d` | new; text and icons on gold |
| `--panel` | `#263d34` | exists; replaces `#243e33`, `#21392f`, `#203a30` |
| `--panel-sunk` | `#1b342a` | new; inputs, inset areas |
| `--panel-raised` | `#304e3f` | new; secondary buttons |
| `--line` | `#b7c5ad35` | exists; dividers only |
| `--line-strong` | `#8fa58c` | new; control borders. Check 3:1 in place |
| `--good` / `--bad` | `#d3dc9d` / `#f0a188` | new names for colours already in use |
| `--r-s` / `--r-m` | 4 px / 8 px | new; controls / panels |
| `--s-1…5` | 4, 8, 12, 16, 24 px | new; spacing |
| `--t-meta` | 12 px | new; smallest size anywhere, never instructions |
| `--t-small` / `--t-body` | 14 / 16 px | new; labels / body and buttons |
| `--t-title` / `--t-hero` | 22 / `clamp(40px,4.5vw,62px)` | new; Libre Caslon, one per panel |

Multiply type tokens by `--ui-scale`. Three button classes are enough: `.btn-primary` (gold), `.btn-secondary` (raised), `.btn-quiet` (text). All use sentence case, 44 px minimum height, `--r-s`. Disabled means `--panel-raised` with `--muted` text plus a reason line, instead of faded gold. Effort M. The text-size fixes alone (`.context-metrics`, `.overlay-options`, `.archive-tools`, `.import-save`, `.new-save-slot label`, `.setting-row button`, `#tutorial-hint-copy`) are S.

### (c) Inline SVG icons

New file `src/ui/icons.ts` exporting `icon(name): string`. 24×24 viewBox, `fill:none`, `stroke:currentColor`, width 1.75, round caps, `aria-hidden="true"`. Check that `setHtml` keeps SVG; the brand mark already passes through it. Effort M.

| Name | Depicts | Replaces |
|---|---|---|
| `station` | gabled station house beside a platform edge | ⌑ |
| `track` | two rails curving away with four sleepers | ⌁ |
| `train` | steam locomotive, side view, chimney and two wheels | ▰ |
| `company` | open ledger with a rising line | ▤ |
| `overview` | folded map with a pin | ⌖ |
| `follow` | locomotive inside four viewfinder corners | ▰ in the camera group |
| `layers` | three stacked sheets | ◉ |
| `help` | question mark in a circle | new |
| `menu`, `save`, `close` | three lines; tray with arrow; cross at 18 px | text, ×  |
| `pause`, `play` | bars; triangle | Ⅱ |
| `undo`, `redo`, `rotate-left`, `rotate-right` | curved arrows | text, ↶ ↷ |
| `coin`, `passenger`, `mail`, `goods` | coin; head and shoulders; envelope; crate | metric labels |
| `bridge`, `tunnel`, `grade` | arch; portal; wedge with arrow | track proposal facts |
| `check`, `lock`, `warning` | tick; padlock; triangle | ✓, stages, errors |

### (d) Main menu and hero

1. **One screen without scrolling at 1210×900.** Order: brand, title, one sentence, primary action, region cards. Remove `.campaign-facts` (it repeats the card) and reduce `#region-description` to one line. Selectors: `.menu-stage`, `.campaign-facts`. **S**
2. **One click to play.** First visit: gold "Geführt starten" calls `#new-game`'s handler directly; "Frei spielen" and "Bauschule" are secondary. Returning player: gold "Weiterspielen" with company name and date. Keep `#choose-new-game` working or update the specs that click it. **M**
3. **Hero with a train.** Show a fixed camera on a station with track, bridge and a moving train, framed in the right 45%. Cheapest route: a pre-rendered in-game image per region, about 1920×1080 WebP, as background of `.main-menu`. A live diorama can follow. The image must be original and go through the asset pipeline. **M** for images, **L** for live.
4. **Region cards as pictures.** 16:10 image on top, name, one line, badge "Empfohlen für den Anfang" on Norway. Hide the radio visually but keep it focusable. Selecting a card swaps the hero. `.region-picker`. **M**
5. **Narrower scrim.** Column 520 px instead of 660, gradient finished at 55% width. `.main-menu`. **S**
6. Move Arizona from the region picker to the credits or a "Landschaften" link, since it is not playable. **S**
7. Suppress the start toast while the menu is open: check `#main-menu` before the last `toast()` in setup. **S**

### (e) Beginner presentation

Add `data-experience="beginner|full"` on `<html>`, stored with `preferences.ts`. Guided games start as beginner, free play as full. First revenue offers the switch; settings can change it at any time. This only hides controls and must not touch simulation rules.

| Area | Beginner sees | Behind "Mehr" |
|---|---|---|
| Toolbar | all four tools; later ones marked "Als Nächstes" but still usable | nothing |
| Station | map preview, rotate left/right, price, build | type, degree slider, "Ausrichten auf Ort", tips |
| Track | start, target, recommended route with price, build | alternatives, track class, engineering profile, redo |
| Buy train | one card: picture, "Dampflok mit 2 Reisewagen", price, seats, "Kaufen" | locomotive, wagon type, count, freight |
| Line | "Sundvik ⇄ Granli" and one button "Linie starten" | stop order, loop, assigning existing trains |
| Company | cash, this month's result, passengers, last fare | electrification, upgrades, industries, full ledger |
| Town card | inhabitants, waiting passengers, connected yes/no, "Bahnhof hier bauen" | the other six values |
| Top right | save, menu | ⌘ moves to settings or `?debug=1` |

"Linie starten" dispatches the existing `createRoute` and `assignRoute` commands in sequence. If the second fails, show its reason and keep the created line. Effort: station, track and town **S** each; train card and one-button line **M** each; company overview tab **M**. Selectors: `#station-planner`, `#planner`, `#purchase-train`, `#create-route`, `#assign-route`, `#operations-panel[data-mode=office]`, `#context-metrics`.

### (f) Micro-feedback

| Item | Behaviour | Where | Effort |
|---|---|---|---|
| Toasts | Top centre under the bar, max 420 px, icon plus one line, max two stacked, 4 s; errors stay 8 s. Never over a panel or button. | `#toast`, `toast()` | S |
| Step done | Guide shows a gold tick and the finished step for 1.2 s, then the next step slides in. Progress as seven small sleepers. | `renderTutorial()` | S |
| Goal done | Banner "Ziel erreicht: Siedlungen verbunden", goal row fills gold, 3 s. Compare with the previous snapshot; do not fire when loading a save. | `updateObjectives()` | M |
| First revenue | Centred card, not a modal: "Deine ersten Fahrgäste sind da!", passengers, fare earned, buttons "Weiterfahren" and "Nächste Strecke planen". | replaces the completion toast | M |
| Money | On change, `+1.188 NOK` rises beside cash for 900 ms, green or coral. Group changes under 1 s and skip amounts that round to 0. | `#cash`, frame loop | S |
| Fare in the world | "+… NOK" floats over the station on delivery. Use `view.project()` as the labels do. | new overlay layer | M |
| Build | Gold ring pulses once at the new station or along the new track. | `fjord-renderer.ts` | M |
| Ledger | Sum running costs per day and type; no "−0 NOK" rows. Presentation only. | `renderOperations()` | S |

`prefers-reduced-motion`: no movement, only a colour change and the text. Keep `role="status"`; announce goals once and leave money ticks out of the live region. No confetti, since it would clash with the calm brand.

### (g) Camera help and first hints

- `#camera-help`: small card at first game start, bottom centre, with three drawn gestures: "Ziehen: drehen", "Rechts ziehen: verschieben", "Mausrad: zoomen". Each ticks off when performed; the card closes after two or on "Verstanden". Store as `railFrontier.cameraHelpSeen` with the other preferences. **M**
- `?` button beside the camera icons and the `?` key reopen it with keys: WASD, R Übersicht, F Zug folgen, Leertaste Pause, Esc schließen. **S**
- Before advertising WASD, make it camera-relative. `fjord-renderer.ts` moves along fixed world axes, so W is not "forward" after rotating. **S**
- Add on-screen zoom + and − and rotate buttons for trackpads and phones. **M**
- One-time hints, one at a time, anchored to the control: tool on step 1, station ring on step 3, speed buttons on step 7. **M**

### German copy

| Now | Proposed |
|---|---|
| Baue den ersten Bahnhof in Sundvik. Öffne „Bahnhöfe“, wähle ebenes Gelände bei Sundvik und drehe den Bahnsteig in Richtung Granli. Das Spiel pausiert während des Baus. | **Dein erster Bahnhof.** Klicke auf eine ebene Stelle bei Sundvik. |
| Gold zeigt die Bahnhofsvorschau. Platziere den Bahnsteig nahe den Häusern … | Klicke in die Landschaft, um den Bahnhof zu verschieben. |
| Baubereit · 25.000 NOK (davon 0 NOK Erdarbeiten) | Passt! 25.000 NOK (Erdarbeiten nur nennen, wenn größer 0) |
| BAHNHOF BAUEN | Für 25.000 NOK bauen |
| Gestrichelte Linie ziehen: Weg ändern. Die farbige Strecke wird gebaut. | Zieh an der Linie, um den Weg zu ändern. |
| Zug 45 · idle / Linie 47 | Zug 1 · wartet / Sundvik ⇄ Granli |
| Einführung abgeschlossen. Du kannst deine Gesellschaft jetzt frei weiterspielen und speichern. | Deine ersten Fahrgäste sind da! |
| Betrieb (toolbar) | Firma (separates it from "Züge & Linien") |

Also translate the strings in finding 12. A test that lists German-mode DOM text missing from `de.json` would catch regressions. Effort **S**; numbering trains and lines for display is **M**.

### Suggested order

1. **Quick fixes, all S:** panel height and width, active icon, text sizes, `tool-open`, toast position, ⌘ hidden, copy, vignette.
2. **First ten minutes:** menu in one screen, train card, one-button line, first-revenue card, camera help.
3. **Polish:** icons, tokens and buttons, company overview, region images, phone sheet.

After each stage rerun `shot.ts` and look at the images. The DOM changes will affect at least `tutorial`, `menu`, `passenger` and `ux-*` specs.

## 3. Keep

- **Palette and type.** Forest green, brass and Libre Caslon titles look distinctive and calm (`1440-21-game-dialog`).
- **Station preview**: gold platform, rings at the rail ends and the dashed path to the town explain themselves (`1210-09-station-panel-1`).
- **Track planning on the map**: labelled start and target, draggable handle, and a build button that contains the price (`1210-12-track-proposal`).
- **List alternatives to map clicks** ("Von: Sundvik"), which also rescue the phone layout.
- **The seven real steps.** The guide reacts to actual game state and moves the camera to the right town.
- **Follow camera.** Train and station up close are the best pictures in the game (`1440-17-running`, `1440-18-first-revenue`). Use them in the menu.
- **Pause while building**, one panel at a time, and Escape closing the current tool first.
- **Accessibility base**: focus rings, 44 px targets, UI scale up to 150%, status in words as well as colour.
- **Game menu dialog**: three clear choices and the last save time.
- **Consist preview** with little coloured coaches. It should become the centre of the train card.
