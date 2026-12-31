# Pocket Tennis 2: how it was made and how to change it

Written 26 December 2026. Pocket Tennis 2 is a copy of Pocket Tennis (version 1) with its own page and files.

- Pocket Tennis 2: https://claude.ai/artifact/2qv6TrGnZCUrHkbF5rWZaZ
- Pocket Tennis (version 1): https://claude.ai/artifact/SQaN4nLNiYXQWbx8MWMFKh

## What Jeffrey asked for, and what was done

| Request | Result |
| --- | --- |
| Play on iPhone, keep each player's own movement and accurate physics | Rebuilt as a web game, using the motion clips and pictures from Jeffrey's own copy of the PC game |
| Six men: Federer, Nadal, Djokovic, Alcaraz, Sinner, Wawrinka. Grand Slam courts only | Done |
| Joystick on the left, few buttons on the right. "power = how long top spin is pressed". Drop shot and lob = slice with the stick down | Two buttons: Topspin and Slice. Slice with stick down is a lob when the opponent is near the net, otherwise a drop shot |
| Laptop: "Wasd for shots (lob/slice/topspin/power)" | W lob, A slice, S topspin, D flat (was power), arrows move and aim, P pause |
| Remove the hint box | On-screen text kept minimal |
| Wimbledon all white | Outfit colours are locked there |
| Defaults | Pro, One set, Real time, Runs to the ball |
| Legend is too hard, add a level | Elite sits between Pro and Legend (Champion in version 1) |
| Buttons too big and distracting | Smaller and see-through |
| "copy the current version ... enhance everything" | Version 2: new animation, 3D stadiums, lighting, replays, line review, spin-dependent drag, wind, clay slides, light fatigue |
| "put back the 2D courts" or a switch | Photo courts are the default. Photo court / 3D stadium switch on the Court page and in Pause |
| Accurate rackets, black Wilson for Federer | Each racket is painted from that player's own picture |
| Federer's headband too thick | Slimmed for Federer and Nadal |
| Replays: "Want more" | Every point / Highlights / Off in Settings |
| Strings too black and too thick | Thinner, 16 by 19, and they fade to grey at a distance |
| Alcaraz: hook on soft forehands, across the body on hard ones, with no flash | Since the Topspin and Flat split: hook on Topspin, across the body on Flat |
| Can't volley when rushing the net | See "Net play" |
| Half volley, "a skill that Federer often uses" | Added to version 2. See "Half volley" |
| Highlights like real TV: TV, behind-player or opponent-side view, winner plus 1-2 shots before | See "Highlights" |
| "I chose 2D courts, but the replay went to 3D court" | Replays now stay on the photo. See "Highlights" |
| More 2D courts: Laver Cup, Indian Wells | Added. See "Courts" |
| "player dont stand still when waiting for the ball ... small split steps" | Added. See "Footwork while waiting" |
| "federer's slice flew lower and considerably quicker" | Own slice for Federer. See "Federer's slice" |
| "I can't do lobs", and "allow change of shots, only take the final choice as final" | Double tap Slice for a lob; the last button wins. See "Choosing the shot" |
| "Please split Topspin and Flat": topspin stays topspin, Flat fast and risky, computer by the same rules, Alcaraz across the body on Flat | Third touch button, Flat. See "Topspin and Flat" |
| "Indian well court have 2 black side on the screen, maybe can zoom in?" | Photo courts now fill wide screens. See "Photo courts on wide screens" |
| "Sinner always hit some loopy ball (like lob) ... but I'm on baseland" | Fixed. See "Computer on the run" |
| "Laver cup replay the court seems off" | Fixed. See "Highlights", last line |

## Files

Everything is in the project's files under `pocket-tennis-2/`.

- `source/index.html`, `style.css`: page, menus and buttons
- `source/sim.js`: rules, ball flight, footwork, computer players, difficulty
- `source/figure.js`: bodies, animation, rackets, headbands
- `source/game.js`: drawing, cameras, controls, replays, settings
- `source/arena.js`: 3D stadiums and photo courts
- `source/sound.js`: sounds
- `tools/`: test scripts
- `tennis-data.bin`: motion clips, player pictures and settings from Jeffrey's copy of the game. Loaded once on each device and never put on the page, because of the game's licence. For the same reason the game's program was not taken apart.

There is no build step. Edit the files in `source/` and update the page with the changed ones.

## Settings worth knowing

- `sim.js`, `LEVELS`: each level's speed, reaction, aim and errors
- `sim.js`, `ACCEL`: running acceleration (9.5 m/s2)
- `sim.js`, `FOLLOW`: length of the follow-through (0.85 s)
- `sim.js`, `finish()`: Alcaraz's two forehands
- `figure.js`, `BAND`: headband heights
- `figure.js`, `strings()`: string count and thickness
- `game.js`, the `cfg.rp` line: which points get a replay

## Net play (26 December 2026)

Volleys used to be allowed only when the ball was within 8.5 m of the net. A player who let go of the stick ran back to the baseline, and the game ignored running speed when it planned a volley, so reachable balls were missed. Now, for the person playing:

- a volley is possible from anywhere inside the baseline when coming forward or already at the net
- letting go of the stick inside about 9.5 m keeps the player at the net
- a stroke button held before the opponent hits still counts
- volleys get a lunge and slightly longer reach

Version 1 has the same net play changes.

## Half volley (26 December 2026, version 2 only)

Chosen automatically when the ball lands at a player's feet while coming forward, or when there is no time to wait for a normal bounce. The computer players can use it too. The ball is met within 0.13 s of its bounce with a short, slow block and bent knees.

- Topspin: about 85 km/h, using the other player's pace
- Slice: about 65 to 70 km/h
- Slice with the stick down: about 50 km/h, a drop shot, or a lob when the opponent is near the net
- Skill comes from each player's volley ratings (70%) and drop shot rating (30%)

In `sim.js`: `HALF` (time after the bounce), `BLOCK` (swing speed), `touch()` (skill). `tools/hshot.mjs` draws one, frame by frame.

## Highlights (26 December 2026, version 2 only)

A replay follows the player who won the point: that player's last shot, plus up to two shots before it. It lasts about 9 seconds and slows down at the winning shot. A tap skips it. Each replay uses one of three angles, in shuffled order: the TV camera, behind the point winner, or behind the opponent.

On photo courts all three angles use the photo. For the two low ones it is thrown back from where it was taken onto the ground, the walls and upright cut-outs of whatever stands on the court (`photoStage()` and `PLAN` in `arena.js`). From the far end the same photo is turned round. A new photo court needs its own `PLAN` entry, measured on a 960 x 540 copy of the picture.

In `game.js`: `ANGLES`, `startReplay()` (which shots), `playReplay()` (speed and cameras), `walk()` (into and out of the photo). `tools/tvrep.mjs` makes a filmstrip of one angle. `tools/repswitch.mjs` leaves a replay in every way and checks that the match view comes back.

- The replay court must be built from the picture's own size (naturalWidth), not the size it is shown at. Using the shown size cropped the photo to its top left corner, on any photo court, depending on loading order. `tools/walkshot.mjs` forces that order.

## Footwork while waiting (26 December 2026, version 2 only)
All in `figure.js`, `show()`. It only changes how players look: running speed, reach and difficulty are untouched.
- Split step: knees load 0.30 s before the opponent's contact, feet leave the ground at 0.13 s before, land wide at 0.12 s after, then push off. Smaller when already running.
- Waiting: small alternating steps, about 4 a second, quicker once the ball is on its way. `light` is how much, `quick` how fast.
- Still only when set and loading the stroke (last 0.4 s or so before contact).
- In a rally the waiting pose is tall (`tall`); the deep crouch is kept for returning serve.
- Checks: `tools/wait.mjs` (time spent standing still, filmstrip) and `tools/trace.mjs` (hip and foot heights).

## Federer's slice (26 December 2026, version 2 only)
`OWN` in `sim.js` holds a player's own version of a stroke; only Federer's slice is in it. Before: 80 km/h, 1.89 m at the net, bounce 0.79 m. First change: 98 km/h, which Jeffrey asked to check ("Is it too quick?"). Then 81 to 96 km/h, but a tap floated at 1.80 m and Jeffrey wrote "Just make it lower and close to the net. Slice can go quicker only when slice button is pressed long". Now, on a hard court: tap 85 km/h (1.26 m at the net, bounce 0.56 m), normal hold 92 km/h (1.13 m), full hold 95 km/h (1.12 m). A tap also lands shorter, which is what keeps it low; `deep` is the length a hold adds. `hard` is the speed a full hold adds. No published speed for Federer's slice was found; the nearest are his average backhand, 97 km/h (gantnews.com, 2016), and about 80 km/h for a classic pro slice (John Yandell, quoted at tennislabjournal.com). Spin follows the measured 3,700 rpm average (tennisplayer.net, The Modern Pro Slice). Check with `tools/slice.mjs`.

## Choosing the shot (26 December 2026, version 2 only)
All in `sim.js`, `press()` and `reswing()`.
- The last button pressed is the shot, before or after the opponent hits and right up to contact. Its power builds from its own press. With more than 0.26 s left the arm changes to the new stroke; later than that only the ball changes.
- Two Slice presses within 0.4 s make a lob, on touch and on the A key. W is still a lob on a keyboard.
- Letting go of an earlier button no longer releases the newer one (`game.js`). A ring round Slice shows its hold.
- Topspin and Flat share their power (Jeffrey: "change to sliding from top spin button to flat button valid to be a flat shot? And the power accumulates too"). Sliding the held thumb from one to the other changes the shot and keeps the power, also on the serve (`game.js`, `slide()`; `sim.js`, `press()`). On a keyboard, press D while still holding S. Sliding to Slice does nothing. Check: `tools/slide.mjs`.
- Checks: `tools/change.mjs` (order and timing of presses), `tools/tap.mjs` (real touch and key events), `tools/swap.mjs` (how a change looks).

## Topspin and Flat (26 December 2026, version 2 only)
In the code Flat is still called `power`. The numbers are at the top of `sim.js`: `HOLD`, `FLAT`, `RUSH`, `CPU`.
- Topspin (`shotFor`): a hold adds 900 rpm, height and depth, and 1.5 m/s. A full hold carries a small risk (about 2 to 6% misses when set).
- Flat: a hold adds up to 6 m/s. `trouble()` measures a bad moment: late or running, ball under 0.7 m or over 1.35 m, far behind the baseline. Extra speed when set (`FLAT.set`) counts only near or inside the baseline (`FLAT.line`).
- `RUSH`: little time since the other player's shot lowers the quality of the reply, for both players. `HOLD.heavy`: a heavy topspin makes the computer's next shot less accurate. Together they brought rallies back down.
- Computer (`pickStroke`): Flat when set on a short ball; from the baseline more when the ball came slowly or there is a gap.
- Serve: Topspin button = kick serve at any hold, Flat = fast serve.
- Checks: `tools/split.mjs` (same situations, stroke flipped at random), `tools/policy.mjs` and `go.sh` (Jeffrey's own test, from `notes/flat-topspin-test-copy.txt`), `lv.sh`, `flat.mjs` (button, ring, clips, layout pictures).
- Result, points won Topspin / Flat: set on a short ball Medium 92/98, Pro 80/89, Legend 58/64 (small sample); late Pro 42/31, Legend 24/13. Pro rallies 7 to 10 shots.
- Still open: on Medium, hitting Flat from the baseline as well wins less than steady topspin in Jeffrey's own test (47 against 55%).

## Closer to real tennis (26 December 2026, version 2 only)
Jeffrey: "The top spin is really a bit too slow. I'm wondering is the person height/ legs length/ running distance vs court length ratio accurate as compared to real world?"
- Court, net: official sizes. The photo cameras match the painted lines and the people in the photos.
- Players were drawn about 3% too tall (hair and shoes came on top of the listed height). `UNIT` in `figure.js` and the same number in `sim.js` are now 18.25. Sinner is 191 cm (Roland Garros site: 6 ft 3), set in `game.js`.
- Hip joint about 53% of height. Top running speed about 20 to 22 km/h and 17 to 21 m per point (`tools/dist.mjs`); Djokovic and Nadal ran 17 to 18 m per point in the 2012 Melbourne final, at over 20 km/h (PMC3995216). A typical point is given as 8 to 12 m, about 3 m a shot; the game has about 4.
- Topspin: full hold 110 to about 120 km/h (118 to 125). Real: top ten average forehand 122 (tennisplayer.net 2023), Alcaraz 130, Sinner 125 (puntodebreak 2025). `HOLD.top`, `HOLD.topV`, `HOLD.low` (lower over the net).
- `WEAK`: a stretched or rushed reply drops short, for both players. `CPU.go/open/wide`: the computer goes for the open side near the line. `HUMAN.react`: 0.2 s before your player runs.
- Rally winners (scripted Alcaraz against Sinner, mixing shots): Pro about 1 in 3 points, Legend 3 in 10 with the computer hitting about 17% (was 2%). Rallies: Pro about 6 to 7, Legend 8 to 9. Real average about 4 to 4.7 for these six (Tennis Abstract).
- Points won by the same script: Medium 92, Pro 82, Legend 56 (before: 90, 75, 50).

## Flat that stays in (27 December 2026, version 2 only)
Jeffrey: "During rally, flat stroke always goes to the net or out even good positioning and non aggressive targeting". The script used for tuning (`split.mjs`) pressed early and stood still, so it hid the problem. `tools/touch.mjs` plays like a thumb: reacts late, steers with the stick, presses about 0.7 s before contact, holds, aims with the same stick. Tune strokes with it as well as with `split.mjs`.
- Causes: standing behind the baseline (the normal place) counted as trouble twice; needing 0.2 s standing still; stick up aimed 0.9 m from the baseline with a flat, unforgiving path.
- Now (`FLAT`, `trouble()`, `humanAim()`): 0.12 s set is enough, distance hardly adds risk but takes up to 13% pace, stick up aims 1.4 m inside for Flat (1.2 m for Topspin). Topspin also misses less (`HOLD.risk`).
- Legend, Federer v Djokovic, stick well forward, about 1 s or more to prepare and a short run: Flat misses 29% before, 5% after. All flat shots 30% before, 11% after. Aimed close to the sideline when set: 11%.
- Script win rates (mix): Pro 78 to 85, Elite 68, Legend 54 to 54.

## Full point replay (26 December 2026, version 2 only)
Jeffrey: "Gimme an option to watch a full point replay (highlight)". Two ways in: "Full point" at the top of any replay, and "Watch the last point" in the pause menu (any point, even with replays off; the pause menu comes back afterwards, match untouched). It runs at match speed from the serve, slow at the last shot. "Angle" switches between TV, behind the winner and behind the opponent.
- `game.js`: `lp` (last point), `startReplay(full, paused)`, `nextAngle()`, `lastPoint()`. The tape holds about 90 s; a longer point starts later than the serve.
- Check: `tools/fullpoint.mjs`. Keep the pause dialog short: on a phone on its side it only just fits.
- Also fixed: Laver Cup and Indian Wells had no picture on the Court page in the 3D view.

## Far serve in view, and a fair returner (26 December 2026, version 2 only)
- Jeffrey: "Djokovic serve is being cut off due to the zoom". In `photoShot()` (`game.js`), while the far player serves the picture moves down until 3.35 m above the far baseline shows (`REACH`), and steps back only if the near player waits deep; then the sides fade softly. On Roland Garros and Wimbledon the near player's shoes or lower legs can be cut instead. Rallies are unchanged. Check: `tools/farserve.mjs`.
- Jeffrey: "I don't want it to be cheating, like the game knows where I'm serving, but the CPU should just guess or be neutral". The computer never reads the stick. It starts neutral, leans by where earlier serves landed on that side (`lean`), and reads a serve no sooner than 0.2 s after the hit, the same as the human player (Elite and Legend were 0.18 and 0.15 s). Check: `tools/fair.mjs` plays the same point with opposite aims and finds when the computer first moves differently.

## Return position and serve angles (26 December 2026, version 2 only)
Jeffrey: "Why returning serve is on fix location. Serving seems can't aim extreme angle". `SERVE` and `RETURN`, `stand()`, `serveSpot()` in `sim.js`.
- Before: the stick was ignored until the serve was struck, and serve aim stopped 0.5 m from the centre line and 0.55 m inside the sideline, always at the same depth.
- Returning: the stick moves the player while the computer serves, 1.4 to 5.7 m from the centre and 8.5 to 16.4 m from the net. The spot at the moment of the serve is remembered per side (deuce, advantage) for the match.
- Serving: 0.22 m from the centre line to 0.17 m inside the sideline (0.25 m for slice, 0.37 m for flat). Wide serves land shorter; stick up is deeper, stick down shorter. A full wide topspin crosses the baseline at 6.2 m from the centre, was 5.3.
- The computer serves towards the space you leave, leans towards where you keep serving, and steps in 0.7 m on second serves.
- Checks: `tools/serve.mjs` (placement, faults, aces, return spots) and `tools/spot.mjs` (real stick, with pictures).

## Running and turning (26 December 2026, version 2 only)
Jeffrey: "check if the change of direction is real enough, or too easy. Like if u run full speed to left, its harder to change". `TURN` in `sim.js`.
- Before: acceleration already existed (9.5 m/s2 on hard), but stopping and turning had the same grip at any speed. Now push-off fades with speed, grip for stopping and cutting drops towards full speed, and a turn from a sprint costs a planted step of up to 0.2 s. The planner (`planFor`) knows about running the wrong way. Same rules for the computer.
- Hard court, Alcaraz, run left then turn back and pass the start again: full speed 1.13 to 1.41 s, overshoot 1.66 to 2.32 m; half speed 0.57 to 0.73 s; jog 0.28 to 0.43 s.
- 5 m, turn, 5 m back: 2.56 to 2.90 s. German elite juniors aged about 16 to 18 average 3.58 s in a similar test (Volk 2023), so the game is still a little quicker than life.
- Check: `tools/turn.mjs`. `tools/seen.mjs` takes a match picture; the first drawn frame of a test has no players because the pictures are still loading.

## Photo courts on wide screens (26 December 2026, version 2 only)
In `game.js`, `photoShot()`. On a screen wider than the 16:9 photo, the picture grows to the full width, as long as both players still fit at their usual places. Roland Garros is the one that stops just short (about 3% soft edge each side) because its photo is taken from steeper up. The picture slides up and down a little to follow the near player. `under()` fades the buttons while the near player is behind them. Upright phones and laptops are unchanged. Check with `tools/fill.mjs` and `tools/faint.mjs`.

## Computer on the run (26 December 2026, version 2 only)
All in `sim.js`. When stretched, the computer used to lob 15% of the time even with the human on the baseline, and it floated balls picked up right after the bounce. Now (`pickStroke`) a lob from the run needs the human inside 9 m, or a ball almost out of reach (1 in 20); forehands on the run are mostly driven, not sliced. Baseline half volleys by the computer are hit through at about 107 km/h (`tryHit`). To keep the difficulty the same, Elite and Legend lose a little pace and control at full stretch. With a full-power corner hitter on Indian Wells, Sinner's shots over 3 m high fell from 12% to 1%. Full-power check on Legend: 66% before, 64% after. Check with `tools/loopy.mjs`.

## Courts (26 December 2026)

`tennis-data-6-courts.bin` holds six photo courts; `tennis-data.bin` holds the first four and still works. Indian Wells (id 06) is the game folder's own picture, `Data/Court06/Stadium 1/Day`, with the TV channel logo taken off. The game folder has no Laver Cup court, so id 10 is made from the Paris indoor picture (`CustomCourt05/Central`): recoloured, sponsors removed, plain LAVER CUP lettering added.

To add another: `courts/fit.py` finds the camera from the court lines, `courts/make.py` cleans the picture, `tools/add_courts.py` adds it to a data file. Then add its look to `VENUES` and its measurements to `PLAN` in `arena.js`, and its id to the two small lists in `game.js` (air density, hit sounds).

## Before each update

1. `tools/load.mjs`: picks the data file as a person does, reloads and starts a match
2. `tools/simp.sh`: difficulty check for each level
3. `tools/net.mjs`: serve and volley, and rushing the net
4. `tools/flash.mjs`: looks for jumps in a swing
5. `tools/replays.mjs`, `tools/end.mjs`: replays and the end of a match

The scripts expect the working folder `/home/user/pt2` with `src/` and a local copy of three.js in `tools/three/`. They use a simulated browser, so an iPhone still needs a real try.

## Stats, slides, corners and Legend (29 December 2026)
- Stats: `newStats()` in `sim.js`, table in `statRows()` in `game.js`, shown in Pause and at the end, refilled after every point. For each player, points won = own winners + aces + the other's errors + the other's double faults. "Unforced" = missed from a comfortable position (quality above 0.5) and not a return of serve. Serves no longer count as "Fastest shot". Stats are saved with an unfinished match, and the host sends them to the guest. A tiebreak-only match shows its points (7-5), not 1-0.
- Slides: `SLIDE` and `GROUND` in `sim.js`. The old test compared clip names with "fh" and "bh", but the names look like "43/forehand", so it never ran. Now one chance per stroke, only when still running sideways at 3 m/s or more just before contact.
- Corners: `EDGE` in `sim.js`. Spread grows when Topspin (and a little when Flat) is aimed near a line, more when deep, late or running. Aiming about three quarters of the way out stays fairly safe.
- Legend: fewer errors, quicker read, and `CALM`: less bothered by heavy topspin, longer replies when rushed. Running speed and shot speed limits are unchanged, and it still never reads the stick.
- Online: `watch()` in `net.js` sends a beat every 1.5 s. After 6 s of silence the game says "Waiting for opponent", after 30 s (or at once if the other player leaves properly) the match ends with a message.

## Online play between two people (29 December 2026)
Jeffrey, after a match with a friend: "feel that the agility is too harsh, serve is too hard to return, a bit too much errors". 28 of the 65 points were aces. `DUEL` in `sim.js` holds what is eased, online only; solo play and the computer levels do not use it.
- Main cause: while the stick was still held, the returner ran where it pointed and not to the serve. Online (with automatic footwork) the player now goes to the serve whatever the stick does; the stick still aims once a button is pressed.
- Also: serves 4% slower, a quicker first step, turning from speed costs about half as much, a little less spread.
- Jeffrey: "we tried to guess right or left before the serve happens". `lean`: once the server has started, moving to a side is a lean (2.4 m/s at most). `guess`, `save`: while returning, turning back costs nothing extra and grip is higher, so a wrong guess can often be saved. A right guess still helps. Check: `GUESS=.35` with `duel.mjs`.
- Check: `duel.mjs` (two thumb-like players, `SX=1` for big serves at the lines). Match speed online is fixed at 0.92 (`pace()` in `game.js`).

## Fixed picture on photo courts (29 December 2026)
Jeffrey: "the game zooms in and out depending on my player's position, sometimes the CPU player is cut off. maybe just fix the camera zoom?" In `photoShot()` (`game.js`) the size and place of the photo now depend only on the court and the screen. This replaces the sliding and stepping back described under "Photo courts on wide screens" and "Far serve in view". The far player is always whole, racket and toss included. On long phone screens some courts leave soft edges at the sides (most on Roland Garros). The match intro and replays still move. Check: `camfix.mjs`.

### Painted sides for Roland Garros and Wimbledon
With the picture size fixed, these two photos cover only 82% and 86% of a wide phone screen. `sides-01.webp` and `sides-02.webp` hold what lies beyond each side: 264 px left and right of the 1920 px photo, plus 48 px that fade out over it, both strips in one file. They were made with Canva's image generator from the court photo, lined up with the photo by matching features (1 to 3 px off), and matched in colour row by row. The photo itself is untouched. `photoShot()` moves the strips with the photo; if a file does not load, the edges fade into the blurred background as on the other courts. Replays from the low cameras still use the photo alone. To add a court: make the file and add its id to `SIDED` in game.js.

## Look revamp (29 December 2026)
Jeffrey asked for players and match feel at the level of Tiebreak, FIFA and NBA, keeping the strokes and serves as they are. Game speed and ball flight are unchanged (time between shots matches TV at Real time).
- Players: the original models. New modelled bodies were built and tried, and Jeffrey chose the old ones ("Use back the old model", 30 December 2026), so do not swap the player models again without asking.
- Footwork: `footwork.js`. Planted steps, shuffles, split step and recovery; forehands and backhands in open, neutral or closed stance depending on how the player arrives. Feet slide less than half as much as before.
- Legs (30 December 2026, Jeffrey: "The legs were sometimes twisted"): a planted foot used to keep a fixed angle while the knee pointed elsewhere, up to 100 degrees apart. `untwist()` in `figure.js` now keeps the ankle within about 25 degrees, turns the rest from the hip, and keeps knees off the ground. Crossed feet trigger a step or turn the hips. Check after any footwork change: foot against shin over 50 degrees should be close to 0% of the time (it was 6 to 11%). Celebration and waiting clips turn the hips right round, so the steps follow the clip's own hip direction (`hd`), and a slide without a stroke keeps both feet down (`brake`). Measure the time after the point and moving back as well as the rally.
- Balance (30 December 2026, Jeffrey: "body moves first, leg still sticking to the ground", and on a running backhand "the body seems to lean to the left when leg sticks to the ground"): a player who is stopping now has a foot planted ahead and the weight behind it (`brace` and the shift of `set` in `figure.js`, `sx`/`sz` in `footwork.js`). On a change of direction the foot on that side goes with the body (`start`). Only a lunge for a ball still far away is hit in full stride (`through`). Check with sync.mjs: on court, both feet more than 15 cm behind a moving body 2 to 5% of the time, 4 to 12% before.
- Open stance and slides (30 December 2026, Jeffrey: "Change to open stance and slide if needed. Depending on situation"): `slideChance` in `sim.js` replaces the flat 20% on hard courts. It rises with running speed and how short of the ball the player will be, and differs by court and player (`SLIDE.who`: Sinner, Alcaraz, Djokovic often; Federer, Wawrinka rarely). `stanceFor` gets `need` (metres per second to arrive in time): a hurried backhand opens up, one with time steps across; one-handers mostly step across. A slide moves the feet to the outside leg stance (`stSl` in `figure.js`). Check with stance.mjs.
- Light: `PHOTO` in `arena.js` gives each court photo its own sun or floodlights, plus soft contact shadows under the shoes.
- Replays: the cameras are the ones from before the revamp. Higher end cameras were live for a few minutes and Jeffrey asked for the old ones back (30 December 2026), so do not change the replay cameras again without asking.
- Ball: the tail is now a short pale streak, like a TV camera's shutter. The scoreboard is smaller on phones.

## Smooth, realistic movement (29 December 2026)
Jeffrey: "Movement are not smooth and realistic enough". Looks only: speed, reach, shots and difficulty are untouched, and the same seeded match gives the same score and positions as before.
- Vanishing player: a player backing away quickly, before their first ground stroke of the match, was given an invalid angle and disappeared for a fraction of a second at a time. `this.open` was used for two things; the slide now has its own `os` and `sl`.
- Screen judder: the match moves in 1/120 s steps, which did not line up with the screen on Slow, Relaxed and online. `Match.seen()` gives the picture between two steps, for players, ball and replays.
- Joins between clips (`settle()`) keep the body's speed as well as its position, and clips are read with a cubic. Looping clips use their true length (`loopLength()`); Federer's run used to drop a frame each cycle.
- (Replaced the same day by `footwork.js`, see the look revamp above.) Steps: `study()` measured each footwork clip, then steps are stretched and turned to match the real ground speed and direction. One step counter runs through all footwork. Feet stand only while they keep pace with the ground (`feet()`), and lift when they catch up.
- Running: hips rise and fall, and the legs keep running through a stroke hit at speed instead of sliding in a fixed stance.
- Eased instead of switched: the change from return crouch to rally stance (a 38 cm head jump at each serve), split step, slides, head following the ball.
- Checks: `smooth.mjs` (jumps, foot sliding, judder), `nan.mjs` (vanishing), `miss.mjs` (racket to ball at contact), `film.mjs` (filmstrip), `vid.mjs` (video), `regress.mjs` (practice, replays, 3D). Compare against a copy of the previous version.

## Paris Masters, Beijing, Shanghai (30 December 2026)
Jeffrey: "i want to add more courts to the game. Paris open, Beijing Open, Shanghai Open", "no need make 3D for these courts", "just the photo court suffice". "Paris open" was read as the indoor Rolex Paris Masters, since Roland Garros was already in.
- `courts.js` lists them (ids 11, 12, 13). Pictures are `photo-NN.jpg` and `photo-NN-s.jpg` next to the page, not in the data file, because each device keeps its saved copy of that file. `parse()` in game.js adds them to the courts and gives them the plain net of the Laver Cup court.
- `photoOnly` courts always use the photo, also with 3D stadium chosen; the Photo / 3D switch is hidden on them.
- Pictures (31 December 2026): the Sam mod's own court pictures replaced the first ones, as Jeffrey asked ("use photo from sam mod"): Paris `CustomCourt05/Central`, Beijing `CustomCourt12/Night`, Shanghai `CustomCourt04/Night`. The night versions have even light; Day and Afternoon versions exist too. Only the TV channel logos and two heads and net smears in Paris were painted out. Their nets (`net-NN.webp`) are the mod's too. `courts.js` can give a court its own `net`; without one it gets the plain Laver Cup net. Originals: `/mnt/project-files/pocket-tennis-online/new-courts/mod/`, scripts: `modfit.py`, `modsha.py` (camera) and `modclean.py` beside it.
- Court speed (`speed`) follows the 2026 court pace figures: Paris 47.9 (fast), Shanghai 43.3 (a little quicker than medium). Beijing has no published figure found; it was reported as slower than every tour stop but Indian Wells and Los Cabos in 2025. The step from those to the game's own scale is an estimate.
- Menus: nine courts. The row on the home page scrolls sideways on phones, five in a row on larger screens.
- Checks: `newc.mjs` (match and low replay cameras), `newlive.mjs` (rally, pause, menus), `match3.mjs` (computer matches).

## Serves nobody could return (30 December 2026)
Jeffrey, on Legend: "Sometimes their serve has no aiming marks on my court, and go straight through when my player didn't move, even I tried to move to receive".
- `predict()` looked at the ball's height at the end of the step in which it passed the net, `stepBall()` at the net itself. A quick serve drops several centimetres in one step, so some good serves were forecast into the net: no landing mark, no plan to hit the ball, and with a shot button held the stick did nothing. Now both measure at the net.
- About 3% of Legend's serves that landed in, 5% of Pro's and 6% of the person's own (the computer froze the same way). Every one was an ace, more than half of all aces. The flight, speeds and difficulty settings are unchanged.
- If there is no plan for the ball, the stick now moves the player even with a button held.
- Not a rule about who serves: rally shots go wide more often in the computer's service games (3.9% against 2.8% on Legend) because more of them are hit on the run (26% against 18%).
- Checks: `ghost.mjs` (serves forecast wrongly, should be 0), `servemark.mjs` (mark and movement in the real page), `wide.mjs` (where rally shots go, by server).

### Easier returns and steadier running shots against the computer
Jeffrey, on the wrong guess and the wide rally shots above: "Fix them and merge". Both are for a person playing the computer (`SOLO` in `sim.js`); online rules are unchanged.
- Return of serve: with "Runs to the ball" on, the player goes to the serve even while the stick is still held to one side, as online. While the server is swinging, guessing a side is a lean (`lean`, 2.4 m/s), not a sprint. Turning and grip stay normal: the full online help left Legend without a single ace.
- Rally shots hit on the run spread less sideways (`steady`). Length and net misses are unchanged.
- Simulated on Legend: aces after guessing 0.6 s early 45% to 6%, at the last moment about 40% to 1%. Rally shots going wide 3.9% to 2.6% when the computer serves, 2.8% to about 1.7% when the person serves. Points won on the computer's serve about the same when waiting (15%), and 7% to 14% when guessing.

## Alexander Zverev and Nick Kyrgios (31 December 2026)
Jeffrey: "also add player below: A.Zverev, Kygrios". Taken from the Sam mod like the first six: same body model, their own faces, hair, kits (and white Wimbledon kits), rackets and ability numbers.
- They are in `players-2.bin`, loaded with every start and joined to the main data in memory (`more()` and `join()` in `game.js`). The main file, which phones have already saved, is unchanged. If the small file cannot be loaded, the game runs with the first six.
- Own strokes: serve, forehand, backhand and backhand slice for both, forehand slice for Kyrgios. Smash, volleys and running come from the mod's shared movements, as for the others.
- Zverev's forehand: the mod gives contact at frames 28.5 and 28.0. Rounded, that met the ball at 1.91 m or behind him, and he lost about two points in three. Now frames 28 and 29.
- Heights 198 and 193 cm. Top serves 220 and 231 km/h, from the mod's numbers. A scripted returner on Pro got back 98 to 99% of their serves that landed in, the same as Wawrinka's; 93% against Kyrgios on Legend.
- How often they slide (`SLIDE.who`) and hit an open forehand (`OPEN`) are estimates, not from the mod.
- Build scripts: project files, `pocket-tennis-online/new-players/`.

## Lobs and smashes

Jeffrey: "the lob seems easy to get smashed too". Before, a computer player at the net (within 4.5 m of it) smashed every lob, even one landing a metre from the baseline: it ran back at full sprint, met the ball at up to 3 m high and hit it as hard as ever. All in `sim.js`, numbers in `OVER`, for singles and doubles, and for people and computer players alike.

- Going back for an overhead is timed at 3.2 m/s after a turn. If that is not enough, the player lets the ball bounce, turns round and runs (`turned`), and cannot change their mind half way. A high ball is not volleyed on the run back either.
- A smash hit from deep or going backwards loses up to a third of its pace and misses more (`strain`).
- A person's lob aims 0.4 m deeper, and one hit in balance flies a little lower, so there is less time to get under it. The computer aims its own lobs 0.5 m shorter than that, about as before.
- Short lobs (inside 8 m) and lobs against a player already standing back are treated much as before.

Check with `node tools/lob.mjs <folder with sim.js> <level> singles|doubles <points>` (lobs by a stand-in for a person) and `tools/net.mjs` (the computer lobs a person at the net, and computer against computer).

## Doubles (31 December 2026)

Jeffrey: "add doubles mode. if not online, i control one player, and there are 3 CPU. if online, the 2 real player can choose to be on same team (against 2 CPU), or each partner with 1 CPU", and "check the game menu to see if it accomodates different modes in a good design".

- `doubles.js` holds `Doubles`, a kind of `Match`. `sim.js` still runs the ball, strokes and score; the short methods after `cast()` are the ones doubles replaces. Singles must stay the same to the last digit: play the same seeds with the old and new `sim.js` and compare (`same.mjs`).
- Player numbers: 0 and 2 are the near team, 1 and 3 the far team, `team(i)` is `i & 1`. Scores and stats are per team; `M.last`, `M.server`, `M.taker` and `e.i` are player numbers. The ball in `M.seen()` is -1.
- Rules: the wider court counts except on the serve, the four serve a game each in turn (also in a tiebreak), and the first player of a team always returns from the right.
- `taker` is whose ball it is: the player with the cheapest plan, with a small preference for a person over a computer partner. Pressing a stroke takes a ball that is nearly as good for you (`DBL.claim`). A partner covers a miss, or a ball you leave.
- Volleys traded at the net get harder each time (`exchange`). Without it Legend exchanged volleys for over a thousand shots.
- Online: the host is 0; the guest is 2 on the same team, 1 as an opponent (`online`, `M.you`, `M.them`). Either person can pick the match type in the room. Each picks one computer player; the host picks the court and level. Your own menu choices come back after the match (`before`).
- Measured with the computer on all four, Pro: about 5 shots a point, 79% of service games held.
- Menu: singles or doubles first, then who plays, then how (computer, practice, online). Check short screens too: a phone browser with its address bar leaves about 680 px upright and 340 px sideways.
- The same player may be picked more than once, solo or online (Jeffrey: "allow choosing same player"). `unlike()` gives the second one another outfit; it is saved under `id#1` and so on.
- Menu tidy: home is mode, court (full name, arrows; the middle opens Court), Play now, then Continue, Play online and Practice. Room codes live in their own dialog, `#net`, which must close before `#dlg` opens. Away from home the top menu has a dark bar, so ad boards never sit behind the words.
- Standing taller at contact, and a smoother chain from run to split step (31 December 2026, Jeffrey: "the players dont always bend down low to hit a winner", then "the initialization of running, to running, to stand still for hitting the ball ... then split steps ... can work better and smoother"). Drawing only (figure.js, footwork.js); ball flight, reach and speed are unchanged. The recorded swings meet the ball at about 1.1 m, the game often at 0.5 to 0.9 m, and the hips used to cover 60% of that gap by squatting. Now the hips cover 17% (more only for very low balls), one planned trunk tilt and a lower racket cover the rest (`under`, `tip0`), and `floor` keeps the loading crouch from sinking to a knee, except in slides and for balls under 0.42 m. The tilt must be planned before `arm()`: giving the trunk a larger share inside the arm solver makes the head shake. Footwork: no step lands more than `REACH` (0.52 m) from the body, the split step's landing included; the running clip starts at the stride that fits the feet (`gait.tab`); a stance foot that would be dragged takes a small step instead. Reference: slow motion shorts of Alcaraz and Sinner show the hips lowest about 0.2 to 0.7 s before the hit, then rising into it. Check with low.mjs (bend at contact), load.mjs (rise into the hit), chain.mjs (smoothness of each phase) and dang.mjs (straight legs in the air). Least smooth still: Zverev and Kyrgios after the split step.
- Unit turn, slides and the braking step (31 December 2026, Jeffrey on a frame of Federer's running forehand: "two legs merged and the unit turn seems wrong", then "watch few more sliding/running forehands"). Drawing only. The run turned the hips (`yaw`) and the recorded swing turned them again, so they went round to about 180 degrees while the shoulders lagged, and the legs strode across the run. Now the larger of the two turns counts (`both`), and `ut` takes the shoulders round with the hips as soon as the stroke is known. `lunge`: in a slide the outside foot leads by 0.64 m with the other 0.5 m behind, and after a shot at full stride one wide low step brakes the body instead of the feet coming together. `upr` keeps the trunk near upright along the run, and `fold` lifts the foot that comes through so the two never pass side by side on the ground (pass.mjs). Reference clips: Djokovic and Alcaraz running forehands, a hard-court slide in slow motion. Check with turns.mjs (hips past, hips ahead, separation), wideshot.mjs (feet apart, lean, hip height for slides and running shots), jump.mjs (sudden head jumps) and dctl.mjs several times (a slide can outlast its stroke).
- A foot always near enough to hold the body up (31 December 2026, Jeffrey on a frame of Sinner's running forehand: "sinner pose is weird"; both legs trailed behind, straight and together). Cause: a player still speeding up at contact had legs owned by neither the run nor the steps. Now `through` starts the running legs at once, and the stride is timed so that contact falls with the legs apart (`gait.wide`). In `feet()`, `sup` brings the front foot through when both are left behind and the back foot under when both are ahead; a leg at full stretch drags its toe instead of hanging in the air. In `footwork.js` the last steps before a stroke go straight to where that foot will stand, and are no quicker than needed. Low stretched slices keep the hips higher and the trunk more upright. Checks: `plank.mjs` (every frame) and `contact.mjs` (stills around contact).
- One-handers step across (31 December 2026, Jeffrey: "Federer seems to use open stance backhand considerably less"). Federer's backhands were open 24% of the time in simulated rallies, Wawrinka's 37%, mostly slices and slides; now 6% and 11%, only for balls that leave no time (`OPEN1` in `footwork.js`). Wide balls are met with the front foot further across (-1.2), slides go in across the body. Jeffrey then saw the legs "cross over each other wrongly" (feet gliding through each other going into the slide, hips opening after the hit while the feet were still crossed). Now the front foot steps past the other one through the air (`over` in `footwork.js`), two feet never share a spot (`apart` in `figure.js`), and a one-hander stays sideways on planted feet through the finish, hips closed until the feet have uncrossed (`hold`, `closed`). Check every frame with `cross.mjs`. Two-handers are unchanged. Based on coaching analysis (tennisplayer.net: closed is by far the most common one-handed stance, open the rarest); the percentages are estimates. Check: `stance2.mjs`.
- One-handers finish long and high (31 December 2026, Jeffrey: "Federers backhand follow through after hitting seems weird. Arm bent wrongly?"). Since the stance change the body stays sideways after the hit, but the recorded arm came down and folded as if the chest had opened, 10 to 35 degrees behind the shoulders. Compared with film of Federer from the same camera side (Jeffrey's Melbourne 2017 recording): the arm goes up about 45 degrees and almost straight, stays there about 0.3 s, and folds as the chest opens. `finish()` in `figure.js` does that for topspin; slices only keep the arm from going behind the back. The recorded swing up to contact is untouched. After any change to the arm call `sleeves()`, or the skin kinks at the elbow. Checks: `arm.mjs`, `hand.mjs`, `big.mjs` (look at large stills from behind too).
