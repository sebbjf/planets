// Dibujo del agujero negro, el blanco y el túnel que los une.
import * as THREE from 'three';
import { HOLES } from './world.js';

const time = { value: 0 };
const BASE = 1.6; // tamaño al que están dibujados: luego se escalan hasta HOLES.rs

// Lente gravitatoria: por cada píxel se sigue el rayo de luz hacia atrás por la métrica de Schwarzschild.
// La sombra (2,6 veces el horizonte), el anillo de fotones y el disco doblado por encima salen solos.
// Unidades: rs = 1 y c = 1.
// ponytail: solo se curvan el disco y el horizonte; estrellas y planetas de detrás no. Haría falta dibujar la escena a un cubemap.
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
      // Luz del disco en "p". turn: momento angular del fotón alrededor del eje.
      vec3 glow(vec3 p, float r, float turn) {
        float heat = pow(r, -0.75) * pow(1.0 - sqrt(IN / r), 0.25) / 0.214; // Shakura-Sunyaev, 1 en el máximo
        // Doppler y corrimiento al rojo gravitatorio juntos: el lado que viene hacia ti brilla más y más azul.
        float shift = sqrt(1.0 - 1.5 / r) / (1.0 - sqrt(0.5 / (r * r * r)) * turn);
        float t = heat * shift, ring = floor(r * 6.0);
        vec3 x = normalize(cross(axis, vec3(0.0, 0.0, 1.0))), y = cross(axis, x);
        // Cada anillo gira a su velocidad de Kepler: los de dentro, más deprisa.
        float a = atan(dot(p, y), dot(p, x)) - time * SPIN * pow((ring + 0.5) / 6.0, -1.5);
        float streak = 0.65 + 0.35 * sin(a * 3.0 + ring * 2.4) * sin(a * 7.0 - ring * 5.0);
        vec3 tint = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.55, 0.2), smoothstep(0.5, 0.95, t));
        tint = mix(tint, vec3(0.85, 0.92, 1.0), smoothstep(0.95, 1.6, t));
        return tint * min(t * t * t * t, 4.0) * streak * smoothstep(OUT, OUT - 0.8, r);
      }
      void main() {
        vec3 p = (cameraPosition - hole) / RS, d = normalize(world - cameraPosition);
        float b = dot(p, d), in2 = b * b - dot(p, p) + REACH * REACH;
        if (dot(p, p) > REACH * REACH) p += d * (-b - sqrt(max(in2, 0.0))); // hasta la esfera, en línea recta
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
          if (BLACK == 1 && u * w < 0.0) { // cruza el plano del disco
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
  mesh.renderOrder = 1; // tapa lo que queda detrás de la sombra
  return mesh;
}

// out: la misma tormenta al revés y en frío, para el blanco, que lo escupe todo.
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
      // La cabeza va por delante y la cola se queda: cuanto más cerca, más se estira.
      const head = (age + 1) % 1; // con el reloj al revés el resto sale negativo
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

// Ondas de choque del blanco: esferas que revientan hacia fuera una detrás de otra.
function shockwaves() {
  const group = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 32, 20);
  const waves = [0, 1, 2].map(() => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xa0d0ff, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending })));
  group.add(...waves);
  // Espinas de luz que cambian de largo a sacudidas.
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
  for (const [{ group }] of effects.slice(0, 2)) group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), HOLES.axis); // en el plano del disco
  scene.add(lens(HOLES.black, true), lens(HOLES.white, false));

  // Túnel: ocupa toda la pantalla mientras estás dentro.
  const tunnel = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { time, progress: { value: 0 } },
    vertexShader: `varying vec2 at; void main() { at = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      uniform float time, progress; varying vec2 at;
      float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
      // Rayos que salen del centro: cada sector del círculo lleva su propio trazo, cada vez más rápido.
      float streaks(float r, float a, float sectors, float seed) {
        float cell = floor(a / 6.28318 * sectors), h = hash(cell + seed);
        float head = pow(fract(h * 7.0 + time * (0.7 + h) + progress * progress * 3.0), 2.0) * 1.9;
        float tail = head * (0.25 + 0.6 * progress);
        float thin = 1.0 - abs(fract(a / 6.28318 * sectors) - 0.5) * 2.0;
        return step(head - tail, r) * step(r, head) * ((r - head + tail) / max(tail, 0.001)) * smoothstep(0.4, 0.9, thin) * step(0.35, h);
      }
      void main() {
        vec2 p = at * vec2(1.333, 1.0);
        p += 0.04 * progress * vec2(sin(time * 53.0), cos(time * 41.0)); // todo tiembla
        float r = length(p), a = atan(p.y, p.x) + 3.14159 + progress * progress * 2.5 * (1.0 - r);
        vec3 c = vec3(0.0);
        for (int i = 0; i < 3; i++) {
          float f = float(i), n = 60.0 + f * 47.0;
          // Cada color a una distancia un poco distinta: la luz se descompone.
          vec3 light = vec3(streaks(r * 0.96, a, n, f * 9.0), streaks(r, a, n, f * 9.0), streaks(r * 1.04, a, n, f * 9.0));
          c += light * mix(vec3(1.0, 0.6, 0.3), vec3(0.6, 0.8, 1.0), f * 0.5);
        }
        c *= smoothstep(0.02, 0.3, r);
        // Las paredes del túnel: aros de luz que vienen hacia ti, cada vez más deprisa.
        float deep = 0.4 / max(r, 0.05) + time * 1.5 + progress * progress * 9.0;
        float ribs = pow(0.5 + 0.5 * sin(deep * 7.0 + sin(a * 3.0 + deep)), 4.0);
        c += mix(vec3(0.8, 0.35, 0.15), vec3(0.35, 0.55, 1.0), 0.5 + 0.5 * sin(deep * 1.3)) * ribs * smoothstep(0.08, 0.8, r);
        // La salida: una luz al fondo desde el principio, que crece, te alcanza y lo deja todo blanco.
        float mouth = 0.04 + 0.12 * progress + 2.4 * pow(smoothstep(0.65, 0.99, progress), 3.0);
        c += vec3(0.9, 0.95, 1.0) * (1.0 - smoothstep(mouth * 0.5, mouth * 1.6, r + 0.03 * sin(a * 9.0 + time * 20.0) * mouth));
        c = mix(c, vec3(1.0), smoothstep(0.91, 0.98, progress));
        gl_FragColor = vec4(c, 1.0);
      }`,
    depthTest: false, depthWrite: false, transparent: true, // para pintarse encima de discos y halos
  }));
  tunnel.frustumCulled = false;
  tunnel.renderOrder = 10;
  tunnel.visible = false;
  scene.add(tunnel);

  return {
    tunnel,
    update(t, player) {
      time.value = t;
      for (const [effect] of effects) effect.update(t);
      tunnel.visible = player.warp > 0;
      tunnel.material.uniforms.progress.value = 1 - player.warp / HOLES.warp;
    },
  };
}
