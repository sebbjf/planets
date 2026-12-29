import { Vector3, Quaternion, Ray, Sphere } from 'three';
import { BINARY, KILO, NOVA, PLANETS, MARBLE, TUNE, upOf, center, wheelTurn } from '../game/world.js';

const q = new Quaternion(), flip = new Quaternion();

const TURN = 7, LEAN = 0.9;

const HARD_LANDING = 29, KICK_TIME = 0.2, KICK = 0.4;
const SHAKE = 0.7, SHAKE_TIME = 0.6;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const FOV = 60, WIDE = 74;

function rotation(from, to, side) {
  if (from.dot(to) > -0.95) return q.setFromUnitVectors(from, to);
  flip.setFromAxisAngle(side, Math.PI);
  return q.setFromUnitVectors(from.clone().negate(), to).multiply(flip);
}

export function transport(dir, from, to) {
  const side = new Vector3().crossVectors(dir, from).normalize();
  const out = dir.clone().applyQuaternion(rotation(from, to, side));
  return out.addScaledVector(to, -out.dot(to)).normalize();
}

export function createRig(camera, player) {
  const up = upOf(player), goal = up.clone();
  const fwd = transport(MARBLE.pos.clone().setY(0).normalize(), new Vector3(0, 1, 0), up);
  let pitch = 0.6, dist = TUNE.dist, wide = 0;
  let ground = player.planet, lean = LEAN;
  let kickAge = KICK_TIME, trauma = 0, clock = 0;
  const ray = new Ray(), sphere = new Sphere(), hit = new Vector3();
  const unturn = wheelTurn.clone().invert();
  const blockers = PLANETS.flatMap(p => p.ring ? Array.from({ length: 24 }, (_, i) => {
    const a = i / 24 * Math.PI * 2;
    const at = center(p, new Vector3(Math.cos(a), 0, Math.sin(a)).add(p.pos));
    return { planet: p, offset: at.sub(p.pos).applyQuaternion(unturn), r: p.r };
  }) : [{ planet: p, offset: new Vector3(), r: p.r }]);

  return {
    up, fwd,
    kick(impact) {
      if (impact < HARD_LANDING || calm.matches) return;
      kickAge = 0;
    },
    shake(strength) {
      if (!calm.matches) trauma = Math.max(trauma, strength);
    },
    update(dt, input, chase) {
      const side = new Vector3().crossVectors(fwd, up).normalize();
      // On a new planet the camera starts turning gently, along with the gravity.
      if (ground !== player.planet) lean = 0;
      ground = player.planet;
      lean = Math.min(LEAN, lean + dt);
      const ease = 1 - Math.exp(-TURN * (0.15 + 0.85 * (lean / LEAN) ** 2) * dt);
      let turn;
      if (chase) {
        turn = new Quaternion().slerp(rotation(fwd, chase, up), 1 - Math.exp(-4 * dt));
        goal.copy(up).applyQuaternion(turn);
      } else {
        if (!player.adrift) goal.applyQuaternion(new Quaternion().slerp(rotation(goal, upOf(player), side), ease)).normalize();
        turn = new Quaternion().slerp(rotation(up, goal, side), ease);
      }
      up.applyQuaternion(turn).normalize();
      fwd.applyQuaternion(turn);
      fwd.addScaledVector(up, -fwd.dot(up)).normalize();

      let yaw = -input.dragX * 0.006;
      if (!chase && performance.now() - input.lastDrag > 1500) yaw -= input.x * 0.8 * dt;
      fwd.applyAxisAngle(up, yaw);
      pitch = Math.min(1.4, Math.max(0.25, pitch + input.dragY * 0.005));
      input.dragX = input.dragY = 0;

      const look = player.pos.clone().addScaledVector(up, 1);
      const behind = u => u.clone().multiplyScalar(Math.sin(pitch)).addScaledVector(fwd, -Math.cos(pitch)).normalize();
      const back = behind(up);

      // Step back to take in a supernova or a kilonova.
      const merged = player.merger.age - KILO.spiral, close = player.pos.distanceTo(BINARY.center) < 150;
      const vast = Math.max(0, close ? Math.min(1, (merged + 3) / 2, (18 - merged) / 4) : 0,
        ...player.novas.map(age => Math.min(1, age / NOVA.collapse, (10 - age) / 3)));
      wide += (vast - wide) * (1 - Math.exp(-2 * dt));
      const full = TUNE.dist * (1 + 2.5 * wide);
      let free = full;
      for (const dir of [back, behind(upOf(player))]) {
        ray.set(look, dir);
        for (const p of blockers) {
          if (player.wrecked.has(p.planet)) continue;
          hit.copy(p.offset);
          if (p.planet.ring) hit.applyQuaternion(wheelTurn);
          sphere.set(hit.add(p.planet.pos), p.r + 0.8);
          if (!sphere.containsPoint(look) && ray.intersectSphere(sphere, hit)) free = Math.min(free, hit.distanceTo(look));
        }
      }
      free = Math.max(free, 3);
      dist += (free - dist) * (1 - Math.exp((free < dist ? -12 : -3) * dt));

      const fov = chase && !calm.matches ? WIDE : FOV;
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov += (fov - camera.fov) * (1 - Math.exp(-2.5 * dt));
        camera.updateProjectionMatrix();
      }

      camera.position.copy(look).addScaledVector(back, dist);
      camera.up.copy(up);
      camera.lookAt(look);

      kickAge = Math.min(KICK_TIME, kickAge + dt);
      camera.position.addScaledVector(up, -KICK * Math.sin(Math.PI * kickAge / KICK_TIME));
      trauma = Math.max(0, trauma - dt / SHAKE_TIME);
      clock += dt;
      const jolt = SHAKE * trauma * trauma;
      camera.position.addScaledVector(up, jolt * Math.sin(clock * 47));
      camera.position.addScaledVector(side, jolt * Math.sin(clock * 61));
    },
  };
}
