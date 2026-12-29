# Planets

Play it at https://sebbjf.github.io/planets/

![A comet sets off a supernova, two neon balls merge in a kilonova and the cube falls into a black hole](media/demo.gif)

> This is a fully experimental project, made to try out Claude Sonnet 5.6 and Claude Opus 5.6.

A small 3D platformer in the browser. You are a cube hopping between spherical planets, each with its own gravity, drawn with an SNES look (192x168 pixels, dithered colors).

Catch comets, ride an asteroid, get fired out of cannons, crash a comet into one to set off a supernova, hop between two neon balls until they merge in a kilonova, and fall into a black hole to see where you come out.

Built with [Three.js](https://threejs.org) and [Vite](https://vite.dev).

## Run it

You need [Node.js](https://nodejs.org).

```bash
npm install
npm run dev
```

Then open http://localhost:5190.

| Command          | What it does                                   |
| ---------------- | ---------------------------------------------- |
| `npm run dev`    | Start the game locally                         |
| `npm run mobile` | Same, reachable from your phone on your network |
| `npm test`       | Check the physics                              |
| `npm run build`  | Build for production into `dist/`              |

## Controls

| Action | Keyboard and mouse | Touch                 |
| ------ | ------------------ | --------------------- |
| Move   | WASD or arrows     | Left half: joystick   |
| Jump   | Space              | Jump button           |
| Camera | Drag               | Drag on the right half |

While holding a comet, the move keys steer it and jump lets go.

Press `P` (or the ••• button) to open the settings panel (teleport, time control, live stats, fly mode, a cinematic camera (automatic tour or manual; `H` hides the panel) and a few physics sliders).

## Layout

```
src/
  main.js      game loop
  game/        world and physics, no rendering
  render/      everything you see
  feedback/    sound, screen shake and other reactions
  controls/    keyboard, touch and the settings panel
tests/         physics checks
tools/sound/   generator for the sound effects
```

The words used for things in the game are defined in [GLOSSARY.md](GLOSSARY.md).
