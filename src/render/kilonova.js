import * as THREE from 'three';
import { BINARY, KILO, NEON, chirp, orbitAxis } from '../game/world.js';
import { beam, glare, shockRing, sparks } from './bursts.js';
import { gasCloud } from './nova.js';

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
  scene.add(group, light, arms);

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
    // As one ball it is the two meshes at the same spot. It rings like a bell, longer one way and thinner the other.
    const ring = merged ? 0.3 * Math.exp(-since / 5) * Math.sin(since * 14) + 0.03 * Math.sin(since * 5) : 0;
    balls.forEach((ball, i) => {
      const size = NEON[i].r / 4;
      ball.scale.set(size * (1 + ring), size / (1 + ring), size);
      if (merged) ball.rotation.set(0.4 * i, t * (i ? -1.2 : 1.5), 0);
    });
    group.visible = since >= 0 && since < 22;
    light.intensity = since >= 0 && since < 22 ? 400 * Math.exp(-since * 2) + 90 * Math.exp(-since / 4) : 0;
    if (!group.visible) return;
    group.quaternion.setFromUnitVectors(UP, m.axis);
    light.color.lerpColors(blue, red, Math.min(1, since / 5));
    const reach = 5 + 105 * (1 - Math.exp(-since / 3)), { uniforms } = cloud.material;
    cloud.scale.set(reach, reach * 0.85, reach);
    uniforms.since.value = since;
    uniforms.reach.value = reach;
    uniforms.fade.value = 1 - THREE.MathUtils.smoothstep(since, 11, 22);
    const flying = gold.material.uniforms;
    flying.since.value = since;
    flying.reach.value = reach * 1.12;
    flying.fade.value = 1 - THREE.MathUtils.smoothstep(since, 13, 22);
    star.material.uniforms.size.value = 26 + 60 * Math.exp(-since * 1.2);
    star.material.uniforms.power.value = 2.2 * Math.exp(-since * 0.55);
    front.scale.setScalar(6 + 150 * (1 - Math.exp(-since / 2)));
    front.material.uniforms.since.value = since;
    front.material.uniforms.fade.value = Math.exp(-since * 0.55);
    jets.forEach((jet, i) => {
      jet.visible = since < 6;
      jet.scale.setScalar(Math.min(190, 10 + 260 * since));
      jet.scale.y *= i ? -1 : 1;
      jet.material.uniforms.time.value = since;
      jet.material.uniforms.power.value = 1.7 * Math.exp(-0.5 * since);
    });
  };
}
