import * as THREE from 'three';
import { HOLES, TDE, altitude, holePull, tornVel } from '../game/world.js';

// A tidal disruption event. The planet becomes a cloud of grains that only feel the hole
// and, once the stream crosses itself, the friction that rounds its orbits into a disk.
const GRAINS = 2400, STRETCH = 5, STEP = 1 / 60, UP = new THREE.Vector3(0, 1, 0);

// What falls back lights the disk: a quick rise and then the t^-5/3 decay of the real ones (Rees 1988).
export function flareAt(since) {
  const x = (since - 2) / 7;
  return x <= 0 ? 0 : x < 1 ? x * x * (3 - 2 * x) : x ** (-5 / 3);
}

const pull = new THREE.Vector3(), radial = new THREE.Vector3(), round = new THREE.Vector3();
// `drag` is how fast friction brings it to a circular orbit, slowly sinking. Under 3 rs there are none left.
export function fall({ pos, vel }, since, drag, dt) {
  const { black, axis, gm, rs } = HOLES;
  vel.addScaledVector(holePull(black, pos, vel, pull), dt);
  const d = radial.subVectors(pos, black).length();
  if (since > 3 && d > 3 * rs) {
    round.crossVectors(axis, radial).setLength(Math.sqrt(gm / (d - 1.5 * rs))).addScaledVector(radial, -0.6 / d);
    vel.lerp(round, 1 - Math.exp(-drag * Math.min(1, (since - 3) / 4) * dt));
  }
  pos.addScaledVector(vel, dt);
}

export function createTde(scene, mesh, flare) {
  const { planet, approach, rest, grow } = TDE;
  const spots = new THREE.BufferAttribute(new Float32Array(GRAINS * 3), 3), tones = new THREE.BufferAttribute(new Float32Array(GRAINS * 3), 3);
  const body = () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3() });
  const grains = Array.from({ length: GRAINS }, () => ({ ...body(), drag: 0.15 + 0.6 * Math.random() })), ends = [body(), body()];
  const gas = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', spots).setAttribute('color', tones),
    new THREE.PointsMaterial({ vertexColors: true, size: 1.4, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const light = new THREE.PointLight(0xffd8a0, 0, 0, 1);
  gas.frustumCulled = gas.visible = false;
  gas.renderOrder = 2; // over the lens of the hole
  light.position.copy(HOLES.black);
  scene.add(gas, light);

  const out = new THREE.Vector3(), sight = new THREE.Vector3(), colour = new THREE.Color();
  const cool = new THREE.Color(planet.color), warm = new THREE.Color(0xff6a18), hot = new THREE.Color(0xe0ecff);
  let last = -Infinity;

  const tear = from => {
    out.copy(from).sub(HOLES.black).normalize();
    ends.forEach(({ pos, vel }, i) => {
      pos.copy(from).addScaledVector(out, i ? planet.r : -planet.r);
      vel.copy(tornVel);
    });
    for (const { pos, vel } of grains) {
      pos.randomDirection().multiplyScalar(planet.r * Math.cbrt(Math.random())).add(from);
      vel.copy(tornVel);
    }
  };
  const span = (long, thin) => {
    mesh.quaternion.setFromUnitVectors(UP, out);
    mesh.scale.set(thin, long, thin);
  };

  return (s, eye) => {
    const since = s.tde - approach, on = s.tde !== Infinity && since >= 0;
    mesh.scale.setScalar(1);
    mesh.quaternion.identity();
    gas.visible = on;
    flare.value = on ? flareAt(since) : 0;
    light.intensity = 160 * flare.value;
    if (!on) {
      last = -Infinity;
      if (s.tde === Infinity || s.planet === planet && altitude(s.pos, planet) < 4) return;
      // Still whole, but the tide already pulls it out of round.
      const long = 1 + 0.35 * THREE.MathUtils.smoothstep(s.tde, approach - 6, approach);
      out.copy(planet.pos).sub(HOLES.black).normalize();
      span(long, 1 / Math.sqrt(long));
      return;
    }
    if (last === -Infinity) {
      tear(s.wrecked.get(planet)?.pos ?? planet.pos);
      last = since;
    }

    for (let left = Math.min(0.2, since - last); left > 1e-6; left -= STEP) {
      const dt = Math.min(STEP, left);
      if (since < STRETCH) for (const g of ends) fall(g, 0, 0, dt);
      for (const g of grains) if (g.pos.distanceTo(HOLES.black) > HOLES.rs) fall(g, since, g.drag, dt);
    }
    last = since;

    // The planet itself, drawn out between its near and far sides until it is only a thread.
    const [near, far] = ends, born = THREE.MathUtils.smoothstep(since, rest - grow, rest);
    mesh.visible = since < STRETCH || born > 0;
    if (born > 0) mesh.scale.setScalar(born);
    else if (mesh.visible) {
      mesh.position.lerpVectors(near.pos, far.pos, 0.5);
      out.subVectors(far.pos, near.pos);
      const long = Math.max(1, out.length() / (2 * planet.r));
      out.normalize();
      span(long, (1 - THREE.MathUtils.smoothstep(since, 1.5, STRETCH)) / Math.sqrt(long) + 0.001);
    }

    const fade = Math.min(1, since / 1.5, (rest - since) / 10), deep = sight.subVectors(HOLES.black, eye).length();
    sight.divideScalar(deep);
    grains.forEach(({ pos }, i) => {
      const d = pos.distanceTo(HOLES.black), along = out.subVectors(pos, eye).dot(sight);
      // The hole's shadow hides what passes behind it.
      const hidden = d <= HOLES.rs || along > deep && out.addScaledVector(sight, -along).length() * deep / along < 2.6 * HOLES.rs;
      const heat = THREE.MathUtils.clamp((75 - d) / 45, 0, 1) * Math.min(1, since / 5);
      if (heat < 0.6) colour.lerpColors(cool, warm, heat / 0.6);
      else colour.lerpColors(warm, hot, (heat - 0.6) / 0.4);
      colour.multiplyScalar(hidden ? 0 : fade * (0.5 + 0.5 * heat) * THREE.MathUtils.clamp((260 - d) / 120, 0, 1));
      spots.setXYZ(i, pos.x, pos.y, pos.z);
      tones.setXYZ(i, colour.r, colour.g, colour.b);
    });
    spots.needsUpdate = tones.needsUpdate = true;
  };
}
