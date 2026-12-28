import * as THREE from 'three';
import { createSea } from '../game/water.js';
import { BOOM, chance } from '../game/world.js';

export const time = { value: 0 };
const color = hex => ({ value: new THREE.Color(hex) });
const UP = new THREE.Vector3(0, 1, 0);
const SEA_LEVEL = -0.15;

export const NOISE = `
  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }`;

export const CELLS = `
  // Distance to the nearest and second nearest of a scatter of points, and a number that tells the nearest one apart.
  vec3 cells(vec3 p) {
    vec3 i = floor(p), f = fract(p), best = vec3(9.0, 9.0, 0.0);
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 g = vec3(x, y, z), c = i + g;
      float d = length(g + vec3(hash(c), hash(c + 17.3), hash(c + 31.7)) * 0.9 - f);
      if (d < best.x) best = vec3(d, best.x, hash(c + 5.1));
      else if (d < best.y) best.y = d;
    }
    return best;
  }`;

const sphereShader = (uniforms, fragmentShader) => new THREE.ShaderMaterial({
  uniforms: { time, ...uniforms },
  vertexShader: `
    varying vec3 at, normalW;
    void main() {
      at = position;
      normalW = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `uniform float time; varying vec3 at, normalW; ${NOISE} ${CELLS} ${fragmentShader}`,
});

export function water(mesh, r, lamp) {
  const sea = createSea(r);
  const { geometry, dirs, height } = sea;
  const position = geometry.attributes.position;
  mesh.clear();
  mesh.geometry = geometry;
  mesh.material = new THREE.ShaderMaterial({
    uniforms: { time, r: { value: r + SEA_LEVEL }, deep: color(0x0a1c58), mid: color(0x1860a8), sky: color(0x60b0e0), foam: color(0xe8fcff),
      lamp: { value: lamp.position }, lampColor: { value: lamp.color }, lampReach: { value: lamp.distance } },
    vertexShader: `
      varying vec3 n, view, on;
      varying float h;
      uniform float r;
      void main() {
        n = normal;
        on = position;
        h = length(position) - r;
        vec4 world = modelMatrix * vec4(position, 1.0);
        view = cameraPosition - world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform vec3 deep, mid, sky, foam, lamp, lampColor;
      uniform float lampReach, time;
      varying vec3 n, view, on;
      varying float h; ${NOISE}
      void main() {
        vec3 N = normalize(n), V = normalize(view), L = normalize(vec3(1.0, 2.0, 1.5));
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 c = mix(deep, mid, clamp((dot(N, L) - 0.4) * 1.8 + h * 7.0, 0.0, 1.0));
        float sunUp = dot(N, L), day = smoothstep(-0.15, 0.35, sunUp);
        // Shoals of turquoise, a net of light playing under the surface, and plankton that glows by night.
        vec3 q = on * 0.9 + 0.8 * noise(on * 0.7 + time * 0.2);
        float shoal = smoothstep(0.45, 0.75, noise(on * 0.4 + 3.0));
        float net = pow(1.0 - abs(2.0 * noise(q + time * 0.25) - 1.0), 7.0) + 0.5 * pow(1.0 - abs(2.0 * noise(q * 2.1 - time * 0.3) - 1.0), 9.0);
        c = mix(c, vec3(0.02, 0.36, 0.42), 0.65 * shoal * (0.2 + 0.8 * day));
        c += net * mix(vec3(0.0, 0.1, 0.14), vec3(0.14, 0.42, 0.44), day) * (0.35 + 0.65 * shoal);
        c = mix(c, sky, fresnel * (0.25 + 0.75 * day));
        c = mix(c, foam, smoothstep(0.07, 0.22, h));
        c += foam * step(0.7, pow(max(dot(reflect(-L, N), V), 0.0), 40.0)) * step(0.0, sunUp);
        // The comet's lamp: a soft wash on the faces turned to it, plus a hard glint like the sun's.
        vec3 toLamp = lamp - (cameraPosition - view), C = normalize(toLamp);
        float near = pow(max(1.0 - length(toLamp) / lampReach, 0.0), 2.0);
        c += lampColor * near * (max(dot(N, C), 0.0) * 0.5 + step(0.7, pow(max(dot(reflect(-C, N), V), 0.0), 40.0)));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });

  const drop = new THREE.Vector3();
  let rain = 0;
  const draw = () => {
    for (let i = 0; i < dirs.length; i++) {
      const d = dirs[i], k = r + SEA_LEVEL + height[i];
      position.setXYZ(i, d.x * k, d.y * k, d.z * k);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  };
  draw();

  return {
    draw,
    poke: sea.poke,
    step(dt, up, player) {
      if (up) {
        if (player.impact > 3) sea.poke(up, player.impact * 0.008, 1.8);
        if (player.events.has('jump')) sea.poke(up, 0.1, 1.3);
        if (player.grounded && player.vel.lengthSq() > 1) sea.poke(up, 0.006, 0.9);
      }
      rain -= dt;
      if (rain < 0) {
        rain = 0.22;
        sea.poke(drop.randomDirection(), 0.16, 1.2);
      }
      sea.update(dt);
    },
    lift: up => SEA_LEVEL + sea.heightAt(up),
  };
}

function moon(glow) {
  const geo = new THREE.IcosahedronGeometry(0.8, 2);
  const pos = geo.attributes.position, colors = [], base = new THREE.Color(glow);
  for (let face = 0; face < pos.count / 3; face++) {
    const c = base.clone().multiplyScalar(face % 7 < 2 ? 0.4 : 0.75 + (face % 5) * 0.08);
    for (let i = 0; i < 3; i++) colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
}

const additive = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
const TRAIL = 36, ARC = 20, DEBRIS = 260;

export function marble(mesh, r) {
  const a = { value: new THREE.Vector3() }, b = { value: new THREE.Vector3() }, meet = { value: 0 };
  const warm = new THREE.Color(0xffa050), cold = new THREE.Color(0x40a0ff);
  mesh.clear();
  mesh.geometry = new THREE.SphereGeometry(r, 48, 32);
  mesh.material = sphereShader({ a, b, meet, stone: color(0xe8e0f0), vein: color(0x60408c), warm: { value: warm }, cold: { value: cold } }, `
    uniform vec3 a, b, stone, vein, warm, cold;
    uniform float meet;
    float ripple(vec3 moon) {
      float d = acos(clamp(dot(normalW, moon), -1.0, 1.0));
      return smoothstep(0.75, 1.0, sin(d * 22.0 - time * 7.0)) * smoothstep(1.3, 0.1, d);
    }
    void main() {
      float n = noise(at * 0.7) * 2.0 + noise(at * 2.1);
      float line = abs(sin(at.x * 0.9 + n * 3.0)), fine = abs(sin(at.y * 1.7 - n * 2.2 + 1.0));
      vec3 base = mix(mix(stone, vec3(0.42, 0.3, 0.75), 0.75 * smoothstep(0.35, 0.75, noise(at * 0.45 + 6.0))), vec3(1.0, 0.86, 0.93), 0.4 * noise(at * 1.3));
      base = mix(vein, base, smoothstep(0.0, 0.4, line)) * (0.55 + 0.45 * smoothstep(0.0, 0.12, fine));
      float wa = pow(max(dot(normalW, a), 0.0), 3.0), wb = pow(max(dot(normalW, b), 0.0), 3.0);
      vec3 c = base * (vec3(0.17, 0.14, 0.26) + 1.2 * warm * wa + 1.2 * cold * wb);
      float glow = 1.0 - smoothstep(0.0, 0.3, line);
      c += glow * vec3(0.16, 0.05, 0.34) * (0.6 + 0.4 * sin(time * 0.8 + n * 6.0));
      c += glow * (warm * smoothstep(0.35, 0.95, dot(normalW, a)) + cold * smoothstep(0.35, 0.95, dot(normalW, b))) * 1.1;
      c += (warm * ripple(a) + cold * ripple(b)) * 0.3;
      c += meet * mix(vec3(0.08, 0.04, 0.16), vec3(0.9), glow);
      gl_FragColor = vec4(c, 1.0);
    }`);

  const ball = new THREE.IcosahedronGeometry(1, 1);
  const orbits = [[a.value, warm, 1.1, 0.5, 0], [b.value, cold, -0.8, -0.9, 3]].map(([dir, tint, speed, tilt, phase]) => {
    const body = moon(tint.getHex());
    body.scale.setScalar(1.5);
    for (const [size, opacity] of [[1.2, 0.3], [1.5, 0.1]]) {
      const halo = new THREE.Mesh(ball, additive(tint, opacity));
      halo.scale.setScalar(size);
      body.add(halo);
    }
    const trail = new THREE.InstancedMesh(ball, additive(0xffffff, 0.55), TRAIL);
    for (let i = 0; i < TRAIL; i++) trail.setColorAt(i, tint.clone().multiplyScalar(1 - i / TRAIL));
    trail.frustumCulled = false;
    mesh.add(body, trail);
    const spin = (t, out) => {
      const angle = t * speed + phase;
      return out.set(Math.cos(angle), Math.sin(angle) * Math.sin(tilt), Math.sin(angle) * Math.cos(tilt));
    };
    const high = t => r + 3.2 + 0.8 * Math.sin(t * 1.7 + phase);
    return { dir, tint, body, trail, spin, high, speed };
  });

  const belt = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial(), DEBRIS);
  const shards = Array.from({ length: DEBRIS }, (_, i) => ({
    a: chance(i + 0.1) * Math.PI * 2, far: r + 2.2 + 2.4 * chance(i + 0.2), lift: (chance(i + 0.3) - 0.5) * 0.9,
    size: 0.5 + chance(i + 0.4) ** 3 * 1.8,
  }));
  const tilted = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0.6).normalize(), 0.45);
  belt.frustumCulled = false;
  mesh.add(belt);

  const sparks = Array.from({ length: ARC }, () => new THREE.Mesh(ball, additive(0xe0c8ff, 0.9)));
  mesh.add(...sparks);

  const dummy = new THREE.Object3D(), at = new THREE.Vector3(), c = new THREE.Color(), rock = new THREE.Color(0x4a3868);
  return t => {
    for (const { dir, body, trail, spin, high } of orbits) {
      body.position.copy(spin(t, dir)).multiplyScalar(high(t));
      body.rotation.set(t, t * 1.3, 0);
      for (let i = 0; i < TRAIL; i++) {
        const then = t - i * 0.028;
        dummy.position.copy(spin(then, at)).multiplyScalar(high(then));
        dummy.scale.setScalar(0.9 * (1 - i / TRAIL) + 0.08);
        dummy.updateMatrix();
        trail.setMatrixAt(i, dummy.matrix);
      }
      trail.instanceMatrix.needsUpdate = true;
    }
    shards.forEach(({ a: home, far, lift, size }, i) => {
      const angle = home + t * 2.2 / far;
      dummy.position.set(Math.cos(angle) * far, lift + 0.15 * Math.sin(t * 2 + i), Math.sin(angle) * far).applyQuaternion(tilted);
      at.copy(dummy.position).normalize();
      c.copy(rock);
      for (const { dir, tint } of orbits) {
        const lit = Math.max(0, at.dot(dir)) ** 12;
        c.r += tint.r * lit; c.g += tint.g * lit; c.b += tint.b * lit;
      }
      dummy.scale.setScalar(size);
      dummy.rotation.set(t * 2 + i, t + i, 0);
      dummy.updateMatrix();
      belt.setMatrixAt(i, dummy.matrix);
      belt.setColorAt(i, c);
      dummy.rotation.set(0, 0, 0);
    });
    belt.instanceMatrix.needsUpdate = belt.instanceColor.needsUpdate = true;
    const near = Math.min(1, Math.max(0, (a.value.dot(b.value) - 0.45) / 0.45));
    meet.value = near * near * (0.6 + 0.4 * Math.sin(t * 23));
    const [one, two] = orbits;
    sparks.forEach((m, i) => {
      const k = (i + 0.5) / ARC;
      m.visible = near > 0;
      m.position.lerpVectors(one.body.position, two.body.position, k)
        .addScaledVector(at.randomDirection(), Math.sin(Math.PI * k) * 0.7)
        .setLength(THREE.MathUtils.lerp(one.high(t), two.high(t), k) + Math.sin(Math.PI * k) * 1.5);
      m.scale.setScalar(0.12 + 0.3 * near * Math.random());
    });
  };
}

function cracks(r) {
  return new THREE.Mesh(new THREE.SphereGeometry(r + 0.07, 48, 16, 0, Math.PI * 2, 0, BOOM.reach / r), new THREE.ShaderMaterial({
    uniforms: { time, heat: { value: 0 }, edge: { value: BOOM.reach / r }, seed: { value: 0 } },
    transparent: true, depthWrite: false,
    vertexShader: `varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float time, heat, edge, seed; varying vec3 at; ${NOISE}
      void main() {
        float far = acos(clamp(normalize(at).y, -1.0, 1.0)) / edge + (noise(at * 1.7 + seed) - 0.5) * 0.7;
        float open = smoothstep(heat * 1.1, heat * 0.3, far);
        float line = 1.0 - smoothstep(0.0, 0.05 + 0.1 * heat, abs(noise(at * 1.6 + seed) - 0.5));
        float core = smoothstep(0.55, 0.0, far) * heat * heat;
        float pulse = 0.85 + 0.15 * noise(vec3(time * 6.0, at.x, at.z));
        vec3 c = mix(vec3(1.0, 0.35, 0.02), vec3(1.0, 0.95, 0.7), clamp(core + line * heat * 0.6, 0.0, 1.0));
        float rock = open * (1.0 - line) * 0.55 * min(1.0, heat * 2.0);
        float lit = max(line * open, core) * pulse;
        gl_FragColor = vec4(mix(vec3(0.05, 0.0, 0.0), c, lit / max(lit + rock, 0.001)), max(lit, rock));
      }`,
  }));
}

const puffGeometry = new THREE.IcosahedronGeometry(1, 3);
function puff() {
  return new THREE.Mesh(puffGeometry, new THREE.ShaderMaterial({
    uniforms: { age: { value: 0 }, seed: { value: 0 } },
    vertexShader: `
      uniform float age, seed; varying vec3 at; ${NOISE}
      void main() {
        at = position * 2.2 + seed;
        vec3 p = position * (0.55 + 0.9 * noise(at + age * 1.5));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float age; varying vec3 at; ${NOISE}
      void main() {
        float n = noise(at * 1.6 - age * 2.0) * 0.6 + noise(at * 4.0) * 0.4;
        if (n < smoothstep(0.25, 1.0, age) * 0.85) discard;
        float heat = 1.25 - age * 1.9 + (n - 0.5) * 1.4;
        vec3 c = mix(vec3(0.13, 0.11, 0.13), vec3(0.45, 0.06, 0.02), smoothstep(0.0, 0.3, heat));
        c = mix(c, vec3(1.0, 0.38, 0.03), smoothstep(0.3, 0.65, heat));
        c = mix(c, vec3(1.0, 0.92, 0.55), smoothstep(0.7, 1.1, heat));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
}

function explosions(mesh, r, volcano) {
  const rand = (k, salt) => chance(k * 3.1 + salt);
  const dirs = (n, salt) => Array.from({ length: n }, (_, k) => new THREE.Vector3(rand(k, salt) - 0.5, rand(k, salt + 1) - 0.5, rand(k, salt + 2) - 0.5).normalize());
  const lumps = dirs(16, 1), shards = dirs(70, 11);
  const slots = volcano.slots.map(() => {
    const balls = lumps.map(puff);
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(shards.length * 3), 3));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r + 14);
    const bits = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false }));
    const ground = cracks(r);
    mesh.add(...balls, bits, ground);
    return { balls, bits, ground };
  });
  const p = new THREE.Vector3(), out = new THREE.Vector3();
  const hot = new THREE.Color(0xffd060), cold = new THREE.Color(0x601008);

  return () => volcano.slots.forEach(({ time: since, spot, power, id }, i) => {
    const slot = slots[i], warning = spot !== null && since < 0, on = spot !== null && since >= 0 && since < BOOM.life;
    slot.ground.visible = warning || on;
    slot.bits.visible = warning || on;
    for (const m of slot.balls) m.visible = on;
    if (!slot.ground.visible) return;
    const near = warning ? 1 + since / BOOM.warn : 1 - since / BOOM.life;
    slot.ground.quaternion.setFromUnitVectors(UP, spot);
    slot.ground.material.uniforms.heat.value = near;
    slot.ground.material.uniforms.seed.value = id % 17;
    const pos = slot.bits.geometry.attributes.position;
    slot.bits.material.color.lerpColors(cold, hot, near);
    shards.forEach((dir, k) => {
      out.copy(dir).multiplyScalar(0.7).add(spot).normalize();
      if (warning) {
        const phase = (since * (1.5 + rand(k, 4)) + rand(k, 5) + 9) % 1;
        p.copy(spot).multiplyScalar(r + (k < near * 20 ? phase * near * 2 : -1)).addScaledVector(dir, phase * 0.8);
      } else {
        const speed = power * (2 + 11 * rand(k, 6) ** 2), t = since * (0.8 + 0.4 * rand(k, 7));
        p.copy(spot).multiplyScalar(r).addScaledVector(out, speed * t).addScaledVector(spot, -6 * t * t);
        if (p.length() < r) p.setLength(r);
      }
      pos.setXYZ(k, p.x, p.y, p.z);
    });
    pos.needsUpdate = true;
    if (!on) return;
    slot.balls.forEach((m, k) => {
      const late = rand(k, 8), age = (since - late * late * 0.5) / (BOOM.life - 0.5);
      m.visible = age >= 0 && age < 1;
      if (!m.visible) return;
      const burst = 1 - (1 - age) ** 3;
      m.position.copy(spot).multiplyScalar(r + burst * power * (0.8 + 3 * late) + age * age * 1.5).addScaledVector(lumps[k], burst * power * (1.6 - late));
      m.scale.setScalar(power * (0.35 + 0.75 * rand(k, 9)) * (0.3 + burst));
      m.material.uniforms.age.value = Math.min(1, age + late * 0.15);
      m.material.uniforms.seed.value = (id % 31) + k;
    });
  });
}

// Where water is falling on the lava: no flames there until the rock heats up again.
export const quench = { dir: { value: new THREE.Vector3(0, 1, 0) }, amount: { value: 0 }, cos: { value: 1 } };

export function fire(mesh, r, randomDir, volcano) {
  mesh.clear();
  mesh.geometry = new THREE.SphereGeometry(r, 64, 48);
  mesh.material = sphereShader({ ash: color(0x2a0808), red: color(0xb01808), orange: color(0xff7010), yellow: color(0xffe060) }, `
    uniform vec3 ash, red, orange, yellow;
    void main() {
      // Plates of dark crust drifting on the lava, which shows white-hot through the gaps and dull where it cools.
      vec3 p = at * 0.62 + 0.45 * noise(at * 0.8 + time * 0.12) + vec3(0.0, time * 0.03, 0.0);
      vec3 plate = cells(p);
      float heat = 0.55 + 0.75 * noise(at * 0.5 - time * 0.22), gap = (plate.y - plate.x) / heat;
      float rough = noise(at * 4.0), veins = 1.0 - smoothstep(0.0, 0.09, abs(noise(at * 1.9 + 8.0) - 0.5));
      vec3 c = ash * (0.35 + 1.1 * rough) + red * 0.35 * veins * heat;
      c = mix(red, c, smoothstep(0.16, 0.34, gap));
      c = mix(orange, c, smoothstep(0.08, 0.2, gap));
      c = mix(yellow, c, smoothstep(0.02, 0.11, gap));
      gl_FragColor = vec4(c, 1.0);
    }`);

  const halo = new THREE.Mesh(new THREE.SphereGeometry(r + 1.2, 48, 32), new THREE.ShaderMaterial({
    uniforms: { time, glow: color(0xff5008) },
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 n, view, at;
      void main() {
        at = position;
        vec4 eye = modelViewMatrix * vec4(position, 1.0);
        n = normalMatrix * normal;
        view = -eye.xyz;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform float time; uniform vec3 glow; varying vec3 n, view, at; ${NOISE}
      void main() {
        float edge = clamp(-dot(normalize(n), normalize(view)) * 1.8, 0.0, 1.0);
        gl_FragColor = vec4(glow, edge * edge * (0.25 + noise(at * 1.2 + vec3(0.0, -time * 0.4, time * 0.2))));
      }`,
  }));
  mesh.add(halo);

  const PUFFS = 8, SOURCES = 60;
  const blaze = new THREE.ShaderMaterial({
    uniforms: { time, red: color(0x901000), orange: color(0xff6008), yellow: color(0xffe060), wet: quench.dir, soak: quench.amount, wetCos: quench.cos },
    vertexShader: `
      attribute float phase; uniform float time, soak, wetCos; uniform vec3 wet; varying float age;
      void main() {
        age = fract(time * 1.1 + phase);
        vec3 p = position * (1.0 - age) * smoothstep(0.0, 0.15, age + 0.05);
        p.y += age * age * 0.9 + age * 1.3;
        p *= 1.0 - soak * step(wetCos, dot(normalize(instanceMatrix[3].xyz), wet));
        p.x += sin(time * 3.0 + phase * 40.0 + age * 5.0) * 0.25 * age;
        p.z += cos(time * 2.3 + phase * 23.0 + age * 4.0) * 0.25 * age;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 red, orange, yellow; varying float age;
      void main() { gl_FragColor = vec4(age < 0.3 ? yellow : age < 0.65 ? orange : red, 1.0); }`,
  });
  const puff = new THREE.IcosahedronGeometry(0.45, 0);
  const phases = new Float32Array(PUFFS * SOURCES);
  const flames = new THREE.InstancedMesh(puff, blaze, PUFFS * SOURCES);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < SOURCES; i++) {
    const dir = randomDir();
    dummy.position.copy(dir).multiplyScalar(r);
    dummy.quaternion.setFromUnitVectors(UP, dir);
    dummy.scale.setScalar(0.6 + 0.5 * (i % 5) / 4);
    dummy.updateMatrix();
    for (let k = 0; k < PUFFS; k++) {
      flames.setMatrixAt(i * PUFFS + k, dummy.matrix);
      phases[i * PUFFS + k] = k / PUFFS + i * 0.618;
    }
  }
  puff.setAttribute('phase', new THREE.InstancedBufferAttribute(phases, 1));
  mesh.add(flames);

  const sparks = Array.from({ length: 50 }, randomDir);
  const geo = new THREE.BufferGeometry();
  const at = new THREE.BufferAttribute(new Float32Array(sparks.length * 3), 3);
  const hue = new THREE.BufferAttribute(new Float32Array(sparks.length * 3), 3);
  geo.setAttribute('position', at).setAttribute('color', hue);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r + 5);
  mesh.add(new THREE.Points(geo, new THREE.PointsMaterial({ vertexColors: true, size: 2, sizeAttenuation: false })));
  const hot = new THREE.Color(0xfff080), cold = new THREE.Color(0x901000), c = new THREE.Color(), p = new THREE.Vector3();

  const explode = explosions(mesh, r, volcano);

  return t => {
    sparks.forEach((dir, i) => {
    const age = (t * (0.1 + (i % 7) * 0.012) + i * 0.618) % 1;
    p.copy(dir).applyAxisAngle(UP, age * 0.5).multiplyScalar(r + age * 3.5);
    at.setXYZ(i, p.x, p.y, p.z);
    c.lerpColors(hot, cold, age);
    hue.setXYZ(i, c.r, c.g, c.b);
    at.needsUpdate = hue.needsUpdate = true;
    });
    explode();
  };
}

export const tick = t => { time.value = t; };
