# Elliot's Car Launch: design

A full 3D browser game. Pull a race car back in a giant slingshot, let go, and steer it as it flies, bounces and rolls as far as it can. Earn big piles of coins, upgrade, and go further. "Elliot's Car Launch" is a working title that Elliot can rename.

## Decided in review (these win over anything below)

- **Endless.** There is no finish line. After the hand-shaped first 1,000 m, the valley carries on forever with new hills and lands (Candy Land, Autumn Forest, Moon Valley and more).
- **Nothing artificial on the track** (changed after playing): no boosts, bounce pads, ramps, crates, cones or floating coins. Only hills, bridges, trees and rocks, like the original game.
- One valley first, built so more worlds can be added.
- Cars evolve with new parts, then become a new car every third evolution.
- Runs from the website or a local server, not by double-clicking the file.

## Added while building

- One realistic car model (CC BY 4.0, credited in `assets/CREDITS.md` and the settings panel) replaces the toy race cars. New cars are new paint and parts on the same body.
- **Engines** (changed after playing): car upgrades alternate engine, wings, new car. An engine holds the car's speed up until its fuel runs out; each engine and each later car level adds speed. Before level 6 there is still no engine.
- The road gets wilder with distance: blind ridges, cliffs, double humps, plunges and steps in a surprising order. The builder drives an imaginary car along so every ridge can be crossed.
- Double money: after each run, solving a 2nd grade maths problem pays the run's coins again. Wrong answers cost nothing and give a hint. "No thanks" keeps the same problem waiting until it is solved (the rocket has its own).
- Maths levels are sets in `js/math/`, listed in `js/math.js`. Only "2nd grade math" (`grade2.js`) exists so far, and there is no setting to choose one yet. Its rules: 40% addition where only one place carries, 25% multiplication (12 × 12 table, and ×5 and ×10 up to 99), 20% subtraction that changes one place or stays close, 15% division up to 20. Check them with `node tools/mathtest.mjs`.
- **Rockets** (car level 20 and up): solve a maths problem before the launch to earn one rocket for that run, then tap to fire it. A fourth card makes it burn longer.
- Resume code: 9 letters that carry the four upgrade levels and roughly the best distance to another device.
- Fast cars smash straight through trees and rocks. Without this, faster launches often went *less* far, because one tree trunk stopped the car dead.
- To rebalance: change the numbers in `js/economy.js`, then run `node tools/playtest.mjs levels` and `node tools/playtest.mjs career`.

## Already settled

- Pull to launch, then steer gently. At first only the slingshot, gravity and hills move the car (engines come later as upgrades).
- Race car hero.
- Big numbers.
- Mouse or touch.
- A full game, not a one-off. It breaks the usual single-file rule.

## Core loop

1. **Menu.** The car drops onto the road. Three upgrade cards and the coin balance are on screen.
2. **Pull.** Press and drag anywhere to pull the car back. The bands stretch, a ratchet clicks, and the posts creak. A longer pull means more power, and pulling sideways aims the launch.
3. **Launch.** The car shoots away and the camera is left behind for a moment before it catches up.
4. **Steer.** Press and hold anywhere to get a floating joystick. It turns the car gently on the ground and tilts it slightly in the air. The arrow keys do the same.
5. **Finish the run.** The run ends when the car stops making progress for 1.5 seconds, or splashes into water. A flag marks the furthest point reached.
6. **Get paid.** The metres turn into a shower of coins. Tap to skip. The next launch is possible within 3 seconds.

Crashes are funny and harmless. A car stuck on its roof gets a little hop back onto its wheels after 1.5 seconds. There is no "game over".

## Physics

- **Engine:** Rapier (a real rigid-body engine), stepping at a fixed 1/60 second with smooth interpolation, so it plays the same on slow and fast screens.
- **Car:** a rigid body with four sprung, ray-cast wheels and a low centre of mass. It can roll, spin, flip and slide on its roof.
- **Starting values:** gravity 16 m/s², launch speed 42 m/s at level 1, rising toward 84 m/s. In the reference video, 26–34 m/s launches flew for about 2 seconds and then coasted at 8–17 m/s. These get tuned by feel.
- **Ground types:** road rolls best, then grass, then sand.
- **Things to hit:** trees, rocks and walls are solid.

The hills matter most, so I will shape and test the track before adding decoration. Climbs must be passable at average speed. The reference game has one crest that stopped 4 of the 7 cars that reached it, and we will not copy that.

## World

The first 1,000 m of the valley is hand-shaped. Its curved sides feed cars back toward the middle, and each new area is visible before you reach it.

| Metres | Area | Signature moment |
|---|---|---|
| 0–150 | Meadow | First flight over a wooded dip |
| 150–350 | River | Hump bridge jump |
| 350–550 | Beach | Rolling dunes and palms |
| 550–800 | Red canyon | Plank bridge, then a big drop |
| 800–1,000 | Snowy mountain | Ramp jump, then on into the endless lands |

Your best distance stands in the world as a glowing band to smash through.

## Big numbers

- Coins = metres × the Income multiplier.
- Totals run into the thousands early, then K, M and beyond ("2.11K", "4.8M"), counting up fast with rising sounds.
- Prices grow about 25% per level, as in the reference.
- **Pacing targets:** something is affordable after nearly every run. I will check this with an automated player that runs hundreds of launches, then adjust.

## Upgrades

| Card | What it does | What you see |
|---|---|---|
| Slingshot | Faster launch | Thicker posts; bands go from rope to rubber to gold to lightning |
| Car | Rolls further, grips and bounces better | New parts, then new race cars |
| Income | More coins per metre | Bigger coin shower |

In the reference video, buying Car levels made no measurable difference to launch speed. Here, every level must measurably add distance or coins, and the automated player will check that too.

Every five levels triggers an **evolution**: the car spins in a starburst and comes back with something new.

## Look and sound

- Bright low-poly style using Kenney models (CC0, safe to publish) for trees, rocks and plants. The terrain is generated in code.
- One sun with soft shadows, haze in the distance, dust coloured by the ground, and confetti on records.
- Sounds are made with Web Audio, with a mute button that remembers its setting.
- Our own art, name and layout. Only the mechanics are inspired by the reference.

## How it is built

- **Folder:** `elliots-car-launch/`, linked from the home page. Plain JavaScript modules with no build step: physics, track, car, camera, economy, interface and sound are separate files.
- **Libraries:** three.js and Rapier are saved inside the folder, so the game does not depend on another website.
- **Saving:** coins, upgrades and best distance are kept in the browser, with a reset button that asks again in a pop-up with a checkbox.
- **Screens:** works in portrait and landscape.

## Build order

1. Grey-box track, car, slingshot, steering and camera. Tune until launching is fun with no art at all.
2. Coins, upgrades, evolutions and saving, balanced with the automated player.
3. The five areas, models, effects and sound.
4. Test with mouse and touch at laptop, tablet and phone sizes, then add it to the home page.

I will test in a real browser at each step. Nothing is committed or published until you say so.
