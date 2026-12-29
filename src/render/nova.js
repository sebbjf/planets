import * as THREE from 'three';
import { CANNONS, NOVA, PLANETS, chance, sunAt } from '../game/world.js';
import { NOISE } from './effects.js';
import { beam, glare, shockRing, sparks } from './bursts.js';
import { glowShell } from './surfaces.js';

// A core-collapse supernova, with centuries of it squeezed into seconds: red supergiant, shock breakout, a fireball
// that cools as it grows, and the glowing remnant it thins out into. The gas is a volume in free expansion: every bit
// keeps its speed (r = v t), so the pattern only grows, and its opacity falls as 1 / size^2. That alone turns the
// solid fireball into a nebula you can see through.
const GIANT = 7, CLEAR = 9, ROCKS = 90;

// How far the ejecta reach: free expansion, until the gas swept up piles in front and slows them (the snowplough phase, t^1/4).
const FREE = NOVA.kill / NOVA.speed;
export const reachAt = since => GIANT + (since < FREE ? NOVA.speed * since : NOVA.kill * (since / FREE) ** 0.25);

// A ball of gas of radius 1 in its own space, marched through in steps. `gas` is the main() that adds up its light.
export function gasCloud(gas, steps) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.ShaderMaterial({
    uniforms: { tone: { value: new THREE.Color() }, since: { value: 0 }, reach: { value: 1 }, fade: { value: 0 } },
    defines: { STEPS: steps },
    vertexShader: `varying vec3 from, on; void main() {
      on = position;
      from = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
    fragmentShader: `
      uniform float since, reach, fade; uniform vec3 tone; varying vec3 from, on; ${NOISE}
      float ridge(vec3 p) { return 1.0 - abs(2.0 * noise(p) - 1.0); }
      void enter(out vec3 d, out float at, out float step) {
        d = normalize(on - from);
        float b = dot(from, d), h = b * b - dot(from, from) + 1.0;
        if (h <= 0.0) discard;
        float near = max(0.0, -b - sqrt(h));
        step = (sqrt(h) - b - near) / float(STEPS);
        at = near + step * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      }
      ${gas}`,
    transparent: true, depthWrite: false, premultipliedAlpha: true,
  }));
  // From outside the front face hides what is inside; from inside only the back face is there to draw on.
  const eye = new THREE.Vector3();
  mesh.onBeforeRender = (_, __, { matrixWorld }) => {
    const inside = mesh.worldToLocal(eye.setFromMatrixPosition(matrixWorld)).length() < 1.01;
    mesh.material.side = inside ? THREE.BackSide : THREE.FrontSide;
  };
  return mesh;
}

const GAS = `
  void main() {
    vec3 d; float at, step;
    enter(d, at, step);
    float old = smoothstep(1.5, 9.0, since), thick = 2600.0 / (reach * reach);
    vec3 c = vec3(0.0);
    float clear = 1.0;
    for (int i = 0; i < STEPS && clear > 0.01; i++, at += step) {
      vec3 p = from + d * at;
      float r = length(p);
      vec3 u = p / max(r, 0.001);
      // Rayleigh-Taylor instability: light gas pushing on heavy gas breaks the front into lumps and fingers.
      float lump = noise(u * 2.6 + 9.0) * 0.65 + noise(u * 7.0) * 0.35;
      float x = r / mix(1.0, 0.45 + 0.55 * lump, smoothstep(0.0, 2.5, since));
      if (x > 1.0) continue;
      vec3 q = p * mix(5.5, 8.5, old) + 2.0 * noise(p * 3.0 + 4.0);
      float web = ridge(q), fine = ridge(q * 2.7 + 3.0);
      float threads = pow(web, 9.0) * (0.2 + fine * fine) + 0.3 * pow(fine, 12.0);
      // While it is opaque it shines as a hot body, hotter further in.
      float rho = mix(1.6 * (1.0 - x * x) * (0.55 + 0.9 * web * fine), 0.35 * threads, old), tau = thick * rho * step;
      float grain = web * fine;
      vec3 light = tone * mix(vec3(1.0, 0.5, 0.22), vec3(1.0, 1.0, 1.05), smoothstep(0.15, 0.7, grain)) * mix(4.0, 0.9, x) * (0.18 + 1.9 * grain * grain) * (1.0 - exp(-tau));
      // Once thin, each layer shines in the lines of its own elements: sulphur inside, oxygen, then hydrogen outside.
      vec3 line = mix(vec3(1.0, 0.62, 0.2), vec3(0.08, 0.85, 0.75), smoothstep(0.3, 0.55, x));
      line = mix(line, vec3(1.0, 0.13, 0.22), smoothstep(0.55, 0.85, x));
      line = mix(line, vec3(0.5, 0.2, 1.0), 0.8 * smoothstep(0.55, 0.8, noise(p * 2.0 + 15.0)));
      float shell = 0.5 + 1.8 * exp(-pow((x - 0.78) / 0.16, 2.0));
      light += old * line * threads * shell * step * 2.4 * min(1.0, 170.0 / reach);
      // Electrons spiralling in magnetic fields: a blue haze round the neutron star, and a thin skin at the shock front.
      light += old * vec3(0.2, 0.42, 1.0) * step * (0.9 * exp(-r * 11.0) * (0.4 + web) + 0.7 * smoothstep(0.93, 0.99, x));
      c += clear * light;
      clear *= exp(-tau);
    }
    c *= mix(1.0, 1.9 * dot(c, vec3(0.5)) / (dot(c, vec3(0.5)) + 0.9), old); // deep gaps between bright threads
    c = 1.0 - exp(-1.3 * c); // film-like roll-off, so bright light never clips flat
    gl_FragColor = vec4(c, (1.0 - clear) * (1.0 - 0.5 * old)) * fade;
  }`;

// Colour of the photosphere against seconds since breakout: it starts hottest and only cools.
const COOLING = [[0, 0xa8c0ff], [0.5, 0xe8f0ff], [1.5, 0xfff0c8], [3, 0xffb050], [5, 0xff5a20], [CLEAR, 0x801808]]
  .map(([at, hex]) => [at, new THREE.Color(hex)]);
function heat(since, out) {
  const i = COOLING.findIndex(([at]) => at > since);
  if (i < 0) return out.copy(COOLING.at(-1)[1]);
  const [from, a] = COOLING[i - 1], [to, b] = COOLING[i];
  return out.lerpColors(a, b, (since - from) / (to - from));
}

export function createNovas(scene) {
  const glow = params => ({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...params });
  const sphere = new THREE.SphereGeometry(1, 64, 48);

  const light = new THREE.PointLight(0xffffff, 0, 0, 1);
  scene.add(light);

  const novas = CANNONS.map(() => {
    const group = new THREE.Group();
    // The dying star: huge cells of convection, and a limb darker and redder than the middle.
    const giant = new THREE.Mesh(sphere, new THREE.ShaderMaterial({
      uniforms: { tone: { value: new THREE.Color() }, time: { value: 0 }, flash: { value: 0 } },
      vertexShader: `varying vec3 n, at, on; void main() { on = position; vec4 v = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; at = v.xyz; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform vec3 tone; uniform float time, flash; varying vec3 n, at, on; ${NOISE}
        void main() {
          vec3 q = on * 2.6 + noise(on * 3.0 + time * 0.5);
          float cell = noise(q + time * 0.3) * 0.65 + noise(on * 9.0 - time * 0.6) * 0.35;
          float mu = abs(dot(normalize(n), normalize(at)));
          vec3 c = tone * (0.25 + 2.2 * cell * cell) * pow(vec3(mu), vec3(0.4, 0.9, 1.4));
          gl_FragColor = vec4(c + flash * vec3(0.7, 0.85, 1.2), 1.0);
        }`,
    }));
    const gas = gasCloud(GAS, 44);
    const core = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xd0f4ff }));
    // The pulsar: two beams swept round, and the wind it blows, a disc of bright wisps as in the Crab nebula.
    const beams = [0.5, 0.5 + Math.PI].map(tilt => {
      const m = beam(0.1, 0xf0fcff, 0x4090ff);
      m.rotation.z = tilt;
      m.scale.setScalar(16);
      return m;
    });
    const pulsar = new THREE.Group();
    pulsar.add(core, glowShell(1.6, 0x70c0ff, 0.9), ...beams);
    const wisps = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial(glow({
      uniforms: { time: { value: 0 }, fade: { value: 0 } }, side: THREE.DoubleSide,
      vertexShader: `varying vec3 on; void main() { on = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float time, fade; varying vec3 on; ${NOISE}
        void main() {
          float r = length(on), rough = noise(vec3(on.xz * 5.0, time * 0.3));
          float rings = pow(0.5 + 0.5 * sin(r * 22.0 - time * 2.5 + rough * 9.0), 4.0) * smoothstep(0.3, 0.75, noise(vec3(on.xz * 3.0 + 9.0, time * 0.2)));
          rings += 0.35 * exp(-7.0 * r);
          gl_FragColor = vec4(mix(vec3(0.7, 0.9, 1.0), vec3(0.2, 0.3, 1.0), r) * rings * smoothstep(1.0, 0.2, r) * smoothstep(0.05, 0.15, r) * fade, 1.0);
        }`,
    })));
    wisps.rotation.set(0.35, 0, 0.25);
    const corona = glowShell(1.5, 0xff5a18, 0.8, 4), star = glare(0xa8ccff), ring = shockRing(0x70a8ff);
    const knots = sparks(1800, [0xe8f2ff, 0xffa040, 0xff3858]);
    ring.rotation.set(0.35, 0, 0.25);
    group.add(giant, corona, gas, knots, star, ring, wisps, pulsar);
    group.visible = false;
    scene.add(group);
    return { group, giant, corona, gas, knots, star, ring, wisps, pulsar, beams, core };
  });

  // What is left of a shattered planet: rocks, glowing at first, that fly off and fall back together at rebirth.
  const rock = new THREE.DodecahedronGeometry(1, 0), dummy = new THREE.Object3D();
  const rubble = PLANETS.map(p => {
    const mesh = new THREE.InstancedMesh(rock, new THREE.MeshLambertMaterial({ color: p.color, emissive: 0xff5010 }), ROCKS);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    const bits = Array.from({ length: ROCKS }, () => {
      const at = new THREE.Vector3().randomDirection();
      return { at: at.clone().multiplyScalar(p.r * Math.cbrt(Math.random())), drift: at.multiplyScalar(1 + 4 * Math.random()), size: p.r * (0.12 + 0.3 * Math.random() ** 2) };
    });
    return { p, mesh, bits };
  });
  const away = new THREE.Vector3(), home = new THREE.Vector3();
  const shatter = s => rubble.forEach(({ p, mesh, bits }) => {
    const hit = s.wrecked.get(p);
    mesh.visible = !!hit && !hit.torn;
    if (!mesh.visible) return;
    const age = s.novas[hit.i], since = age - hit.at, born = THREE.MathUtils.smoothstep(age, NOVA.rebirth - 4, NOVA.rebirth);
    away.copy(hit.pos).sub(hit.from).normalize();
    bits.forEach(({ at, drift, size }, k) => {
      dummy.position.copy(hit.pos).add(at).addScaledVector(drift, since).addScaledVector(away, (2 + 4 * chance(k)) * since)
        .lerp(home.copy(p.pos).add(at), born);
      dummy.rotation.set(since * drift.x * 0.3, since * drift.y * 0.3, k);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.material.emissiveIntensity = Math.exp(-since / 3);
  });

  const hot = new THREE.Color();
  return (t, s, suns) => {
    shatter(s);
    light.intensity = 0;
    suns.forEach(({ base }, i) => { base.visible = !s.wrecked.has(CANNONS[i][0]); });
    novas.forEach(({ group, giant, corona, gas, knots, star, ring, wisps, pulsar, beams, core }, i) => {
      const age = s.novas[i], { heart, spin, base } = suns[i];
      const dead = age < NOVA.rebirth, born = THREE.MathUtils.clamp((age - NOVA.rebirth + 3) / 3, 0, 1);
      const size = dead ? born : 1;
      heart.scale.multiplyScalar(size);
      spin.scale.setScalar(size);
      base.visible = size > 0 && !s.wrecked.has(CANNONS[i][0]);
      group.visible = dead;
      if (!dead) return;
      sunAt(CANNONS[i], group.position);
      const since = age - NOVA.collapse, burst = since >= 0;
      giant.visible = corona.visible = !burst;
      gas.visible = knots.visible = ring.visible = wisps.visible = pulsar.visible = burst;
      // The shock lights the surface up from below just before it breaks out.
      star.visible = since > -0.25;
      star.material.uniforms.size.value = 40 + 110 * Math.exp(-Math.abs(since) * 1.3);
      star.material.uniforms.power.value = burst ? 2.4 * Math.exp(-since * 0.7) : 2.4 * (1 + since / 0.25);

      if (!burst) {
        // Out of fuel: it swells into a red supergiant. The core gives way unseen, just before the shock gets out.
        const swell = THREE.MathUtils.smoothstep(age, 0, NOVA.collapse - 0.3);
        const { tone, time, flash } = giant.material.uniforms;
        // It trembles as the layers burn out one after another.
        giant.scale.setScalar((1 + (GIANT - 1) * swell) * (1 + 0.03 * swell * Math.sin(age * 22)));
        corona.scale.copy(giant.scale);
        tone.value.set(0xffa030).lerp(hot.set(0xf04010), swell);
        time.value = t;
        flash.value = 1 - THREE.MathUtils.smoothstep(-since, 0, 0.15);
        return;
      }

      const reach = reachAt(since), { uniforms } = gas.material;
      // No real supernova is a perfect sphere.
      gas.scale.set(1.08, 1, 0.9).multiplyScalar(reach);
      heat(since, uniforms.tone.value);
      uniforms.since.value = since;
      uniforms.reach.value = reach;
      const fade = uniforms.fade.value = Math.min(1, (NOVA.rebirth - age) / 8);
      const flying = knots.material.uniforms;
      flying.since.value = since;
      flying.reach.value = reach * 1.1;
      flying.fade.value = fade;
      ring.scale.setScalar(reach * 1.35);
      ring.material.uniforms.since.value = since;
      ring.material.uniforms.fade.value = 1.2 * Math.exp(-since * 0.45);
      wisps.scale.setScalar(26);
      wisps.material.uniforms.time.value = t;
      wisps.material.uniforms.fade.value = fade * THREE.MathUtils.smoothstep(since, 4, 10);
      for (const { material } of beams) material.uniforms.time.value = t;

      // What is left in the middle: a neutron star, spinning and sweeping two beams.
      pulsar.rotation.y = t * 9;
      pulsar.scale.setScalar(1 - born);
      core.scale.setScalar(0.3 + 0.05 * Math.sin(t * 20));

      // The light curve: a spike at breakout, a plateau, then a long tail.
      const shine = 500 * Math.exp(-since * 3) + 120 * Math.exp(-since / 4);
      if (shine > light.intensity) {
        light.intensity = shine;
        light.position.copy(group.position);
        heat(since, light.color);
      }
    });
  };
}
