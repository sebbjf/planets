import { PerspectiveCamera, Vector3 } from 'three';
import { BINARY, KILO, TUNE, chirp, createPlayer, createClock, tick, upOf, cometDir, createVolcano, buzz, GREEN } from './game/world.js';
import { createScene } from './render/scene.js';
import { createRig, transport } from './render/camera.js';
import { createSnesRenderer } from './render/snes.js';
import { input } from './controls/input.js';
import { createFear } from './feedback/fear.js';
import { createFeedback } from './feedback/feedback.js';

const render = createSnesRenderer(document.getElementById('screen'));
const camera = new PerspectiveCamera(60, 4 / 3, 0.1, 1000);
const volcano = createVolcano();
const view = createScene(volcano, render);
const player = createPlayer();
const rig = createRig(camera, player);
const fear = createFear(camera, rig);

const DT = 1 / 120;
const debug = { timeScale: 1, volcano };
const clock = createClock();
let pending = 0, last = performance.now();
let facing = rig.fwd.clone(), facingUp = upOf(player);
const comet = new Vector3(), heading = new Vector3(), steer = new Vector3(), source = new Vector3();
const feedback = createFeedback({ rig, dust: view.dust, fear, volcano });
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let hold = 0, rush = 0;

// The opening fly-by: after a moment, or right after the first key or touch (which also unlocks the sound).
let intro = 2.5;
const hurry = () => { intro = Math.min(intro, 0.3); };
addEventListener('keydown', hurry, { once: true });
addEventListener('pointerdown', hurry, { once: true });

function frame(now) {
  const elapsed = Math.max(0, Math.min((now - last) / 1000, 0.1));
  last = now;
  pending += elapsed * debug.timeScale;

  if (intro > 0 && (intro -= elapsed) <= 0 && player.planet === GREEN && player.riding === null && !player.flight) buzz(player, rig.fwd);

  while (pending >= DT) {
    if (hold > 0) {
      hold -= DT;
      pending -= DT;
      continue;
    }
    const up = upOf(player);
    const fwd = transport(rig.fwd, rig.up, up);
    const right = new Vector3().crossVectors(fwd, up);
    const move = fwd.multiplyScalar(input.y).addScaledVector(right, input.x).clampLength(0, 1);
    steer.set(0, 0, 0);
    if (player.riding !== null) {
      steer.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(input.x)
        .addScaledVector(comet.setFromMatrixColumn(camera.matrixWorld, 1), input.y).clampLength(0, 1);
    }
    const controls = debug.cinema?.active
      ? { move: move.set(0, 0, 0), steer: steer.set(0, 0, 0), jumpHeld: false, jumpPressed: false, down: false }
      : { move, steer, jumpHeld: input.jumpHeld, jumpPressed: input.jumpPressed, down: input.down };
    const boom = tick(clock, player, controls, DT, volcano);
    const stop = feedback.step(player, boom, DT);
    if (!calm.matches) hold = stop;
    view.step(DT, player);
    input.jumpPressed = false;
    pending -= DT;

    const newUp = upOf(player);
    facing = transport(facing, facingUp, newUp);
    facingUp = newUp;
    if (move.lengthSq() > 0.01) {
      const wanted = move.addScaledVector(newUp, -move.dot(newUp)).normalize();
      const turned = facing.clone().lerp(wanted, 0.2);
      facing = turned.lengthSq() > 0.01 ? turned.normalize() : wanted;
    }
  }

  const { time, comet: cometTime } = clock;
  fear(time, elapsed, player);
  const filming = debug.cinema?.active;
  if (filming) debug.cinema.update(camera, input, elapsed, cometTime, elapsed * debug.timeScale);
  else {
    // Thrown off the neons, you float away facing the merger.
    const merged = player.merger.age - KILO.spiral, watch = (player.flung || player.adrift > 0) && merged > -3 && merged < 6;
    rig.update(elapsed, input, player.riding !== null ? cometDir(player, cometTime, heading)
      : watch ? heading.copy(BINARY.center).sub(player.pos).normalize() : null);
  }
  const speed = calm.matches || filming ? 0 : player.riding !== null ? 0.35 + 0.65 * player.charge : player.flung ? 0.7 : 0;
  rush += (speed - rush) * (1 - Math.exp(-6 * elapsed));
  render.speed(rush);
  const wave = chirp(player, time), near = Math.max(0.25, 1 - player.pos.distanceTo(BINARY.center) / 250);
  source.copy(BINARY.center).project(camera);
  // Behind the camera the source has no place on the screen: the ripples then come from the middle.
  render.ripple(calm.matches ? 0 : 0.09 * wave.strain * near, wave.phase, Math.abs(source.z) < 1 ? source : source.set(0, 0, 0));
  const padded = view.draw({ player, time, cometTime, elapsed, facing, squash: feedback.squash, riderUp: rig.up, camera });
  feedback.frame(player, cometTime, padded, wave);

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

import('./controls/panel.js').then(({ createPanel }) => createPanel(player, debug));
