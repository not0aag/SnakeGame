# SNAKE // NEON

A showcase rebuild of the original Snake game by Alen. The cabinet is still a static HTML5 canvas game, now with a modular engine, nine modes, power-ups, procedural audio, themes, and local high scores.

![SNAKE // NEON title screen](docs/menu.png)

![AI Demo hunting food](docs/ai-demo.png)

![Mobile layout with on-screen pad](docs/mobile.png)

## Play

```bash
npm install
npm run dev
```

Then open the local URL Vite prints. For a production build:

```bash
npm run build
npm run preview
```

The built files in `dist/` are static and can be hosted on GitHub Pages or any static server.

## Features

- Fixed-timestep loop with interpolated movement, rounded snake art, eyes, and tongue flicks
- Modes: Classic, Wrap, Obstacles, Time Attack, Survival, Zen, 2-Player, Daily Challenge, AI Demo
- Power-ups with distinct shapes and HUD timers: golden apple, speed, slow, ghost, shrink, magnet, double points, shield
- Difficulties: Chill, Classic, Insane, with speed that ramps as you eat
- Combo multipliers, floating score popups, particles, and optional CRT scanlines
- Six themes, including High Contrast, plus a colorblind-safe food palette
- Procedural Web Audio SFX and a generative chiptune loop, with volume and mute
- Keyboard, swipe, on-screen D-pad, and gamepad controls
- Pause, restart, in-game game-over stats, remappable Player 1 keys
- localStorage high scores, lifetime stats, achievements, and settings
- Reduced-motion support and keyboard-accessible menus

## Controls

| Action | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Move | Arrows (Player 1), WASD (Player 2) | Swipe or D-pad | D-pad / left stick |
| Pause | `P` or `Esc` | Pause button | Start |
| Restart | `R` | Play again | — |
| Mute | `M` | Mute button | — |

The snake waits on the start prompt until the first direction input. Walls kill in Classic at the exact board edge. Food never spawns on the snake, obstacles, or hazards.

## Modes

- **Classic** — walls kill
- **Wrap** — edges portal to the opposite side
- **Obstacles** — procedural walls that refresh as you level
- **Time Attack** — 60 seconds, golden fruit adds time
- **Survival** — the arena shrinks inward
- **Zen** — no death, wrap movement
- **2-Player** — WASD versus arrows, last snake standing
- **Daily Challenge** — UTC date seed, share string after the run
- **AI Demo** — autopilot uses BFS pathfinding with a tail-safety check

## Development

```bash
npm install
npm run lint
npm test
npm run build
```

`npm test` runs Vitest coverage for movement, wall edges, food placement, input buffering, scoring, power-up timers, seeded RNG, daily boards, and AI path validity.

GitHub Actions runs lint, tests, and the production build on every push to `main` and every pull request. GitHub Pages deployment is a separate workflow: enable Pages in the repository settings, then run **Deploy Pages** from the Actions tab.

## Project layout

```
src/engine/   loop, RNG, constants
src/game/     session, modes, collision, scoring, power-ups
src/render/   canvas renderer, themes, particles
src/input/    keyboard, swipe, gamepad
src/audio/    procedural synth
src/ai/       autopilot
src/persist/  localStorage
```

## Credits

Made by Alen. Original Snake cabinet rebuilt as **SNAKE // NEON**.
