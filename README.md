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

Press `P` (or the ••• button) to open the settings panel (teleport, trigger an event and watch it from the cinematic camera, time control, live stats, fly mode, a cinematic camera (automatic tour, manual, or an event demo that sets off the big events one after another) and a few physics sliders).

Press `?` (or the ? button, top right) for a short in-game reminder of the controls and events. `H` hides both buttons.

## Events

The names in brackets are the ones in the settings panel's "Go to" list, a shortcut to reach any of them.

| Event | How to do it |
| ----- | ------------ |
| Comet ride | Stand on one of the rings drawn on a planet and jump as the comet passes. The move keys steer it, jump lets go. The longer you ride, the faster it goes. |
| Drift | Keep jump held for a high jump while a neighbour planet is above you: green ↔ brown (chrome), brown ↔ purple (marble), blue (sea) ↔ yellow (volcano). |
| Asteroid ride | When the asteroid comes close, drift onto it the same way. It travels between the green planet and the blue one. |
| Cannon | Walk into the small golden sun and jump. It fires you brown ↔ blue, or green ↔ pink neon. |
| Supernova | Ride a comet and steer it into a cannon's sun. The sun bursts, shatters the planets nearby and is born again a minute later. |
| Kilonova | On the neons (cannon on the green planet), jump from one ball to the other four times. They spiral in, throw you off and merge. |
| Black hole | Ride a comet into it, or let go close by. You come out of the white hole, over the volcano. |
| Tidal disruption | Four minutes in, and every five after that, the black hole drags the chrome planet away and tears it into a glowing disk. Part of it falls in, part escapes and the rest lights up the disk and fires two jets. Watch from afar, or stay on it and fall in. It is back 45 seconds later. |
| Eruption | On the volcano, wait where a rock is about to burst out and it throws you into the air. |
| Spout | Every 17 seconds the blue planet's sea shoots up to the volcano. Stand where it lands and the steam launches you. |
| Steam | On the blue planet, stand where a volcano rock hits the sea. |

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
