// Cómo se coloca el cubo y cuándo se ve su sombra. Sin dibujo, así se prueba con Node.
import { Matrix4, Vector3 } from 'three';
import { HOLES, TUNE, tide, upOf } from './world.js';

const UP = new Vector3(0, 1, 0), basis = new Matrix4(), up = new Vector3(), side = new Vector3(), toHole = new Vector3();

/** Fuerza de marea que se ve: dentro del agujero de gusano, ninguna. */
export const pullOf = s => s.warp > 0 ? 0 : tide(s.pos);

/** La sombra ayuda a calcular dónde vas a caer: no sale montado, a la deriva sin gravedad ni cayendo al agujero. */
export const shadowShows = s => pullOf(s) === 0 && s.riding === null && !s.adrift;

/**
 * Coloca "cube" (un Object3D). facing: hacia dónde mira. squash: cuánto está estirado (+) o aplastado (-).
 * bob: lo que lo suben las olas. riderUp: el "arriba" de la cámara. spin: ángulo de los tumbos junto al agujero.
 */
export function cubePose(cube, player, { facing, squash, bob, riderUp, spin }) {
  if (pullOf(player) > 0) { // apunta los pies (o la cabeza) al agujero y da tumbos
    toHole.copy(HOLES.black).sub(player.pos).normalize();
    cube.scale.set(1, 1, 1);
    cube.position.copy(player.pos);
    cube.quaternion.setFromUnitVectors(UP, toHole);
    cube.rotateY(spin);
    return;
  }
  upOf(player, up);
  // La base se queda en el suelo y el volumen se mantiene.
  const tall = 1 + squash, wide = 1 / Math.sqrt(tall);
  cube.position.copy(player.pos).addScaledVector(up, squash * TUNE.half + bob);
  if (player.riding !== null) cube.position.addScaledVector(riderUp, 1.6); // montado encima: dentro de la cola no se veía
  cube.scale.set(wide, tall, wide);
  cube.quaternion.setFromRotationMatrix(basis.makeBasis(side.crossVectors(up, facing), up, facing));
}
