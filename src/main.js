import { PerspectiveCamera, Vector3 } from 'three';
import { TUNE, createPlayer, createClock, tick, upOf, cometDir, createVolcano } from './world.js';
import { createScene } from './scene.js';
import { createRig, transport } from './camera.js';
import { createSnesRenderer } from './snes.js';
import { input } from './input.js';
import { createFear } from './fear.js';
import { createFeedback } from './feedback.js';

const render = createSnesRenderer(document.getElementById('screen'));
const camera = new PerspectiveCamera(60, 4 / 3, 0.1, 1000);
const volcano = createVolcano();
const view = createScene(volcano, render);
const player = createPlayer();
const rig = createRig(camera, player);
const fear = createFear(camera, rig);

const DT = 1 / 120; // físicas a paso fijo: se comportan igual en cualquier pantalla
const clock = createClock();
let pending = 0, last = performance.now();
let facing = rig.fwd.clone(), facingUp = upOf(player);
const comet = new Vector3(), heading = new Vector3(), steer = new Vector3();
const feedback = createFeedback({ rig, dust: view.dust, fear, volcano });

function frame(now) {
  // Nunca negativo: la marca de tiempo del primer fotograma puede ser anterior a "last".
  const elapsed = Math.max(0, Math.min((now - last) / 1000, 0.1));
  last = now;
  pending += elapsed;

  while (pending >= DT) {
    // WASD es relativo a lo que ves: la dirección de la cámara llevada al suelo que pisas.
    const up = upOf(player);
    const fwd = transport(rig.fwd, rig.up, up);
    const right = new Vector3().crossVectors(fwd, up);
    const move = fwd.multiplyScalar(input.y).addScaledVector(right, input.x).clampLength(0, 1);
    // Agarrado al cometa, lo mismo pilota: derecha y arriba de la pantalla.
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

    // Hacia dónde mira el cubo.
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

// Solo en desarrollo: para inspeccionar y ajustar desde la consola.
if (import.meta.env.DEV) window.game = { player, rig, volcano, TUNE, input, frame };
if (import.meta.env.DEV) import('./panel.js');
