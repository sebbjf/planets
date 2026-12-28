import * as THREE from 'three';
import { HOLES } from '../game/world.js';

const time = { value: 0 };
const BASE = 1.6;

const REACH = 7;
function lens(hole, isBlack) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(REACH * HOLES.rs, 32, 24), new THREE.ShaderMaterial({
    uniforms: { time, hole: { value: hole }, axis: { value: HOLES.axis } },
    defines: {
      REACH: REACH.toFixed(2), RS: HOLES.rs.toFixed(2), IN: (HOLES.disk[0] / HOLES.rs).toFixed(2), OUT: (HOLES.disk[1] / HOLES.rs).toFixed(2),
      SPIN: Math.sqrt(HOLES.gm / HOLES.rs ** 3).toFixed(4), BLACK: isBlack ? 1 : 0,
    },
    vertexShader: `varying vec3 world; void main() { vec4 w = modelMatrix * vec4(position, 1.0); world = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float time; uniform vec3 hole, axis; varying vec3 world;
      vec3 glow(vec3 p, float r, float turn) {
        float heat = pow(r, -0.75) * pow(1.0 - sqrt(IN / r), 0.25) / 0.214;
        float shift = sqrt(1.0 - 1.5 / r) / (1.0 - sqrt(0.5 / (r * r * r)) * turn);
        float t = heat * shift, ring = floor(r * 6.0);
        vec3 x = normalize(cross(axis, vec3(0.0, 0.0, 1.0))), y = cross(axis, x);
        float a = atan(dot(p, y), dot(p, x)) - time * SPIN * pow((ring + 0.5) / 6.0, -1.5);
        float streak = 0.65 + 0.35 * sin(a * 3.0 + ring * 2.4) * sin(a * 7.0 - ring * 5.0);
        vec3 tint = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.55, 0.2), smoothstep(0.5, 0.95, t));
        tint = mix(tint, vec3(0.85, 0.92, 1.0), smoothstep(0.95, 1.6, t));
        return tint * min(t * t * t * t, 4.0) * streak * smoothstep(OUT, OUT - 0.8, r);
      }
      void main() {
        vec3 p = (cameraPosition - hole) / RS, d = normalize(world - cameraPosition);
        float b = dot(p, d), in2 = b * b - dot(p, p) + REACH * REACH;
        if (dot(p, p) > REACH * REACH) p += d * (-b - sqrt(max(in2, 0.0)));
        vec3 h = cross(p, d), light = vec3(0.0);
        float h2 = dot(h, h), turn = -dot(h, axis), solid = 0.0;
        for (int i = 0; i < 120; i++) {
          float r = length(p);
          if (r < 1.03) { light += (1.0 - solid) * (BLACK == 1 ? vec3(0.0) : vec3(1.3, 1.5, 1.8)); solid = 1.0; break; }
          if (r > REACH + 0.1 && dot(p, d) > 0.0) break;
          float ds = 0.08 * r;
          d -= 1.5 * h2 * p / (r * r * r * r * r) * ds;
          vec3 q = p + d * ds;
          float u = dot(p, axis), w = dot(q, axis);
          if (BLACK == 1 && u * w < 0.0) {
            vec3 hit = mix(p, q, u / (u - w));
            float rr = length(hit);
            if (rr > IN && rr < OUT) {
              light += (1.0 - solid) * glow(hit, rr, turn);
              solid += (1.0 - solid) * 0.8 * smoothstep(OUT, OUT - 0.8, rr);
            }
          }
          p = q;
        }
        gl_FragColor = vec4(light, solid);
      }`,
    side: THREE.BackSide, transparent: true, depthWrite: false, premultipliedAlpha: true,
  }));
  mesh.position.copy(hole);
  mesh.renderOrder = 1;
  return mesh;
}

function chaos(out) {
  const group = new THREE.Group();
  const N = 420, JET = 160;
  const rand = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  const buffer = n => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 30);
    return g;
  };
  const look = { vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const fall = buffer(N * 2), jet = buffer(JET);
  group.add(new THREE.LineSegments(fall, new THREE.LineBasicMaterial(look)),
    new THREE.Points(jet, new THREE.PointsMaterial({ ...look, size: 2, sizeAttenuation: false })));
  const orange = new THREE.Color(out ? 0x3060ff : 0xff5008), white = new THREE.Color(out ? 0xffffff : 0xfff0d0), blue = new THREE.Color(0x60a0ff), c = new THREE.Color();

  const update = clock => {
    const t = out ? -clock * 1.6 : clock;
    const at = fall.attributes.position, hue = fall.attributes.color;
    for (let i = 0; i < N; i++) {
      const age = (t * (0.18 + 0.4 * rand(i, 1)) + rand(i, 2)) % 1;
      const head = (age + 1) % 1;
      [head, Math.max(0, head - 0.012 - 0.03 * head ** 3)].forEach((u, end) => {
        const r = BASE * (1 + 6 * (1 - u * u)), a = rand(i, 3) * 6.283 + u * u * u * 16;
        const lift = (rand(i, 4) - 0.5) * 5 * (1 - u) ** 2 + Math.sin(a * 3 + i) * 0.25 * (1 - u);
        at.setXYZ(i * 2 + end, Math.cos(a) * r, Math.sin(a) * r, lift);
        c.lerpColors(orange, white, u * u).multiplyScalar(Math.min(1, u * 4) * (end ? 0.25 : 1));
        hue.setXYZ(i * 2 + end, c.r, c.g, c.b);
      });
    }
    for (let i = 0; i < JET; i++) {
      const age = (clock * (0.8 + rand(i, 5)) + rand(i, 6)) % 1, side = i % 2 ? 1 : -1;
      const spread = 0.15 + age * 1.3, a = rand(i, 7) * 6.283 + clock * 6 * side;
      jet.attributes.position.setXYZ(i, Math.cos(a) * spread * rand(i, 8), Math.sin(a) * spread * rand(i, 8), side * (BASE + age * 11));
      c.lerpColors(white, blue, age).multiplyScalar(1 - age);
      jet.attributes.color.setXYZ(i, c.r, c.g, c.b);
    }
    for (const g of [fall, jet]) g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
  };
  return { group, update };
}

function shockwaves() {
  const group = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 32, 20);
  const waves = [0, 1, 2].map(() => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xa0d0ff, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending })));
  group.add(...waves);
  const spikes = Array.from({ length: 40 }, () => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1, 4).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().randomDirection());
    group.add(m);
    return m;
  });
  const update = t => {
    waves.forEach((w, i) => {
      const age = (t * 0.7 + i / waves.length) % 1;
      w.scale.setScalar(BASE + age * 11);
      w.material.opacity = 0.35 * (1 - age);
    });
    spikes.forEach((m, i) => m.scale.set(1, BASE + 4 * Math.abs(Math.sin(t * (3 + i % 7) + i * 2.4)) ** 6, 1));
  };
  return { group, update };
}

export function createHoles(scene) {
  const big = HOLES.rs / BASE;
  const effects = [[chaos(), HOLES.black], [chaos(true), HOLES.white], [shockwaves(), HOLES.white]];
  for (const [{ group }, pos] of effects) {
    group.position.copy(pos);
    group.scale.setScalar(big);
    scene.add(group);
  }
  for (const [{ group }] of effects.slice(0, 2)) group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), HOLES.axis);
  scene.add(lens(HOLES.black, true), lens(HOLES.white, false));

  const tunnel = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { progress: { value: 0 }, after: { value: 0 } },
    vertexShader: `varying vec2 at; void main() { at = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      uniform float progress, after; varying vec2 at;
      // The trip through the Interstellar wormhole (James, von Tunzelmann, Franklin & Thorne 2015): ds2 = -dt2 + dl2 + r(l)2 dO2,
      // a throat of radius 1 and half length HALF, opening out with lensing mass MASS. Each pixel follows its light ray
      // back to the sky it comes from, then applies what the traveller's own speed does to it.
      #define HALF 1.5
      #define MASS 0.35
      vec2 shape(float l) { // r and dr/dl
        float x = 2.0 * max(abs(l) - HALF, 0.0) / (3.14159265 * MASS), t = atan(x);
        return vec2(1.0 + MASS * (x * t - 0.5 * log(1.0 + x * x)), sign(l) * 0.6366198 * t);
      }
      float hash(vec3 c) { return fract(sin(dot(c, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float noise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
      }
      float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.1 + 1.7; a *= 0.5; } return v; }
      // Thermal light seen with Doppler factor k is thermal light at k times the temperature: exact, per wavelength.
      vec3 doppler(float temp, float k) {
        vec3 x = 14388.0 / (vec3(0.61, 0.55, 0.465) * temp);
        return min((exp(x) - 1.0) / (exp(x / k) - 1.0), vec3(5.0));
      }
      vec3 stars(vec3 d, float n, float few, float k) {
        vec3 cell = floor(d * n);
        float h = hash(cell);
        if (h < few) return vec3(0.0);
        float temp = 3000.0 + 9000.0 * hash(cell + 7.0);
        vec3 tint = clamp(vec3(1.4 - temp / 14000.0, 0.85, temp / 8000.0), 0.0, 1.3);
        return tint * doppler(temp, k) * smoothstep(0.55, 0.1, length(fract(d * n) - 0.5)) * (0.5 + 3.0 * pow(fract(h * 57.0), 3.0));
      }
      vec3 galaxy(vec3 d, vec3 pole, vec3 core, vec3 warm, vec3 cool, float k) {
        float height = dot(d, pole), clouds = fbm(d * 4.0), dust = smoothstep(0.45, 0.65, fbm(d * 9.0 + 3.0));
        float band = exp(-18.0 * height * height), bulge = pow(max(dot(d, core), 0.0), 24.0);
        vec3 c = mix(cool, warm, clouds) * band * clouds * 1.3 + warm * bulge * 1.6;
        c *= 1.0 - 0.8 * dust * exp(-90.0 * height * height);
        c += cool * pow(fbm(d * 2.5 + 11.0), 4.0) * 2.0 + 0.012;
        return c * doppler(5500.0, k) + stars(d, 30.0, 0.965, k) + stars(d, 70.0, 0.975 - 0.05 * band, k) * (0.25 + band);
      }
      // A ringed giant waiting on the far side.
      vec3 giant(vec3 c, vec3 d, float k) {
        vec3 to = normalize(vec3(-0.3, 0.14, 0.94)), side = normalize(cross(to, vec3(0.25, 1.0, 0.0))), up = cross(side, to);
        if (dot(d, to) < 0.0) return c;
        vec2 q = vec2(dot(d, side), dot(d, up)) / 0.17;
        float body = smoothstep(1.02, 0.98, length(q)), ring = length(q * vec2(1.0, 3.6));
        vec3 normal = vec3(q, sqrt(max(0.0, 1.0 - dot(q, q))));
        float lit = max(dot(normal, normalize(vec3(0.7, 0.4, 0.55))), 0.0) + 0.04;
        float stripes = fbm(vec3(q.y * 7.0 + 0.3 * fbm(vec3(q * 3.0, 1.0)), 0.5, 0.5));
        c = mix(c, mix(vec3(0.55, 0.3, 0.16), vec3(1.0, 0.85, 0.6), stripes) * lit * 1.3 * doppler(5500.0, k), body);
        float gaps = 0.55 + 0.45 * sin(ring * 38.0) * sin(ring * 13.0);
        float on = step(1.35, ring) * step(ring, 2.3) * (q.y < 0.0 ? 1.0 : 1.0 - body);
        return mix(c, vec3(0.95, 0.82, 0.65) * gaps * doppler(5500.0, k), 0.85 * on);
      }
      void main() {
        float x = 1.0 - 2.0 * progress, l = 7.0 * (0.55 * x * x * x + 0.45 * x), wave = sin(progress * 3.14159);
        vec3 view = normalize(vec3(at * vec2(1.333, 1.0) * 1.05, 1.0));
        float yaw = 0.45 * sin(progress * 6.28318), roll = 0.9 * smoothstep(0.1, 0.9, progress);
        view.xy = mat2(cos(roll), -sin(roll), sin(roll), cos(roll)) * view.xy;
        view.xz = mat2(cos(yaw), -sin(yaw), sin(yaw), cos(yaw)) * view.xz;
        // Aberration and Doppler shift of a traveller moving forward at speed v (as a fraction of light).
        float v = 0.65 * wave * wave, turn = 1.0 - v * view.z, slow = sqrt(1.0 - v * v), k = slow / turn;
        view = vec3(view.xy * slow, view.z - v) / turn;
        float across = length(view.xy), b = shape(l).x * across, p = -view.z, phi = 0.0;
        for (int i = 0; i < 180; i++) { // midpoint steps along the geodesic
          float ds = 0.09 + 0.12 * max(abs(l) - HALF, 0.0);
          vec2 s = shape(l);
          float lm = l + 0.5 * ds * p, pm = p + 0.5 * ds * b * b * s.y / (s.x * s.x * s.x);
          s = shape(lm);
          l += ds * pm;
          p += ds * b * b * s.y / (s.x * s.x * s.x);
          phi += ds * b / (s.x * s.x);
          if (abs(l) > 40.0 && l * p > 0.0) break;
        }
        float bend = phi + atan(b / shape(l).x, abs(p));
        vec3 d = vec3(sin(bend) * view.xy / max(across, 0.0001), cos(bend));
        vec3 c = l > 0.0
          ? galaxy(d, normalize(vec3(0.3, 1.0, 0.2)), normalize(vec3(0.55, -0.1, -0.83)), vec3(1.0, 0.55, 0.22), vec3(0.35, 0.12, 0.3), k)
          : giant(galaxy(d, normalize(vec3(-0.8, 0.5, 0.35)), normalize(vec3(0.45, 0.6, 0.66)), vec3(0.45, 0.75, 1.0), vec3(0.3, 0.1, 0.6), k), d, k);
        c = 1.0 - exp(-1.4 * c); // film-like roll-off, so bright light never clips flat
        gl_FragColor = vec4(c, smoothstep(0.0, 0.07, progress) * (1.0 - after));
      }`,
    depthTest: false, depthWrite: false, transparent: true,
  }));
  tunnel.frustumCulled = false;
  tunnel.renderOrder = 10;
  tunnel.visible = false;
  scene.add(tunnel);

  const FLASH = 0.6;
  let left = -Infinity; // last moment spent inside the tunnel
  return {
    tunnel,
    update(t, player) {
      time.value = t;
      for (const [effect] of effects) effect.update(t);
      const inside = player.warp > 0;
      if (inside) left = t;
      tunnel.visible = t - left < FLASH;
      tunnel.material.uniforms.progress.value = inside ? 1 - player.warp / HOLES.warp : 1;
      tunnel.material.uniforms.after.value = (t - left) / FLASH;
    },
  };
}
