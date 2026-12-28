import * as THREE from 'three';
import { NOISE } from './effects.js';

// The pieces the supernova and the kilonova share. All of them live in the group of their explosion, whose y is its axis.
const glowing = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const SIDES = `varying vec3 on, n, at; void main() { on = position; vec4 v = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; at = v.xyz; gl_Position = projectionMatrix * v; }`;

// Knots of matter shot out ahead of the gas: each keeps its own speed, cools through `colors` and twinkles as it tumbles.
export function sparks(count, colors, flat = 0) {
  const from = [], seeds = [], v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    v.randomDirection();
    v.y *= 1 - flat;
    v.normalize().multiplyScalar(0.55 + 0.5 * Math.random());
    const seed = Math.random();
    for (const end of [0, 1]) { from.push(v.x, v.y, v.z); seeds.push(seed, end); }
  }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(from, 3))
    .setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 2));
  const [a, b, c] = colors.map(hex => ({ value: new THREE.Color(hex) }));
  const uniforms = { since: { value: 0 }, reach: { value: 0 }, fade: { value: 1 }, a, b, c };
  const mesh = new THREE.LineSegments(geo, new THREE.ShaderMaterial({
    uniforms, ...glowing,
    vertexShader: `
      attribute vec2 seed; uniform float since, reach, fade; uniform vec3 a, b, c; varying vec3 tone;
      void main() {
        float age = since * (0.6 + 0.8 * fract(seed.x * 7.0)), tail = 0.02 + 0.1 * exp(-since * 0.5);
        vec3 p = position * reach * (1.0 - seed.y * tail);
        tone = mix(mix(a, b, smoothstep(0.3, 2.5, age)), c, smoothstep(3.0, 9.0, age));
        float twinkle = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(since * (3.0 + 5.0 * seed.x) + seed.x * 90.0), 3.0);
        tone *= fade * (1.0 - seed.y) * mix(0.8, twinkle, smoothstep(1.0, 4.0, since));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `varying vec3 tone; void main() { gl_FragColor = vec4(tone, 1.0); }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

// The glare of something too bright to look at: a core and the spikes a lens draws on it. Always faces you.
export function glare(color) {
  const uniforms = { size: { value: 1 }, power: { value: 0 }, tint: { value: new THREE.Color(color) } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, ...glowing, side: THREE.DoubleSide,
    vertexShader: `uniform float size; varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0) + vec4(position.xy * size, 0.0, 0.0)); }`,
    fragmentShader: `uniform float power; uniform vec3 tint; varying vec2 at;
      void main() {
        vec2 q = abs(at), s = abs(vec2(at.x + at.y, at.x - at.y)) * 0.707;
        float r = length(at), edge = smoothstep(1.0, 0.3, r);
        float spikes = 0.006 / (q.y + 0.006) * exp(-3.0 * q.x) + 0.006 / (q.x + 0.006) * exp(-4.5 * q.y);
        spikes += 0.35 * (0.005 / (s.x + 0.005) + 0.005 / (s.y + 0.005)) * exp(-9.0 * r);
        float core = 0.012 / (r * r + 0.012);
        gl_FragColor = vec4(mix(tint, vec3(1.0), clamp(core + 0.4 * spikes, 0.0, 1.0)) * power * edge * (core + spikes), 1.0);
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

// A flat ring of shocked gas racing out round the equator.
export function shockRing(color) {
  const uniforms = { since: { value: 0 }, fade: { value: 0 }, tint: { value: new THREE.Color(color) } };
  return new THREE.Mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms, ...glowing, side: THREE.DoubleSide,
    vertexShader: `varying vec3 on; void main() { on = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float since, fade; uniform vec3 tint; varying vec3 on; ${NOISE}
      void main() {
        float r = length(on), rough = noise(vec3(on.xz / max(r, 0.001) * 5.0, since * 0.4));
        float x = r / (0.88 + 0.12 * rough);
        float front = exp(-pow((x - 0.95) / 0.018, 2.0)), wake = smoothstep(0.35, 0.95, x) * step(x, 0.95);
        float streaks = 0.3 + 0.7 * noise(vec3(on.xz / max(r, 0.001) * 22.0, r * 3.0));
        gl_FragColor = vec4(mix(tint, vec3(1.0), front * 0.6) * fade * (front * 1.4 + wake * wake * streaks * 0.35), 1.0);
      }`,
  }));
}

// A beam along +y of length 1, with a bright spine and knots running outwards.
export function beam(wide, near, far) {
  const uniforms = { time: { value: 0 }, power: { value: 1 }, near: { value: new THREE.Color(near) }, far: { value: new THREE.Color(far) } };
  return new THREE.Mesh(new THREE.CylinderGeometry(wide, wide * 0.1, 1, 24, 24, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({
    uniforms, ...glowing, side: THREE.DoubleSide, vertexShader: SIDES,
    fragmentShader: `uniform float time, power; uniform vec3 near, far; varying vec3 on, n, at; ${NOISE}
      void main() {
        float face = abs(dot(normalize(n), normalize(at))), turn = atan(on.z, on.x);
        float helix = pow(0.5 + 0.5 * sin(turn * 2.0 + on.y * 45.0 - time * 14.0), 4.0);
        float knots = 0.55 + 0.45 * sin(on.y * 26.0 - time * 20.0) * noise(vec3(on.y * 9.0 - time * 5.0, 0.0, 0.0));
        float light = pow(face, 2.5) * knots + 0.35 * helix * face;
        gl_FragColor = vec4(mix(near, far, sqrt(on.y)) * power * light * pow(1.0 - on.y, 1.3), 1.0);
      }`,
  }));
}
