import * as THREE from 'three';
import { BINARY, KILO, chirp, orbitAxis } from '../game/world.js';
import { beam, glare, shockRing, sparks } from './bursts.js';
import { gasCloud } from './nova.js';
import { NOISE } from './effects.js';
import { glowShell } from './surfaces.js';

// The explosion is played this many times slower than it was first drawn.
const SLOW = 2.5;

// What two neutron stars leave: one star no wider than either (the radius barely depends on the mass), white-blue at
// billions of degrees, its flattened poles hotter than its bulging equator, inside a disc of the matter still falling in.
const SEEN = `varying vec3 n, at, on; void main() { on = position; vec4 v = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; at = v.xyz; gl_Position = projectionMatrix * v; }`;
const STAR = `uniform float since; varying vec3 n, at, on; ${NOISE}
  void main() {
    vec3 u = normalize(on);
    float pole = u.y * u.y, face = abs(dot(normalize(n), normalize(at)));
    float grain = 0.6 * noise(u * vec3(5.0, 14.0, 5.0) + since * 0.3) + 0.4 * noise(u * 11.0 - since * 0.8);
    vec3 c = mix(vec3(0.3, 0.45, 1.0), vec3(0.95, 0.97, 1.0), clamp(0.2 + 0.7 * pole + 0.8 * (grain - 0.4), 0.0, 1.0));
    gl_FragColor = vec4(c * (0.45 + 0.65 * face) * (1.0 + 0.8 * exp(-since / 6.0)), 1.0);
  }`;
const DISC = `uniform float since, power; varying vec3 on; ${NOISE}
  // Inner gas orbits faster (Kepler). Two copies take turns starting over, so the streaks never wind up into noise.
  float swirl(float r, float age) {
    float a = atan(on.z, on.x) + 30.0 * pow(r, -1.5) * age;
    return noise(vec3(cos(a) * 4.0, sin(a) * 4.0, r * 1.3));
  }
  void main() {
    float r = length(on), one = fract(since / 4.0), two = fract(since / 4.0 + 0.5);
    float gas = mix(swirl(r, two * 4.0), swirl(r, one * 4.0), 1.0 - abs(2.0 * one - 1.0));
    float heat = pow(4.6 / r, 2.5);
    vec3 c = mix(vec3(0.8, 0.12, 0.03), vec3(1.0, 0.55, 0.15), smoothstep(0.08, 0.4, heat));
    c = mix(c, vec3(0.75, 0.85, 1.0), smoothstep(0.45, 1.0, heat));
    float edge = smoothstep(4.4, 5.2, r) * smoothstep(14.0, 8.0, r);
    gl_FragColor = vec4(c * power * edge * (0.25 + 1.5 * gas * gas), 1.0);
  }`;

// Two neutron stars merging: thin jets along the axis of the orbit and a cloud of new heavy elements. Over the poles
// the light gas glows blue; round the equator the heaviest atoms block that light and it comes out red, then gold.
const CLOUD = `
  void main() {
    vec3 d; float at, step;
    enter(d, at, step);
    vec3 c = vec3(0.0);
    float clear = 1.0, thick = 1500.0 / (reach * reach), old = smoothstep(1.0, 6.0, since);
    for (int i = 0; i < STEPS && clear > 0.01; i++, at += step) {
      vec3 p = from + d * at;
      float r = length(p), pole = abs(p.y) / max(r, 0.001);
      vec3 u = p / max(r, 0.001);
      float lump = noise(u * vec3(4.0, 2.0, 4.0) + 3.0) * 0.6 + noise(u * 9.0) * 0.4;
      float x = r / mix(1.0, mix(0.75, 0.6, smoothstep(0.35, 0.6, pole)) + 0.3 * lump, smoothstep(0.0, 1.0, since));
      if (x > 1.0) continue;
      vec3 q = p * vec3(6.0, 9.0, 6.0) + 1.5 * noise(p * 3.0);
      float web = ridge(q), fine = ridge(q * 2.6 + 3.0), threads = pow(web, 12.0) * (0.2 + fine) + 0.4 * pow(fine, 16.0);
      float rho = mix((1.0 - x * x) * (0.4 + 1.2 * web * fine), 0.5 * threads, old), tau = thick * rho * step;
      float red = smoothstep(0.6, 4.0, since + 3.0 * (0.45 - pole));
      vec3 hot = mix(vec3(0.14, 0.42, 1.0), vec3(1.0, 0.1, 0.03), red);
      vec3 light = hot * mix(4.5, 1.0, x) * (0.3 + 1.5 * web * fine) * exp(-0.22 * since) * (1.0 - exp(-tau));
      vec3 metal = mix(vec3(1.0, 0.6, 0.14), vec3(1.0, 0.16, 0.3), smoothstep(0.4, 0.8, noise(p * 2.2 + 8.0)));
      metal = mix(metal, vec3(0.28, 0.42, 1.0), smoothstep(0.35, 0.75, pole));
      light += old * mix(metal, vec3(0.65, 0.2, 1.0), smoothstep(0.8, 1.0, x)) * threads * step * 1.7 * (0.5 + 1.2 * smoothstep(0.35, 0.85, x));
      c += clear * light;
      clear *= exp(-tau);
    }
    c *= mix(1.0, 1.5 * dot(c, vec3(0.5)) / (dot(c, vec3(0.5)) + 0.45), old); // deep gaps between bright threads
    gl_FragColor = vec4(1.0 - exp(-1.3 * c), (1.0 - clear) * (1.0 - 0.6 * old)) * fade;
  }`;

export function createKilonova(scene, balls) {
  const group = new THREE.Group(), UP = new THREE.Vector3(0, 1, 0);
  group.position.copy(BINARY.center);
  const cloud = gasCloud(CLOUD, 36);
  const jets = [1, -1].map(() => beam(0.04, 0xe8f4ff, 0x7048ff));
  const gold = sparks(1400, [0xc0dcff, 0xffb040, 0xff7828], 0.25), star = glare(0x90b8ff), front = shockRing(0x58a8ff);
  group.add(cloud, gold, star, front, ...jets);
  group.visible = false;
  const light = new THREE.PointLight(0xffffff, 0, 0, 1), blue = new THREE.Color(0xa8c8ff), red = new THREE.Color(0xff5020);
  light.position.copy(BINARY.center);
  // The gravitational waves, made visible: two arms trailing from the pair, tighter the faster it turns.
  const WIDE = 130, arms = new THREE.Mesh(new THREE.CircleGeometry(WIDE, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { phase: { value: 0 }, tight: { value: 0 }, power: { value: 0 }, gone: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec3 on; void main() { on = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float phase, tight, power, gone; varying vec3 on;
      void main() {
        float r = length(on), wave = cos(2.0 * atan(-on.z, on.x) - phase + tight * r);
        float crest = pow(0.5 + 0.5 * wave, 9.0), trough = pow(0.5 - 0.5 * wave, 9.0);
        float seen = smoothstep(6.0, 16.0, r) * smoothstep(${WIDE.toFixed(1)}, 20.0, r) * smoothstep(gone - 8.0, gone + 8.0, r);
        gl_FragColor = vec4((vec3(0.1, 0.7, 1.0) * crest + vec3(0.9, 0.15, 0.8) * trough) * seen * power, 1.0);
      }`,
  }));
  arms.position.copy(BINARY.center);
  const since$ = { value: 0 }, power = { value: 0 };
  const core = new THREE.Mesh(new THREE.SphereGeometry(4, 64, 48),
    new THREE.ShaderMaterial({ uniforms: { since: since$ }, vertexShader: SEEN, fragmentShader: STAR }));
  core.add(glowShell(6, 0x80a8ff, 0.7));
  const disc = new THREE.Mesh(new THREE.RingGeometry(4.4, 14, 96, 8).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { since: since$, power }, vertexShader: SEEN, fragmentShader: DISC,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  const remnant = new THREE.Group();
  remnant.position.copy(BINARY.center);
  remnant.add(core, disc);
  scene.add(group, light, arms, remnant);

  return (t, s) => {
    const m = s.merger;
    const since = m.age - KILO.spiral, merged = since >= 0 && since < KILO.rest;
    arms.visible = m.age < KILO.spiral + 1.5;
    if (arms.visible) {
      const wave = chirp(s, t), { phase, tight, power, gone } = arms.material.uniforms;
      arms.quaternion.setFromUnitVectors(UP, since < 0 ? orbitAxis : m.axis);
      phase.value = wave.phase;
      tight.value = Math.min(0.32, wave.rate / 70); // finer than this it would only flicker
      power.value = 0.4 * (since < 0 ? Math.min(1, 1.6 * wave.strain) : 1);
      gone.value = since < 0 ? -20 : since * KILO.wave;
    }
    // The merged star takes the place of both balls.
    for (const ball of balls) {
      ball.material.visible = !merged;
      for (const glow of ball.children) glow.visible = !merged;
    }
    remnant.visible = merged;
    if (merged) {
      remnant.quaternion.setFromUnitVectors(UP, m.axis);
      // It is born spinning as a bar and ringing, and settles into a flattened ball as gravitational waves calm it.
      const bar = 1 + 0.3 * Math.exp(-since / 8), ring = 1 + 0.2 * Math.exp(-since / 4) * Math.sin(since * 14);
      core.scale.set(1.08 * bar * ring, 0.85 / ring, 1.08 / bar * ring);
      core.rotation.y = since * 9;
      since$.value = since;
      power.value = Math.min(1, since) * Math.exp(-since / 90); // the disc drains into the star
    }
    const age = since / SLOW;
    group.visible = since >= 0 && age < 22;
    light.intensity = since >= 0 ? 400 * Math.exp(-since * 2) + 90 * Math.exp(-age / 4) + (merged ? 25 : 0) : 0;
    light.color.lerpColors(blue, red, merged ? Math.max(0, Math.min(1, age / 5) - since / 60) : 0);
    if (!group.visible) return;
    group.quaternion.setFromUnitVectors(UP, m.axis);
    const reach = 5 + 105 * (1 - Math.exp(-age / 3)), { uniforms } = cloud.material;
    cloud.scale.set(reach, reach * 0.85, reach);
    uniforms.since.value = age;
    uniforms.reach.value = reach;
    uniforms.fade.value = 1 - THREE.MathUtils.smoothstep(age, 11, 22);
    const flying = gold.material.uniforms;
    flying.since.value = age;
    flying.reach.value = reach * 1.12;
    flying.fade.value = 1 - THREE.MathUtils.smoothstep(age, 13, 22);
    star.material.uniforms.size.value = 26 + 60 * Math.exp(-age * 1.2);
    star.material.uniforms.power.value = 2.2 * Math.exp(-age * 0.55);
    front.scale.setScalar(6 + 150 * (1 - Math.exp(-age / 2)));
    front.material.uniforms.since.value = age;
    front.material.uniforms.fade.value = Math.exp(-age * 0.55);
    jets.forEach((jet, i) => {
      jet.visible = age < 6;
      jet.scale.setScalar(Math.min(190, 10 + 260 * age));
      jet.scale.y *= i ? -1 : 1;
      jet.material.uniforms.time.value = age;
      jet.material.uniforms.power.value = 1.7 * Math.exp(-0.5 * age);
    });
  };
}
