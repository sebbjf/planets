import * as THREE from 'three';
import { CANNONS, COMETS, PLANETS, GREEN, CHROME, MARBLE, SEA, VOLCANO, ROUTES, TUNE, HOLES, muzzle, center, cometPos, upOf, wheelTurn, NEON, CLASH, BINARY } from '../game/world.js';
import { water, marble, fire, tick } from './effects.js';
import { glowShell, ground, plasma } from './surfaces.js';
import { createHoles, flare as feast } from './holes.js';
import { createTde } from './tde.js';
import { createNovas } from './nova.js';
import { createKilonova } from './kilonova.js';
import { createTide } from './tide.js';
import { createAmbient } from './ambient.js';
import { cubePose, pullOf, shadowShows } from '../game/pose.js';

const UP = new THREE.Vector3(0, 1, 0);
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const randomDir = () => new THREE.Vector3().setFromSphericalCoords(1, Math.acos(2 * random() - 1), random() * Math.PI * 2);
const steps = new THREE.DataTexture(new Uint8Array([50, 120, 255]), 3, 1, THREE.RedFormat);
steps.needsUpdate = true;
const material = params => new THREE.MeshToonMaterial({ ...params, gradientMap: steps });
const lambert = color => material({ color });

function skyDome() {
  const geo = new THREE.SphereGeometry(500, 64, 48);
  const [floor, horizon, zenith, sun, fill] = [0x080818, 0x7080b8, 0x181840, 0xfff0d0, 0x5ff0ff].map(c => new THREE.Color(c));
  const key = new THREE.Vector3(1, 2, 1.5).normalize(), back = new THREE.Vector3(-2, 0.4, -1).normalize();
  const pos = geo.attributes.position, colors = [], v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    c.lerpColors(horizon, v.y > 0 ? zenith : floor, Math.min(1, Math.abs(v.y) * 1.6));
    c.lerp(sun, THREE.MathUtils.smoothstep(v.dot(key), 0.9, 0.98));
    c.lerp(fill, THREE.MathUtils.smoothstep(v.dot(back), 0.93, 0.99) * 0.6);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  dome.visible = false;
  return dome;
}

function mirrorPlayer(material) {
  const uniforms = { toPlayer: { value: new THREE.Matrix4() }, playerColor: { value: new THREE.Color() } };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec3 vAt, vOut;\n' + shader.vertexShader.replace('#include <fog_vertex>',
      `#include <fog_vertex>
      vAt = (modelMatrix * vec4(position, 1.0)).xyz;
      vOut = mat3(modelMatrix) * normal;`);
    shader.fragmentShader = 'uniform mat4 toPlayer;\nuniform vec3 playerColor;\nvarying vec3 vAt, vOut;\n' +
      shader.fragmentShader.replace('#include <envmap_fragment>', `#include <envmap_fragment>
      {
        // A film as thin as a soap bubble's: its colours change with the angle.
        float graze = 1.0 - abs(dot(normalize(vAt - cameraPosition), normalize(vOut)));
        outgoingLight += (0.5 + 0.5 * cos(6.2832 * (graze * 1.6 + vec3(0.0, 0.33, 0.67)))) * graze * graze * 0.35;
      }
      {
        vec3 ray = reflect(normalize(vAt - cameraPosition), normalize(vOut));
        vec3 o = (toPlayer * vec4(vAt, 1.0)).xyz, d = (toPlayer * vec4(ray, 0.0)).xyz;
        vec3 a = (-0.5 - o) / d, b = (0.5 - o) / d, lo = min(a, b), hi = max(a, b);
        float near = max(max(lo.x, lo.y), lo.z), far = min(min(hi.x, hi.y), hi.z);
        if (near > 0.0 && near < far) {
          vec3 p = o + d * near;
          bool eye = p.z > 0.499 && abs(abs(p.x) - 0.2) < 0.08 && abs(p.y - 0.12) < 0.14;
          float side = p.y > 0.499 ? 1.1 : abs(p.z) > 0.499 ? 0.95 : 0.8;
          outgoingLight = mix(outgoingLight, eye ? vec3(0.006) : playerColor * side, 0.85);
        }
      }`);
  };
  return uniforms;
}

function bushes(r) {
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.35, 0), lambert(0x2f7040), 40);
  const m = new THREE.Object3D();
  for (let i = 0; i < mesh.count; i++) {
    const y = -0.15 + random() * 0.65, a = random() * Math.PI * 2, flat = Math.sqrt(1 - y * y);
    const dir = new THREE.Vector3(flat * Math.cos(a), y, flat * Math.sin(a));
    m.scale.setScalar(0.7 + random() * 0.3);
    m.position.copy(dir).multiplyScalar(r + 0.15 * m.scale.y);
    m.quaternion.setFromUnitVectors(UP, dir);
    m.updateMatrix();
    mesh.setMatrixAt(i, m.matrix);
  }
  return mesh;
}

function neonBall(p) {
  const { pos, r, color } = p;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r - 0.05, 48, 32), plasma(color, NEON.find(q => q !== p).color));
  const aura = glowShell(r * 2.3, color, 0.22, 4), shell = glowShell(r * 1.4, color, 0.6);
  mesh.add(shell, aura);
  Object.assign(mesh.userData, { aura, shell });
  mesh.position.copy(pos);
  return mesh;
}

// A cluster of crystals growing out of the ground.
const crystal = new THREE.ConeGeometry(0.16, 1, 5).translate(0, 0.4, 0);
function cluster(paint) {
  const group = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(crystal, paint);
    m.position.set(random() * 0.4 - 0.2, 0, random() * 0.4 - 0.2);
    m.rotation.set(random() * 1.2 - 0.6, random() * 3, random() * 1.2 - 0.6);
    m.scale.setScalar(0.5 + random() * 0.6);
    group.add(m);
  }
  return group;
}

function planet(p) {
  const { pos, r, color, ring, axis, neon } = p;
  if (neon) return neonBall(p);
  const geo = ring ? new THREE.TorusGeometry(ring, r, 40, 120) : new THREE.IcosahedronGeometry(r, 24);
  if (ring) geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis));
  const mesh = new THREE.Mesh(geo, ground(ring ? 'quartz' : p === GREEN ? 'meadow' : 'regolith', steps));
  mesh.position.copy(pos);

  const rock = new THREE.DodecahedronGeometry(0.3), stone = lambert(new THREE.Color(color).multiplyScalar(0.45));
  const gem = p === GREEN ? null : material({ color: ring ? 0xffc8d8 : 0x70e0ff, emissive: ring ? 0x702040 : 0x106080 });
  for (let i = 0; i < (ring ? 40 : r * 2); i++) {
    const m = gem && i % 2 ? cluster(gem) : new THREE.Mesh(rock, stone);
    const dir = randomDir();
    if (ring) {
      const on = center({ pos: new THREE.Vector3(), ring, axis }, randomDir());
      dir.copy(on).normalize().applyAxisAngle(new THREE.Vector3().crossVectors(axis, on).normalize(), random() * Math.PI * 2);
      m.position.copy(on).addScaledVector(dir, r);
    } else m.position.copy(dir).multiplyScalar(r);
    m.quaternion.setFromUnitVectors(UP, dir);
    m.scale.setScalar(0.4 + random());
    mesh.add(m);
  }
  if (p === GREEN) mesh.add(bushes(r));
  return mesh;
}

const DUST = { pool: 24, life: 0.4, speed: 4.5, sizes: [1, 0.75, 0.4], colors: [0xe8e0d0, 0xb0a8a0, 0x706870] };

function createDust(scene) {
  const geo = new THREE.CircleGeometry(0.22, 6);
  const looks = DUST.colors.map(color => new THREE.MeshBasicMaterial({ color }));
  const pool = Array.from({ length: DUST.pool }, () => {
    const mesh = new THREE.Mesh(geo, looks[0]);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, vel: new THREE.Vector3(), age: 0 };
  });
  const side = new THREE.Vector3(), front = new THREE.Vector3();
  let next = 0;

  return {
    puff(pos, up, count) {
      side.set(up.y, -up.x, 0);
      if (side.lengthSq() < 0.01) side.set(0, up.z, -up.y);
      side.normalize();
      front.crossVectors(side, up);
      const start = Math.random() * Math.PI * 2;
      for (let i = 0; i < count; i++) {
        const p = pool[next++ % DUST.pool], a = start + i / count * Math.PI * 2;
        p.vel.set(0, 0, 0).addScaledVector(side, Math.cos(a)).addScaledVector(front, Math.sin(a));
        p.mesh.position.copy(pos).addScaledVector(up, 0.2 - TUNE.half).addScaledVector(p.vel, 0.4);
        p.vel.multiplyScalar(DUST.speed).addScaledVector(up, 0.8);
        p.age = 0;
        p.mesh.visible = true;
      }
    },
    update(dt, camera) {
      for (const p of pool) {
        if (!p.mesh.visible) continue;
        p.age += dt;
        if (p.age >= DUST.life) { p.mesh.visible = false; continue; }
        const frame = Math.floor(p.age / DUST.life * DUST.sizes.length);
        p.mesh.material = looks[frame];
        p.mesh.scale.setScalar(DUST.sizes[frame]);
        p.mesh.position.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(Math.exp(-6 * dt));
        p.mesh.quaternion.copy(camera.quaternion);
      }
    },
  };
}

const PAD = { motes: 9, rise: 3, lit: 8, speed: 0.12, hurry: 4, near: 2.5 };

function createBridges(scene) {
  const bit = new THREE.OctahedronGeometry(0.14);
  const pads = ROUTES.flatMap(([a, b]) => [[a, b], [b, a]]).map(pair => {
    const paint = new THREE.MeshBasicMaterial({ color: new THREE.Color(pair[1].color).lerp(new THREE.Color(0xffffff), 0.35),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const base = new THREE.Group();
    const motes = Array.from({ length: PAD.motes }, () => new THREE.Mesh(bit, paint));
    base.add(...motes);
    scene.add(base);
    return { pair, base, motes, phase: 0, glow: 0, on: false };
  });
  const out = new THREE.Vector3();

  return (t, dt, s) => {
    let entered = false;
    for (const pad of pads) {
      const [from] = pad.pair;
      pad.base.visible = !pad.pair.some(p => s.wrecked.has(p));
      muzzle(pad.pair, out).sub(from.pos).normalize();
      pad.base.quaternion.setFromUnitVectors(UP, out);
      pad.base.position.copy(from.pos).addScaledVector(out, from.r);
      const on = s.grounded && s.planet === from && pad.base.position.distanceTo(s.pos) < PAD.near;
      entered ||= on && !pad.on;
      pad.on = on;
      pad.glow += ((on ? 1 : 0) - pad.glow) * (1 - Math.exp(-4 * dt));
      pad.phase += dt * PAD.speed * (1 + (PAD.hurry - 1) * pad.glow);
      const rise = PAD.rise + (PAD.lit - PAD.rise) * pad.glow;
      pad.motes.forEach((m, i) => {
        const k = (pad.phase + i / PAD.motes) % 1, a = i * 2.4 + t * 0.4;
        const wide = (0.4 + 1.2 * ((i * 0.618) % 1)) * (1 - pad.glow * k);
        m.position.set(Math.cos(a) * wide, 0.2 + k * rise, Math.sin(a) * wide);
        const size = Math.sin(k * Math.PI) * (1 + 0.6 * pad.glow);
        m.scale.set(size, size * (1 + 1.5 * pad.glow), size);
      });
    }
    return entered;
  };
}

export function createScene(volcano, render) {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffdfae, 2);
  sun.position.set(1, 2, 1.5);
  scene.add(sun, new THREE.HemisphereLight(0x8090e8, 0x8a70e0, 0.9));
  const glow = new THREE.PointLight(0x5ff0ff, 40, 16, 1);
  const meshes = PLANETS.map(planet);
  scene.add(...meshes);

  const sky = new THREE.Color(0x060613), dome = skyDome();
  scene.background = sky;
  scene.add(dome);
  const meshOf = p => meshes[PLANETS.indexOf(p)];
  const chrome = meshOf(CHROME);
  const cube = new THREE.WebGLCubeRenderTarget(128);
  const mirror = new THREE.CubeCamera(0.1, 1000, cube);
  mirror.position.copy(CHROME.pos);
  chrome.clear();
  chrome.geometry = new THREE.SphereGeometry(CHROME.r, 48, 32);
  chrome.material = new THREE.MeshBasicMaterial({ color: 0xd8d8f0, envMap: cube.texture });
  const mirrored = mirrorPlayer(chrome.material);
  const reflect = renderer => {
    player.updateMatrixWorld();
    mirrored.toPlayer.value.copy(player.matrixWorld).invert();
    mirrored.playerColor.value.copy(player.material.color);
    const seen = shadow.visible, cubed = player.visible;
    const mirrorBall = chrome.visible;
    chrome.visible = player.visible = shadow.visible = false;
    dome.visible = true;
    ambient.far.visible = false;
    scene.background = null;
    mirror.update(renderer, scene);
    scene.background = sky;
    dome.visible = false;
    ambient.far.visible = true;
    chrome.visible = mirrorBall;
    player.visible = cubed;
    shadow.visible = seen;
  };

  const stars = [];
  for (let i = 0; i < 450; i++) stars.push(...randomDir().multiplyScalar(400).toArray());
  const starGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(stars, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x5c5c6c, size: 1, sizeAttenuation: false })));

  const player = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1, 1, 14, 1), material({ color: 0xf2d14b, emissive: 0x80701c }));
  const eye = new THREE.BoxGeometry(0.16, 0.28, 0.06), black = new THREE.MeshBasicMaterial({ color: 0x111111 });
  for (const x of [-0.2, 0.2]) {
    const m = new THREE.Mesh(eye, black);
    m.position.set(x, 0.12, 0.5);
    player.add(m);
  }

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.6, 12),
    new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.45, depthWrite: false }));

  const halo = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  head.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 1), halo(0x5ff0ff, 0.35)),
    new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 1), halo(0x3350c0, 0.3)));
  const tail = [];
  const bit = new THREE.OctahedronGeometry(0.5);
  const near = new THREE.Color(0xc8ffff), far = new THREE.Color(0x3350c0);
  for (let back = 0.5; back <= TUNE.tail; back += 0.3) {
    const k = back / TUNE.tail;
    const m = new THREE.Mesh(bit, new THREE.MeshBasicMaterial({ color: near.clone().lerp(far, k) }));
    tail.push([m, back, 1.5 - k]);
    scene.add(m);
  }
  const speck = new THREE.BoxGeometry(0.22, 0.22, 0.22), pale = new THREE.MeshBasicMaterial({ color: 0x8ff0ff });
  const sparks = Array.from({ length: 24 }, (_, i) => {
    const m = new THREE.Mesh(speck, pale);
    scene.add(m);
    return [m, i / 24, new THREE.Vector3().randomDirection().multiplyScalar(0.6 + Math.random())];
  });
  scene.add(player, shadow, head, glow);
  const comets = COMETS.map((_, line) => {
    if (!line) return { head, tail, sparks };
    const copy = list => list.map(([m, ...rest]) => [m.clone(), ...rest]);
    const twin = { head: head.clone(), tail: copy(tail), sparks: copy(sparks) };
    scene.add(twin.head, ...[...twin.tail, ...twin.sparks].map(([m]) => m));
    return twin;
  });

  const stopRings = [], at = new THREE.Vector3();
  const hoops = new THREE.Group();
  hoops.position.copy(MARBLE.pos);
  scene.add(hoops);
  COMETS.forEach(({ stops, turns }, line) => {
    for (const { pos, planet: p } of stops) {
      const on = center(p, pos), up = pos.clone().sub(on).normalize();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.25, 6, 32), new THREE.MeshBasicMaterial({ color: 0x8ff0ff }));
      ring.position.copy(on).addScaledVector(up, p.r + 0.2);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), up);
      stopRings.push([ring, line, p]);
      if (turns) {
        ring.position.sub(hoops.position);
        hoops.add(ring);
      } else scene.add(ring);
    }
  });

  const ball = new THREE.IcosahedronGeometry(1, 1), glint = new THREE.OctahedronGeometry(0.16);
  const goldCore = new THREE.MeshBasicMaterial({ color: 0xfff2b0 }), goldHalo = halo(0xffc428, 0.45), goldFar = halo(0xff9a10, 0.2);
  const sunlet = () => {
    const base = new THREE.Group(), heart = new THREE.Group(), spin = new THREE.Group();
    for (const [paint, size] of [[goldCore, 0.45], [goldHalo, 0.85], [goldFar, 1.4]]) {
      const m = new THREE.Mesh(ball, paint);
      m.scale.setScalar(size);
      heart.add(m);
    }
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(glint, goldCore), a = i / 6 * Math.PI * 2;
      m.position.set(Math.cos(a) * 1.5, Math.sin(a * 2) * 0.4, Math.sin(a) * 1.5);
      spin.add(m);
    }
    base.add(heart, spin);
    scene.add(base);
    return { base, heart, spin };
  };
  const cannons = CANNONS.map(sunlet);
  const novas = createNovas(scene), kilonova = createKilonova(scene, NEON.map(meshOf)), tde = createTde(scene, chrome, feast);

  // Gas torn off by the tides. Each grain only feels the gravity of the two balls, with the masses their orbit
  // implies (Kepler, shared by volume), so streams bend, wrap around and fall back on their own.
  const GM = 4 * Math.PI ** 2 * BINARY.a ** 3 / BINARY.period ** 2;
  const bodies = NEON.map(p => ({ p, gm: GM * p.r ** 3 / NEON.reduce((sum, q) => sum + q.r ** 3, 0),
    was: p.pos.clone(), vel: new THREE.Vector3(), due: 0 }));
  const GRAINS = 1500, LIFE = 1.3;
  const spots = new THREE.BufferAttribute(new Float32Array(GRAINS * 3), 3), tones = new THREE.BufferAttribute(new Float32Array(GRAINS * 3), 3);
  const grains = Array.from({ length: GRAINS }, () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), age: LIFE, tone: null }));
  const gas = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', spots).setAttribute('color', tones),
    new THREE.PointsMaterial({ vertexColors: true, size: 0.75, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  gas.frustumCulled = false;
  scene.add(gas);
  const across = new THREE.Vector3(), side = new THREE.Vector3(), pull = new THREE.Vector3();
  let then = 0, next = 0;
  const exchange = t => {
    const dt = THREE.MathUtils.clamp(t - then, 0, 0.05);
    then = t;
    const [a, b] = NEON, d = across.subVectors(b.pos, a.pos).length();
    // Merged into one ball there is nothing left to tear off.
    const two = d > 1;
    across.divideScalar(two ? d : 1);
    bodies.forEach((body, n) => {
      const { p } = body, other = bodies[1 - n].p, way = n ? -1 : 1;
      if (dt) body.vel.subVectors(p.pos, body.was).divideScalar(dt);
      body.was.copy(p.pos);
      // Tidal strain grows as (other radius / distance) cubed for equal densities: the small ball suffers more.
      const strain = two ? Math.min(0.09, (other.r / d) ** 3) : 0;
      if (two) body.due += dt * (25 + 350000 * strain ** 2);
      for (; body.due >= 1; body.due--) {
        const g = grains[next = (next + 1) % GRAINS];
        // It leaves through the point facing the other ball, carrying the orbital speed of its source.
        side.copy(across).multiplyScalar(way).addScaledVector(pull.randomDirection(), 0.07).normalize();
        g.pos.copy(p.pos).addScaledVector(side, p.r * 1.05);
        g.vel.copy(body.vel).addScaledVector(side, Math.sqrt(2 * body.gm / p.r) * (0.58 + 0.06 * Math.random()));
        g.age = 0;
        g.tone = p.color;
      }
      // Two bulges, towards and away from the other ball, keeping the volume.
      if (!two) return;
      const long = 1 + 5 * strain;
      const mesh = meshes[PLANETS.indexOf(p)];
      for (const glow of [mesh.userData.shell, mesh.userData.aura]) {
        glow.quaternion.setFromUnitVectors(UP, across);
        glow.scale.x /= Math.sqrt(long);
        glow.scale.y *= long;
        glow.scale.z /= Math.sqrt(long);
      }
    });
    const colour = new THREE.Color();
    grains.forEach((g, i) => {
      for (let step = 0; step < 4 && g.age < LIFE; step++) {
        for (const { p, gm } of bodies) {
          const far = pull.subVectors(p.pos, g.pos).length();
          if (far < p.r && g.age > 0.1) g.age = LIFE;
          g.vel.addScaledVector(pull, gm / Math.max(far, p.r) ** 3 * dt / 4);
        }
        g.pos.addScaledVector(g.vel, dt / 4);
        g.age += dt / 4;
      }
      const glow = Math.max(0, 1 - g.age / LIFE);
      spots.setXYZ(i, g.pos.x, g.pos.y, g.pos.z);
      colour.set(g.tone ?? 0).multiplyScalar(glow);
      tones.setXYZ(i, colour.r, colour.g, colour.b);
    });
    spots.needsUpdate = tones.needsUpdate = true;
  };
  const LAST = 1.3;
  const shell = new THREE.SphereGeometry(1, 48, 32), clash = { value: 0 };
  const waves = [0, 1, 2].map(i => {
    const mesh = new THREE.Mesh(shell, new THREE.ShaderMaterial({
      uniforms: { one: { value: new THREE.Color(NEON[0].color) }, two: { value: new THREE.Color(NEON[1].color) }, time: clash, fade: { value: 0 } },
      vertexShader: `varying vec3 n, at, on; void main() { on = position; vec4 v = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; at = v.xyz; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform vec3 one, two; uniform float time, fade; varying vec3 n, at, on;
        void main() {
          float swirl = smoothstep(-0.4, 0.4, sin(on.x * 5.0 + time * 7.0) + sin(on.y * 6.0 - time * 5.0) * sin(on.z * 4.0));
          gl_FragColor = vec4(mix(one, two, swirl), fade * pow(1.0 - abs(dot(normalize(n), normalize(at))), 2.0));
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, delay: i * 0.18 };
  });
  const flash = new THREE.Mesh(shell, halo(0xffffff, 0));
  scene.add(flash);
  let hit = -Infinity, close = false, hops = 0;
  const soft = document.createElement('canvas');
  soft.width = soft.height = 64;
  const pen = soft.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const a = random() * Math.PI * 2, far = 22 * random(), x = 32 + Math.cos(a) * far, y = 32 + Math.sin(a) * far * 0.6;
    const wide = 4 + 6 * random(), dab = pen.createRadialGradient(x, y, 0, x, y, wide);
    dab.addColorStop(0, 'rgba(255,255,255,0.22)');
    dab.addColorStop(1, 'rgba(255,255,255,0)');
    pen.fillStyle = dab;
    pen.fillRect(0, 0, 64, 64);
  }
  const wisp = new THREE.CanvasTexture(soft), nebula = new THREE.Group();
  nebula.position.copy(BINARY.center);
  scene.add(nebula);
  nebula.rotation.x = 0.4;
  const onArm = (arm, k, loose, out = new THREE.Vector3()) => {
    const a = arm * Math.PI + k * 4.2, far = 7 + 34 * k;
    return out.set(Math.cos(a) * far, 0, Math.sin(a) * far)
      .addScaledVector(randomDir(), loose * (2 + 7 * k) * random()).multiply(new THREE.Vector3(1, 0.55, 1));
  };
  const violet = new THREE.Color(0x4a3090);
  const tints = [];
  NEON.forEach((p, arm) => [0.1, 0.45, 0.85].forEach(k => {
    const paint = new THREE.SpriteMaterial({ map: wisp, color: new THREE.Color(p.color).lerp(violet, 0.35 + 0.6 * k),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    tints.push(paint);
    for (let i = 0; i < 9; i++) {
      const puff = new THREE.Sprite(paint);
      onArm(arm, Math.max(0, k + (random() - 0.5) * 0.35), 0.4, puff.position);
      puff.scale.setScalar(8 + 12 * random());
      nebula.add(puff);
    }
  }));
  const specks = [], hues = [], white = new THREE.Color(0xfff0e0);
  for (let i = 0; i < 900; i++) {
    const arm = i % 2, k = random() ** 1.3;
    specks.push(...onArm(arm, k, i % 5 ? 0.35 : 1.2).toArray());
    const c = new THREE.Color(NEON[arm].color).lerp(violet, k * 0.8).lerp(white, Math.max(0, 0.6 - 2 * k));
    hues.push(...c.multiplyScalar((1 - 0.6 * k) * (0.3 + 0.7 * random() ** 3)).toArray());
  }
  const shimmer = new THREE.PointsMaterial({ vertexColors: true, size: 1, sizeAttenuation: false,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  nebula.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(specks, 3))
    .setAttribute('color', new THREE.Float32BufferAttribute(hues, 3)), shimmer));
  const burst = (t, { pos: eye, merger }) => {
    const [a, b] = NEON, near = a.pos.distanceTo(b.pos) < CLASH;
    if (near && !close || merger.hops > hops) hit = t;
    hops = merger.hops;
    close = near;
    clash.value = t;
    const seen = THREE.MathUtils.clamp((90 - eye.distanceTo(BINARY.center)) / 55, 0, 1);
    nebula.rotation.y = -t * 0.04;
    for (const paint of tints) paint.opacity = (0.1 - 0.06 * seen) * (1 + 0.15 * Math.sin(t * 0.7));
    shimmer.opacity = 0.6 - 0.35 * seen;
    const bang = Math.max(0, 1 - (t - hit) / 0.45);
    flash.visible = bang > 0;
    flash.position.lerpVectors(a.pos, b.pos, 0.5);
    flash.scale.setScalar(1.5 + 7 * (1 - bang));
    flash.material.opacity = 0.9 * bang * bang * seen;
    for (const p of NEON) meshes[PLANETS.indexOf(p)].userData.aura.scale.multiplyScalar(1 + 0.5 * bang);
    for (const { mesh, delay } of waves) {
      const age = (t - hit - delay) / LAST;
      mesh.visible = age >= 0 && age < 1;
      if (!mesh.visible) continue;
      mesh.position.lerpVectors(a.pos, b.pos, 0.5);
      mesh.scale.setScalar(3 + 25 * (1 - (1 - age) ** 2));
      mesh.material.uniforms.fade.value = (1 - age) * seen;
    }
  };
  const trail = (t, s) => {
    NEON.forEach((p, i) => meshes[PLANETS.indexOf(p)].userData.aura.scale.setScalar(1 + 0.12 * Math.sin(t * 7 + i * Math.PI)));
    NEON.forEach(p => meshes[PLANETS.indexOf(p)].userData.shell.scale.setScalar(1));
    exchange(t);
    burst(t, s);
    kilonova(t, s);
  };

  const ambient = createAmbient(scene);
  const orbit = marble(meshOf(MARBLE), MARBLE.r);
  const sea = water(meshOf(SEA), SEA.r, glow);
  const flicker = fire(meshOf(VOLCANO), VOLCANO.r, randomDir, volcano);

  const moveComet = (t, cometT, s, eye) => {
    tick(t);
    meshes.forEach((m, i) => {
      m.position.copy(PLANETS[i].pos);
      if (PLANETS[i].ring) m.quaternion.copy(wheelTurn);
    });
    hoops.quaternion.copy(wheelTurn);
    trail(t, s);
    cannons.forEach(({ base, heart, spin }, i) => {
      const [from] = CANNONS[i], out = muzzle(CANNONS[i]).sub(from.pos).normalize();
      base.quaternion.setFromUnitVectors(UP, out);
      base.position.copy(from.pos).addScaledVector(out, from.r);
      heart.position.y = spin.position.y = 1.3 + 0.15 * Math.sin(t * 2 + i);
      heart.scale.setScalar(1 + 0.08 * Math.sin(t * 6 + i));
      spin.rotation.y = t * 1.5;
    });
    novas(t, s, cannons);
    meshes.forEach((m, i) => { m.visible = !s.wrecked.has(PLANETS[i]); });
    tde(s, eye, t);
    sealine.visible = !s.wrecked.has(SEA) && !s.wrecked.has(VOLCANO);
    if (NEON.some(p => s.wrecked.has(p))) for (const m of [gas, flash, ...waves.map(w => w.mesh)]) m.visible = false;
    else gas.visible = true;
    mirror.position.copy(chrome.position);
    const stretch = 1 + s.charge;
    flicker(t);
    orbit(t);
    sea.draw();
    comets.forEach(({ head, tail, sparks }, line) => {
      cometPos(s, cometT, 0, head.position, line);
      head.rotation.set(t * 3, t * 2, 0);
      head.scale.setScalar(1 + 0.08 * Math.sin(t * 9));
      const long = line === s.line ? stretch : 1;
      for (const [m, back, size] of tail) {
        cometPos(s, cometT, back * long, m.position, line);
        m.scale.setScalar(size * (1 + 0.2 * Math.sin(t * 14 - back * 2.5)) * (1 + 0.6 * (long - 1)));
      }
      for (const [m, phase, drift] of sparks) {
        const age = (phase + t * 0.8) % 1;
        cometPos(s, cometT, age * TUNE.tail * 1.4 * long, m.position, line).addScaledVector(drift, age * 1.6);
        m.scale.setScalar(1 - age);
      }
    });
    glow.position.copy(comets[s.line].head.position);
    for (const [ring, line, p] of stopRings) {
      ring.visible = !s.wrecked.has(p);
      const near = Math.max(0, 1 - ring.getWorldPosition(at).distanceTo(comets[line].head.position) / 40);
      ring.scale.setScalar(1 + 0.6 * near * near);
    }
  };

  const seaUp = new THREE.Vector3();
  const onSea = s => s.planet === SEA ? seaUp.copy(s.pos).sub(s.planet.pos).normalize() : null;
  const sealine = new THREE.Group();
  scene.add(sealine);
  const tide = createTide(sealine, volcano, sea);
  const splash = (dt, s) => sea.step(dt, onSea(s), s);
  const lift = s => s.grounded && onSea(s) ? sea.lift(seaUp) : 0;

  const box = player.geometry.attributes.position, rest = box.array.slice();
  let stretched = 0;
  const spaghetti = k => {
    if (k === stretched) return;
    stretched = k;
    for (let i = 0; i < box.count; i++) {
      const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2], end = y + 0.5;
      const thin = 1 - 0.85 * k * end ** 0.5, wob = Math.sin(end * 9 - k * 25) * 0.25 * k * end;
      box.setXYZ(i, x * thin + wob, y + k * 7 * end ** 3, z * thin);
    }
    box.needsUpdate = true;
    player.geometry.computeVertexNormals();
    player.geometry.computeBoundingSphere();
  };

  const beam = new THREE.Group(), star = new THREE.Group(), grain = new THREE.OctahedronGeometry(0.12);
  const flare = halo(0xffd860, 0.8), thread = halo(0xffc428, 0.7), ember = halo(0xff8a20, 0.6);
  const piece = (paint, x = 1, y = x, z = x, parent = beam) => {
    const m = new THREE.Mesh(grain, paint);
    m.scale.set(x, y, z);
    parent.add(m);
    return m;
  };
  piece(goldCore, 2, 2.8, 2, star);
  piece(flare, 9, 0.5, 0.5, star);
  piece(flare, 0.5, 0.5, 9, star);
  piece(flare, 0.7, 9, 0.7, star);
  const aura = new THREE.Mesh(ball, goldFar);
  aura.scale.setScalar(0.6);
  beam.add(star, aura);
  const helix = Array.from({ length: 32 }, (_, i) => piece(i < 8 ? flare : i < 20 ? thread : ember));
  const motes = Array.from({ length: 8 }, () => piece(thread));
  beam.scale.setScalar(1.6);
  beam.visible = false;
  scene.add(beam);
  const shine = time => {
    star.rotation.y = time * 3;
    star.scale.setScalar(1 + 0.12 * Math.sin(time * 18));
    helix.forEach((m, i) => {
      const k = Math.floor(i / 2) / 16, a = k * 11 - time * 14 + (i % 2) * Math.PI, wide = 0.55 * Math.sin(Math.PI * Math.min(1, k + 0.12));
      m.position.set(Math.cos(a) * wide, -0.3 - k * 3.6, Math.sin(a) * wide);
      m.scale.setScalar(1 - 0.75 * k);
    });
    motes.forEach((m, i) => {
      const k = (time * 1.6 + i / motes.length) % 1, a = i * 2.4;
      m.position.set(Math.cos(a) * (0.3 + k), -k * 5, Math.sin(a) * (0.3 + k));
      m.scale.setScalar(0.8 * (1 - k));
    });
  };

  const bridges = createBridges(scene), dust = createDust(scene), holes = createHoles(scene);
  const FRONT = new THREE.Vector3(0, 0, 1), up = new THREE.Vector3();
  let bob = 0, spin = 0, stood = null, tilt = 1;
  const held = new THREE.Quaternion();

  const draw = ({ player: s, time, cometTime, elapsed, facing, squash, riderUp, camera }) => {
    bob += (lift(s) - bob) * (1 - Math.exp(-15 * elapsed));
    const pull = pullOf(s);
    if (pull > 0) spin += elapsed * (2 + 14 * pull);
    spaghetti(pull);
    cubePose(player, s, { facing, squash, bob, riderUp, spin });
    // The cube leans over to its new ground instead of flipping.
    if (stood !== s.planet) tilt = stood ? 0 : 1;
    stood = s.planet;
    tilt = Math.min(1, tilt + elapsed / 0.6);
    player.quaternion.copy(held.slerp(player.quaternion, pull > 0 ? 1 : tilt * tilt));
    beam.visible = s.light && !!s.drift;
    player.visible = !beam.visible;
    // Near a hole the cube goes over its lens, which would otherwise show it as something behind.
    const over = [HOLES.black, HOLES.white].some(hole => s.pos.distanceTo(hole) < 80);
    player.traverse(m => { m.renderOrder = over ? 1.5 : 0; m.material.transparent = over; });
    if (beam.visible) {
      shine(time);
      beam.position.copy(s.pos);
      beam.quaternion.setFromUnitVectors(UP, up.copy(s.vel).normalize());
    }
    upOf(s, up);
    center(s.planet, s.pos, shadow.position).addScaledVector(up, s.planet.r + 0.06 + bob);
    shadow.quaternion.setFromUnitVectors(FRONT, up);
    shadow.visible = shadowShows(s);
    moveComet(time, cometTime, s, camera.position);
    const padded = bridges(time, elapsed, s);
    holes.update(time, s, camera.position);
    dust.update(elapsed, camera);
    tide.update(time, elapsed);
    ambient.update(time, camera.position, s.wrecked);
    if (chrome.visible && !holes.tunnel.visible) reflect(render.renderer);
    render(scene, camera);
    return padded;
  };

  return { draw, step: splash, dust };
}
