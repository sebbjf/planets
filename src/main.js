import { PerspectiveCamera, Vector3 } from 'three';
import { TUNE, createPlayer, createClock, tick, upOf, cometDir, createVolcano } from './game/world.js';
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
const debug = { timeScale: 1 };
const clock = createClock();
let pending = 0, last = performance.now();
let facing = rig.fwd.clone(), facingUp = upOf(player);
const comet = new Vector3(), heading = new Vector3(), steer = new Vector3();
const feedback = createFeedback({ rig, dust: view.dust, fear, volcano });

function frame(now) {
  const elapsed = Math.max(0, Math.min((now - last) / 1000, 0.1));
  last = now;
  pending += elapsed * debug.timeScale;

  while (pending >= DT) {
    const up = upOf(player);
    const fwd = transport(rig.fwd, rig.up, up);
    const right = new Vector3().crossVectors(fwd, up);
    const move = fwd.multiplyScalar(input.y).addScaledVector(right, input.x).clampLength(0, 1);
    steer.set(0, 0, 0);
    if (player.riding !== null) {
      steer.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(input.x)
        .addScaledVector(comet.setFromMatrixColumn(camera.matrixWorld, 1), input.y).clampLength(0, 1);
    }
    const boom = tick(clock, player, { move, steer, jumpHeld: input.jumpHeld, jumpPressed: input.jumpPressed, down: input.down }, DT, volcano);
    feedback.step(player, boom, DT);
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
  rig.update(elapsed, input, player.riding === null ? null : cometDir(player, cometTime, heading));
  const padded = view.draw({ player, time, cometTime, elapsed, facing, squash: feedback.squash, riderUp: rig.up, camera });
  feedback.frame(player, cometTime, padded);

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (import.meta.env.DEV) import('./controls/panel.js').then(({ createPanel }) => createPanel(player, debug));
