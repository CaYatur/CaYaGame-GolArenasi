[Türkçe](README.md) · **English**

# Goal Arena

![Goal Arena](assets/img/cover.webp)

Fast cage football under the floodlights. Glass surrounds the pitch, the ball bounces off the walls and play never stops. Each team has a goalkeeper and 2 to 4 players.

## Match types

- **Match:** Whoever leads when time runs out wins. A draw goes to a golden goal, and the goalkeepers leave the pitch after 45 seconds without one.
- **Chaos:** Powers drop onto the pitch: rocket shot, freeze, giant goal, turbo and magnet.
- **First to 3:** No clock. The first team to score three goals wins.
- **Cup:** Quarter-final, semi-final, final, and a legend match that unlocks after the cup.

## How to play

- **Keyboard and mouse:** Run with WASD or the arrow keys. Hold Space or left click and release to shoot. E or right click passes, Shift sprints, Q does a skill move, F slides, C changes the camera.
- **Gamepad:** Left stick to run, A to shoot, B to pass, X to slide, RT to sprint, LB for a skill move.
- **Touch:** Drag on the left to run, use the buttons on the right to shoot, pass, sprint and do a skill move.

When you do not have the ball, the pass button calls for a pass. On touch screens the slide button replaces the skill button. During a match the controls for the device you are using are shown on screen, and you can change the keyboard and gamepad controls in Settings.

- **Perfect shot:** Release in the green part of the power bar.
- **Through ball:** Pass while sprinting.
- **Volley and bicycle kick:** Hit a ball in the air first time.
- **Team fire:** Passes, steals, saves and skill moves fill the bar. When full, your next hard shot catches fire.
- **Celebration:** After a goal, press shoot, pass, sprint or skill.

## Who with

- On your own with bots, at three difficulty levels.
- Up to 4 players on one device, on the same team or against each other. Two can share the keyboard (player 2 uses the arrow keys with J, K, L, I, O), the others need gamepads.
- Up to 8 players in online rooms. You can join a running match, and bots fill empty places.

## For developers

No build step, only static files. On game.cayadev.com the SDK comes from the site. Without the SDK the game opens offline only.

To run it locally, open the folder with a local server: `npx serve .`

Tests (Node 20+): `npm test`. If the `GAMECAYADEV_PATH` environment variable points to the site repository, `cayagame.json` is also checked with the site's validator.

| File | Job |
|---|---|
| `js/data.js` | Kits, cup teams, power colours |
| `js/sim.js` | Rules, ball, players, goalkeeper, bots, snapshots |
| `js/arena.js` | Pitch, cage, goals, stands, lights |
| `js/star.js` | Star players: Tizemi and Kovaru, kits, moves, expressions |
| `js/view.js` | Players, ball, cameras, goal replay, effects |
| `js/game.js` | Options, HUD, cup, stats, achievements |
| `js/kit/` | Shared base: menu, network, input, sound, 3D scene |

Two star players can be picked in the menu: [Tizemi](https://github.com/CaYatur/Tizemi) and [Kovaru](https://github.com/CaYatur/Kovaru). They play exactly like everyone else and their models load only when picked.

Visuals and sounds are made in code. Built with [three.js](https://threejs.org) (MIT) and [Geist](https://vercel.com/font) (SIL OFL 1.1).

## Licence

The code is MIT, see the `LICENSE` file. The Tizemi and Kovaru characters (`assets/star`) are © Çağan Turgut, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
