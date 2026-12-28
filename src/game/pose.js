import { Matrix4, Vector3 } from 'three';
import { HOLES, TUNE, tide, upOf } from './world.js';

const UP = new Vector3(0, 1, 0), basis = new Matrix4(), up = new Vector3(), side = new Vector3(), toHole = new Vector3();

export const pullOf = s => s.warp > 0 ? 0 : tide(s.pos);

export const shadowShows = s => pullOf(s) === 0 && s.riding === null && !s.adrift;

export function cubePose(cube, player, { facing, squash, bob, riderUp, spin }) {
  if (pullOf(player) > 0) {
    toHole.copy(HOLES.black).sub(player.pos).normalize();
    cube.scale.set(1, 1, 1);
    cube.position.copy(player.pos);
    cube.quaternion.setFromUnitVectors(UP, toHole);
    cube.rotateY(spin);
    return;
  }
  upOf(player, up);
  const tall = 1 + squash, wide = 1 / Math.sqrt(tall);
  cube.position.copy(player.pos).addScaledVector(up, squash * TUNE.half + bob);
  if (player.riding !== null) cube.position.addScaledVector(riderUp, 1.6);
  cube.scale.set(wide, tall, wide);
  cube.quaternion.setFromRotationMatrix(basis.makeBasis(side.crossVectors(up, facing), up, facing));
}
