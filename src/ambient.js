// El ambiente: cielo con nubes de colores y un sol, estrellas fugaces, el aire de cada planeta y
// luciérnagas en el verde. Todo adorno: nada choca ni cambia el juego.
import * as THREE from 'three';
import { GREEN, SEA, chance } from './world.js';

const time = { value: 0 };
const glowing = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const at = (i, salt) => new THREE.Vector3().setFromSphericalCoords(1, Math.acos(2 * chance(i + salt) - 1), chance(i + salt + 0.5) * Math.PI * 2);

// Cielo: dos nubes de gas muy tenues que derivan y un sol donde dice la luz. Siempre centrado en la cámara.
function sky() {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 24), new THREE.ShaderMaterial({
    uniforms: { time },
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float time; varying vec3 dir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float noise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      float cloud(vec3 p) { return noise(p) * 0.55 + noise(p * 2.3) * 0.3 + noise(p * 5.1) * 0.15; }
      void main() {
        vec3 d = normalize(dir), drift = vec3(time * 0.006, 0.0, time * 0.004);
        // Lo que hay detrás: casi negro, con los colores en los números lineales de la escena.
        vec3 c = vec3(0.0005, 0.0005, 0.0018);
        float violet = smoothstep(0.48, 0.82, cloud(d * 2.1 + drift));
        float teal = smoothstep(0.52, 0.85, cloud(d * 2.7 - drift + 7.0));
        c += vec3(0.0025, 0.0006, 0.0042) * violet + vec3(0.0001, 0.0019, 0.0028) * teal;
        // Una franja más clara que cruza el cielo, como una galaxia de canto.
        float band = exp(-pow(dot(d, normalize(vec3(0.4, 1.0, -0.3))) * 5.0, 2.0));
        c += vec3(0.0015, 0.0013, 0.0027) * band * cloud(d * 7.0);
        float sun = max(dot(d, normalize(vec3(1.0, 2.0, 1.5))), 0.0);
        c += vec3(1.0, 0.75, 0.4) * (step(0.9994, sun) + pow(sun, 300.0) * 0.35 + pow(sun, 20.0) * 0.008);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

// Estrellas fugaces: un trazo que cruza el cielo cada pocos segundos.
function shooting() {
  const LONG = 16;
  return [0, 1].map(k => {
    const geo = new THREE.BufferGeometry()
      .setAttribute('position', new THREE.BufferAttribute(new Float32Array(LONG * 3), 3))
      .setAttribute('color', new THREE.BufferAttribute(new Float32Array(LONG * 3), 3));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, ...glowing }));
    line.frustumCulled = false;
    const from = new THREE.Vector3(), to = new THREE.Vector3(), p = new THREE.Vector3();
    const every = 5 + 4 * k;
    const update = t => {
      const clock = t / every + k * 0.4, turn = Math.floor(clock), age = (clock - turn) * every / 1.1;
      line.visible = age < 1;
      if (!line.visible) return;
      const id = turn * 2 + k;
      from.copy(at(id, 3.3));
      to.copy(at(id, 8.7)).multiplyScalar(0.55).add(from).normalize();
      for (let i = 0; i < LONG; i++) {
        const u = Math.max(0, age - i * 0.018), fade = (1 - i / LONG) * Math.sin(Math.PI * age);
        p.lerpVectors(from, to, u).normalize().multiplyScalar(380);
        geo.attributes.position.setXYZ(i, p.x, p.y, p.z);
        geo.attributes.color.setXYZ(i, fade, fade, fade * 1.2);
      }
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    };
    return { line, update };
  });
}

// El aire de un planeta: un borde de luz de su color, más fuerte del lado del sol.
function atmosphere(r, color, thick) {
  return new THREE.Mesh(new THREE.SphereGeometry(r + thick, 40, 28), new THREE.ShaderMaterial({
    uniforms: { glow: { value: new THREE.Color(color) } },
    side: THREE.BackSide, ...glowing,
    vertexShader: `
      varying vec3 n, view, world;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.0);
        n = normalMatrix * normal;
        view = -eye.xyz;
        world = normalize(position);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform vec3 glow; varying vec3 n, view, world;
      void main() {
        float edge = clamp(-dot(normalize(n), normalize(view)) * 2.2, 0.0, 1.0);
        float day = 0.35 + 0.65 * clamp(dot(world, normalize(vec3(1.0, 2.0, 1.5))) + 0.5, 0.0, 1.0);
        gl_FragColor = vec4(glow, edge * edge * day * 0.3);
      }`,
  }));
}

export function createAmbient(scene) {
  const dome = sky(), far = new THREE.Group(), streaks = shooting();
  far.add(dome, ...streaks.map(s => s.line)); // lo lejano viaja con la cámara
  scene.add(far);

  const airs = [[GREEN, 0x70c8a0, 1.3], [SEA, 0x60c0ff, 1.3]].map(([p, color, thick]) => {
    const mesh = atmosphere(p.r, color, thick);
    scene.add(mesh);
    return [p, mesh];
  });

  // Luciérnagas entre las matas del verde.
  const flies = Array.from({ length: 45 }, (_, i) => ({ home: at(i, 41.7), phase: i * 2.4 }));
  const geo = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(new Float32Array(flies.length * 3), 3))
    .setAttribute('color', new THREE.BufferAttribute(new Float32Array(flies.length * 3), 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), GREEN.r + 4);
  const swarm = new THREE.Points(geo, new THREE.PointsMaterial({ vertexColors: true, size: 2, sizeAttenuation: false, ...glowing }));
  scene.add(swarm);
  const p = new THREE.Vector3(), lamp = new THREE.Color(0xd8ff70);

  return {
    /** Lo lejano: se esconde para el reflejo del cromo, que tiene su propio cielo. */
    far,
    update(t, eye) {
      time.value = t;
      far.position.copy(eye);
      for (const s of streaks) s.update(t);
      for (const [planet, mesh] of airs) mesh.position.copy(planet.pos);
      swarm.position.copy(GREEN.pos);
      flies.forEach(({ home, phase }, i) => {
        p.set(Math.sin(t * 0.7 + phase), Math.sin(t * 0.9 + phase * 2), Math.cos(t * 0.6 + phase * 3)).multiplyScalar(0.09).add(home)
          .setLength(GREEN.r + 0.7 + 0.6 * Math.sin(t * 0.8 + phase) ** 2);
        geo.attributes.position.setXYZ(i, p.x, p.y, p.z);
        const on = Math.max(0, Math.sin(t * 2.2 + phase * 3)) ** 2;
        geo.attributes.color.setXYZ(i, lamp.r * on, lamp.g * on, lamp.b * on);
      });
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    },
  };
}
