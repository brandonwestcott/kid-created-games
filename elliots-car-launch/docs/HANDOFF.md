# Elliot's Car Launch: handoff

Everything needed to pick this up in a new session. Last updated 2026-12-27.
`docs/design.md` has the design and its review decisions. Where the two disagree, this file is newer.

## What it is

A full 3D browser game for a 6-year-old. Pull a car back in a giant slingshot, let go, steer gently, go as far
as possible, earn coins, upgrade, repeat. The mechanics are inspired by the mobile game "Car Evolve"; the art, name
and code are our own. It deliberately breaks the repo's "one small self-contained file" habit.

- **Live:** https://brandonwestcott.github.io/kid-created-games/elliots-car-launch/ (GitHub Pages, built from `main`)
- **Local:** `python3 -m http.server 8765` from the repo root, then http://localhost:8765/elliots-car-launch/.
  Double-clicking `index.html` does not work, and that was agreed.

## Git state when this was written

- Everything is committed on `main`, which is what the website publishes. The `elliots-car-launch` branch is older
  (`471f30b`) and already merged.
- `.claude/launch.json`, `class-math-game/` and `elliots-class-game/` are untracked and not part of this work.
- Signing with 1Password failed in the sandbox, so the commits are unsigned. Pushing over SSH only worked outside the sandbox.

## What the user asked for (in order; later wins)

1. A full game, not a one-off. A real physics engine. Mouse or touch. Big numbers ("part of the fun").
2. Gentle steering after launch, like the original.
3. Endless, no finish line. Cars evolve with parts, then new cars.
4. Launch much faster (raised twice).
5. **Nothing artificial on the track:** no boosts, bounce pads, ramps, crates, cones or floating coins. Only hills,
   bridges, trees and rocks, and not many of those. Keep it similar to the original.
6. A realistic car. Wheels must look right. Wings not too wide.
7. A resume code to move upgrade levels and best distance between devices. It does not need to be secret.
8. A windier road, with lots of elevation change **on the road** (not the valley sides), growing wilder with distance:
   "part of the fun is not knowing what's coming over the next ridge".
9. Engines as some of the car upgrades, alternating with wings, each adding speed. No visual change for engines.
   (This replaced the earlier "definitely no engine".)
10. After a run: "Go Again" or "Double Money" by solving a maths problem. 50% addition up to 999, 30% multiplication,
    20% subtraction under 100. About 2nd grade level.
11. From car level 20: rockets. A button half way down the right side gives a maths problem before the launch; solving it earns
    one rocket for that run only. The player fires it with the same button. A 4th tile upgrades how long it burns.
12. "No thanks" keeps the same maths problem. Maths levels are sets, starting with "2nd grade math"; no setting for it yet.
    New rules replace the mix in 10: one carry at most, simple subtraction, the 12 × 12 table plus ×5 and ×10 up to 99, and
    division up to 20. The exact allowed and not allowed examples are in `tools/mathtest.mjs`.

## How it is built

Plain JavaScript modules, no build step. three.js 0.188.0 and Rapier 0.21.0 (physics) are copied into `lib/`.

| File | Job |
|---|---|
| `js/track.js` | The world as pure maths: hills, bends, rivers, lands, trees and rocks. Same seed, same track every time |
| `js/sim.js` | One launch in Rapier. No graphics, so it also runs in Node |
| `js/economy.js` | Prices, coins, car and slingshot evolutions, how upgrades change physics (`stats`), resume code, saving |
| `js/view.js` | Everything drawn: land, car, slingshot, camera, particles |
| `js/main.js` | Screens, input, game loop, results, double money, settings panel |
| `js/math.js` | The list of maths levels, and which one is used |
| `js/math/grade2.js` | The "2nd grade math" set: problems, rules and hints. The mix and limits are at the top |
| `js/audio.js` | All sounds, made with Web Audio |
| `tools/playtest.mjs` | Automated player for checking balance (Node only) |
| `tools/mathtest.mjs` | Checks the maths rules on many random problems (Node only) |
| `tools/browser/` | Browser tests |
| `tools/bake-car.mjs` | How `assets/sports-car.glb` was made |

- **Direction:** the car drives toward -Z, so distance `s = -z`. +X is right. "off" = sideways metres from the road's middle.
- **Modes in `main.js`:** `menu` -> `aim` -> `run` -> `result` -> `menu`, plus `evolve`. Double money is open when `problem` is set.
- **Saving:** localStorage key `elliots-car-launch-v1`. Coins are saved the moment a run ends.
- **Debugging:** `window.carGame` in the browser console has `sim`, `mode`, `data`, `view` and `track`.
- **Upgrades:** every 5 car levels is one step: engine, wings, new car. All five cars are one body with different paint and parts.
- **Engine:** holds `engineSpeed` until its `fuel` (seconds of pushing) runs out. The first arrives at car level 6.
- **Rocket:** `sim.rocket` goes `none` -> `ready` -> `on` -> `used`. Constants are in `ROCKET` in `sim.js`, burn time in `stats`, unlock level in
  `ROCKET_AT`. Until it slows down again, the car follows the road by itself and skims over water. Keep that: without it, early
  rockets flew off the first bend into a river and went *less* far. Fire with the button, Space or Up.
- **Resume code:** 9 letters like `CFB-AAB-ACH` (big or small, dashes appear by themselves). In order: one letter per level (slingshot, car, coins, rocket; A=1),
  one per level for how many 26s to add (A=0), and one for the best distance in steps of (sum of levels x 4 m), rounded down. No typo check; the levels show
  before loading. Coins are not carried. Loading keeps whichever best distance is longer. Older 12 and 14 letter codes still load.

## Balance right now

Averages from 10 automated runs per level (all three upgrades at that level):

| Level | 1 | 3 | 6 | 10 | 20 | 30 | 45 | 60 |
|---|---|---|---|---|---|---|---|---|
| Metres | 329 | 378 | 624 | 1,355 | 1,664 | 1,915 | 1,941 | 1,852 |
| Seconds | 22 | 23 | 38 | 77 | 82 | 81 | 73 | 74 |

With a rocket (20 runs each, metres; "early" = lit after 2 s, "late" = lit once the car slows):

| Slingshot and car level | No rocket | Rocket 1 early / late | Rocket 10 early / late | Rocket 30 early / late |
|---|---|---|---|---|
| 20 | 1,654 | 1,826 / 2,311 | 1,998 / 2,635 | 2,382 / 2,784 |
| 40 | 1,890 | 2,257 / 2,710 | 2,456 / 2,979 | 2,546 / 3,265 |

Aims: every upgrade level goes further, something is affordable after almost every run, long runs stay near 90 seconds.
This was tuned **before** double money, so a child who doubles every run will progress faster.

## Lessons that cost time

- **Steep climbs become walls.** Coasting cars all reach about the same speed, so one tall climb (or a long flat stretch)
  stops every level at the same metre. In `levels` output, look for runs bunched at one distance. In the endless part an
  imaginary car (`zip` in `track.js`) limits each climb to what can be crossed. Bridges slope downhill for the same reason.
- **Sudden stops ruin upgrades.** Fast cars used to die on single trees, uphill landings and tyre grip spikes. Hence smashing
  through trees and rocks, the hard-landing rule and the grip cap, all in `sim.js`. Keep them.
- **Set starting values.** `sim.speed` being undefined for one frame turned the whole screen black.
- **Check the shape of the numbers, not just the average,** after any change to hills, launch, rolling or engine.

## Testing

Balance, from this folder (a few seconds each; run several levels at once in the background):

```bash
node tools/playtest.mjs levels 1,10      # average distance at those levels
node tools/playtest.mjs career 1 25      # play 25 launches from scratch, buying the cheapest upgrade
node tools/playtest.mjs rockets 20 1,10  # what a rocket adds: car levels, rocket levels
node tools/playtest.mjs trace 30 30 16   # one run in detail: slingshot, car, seed
node tools/playtest.mjs zoom 30 30 16    # tick by tick around crashes
```

Maths rules: `node tools/mathtest.mjs`

Browser (needs to run outside the sandbox, which the user's settings allow):

```bash
export PW=<temp folder where `npm i playwright-core` was run>
export SHELL_BIN=$(printf '%s' ~/Library/Caches/ms-playwright/chromium_headless_shell-1248/*/chrome-headless-shell)
node tools/browser/serve.mjs &                          # port 8792
node tools/browser/e2e.mjs mouse                        # also: keys, touch, dialogs
node tools/browser/math.mjs phone 360 740               # double money at any screen size
node tools/browser/rocket.mjs phone 360 740 touch       # rockets: unlock, earn, fire (leave out touch for a mouse)
node tools/browser/iphone.mjs                           # every screen at 8 iPhone sizes in WebKit; or pick: se,i15,land
node tools/browser/warp.mjs look 900 640 '{"coins":1,"best":0,"runs":9,"levels":{"sling":9,"car":9,"income":9}}' 1500:25
                                                        # screenshot at 1,500 m, moving 25 m/s
```

- `iphone.mjs` needs a `playwright-core` that matches the installed WebKit (1.59 for `webkit_mac14_arm64_special-2251`). It does not use `SHELL_BIN`.
- npm needs `--cache <temp folder>`: the normal cache has a permissions problem.
- Screenshots go to `$OUT`, or a `car-launch-shots` temp folder.
- "FAILED ... ERR_ABORTED" lines for models are harmless noise from the test browser.

## Known issues and gaps

- Not yet tried on a real tablet or phone by us, and nobody has checked the sounds by ear.
- At level 60 about 3 in 10 automated runs end early in a crash, and distance flattens after about level 30.
- Runs at the same level tend to end near the same spot. A child's steering should vary more than the automated player's.
- Twice, 2 or 3 of 6 test browsers starting together got stuck loading. Never reproduced, cause unknown. Failed model
  downloads now retry, and a "Try again" button appears after 20 seconds.
- Tyres can dip slightly into the road on the steep take-off lip.

## Licences

- Car: simplified from "Car Concept" (Eric Chadwick, Darmstadt Graphics Group GmbH), CC BY 4.0. **Keep the credit** in the
  settings panel and in `assets/CREDITS.md`. The Khronos logos were removed and must stay out.
- Scenery: Kenney, CC0. three.js: MIT. Rapier: Apache 2.0.

## Next steps

1. Play it on a real tablet with Elliot and ask: "What should we change or add next?" Elliot is the designer: one simple
   question at a time, with concrete choices.
2. Ideas offered but not decided: a random tailwind for variety, trees that stop the car like the original, and higher
   prices if double money makes upgrades too easy.
