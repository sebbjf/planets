import * as THREE from 'three';
import { HOLES, TDE, altitude, holePull, tornVel } from '../game/world.js';
import { beam } from './bursts.js';
import { lensed } from './holes.js';

// A tidal disruption event, with the light and the motion worked out from the orbits instead of drawn by hand.
const GRAINS = 4000, STRETCH = 2.6, STEP = 1 / 60, UP = new THREE.Vector3(0, 1, 0);
const { black, axis, gm, rs } = HOLES, C2 = 2 * gm / rs, C = Math.sqrt(C2), ISCO = 3 * rs;
const { planet, approach, rest, grow } = TDE;

// The Roche limit, where the tide beats the planet's own gravity. Until there it holds.
// Its own constant, not TUNE.gravity: how floaty your jump feels must not move where it breaks.
const SELF_GRAVITY = 16;
export const ROCHE = 2.44 * planet.r * Math.cbrt(gm / (SELF_GRAVITY * planet.r ** 2));

const pull = new THREE.Vector3(), radial = new THREE.Vector3(), round = new THREE.Vector3(), turn = new THREE.Vector3();
function energy({ pos, vel }) {
  const d = radial.subVectors(pos, black).length();
  return vel.lengthSq() / 2 - gm / d - gm * turn.crossVectors(radial, vel).lengthSq() / (C2 * d ** 3);
}
const coast = ({ pos, vel }, dt) => {
  vel.addScaledVector(holePull(black, pos, vel, pull), dt);
  pos.addScaledVector(vel, dt);
};

// The planet as a cloud of grains. It falls whole down to the Roche limit; from there each grain is on its own. The near
// side is left with too little energy to escape and the far side with too much, so about half never comes back. The
// orbits precess so much that the stream runs into itself: friction then rounds the bound half into a disk.
export function createStream(count = GRAINS) {
  const body = () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3() });
  const heart = body(), ends = [body(), body()], out = new THREE.Vector3();
  const grains = Array.from({ length: count }, () => ({ ...body(), drag: 0.1 + 0.5 * Math.random(), bound: true, eaten: false }));
  const stream = {
    heart, ends, grains, split: -1, power: 0, flare: 0,
    start(from) {
      heart.pos.copy(from);
      heart.vel.copy(tornVel);
      Object.assign(stream, { split: -1, power: 0, flare: 0 });
    },
    step(dt) {
      if (stream.split < 0) {
        coast(heart, dt);
        if (heart.pos.distanceTo(black) > ROCHE) return;
        stream.split = 0;
        out.subVectors(heart.pos, black).normalize();
        ends.forEach((end, i) => {
          end.pos.copy(heart.pos).addScaledVector(out, i ? planet.r : -planet.r);
          end.vel.copy(heart.vel);
        });
        for (const g of grains) {
          g.pos.randomDirection().multiplyScalar(planet.r * Math.cbrt(Math.random())).add(heart.pos);
          g.vel.copy(heart.vel);
          g.bound = energy(g) < 0;
          g.eaten = false;
        }
        return;
      }
      stream.split += dt;
      if (stream.split < STRETCH) for (const end of ends) coast(end, dt);
      const shocked = Math.min(1, (stream.split - 1.5) / 3);
      let lost = 0;
      for (const g of grains) {
        if (g.eaten) continue;
        const { pos, vel } = g, d = radial.subVectors(pos, black).length();
        if (d <= rs * 1.02) { g.eaten = true; continue; }
        if (g.bound && shocked > 0 && d > ISCO && d < 110) {
          const before = vel.lengthSq();
          round.crossVectors(axis, radial).setLength(Math.sqrt(gm / (d - 1.5 * rs))).addScaledVector(radial, -0.6 / d);
          vel.lerp(round, 1 - Math.exp(-g.drag * shocked * dt));
          lost += Math.max(0, before - vel.lengthSq()) / 2;
        }
        coast(g, dt);
      }
      // The energy friction takes away is what shines; the hot gas then needs a while to cool.
      stream.power = lost / dt / count;
      const goal = Math.min(1, stream.power / 14);
      stream.flare += (goal - stream.flare) * (1 - Math.exp(-dt / (goal > stream.flare ? 0.5 : 5)));
    },
  };
  return stream;
}

const ray = new THREE.Vector3();
export function createTde(scene, mesh, flare) {
  // Two streaks per grain, one for each image.
  const spots = new THREE.BufferAttribute(new Float32Array(GRAINS * 12), 3), tones = new THREE.BufferAttribute(new Float32Array(GRAINS * 12), 3);
  const stream = createStream(), { heart, ends, grains } = stream;
  const gas = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', spots).setAttribute('color', tones),
    new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const light = new THREE.PointLight(0xffd8a0, 0, 0, 1);
  gas.frustumCulled = gas.visible = false;
  gas.renderOrder = 2; // over the lens of the hole
  light.position.copy(black);
  // Some of these events fire two jets along the axis, at close to the speed of light (Swift J1644+57).
  const jets = [1, -1].map(way => {
    const m = beam(0.09, 0xf0f8ff, 0x5070ff);
    m.position.copy(black).addScaledVector(axis, way * rs * 1.6);
    m.quaternion.setFromUnitVectors(UP, axis.clone().multiplyScalar(way));
    m.visible = false;
    scene.add(m);
    return { m, way };
  });
  scene.add(gas, light);

  const out = new THREE.Vector3(), sight = new THREE.Vector3(), tail = new THREE.Vector3(), colour = new THREE.Color();
  const cool = new THREE.Color(planet.color), red = new THREE.Color(0xff3808), warm = new THREE.Color(0xff9038), hot = new THREE.Color(0xfff4e0), blue = new THREE.Color(0x90b8ff);
  const tint = t => t < 0.35 ? colour.lerpColors(cool, red, t / 0.35) : t < 0.7 ? colour.lerpColors(red, warm, (t - 0.35) / 0.35)
    : t < 1.1 ? colour.lerpColors(warm, hot, (t - 0.7) / 0.4) : colour.lerpColors(hot, blue, Math.min(1, (t - 1.1) / 0.6));
  const skin = mesh.material.color.clone(), molten = new THREE.Color(0xff9050);
  let last = -Infinity;

  const span = (long, thin) => {
    mesh.quaternion.setFromUnitVectors(UP, out);
    mesh.scale.set(thin, long, thin);
  };
  // Still whole, but the tide, which grows as 1 / distance^3, pulls it out of round and kneads it until it glows.
  const swell = pos => {
    const d = out.subVectors(pos, black).length(), tide = (ROCHE / d) ** 3;
    out.divideScalar(d);
    span(1 + 0.6 * tide, 1 / Math.sqrt(1 + 0.6 * tide));
    mesh.material.color.copy(skin).lerp(molten, Math.min(1, tide));
  };

  return (s, eye, t) => {
    const since = s.tde - approach, on = s.tde !== Infinity && since >= 0;
    mesh.scale.setScalar(1);
    mesh.quaternion.identity();
    mesh.material.color.copy(skin);
    mesh.material.depthWrite = true;
    mesh.renderOrder = 0;
    gas.visible = on;
    for (const { m } of jets) m.visible = false;
    if (!on) {
      last = -Infinity;
      flare.value = light.intensity = 0;
      if (s.tde !== Infinity && !(s.planet === planet && altitude(s.pos, planet) < 4)) swell(planet.pos);
      return;
    }
    if (last === -Infinity) {
      stream.start(s.wrecked.get(planet)?.pos ?? planet.pos);
      last = since;
    }
    for (let left = Math.min(0.2, since - last); left > 1e-6; left -= STEP) stream.step(Math.min(STEP, left));
    last = since;
    const { split } = stream, end = Math.min(1, (rest - since) / 8);
    flare.value = stream.flare * end;
    light.intensity = 200 * flare.value;

    const deep = sight.subVectors(black, eye).length();
    sight.divideScalar(deep);
    const born = THREE.MathUtils.smoothstep(since, rest - grow, rest);
    mesh.visible = split < STRETCH || born > 0;
    if (born > 0) mesh.scale.setScalar(born);
    else if (mesh.visible) {
      if (split < 0) {
        mesh.position.copy(heart.pos);
        swell(heart.pos);
      } else {
        // Drawn out between its near and far sides until it is only a thread.
        const [near, far] = ends;
        mesh.position.lerpVectors(near.pos, far.pos, 0.5);
        out.subVectors(far.pos, near.pos);
        const long = Math.max(1, out.length() / (2 * planet.r));
        out.normalize();
        span(long, (1 - THREE.MathUtils.smoothstep(split, 0.4, STRETCH)) / Math.sqrt(long) + 0.001);
        mesh.material.color.copy(molten).multiplyScalar(1 + split);
      }
      // Behind the hole it must not stop the lens from being drawn over it.
      if (ray.subVectors(mesh.position, eye).dot(sight) > deep) {
        mesh.material.depthWrite = false;
        mesh.renderOrder = 0.5;
      }
    }

    // Beamed forwards at 0.9 c, the jet that points at you outshines the other.
    const reach = THREE.MathUtils.clamp((split - 3) * 45, 0, 170);
    for (const { m, way } of jets) {
      m.visible = reach > 0 && flare.value > 0.02;
      const facing = -way * axis.dot(sight);
      m.scale.set(reach, reach, reach);
      m.renderOrder = facing > 0 ? 2 : 0;
      m.material.uniforms.time.value = t;
      m.material.uniforms.power.value = 1.6 * flare.value * Math.min(2, (0.44 / (1 - 0.9 * facing)) ** 2 + 0.25);
    }

    const fade = split < 0 ? 0 : Math.min(1, split / 0.8) * end;
    grains.forEach(({ pos, vel, eaten }, i) => {
      const d = radial.subVectors(pos, black).length(), v2 = vel.lengthSq() / C2;
      const seen = fade > 0 && !eaten;
      let shift = 1;
      if (seen) {
        // Redshift of the climb out and of its own clock, and Doppler: towards you it turns bluer and brighter.
        const toward = ray.subVectors(eye, pos).normalize().dot(vel) / C;
        shift = Math.sqrt(Math.max(0.02, 1 - rs / d - v2)) / Math.max(0.2, 1 - toward);
        tail.copy(pos).addScaledVector(vel, -0.05);
      }
      const heat = Math.min(1, (ISCO * 1.25 / d) ** 0.75) * Math.min(1, 0.45 + split / 6);
      tint(heat * shift).multiplyScalar(seen ? fade * (0.4 + 0.6 * heat) * Math.min(3, shift ** 4) * THREE.MathUtils.clamp((420 - d) / 150, 0, 1) : 0);
      for (const [k, side] of [1, -1].entries()) {
        const at = i * 4 + k * 2, gain = seen ? lensed(pos, eye, sight, deep, side, out) : 0;
        spots.setXYZ(at, out.x, out.y, out.z);
        tones.setXYZ(at, colour.r * gain, colour.g * gain, colour.b * gain);
        const dim = gain && 0.25 * lensed(tail, eye, sight, deep, side, out);
        // A streak with one end hidden would cut across the shadow.
        if (gain && !dim) tones.setXYZ(at, 0, 0, 0);
        spots.setXYZ(at + 1, out.x, out.y, out.z);
        tones.setXYZ(at + 1, colour.r * dim, colour.g * dim, colour.b * dim);
      }
    });
    spots.needsUpdate = tones.needsUpdate = true;
  };
}
