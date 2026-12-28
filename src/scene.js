// Lo que se ve: planetas, cubo, sombra, cometa y estrellas de fondo. draw() dibuja un fotograma a partir del estado del juego.
import * as THREE from 'three';
import { CANNONS, COMETS, PLANETS, GREEN, CHROME, MARBLE, SEA, VOLCANO, ROUTES, TUNE, muzzle, center, cometPos, upOf, wheelTurn, NEON, CLASH, BINARY } from './world.js';
import { water, marble, fire, tick } from './effects.js';
import { createHoles } from './holes.js';
import { createTide } from './tide.js';
import { createAmbient } from './ambient.js';
import { cubePose, pullOf, shadowShows } from './pose.js';

const UP = new THREE.Vector3(0, 1, 0);
// Números "al azar" que salen igual en cada partida.
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const randomDir = () => new THREE.Vector3().setFromSphericalCoords(1, Math.acos(2 * random() - 1), random() * Math.PI * 2);
// Luz por escalones (sombra, media y plena): se lee bien con tan pocos píxeles y colores.
const steps = new THREE.DataTexture(new Uint8Array([50, 120, 255]), 3, 1, THREE.RedFormat);
steps.needsUpdate = true;
const material = params => new THREE.MeshToonMaterial({ ...params, gradientMap: steps });
const lambert = color => material({ color });

// Lo que refleja el cromo además de los planetas: un cielo suave con dos brillos, como en un estudio.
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

// El cubo en el cromo no puede salir del mapa de entorno (se toma desde el centro del planeta y, tan cerca,
// queda descolocado): cada píxel lanza su rayo reflejado contra la caja del jugador.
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
        vec3 ray = reflect(normalize(vAt - cameraPosition), normalize(vOut));
        vec3 o = (toPlayer * vec4(vAt, 1.0)).xyz, d = (toPlayer * vec4(ray, 0.0)).xyz;
        vec3 a = (-0.5 - o) / d, b = (0.5 - o) / d, lo = min(a, b), hi = max(a, b);
        float near = max(max(lo.x, lo.y), lo.z), far = min(min(hi.x, hi.y), hi.z);
        if (near > 0.0 && near < far) {
          vec3 p = o + d * near;
          bool eye = p.z > 0.499 && abs(abs(p.x) - 0.2) < 0.08 && abs(p.y - 0.12) < 0.14;
          float side = p.y > 0.499 ? 1.1 : abs(p.z) > 0.499 ? 0.95 : 0.8; // cada cara, un tono
          outgoingLight = mix(outgoingLight, eye ? vec3(0.006) : playerColor * side, 0.85); // algo de cielo: que se lea como reflejo
        }
      }`);
  };
  return uniforms;
}

// Matas del planeta verde, lejos del polo norte (la salida). No chocan y no pasan de 0.6 de alto.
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

// Neón: núcleo casi negro, malla encendida y halo.
function neonBall({ pos, r, color }) {
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r - 0.05, 4),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(0.12) }));
  const tubes = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(r, 2)), new THREE.LineBasicMaterial({ color }));
  const halo = (size, opacity) => new THREE.Mesh(new THREE.IcosahedronGeometry(r * size, 3),
    new THREE.MeshBasicMaterial({ color, opacity, transparent: true, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  const aura = halo(2, 0.07);
  mesh.add(tubes, halo(1.15, 0.35), halo(1.45, 0.12), aura);
  mesh.userData.aura = aura; // late
  mesh.position.copy(pos);
  return mesh;
}

function planet(p) {
  const { pos, r, color, ring, axis, neon } = p;
  if (neon) return neonBall({ pos, r, color });
  const geo = ring ? new THREE.TorusGeometry(ring, r, 20, 72).toNonIndexed() : new THREE.IcosahedronGeometry(r, 4);
  if (ring) geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis));
  const base = new THREE.Color(color), colors = [];
  for (let face = 0; face < geo.attributes.position.count / 3; face++) {
    const c = base.clone().multiplyScalar(0.75 + random() * 0.4);
    for (let i = 0; i < 3; i++) colors.push(c.r, c.g, c.b);
  }
  geo.computeVertexNormals(); // una normal por cara: facetas
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geo, material({ vertexColors: true }));
  mesh.position.copy(pos);

  // Rocas de adorno (no chocan): dan referencia de que te estás moviendo.
  const rock = new THREE.OctahedronGeometry(0.3), stone = lambert(base.clone().multiplyScalar(0.45));
  for (let i = 0; i < (ring ? 40 : r * 2); i++) {
    const m = new THREE.Mesh(rock, stone);
    const dir = randomDir();
    if (ring) { // sobre el tubo: desde un punto del anillo, hacia fuera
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

// Polvo: discos planos reutilizados. Encogen y se oscurecen a saltos, sin transparencias.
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
    // "count" nubes en el suelo bajo "pos", repartidas en círculo sobre la tangente del planeta.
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
        p.mesh.quaternion.copy(camera.quaternion); // siempre de cara a la cámara
      }
    },
  };
}

// Puentes: en cada extremo de un salto, unas luciérnagas del color del destino que suben despacio desde donde lo
// tienes encima. Pisándolo se avivan y se juntan en un hilo hacia él: desde ahí, salto largo y llegas.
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

  /** Devuelve true el fotograma en que pisas uno. */
  return (t, dt, s) => {
    let entered = false;
    for (const pad of pads) {
      const [from] = pad.pair;
      muzzle(pad.pair, out).sub(from.pos).normalize();
      pad.base.quaternion.setFromUnitVectors(UP, out);
      pad.base.position.copy(from.pos).addScaledVector(out, from.r);
      const on = s.grounded && s.planet === from && pad.base.position.distanceTo(s.pos) < PAD.near;
      entered ||= on && !pad.on;
      pad.on = on;
      pad.glow += ((on ? 1 : 0) - pad.glow) * (1 - Math.exp(-4 * dt)); // se aviva y se apaga poco a poco
      pad.phase += dt * PAD.speed * (1 + (PAD.hurry - 1) * pad.glow);
      const rise = PAD.rise + (PAD.lit - PAD.rise) * pad.glow;
      pad.motes.forEach((m, i) => {
        // Repartidas por el suelo con el ángulo áureo; cada una nace, crece y se apaga al subir.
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
  // Sol cálido y relleno frío: la sombra queda azul violácea, nunca negra.
  const sun = new THREE.DirectionalLight(0xffdfae, 2);
  sun.position.set(1, 2, 1.5);
  scene.add(sun, new THREE.HemisphereLight(0x8090e8, 0x8a70e0, 0.9));
  const glow = new THREE.PointLight(0x5ff0ff, 40, 16, 1); // la luz del cometa
  const meshes = PLANETS.map(planet);
  scene.add(...meshes);

  const sky = new THREE.Color(0x060613), dome = skyDome();
  scene.background = sky;
  scene.add(dome);
  // El planeta cromado refleja lo que le rodea; los demás están en effects.js.
  const meshOf = p => meshes[PLANETS.indexOf(p)];
  const chrome = meshOf(CHROME);
  const cube = new THREE.WebGLCubeRenderTarget(128);
  const mirror = new THREE.CubeCamera(0.1, 1000, cube);
  mirror.position.copy(CHROME.pos);
  chrome.clear(); // sin rocas: parecían manchas en el espejo
  chrome.geometry = new THREE.SphereGeometry(CHROME.r, 48, 32);
  chrome.material = new THREE.MeshBasicMaterial({ color: 0xd8d8f0, envMap: cube.texture });
  const mirrored = mirrorPlayer(chrome.material);
  // Se redibuja cada fotograma. El cubo no entra: lo pinta mirrorPlayer.
  const reflect = renderer => {
    player.updateMatrixWorld();
    mirrored.toPlayer.value.copy(player.matrixWorld).invert();
    mirrored.playerColor.value.copy(player.material.color);
    const seen = shadow.visible, cubed = player.visible; // lo decide quien dibuja: aquí solo se esconde para el reflejo
    chrome.visible = player.visible = shadow.visible = false;
    dome.visible = true;
    ambient.far.visible = false;
    scene.background = null;
    mirror.update(renderer, scene);
    scene.background = sky;
    dome.visible = false;
    ambient.far.visible = true;
    chrome.visible = true;
    player.visible = cubed;
    shadow.visible = seen;
  };

  const stars = [];
  for (let i = 0; i < 450; i++) stars.push(...randomDir().multiplyScalar(400).toArray());
  const starGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(stars, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x5c5c6c, size: 1, sizeAttenuation: false })));

  const player = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1, 1, 14, 1), material({ color: 0xf2d14b, emissive: 0x80701c })); // en tiras: para estirarlo. Luz propia: en sombra no se ve marrón
  const eye = new THREE.BoxGeometry(0.16, 0.28, 0.06), black = new THREE.MeshBasicMaterial({ color: 0x111111 });
  for (const x of [-0.2, 0.2]) {
    const m = new THREE.Mesh(eye, black);
    m.position.set(x, 0.12, 0.5); // la cara mira a +Z
    player.add(m);
  }

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.6, 12),
    new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.45, depthWrite: false }));

  // Cometa: núcleo blanco con dos capas de halo, cola continua que se afina y chispas que se desprenden.
  const halo = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  head.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 1), halo(0x5ff0ff, 0.35)),
    new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 1), halo(0x3350c0, 0.3)));
  const tail = [];
  const bit = new THREE.OctahedronGeometry(0.5);
  const near = new THREE.Color(0xc8ffff), far = new THREE.Color(0x3350c0);
  for (let back = 0.5; back <= TUNE.tail; back += 0.3) { // juntos: sin huecos entre trozos
    const k = back / TUNE.tail;
    const m = new THREE.Mesh(bit, new THREE.MeshBasicMaterial({ color: near.clone().lerp(far, k) }));
    tail.push([m, back, 1.5 - k]);
    scene.add(m);
  }
  // Math.random y no random(): la semilla coloca las rocas y el fuego, y no deben moverse.
  const speck = new THREE.BoxGeometry(0.22, 0.22, 0.22), pale = new THREE.MeshBasicMaterial({ color: 0x8ff0ff });
  const sparks = Array.from({ length: 24 }, (_, i) => {
    const m = new THREE.Mesh(speck, pale);
    scene.add(m);
    return [m, i / 24, new THREE.Vector3().randomDirection().multiplyScalar(0.6 + Math.random())];
  });
  scene.add(player, shadow, head, glow);
  // El segundo cometa: las mismas piezas, copiadas.
  const comets = COMETS.map((_, line) => {
    if (!line) return { head, tail, sparks };
    const copy = list => list.map(([m, ...rest]) => [m.clone(), ...rest]);
    const twin = { head: head.clone(), tail: copy(tail), sparks: copy(sparks) };
    scene.add(twin.head, ...[...twin.tail, ...twin.sparks].map(([m]) => m));
    return twin;
  });

  // Aros que marcan dónde pasa el cometa. Se agrandan cuando se acerca.
  const stopRings = [], at = new THREE.Vector3();
  const hoops = new THREE.Group(); // giran con la rueda, alrededor del mármol
  hoops.position.copy(MARBLE.pos);
  scene.add(hoops);
  COMETS.forEach(({ stops, turns }, line) => {
    for (const { pos, planet: p } of stops) {
      const on = center(p, pos), up = pos.clone().sub(on).normalize();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.25, 6, 32), new THREE.MeshBasicMaterial({ color: 0x8ff0ff }));
      ring.position.copy(on).addScaledVector(up, p.r + 0.2);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), up);
      stopRings.push([ring, line]);
      if (turns) {
        ring.position.sub(hoops.position);
        hoops.add(ring);
      } else scene.add(ring);
    }
  });

  // Cañones: un sol pequeño de luz dorada que flota donde saltas, con destellos que le dan vueltas.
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

  // Estelas de neón: cada bola va dejando cuentas por donde acaba de pasar. Se lee: dos partículas girando.
  const wakes = NEON.map(p => {
    const paint = halo(p.color, 0.22);
    const beads = Array.from({ length: 30 }, (_, i) => {
      const m = new THREE.Mesh(ball, paint);
      m.position.copy(p.pos);
      m.scale.setScalar(2.2 * (1 - i / 30) + 0.2);
      scene.add(m);
      return m;
    });
    return { p, beads };
  });
  // Y se hablan: motas que saltan de una a otra haciendo eses, más gordas y movidas cuanto más cerca están.
  const spark = halo(0xc8b0ff, 0.8), across = new THREE.Vector3(), wave = new THREE.Vector3();
  const arcs = Array.from({ length: 28 }, () => {
    const m = new THREE.Mesh(glint, spark);
    scene.add(m);
    return m;
  });
  const exchange = t => {
    const [a, b] = NEON;
    across.subVectors(b.pos, a.pos);
    const d = across.length(), near = THREE.MathUtils.clamp((26 - d) / 14, 0.2, 1);
    across.divideScalar(d);
    arcs.forEach((m, i) => {
      const k = (t * 0.9 + i / arcs.length) % 1, back = i % 2;
      const along = a.r + (back ? 1 - k : k) * (d - a.r - b.r); // de superficie a superficie
      wave.randomDirection().multiplyScalar(0.3 * near); // chisporrotean
      m.position.set(Math.cos(i * 2.4 + t * 5), Math.sin(i * 2.4 + t * 5), Math.cos(i + t * 3)).cross(across)
        .multiplyScalar(Math.sin(Math.PI * k) * (1 + 2 * near)).add(wave).add(a.pos).addScaledVector(across, along);
      m.scale.setScalar(2.2 + 2.5 * near * Math.sin(Math.PI * k));
    });
  };
  // Ondas de choque: solo cuando las dos casi se rozan, revientan desde el punto medio con los dos colores
  // revueltos. Solo se les ve el borde, así que se leen como aros desde cualquier lado.
  const LAST = 1.3; // segundos que dura cada onda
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
  // En el choque, un fogonazo en medio. Y antes, rayos de una a otra que se avivan al acercarse.
  const flash = new THREE.Mesh(shell, halo(0xffffff, 0));
  scene.add(flash);
  const bolts = [NEON[0].color, 0xffffff, NEON[1].color].map(color => {
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color }));
    line.frustumCulled = false; // se redibuja sin parar: su caja envolvente no vale
    scene.add(line);
    return line;
  });
  const dir = new THREE.Vector3(), point = new THREE.Vector3(), jag = new THREE.Vector3();
  let zapped = 0;
  const zap = (t, a, b) => {
    const d = dir.subVectors(b.pos, a.pos).length(), power = THREE.MathUtils.clamp((19 - d) / (19 - CLASH), 0, 1);
    for (const line of bolts) line.visible = power > 0 && Math.random() < 0.3 + 0.7 * power; // chisporrotean
    if (t - zapped < 0.05 || power === 0) return;
    zapped = t;
    dir.divideScalar(d);
    for (const line of bolts) {
      const at = line.geometry.attributes.position;
      for (let i = 0; i < at.count; i++) {
        const k = i / (at.count - 1);
        point.copy(a.pos).addScaledVector(dir, a.r + k * (d - a.r - b.r))
          .addScaledVector(jag.randomDirection(), 2 * Math.sin(Math.PI * k));
        at.setXYZ(i, point.x, point.y, point.z);
      }
      at.needsUpdate = true;
    }
  };
  let hit = -Infinity, close = false;
  // Nebulosa: un remolino de dos brazos, uno del color de cada bola, que envuelve a las dos y gira muy despacio.
  // Es lo que se ve de lejos; al acercarte se aclara para no taparlas.
  const soft = document.createElement('canvas');
  soft.width = soft.height = 64;
  const pen = soft.getContext('2d');
  for (let i = 0; i < 70; i++) { // a brochazos desiguales: un jirón, no una bola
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
  nebula.rotation.x = 0.4; // el disco, algo ladeado
  // Un punto del brazo "arm" (0 o 1) a la fracción "k" del centro (0) a la punta (1), desparramado "loose".
  const onArm = (arm, k, loose, out = new THREE.Vector3()) => {
    const a = arm * Math.PI + k * 4.2, far = 7 + 34 * k;
    return out.set(Math.cos(a) * far, 0, Math.sin(a) * far)
      .addScaledVector(randomDir(), loose * (2 + 7 * k) * random()).multiply(new THREE.Vector3(1, 0.55, 1));
  };
  // Cuerpo: jirones suaves a lo largo de los brazos, que pasan del color de su bola a violeta hacia fuera.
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
  // Y polvo de estrellas: motas fijas, apretadas en los brazos y claras junto al centro.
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
  const burst = (t, eye) => {
    const [a, b] = NEON, near = a.pos.distanceTo(b.pos) < CLASH;
    if (near && !close) hit = t;
    close = near;
    clash.value = t;
    // De lejos no se ve: entera a menos de 35 del choque y nada a partir de 90, donde queda la nebulosa.
    const seen = THREE.MathUtils.clamp((90 - eye.distanceTo(BINARY.center)) / 55, 0, 1);
    nebula.rotation.y = -t * 0.04; // las puntas quedan atrás
    for (const paint of tints) paint.opacity = (0.1 - 0.06 * seen) * (1 + 0.15 * Math.sin(t * 0.7)); // respira
    shimmer.opacity = 0.6 - 0.35 * seen;
    zap(t, a, b);
    const bang = Math.max(0, 1 - (t - hit) / 0.45);
    flash.visible = bang > 0;
    flash.position.lerpVectors(a.pos, b.pos, 0.5);
    flash.scale.setScalar(1.5 + 7 * (1 - bang));
    flash.material.opacity = 0.9 * bang * bang * seen;
    for (const p of NEON) meshes[PLANETS.indexOf(p)].userData.aura.scale.multiplyScalar(1 + 0.5 * bang); // se hinchan
    for (const { mesh, delay } of waves) {
      const age = (t - hit - delay) / LAST;
      mesh.visible = age >= 0 && age < 1;
      if (!mesh.visible) continue;
      mesh.position.lerpVectors(a.pos, b.pos, 0.5);
      mesh.scale.setScalar(3 + 25 * (1 - (1 - age) ** 2)); // sale de golpe y se frena
      mesh.material.uniforms.fade.value = (1 - age) * seen;
    }
  };
  let dropped = 0;
  const trail = (t, eye) => {
    NEON.forEach((p, i) => meshes[PLANETS.indexOf(p)].userData.aura.scale.setScalar(1 + 0.12 * Math.sin(t * 7 + i * Math.PI)));
    exchange(t);
    burst(t, eye);
    if (t - dropped < 0.03) return;
    dropped = t;
    for (const { p, beads } of wakes) {
      const other = NEON[p === NEON[0] ? 1 : 0].pos; // cada estela se curva hacia la otra bola
      for (let i = beads.length - 1; i > 0; i--) beads[i].position.copy(beads[i - 1].position).lerp(other, 0.008);
      beads[0].position.copy(p.pos);
    }
  };

  const ambient = createAmbient(scene);
  const orbit = marble(meshOf(MARBLE), MARBLE.r);
  const sea = water(meshOf(SEA), SEA.r);
  const flicker = fire(meshOf(VOLCANO), VOLCANO.r, randomDir, volcano);

  const moveComet = (t, cometT, s) => {
    tick(t);
    meshes.forEach((m, i) => { // orbitan; el donut, además, se inclina con la rueda
      m.position.copy(PLANETS[i].pos);
      if (PLANETS[i].ring) m.quaternion.copy(wheelTurn);
    });
    hoops.quaternion.copy(wheelTurn);
    trail(t, s.pos);
    cannons.forEach(({ base, heart, spin }, i) => {
      const [from] = CANNONS[i], out = muzzle(CANNONS[i]).sub(from.pos).normalize();
      base.quaternion.setFromUnitVectors(UP, out);
      base.position.copy(from.pos).addScaledVector(out, from.r);
      heart.position.y = spin.position.y = 1.3 + 0.15 * Math.sin(t * 2 + i); // flota
      heart.scale.setScalar(1 + 0.08 * Math.sin(t * 6 + i)); // late
      spin.rotation.y = t * 1.5;
    });
    mirror.position.copy(CHROME.pos);
    const stretch = 1 + s.charge; // la cola se alarga con el tirachinas
    flicker(t);
    orbit(t);
    sea.draw();
    comets.forEach(({ head, tail, sparks }, line) => {
      cometPos(s, cometT, 0, head.position, line);
      head.rotation.set(t * 3, t * 2, 0);
      head.scale.setScalar(1 + 0.08 * Math.sin(t * 9)); // late
      const long = line === s.line ? stretch : 1;
      for (const [m, back, size] of tail) {
        cometPos(s, cometT, back * long, m.position, line);
        m.scale.setScalar(size * (1 + 0.2 * Math.sin(t * 14 - back * 2.5)) * (1 + 0.6 * (long - 1))); // ondas que corren hacia la punta; estirada, engorda para no romperse
      }
      for (const [m, phase, drift] of sparks) {
        const age = (phase + t * 0.8) % 1; // nacen en la cabeza, se abren y se apagan pasada la punta
        cometPos(s, cometT, age * TUNE.tail * 1.4 * long, m.position, line).addScaledVector(drift, age * 1.6);
        m.scale.setScalar(1 - age);
      }
    });
    glow.position.copy(comets[s.line].head.position);
    for (const [ring, line] of stopRings) {
      const near = Math.max(0, 1 - ring.getWorldPosition(at).distanceTo(comets[line].head.position) / 40);
      ring.scale.setScalar(1 + 0.6 * near * near);
    }
  };

  const seaUp = new THREE.Vector3();
  const onSea = s => s.planet === SEA ? seaUp.copy(s.pos).sub(s.planet.pos).normalize() : null;
  const tide = createTide(scene, volcano, sea);
  const splash = (dt, s) => sea.step(dt, onSea(s), s);
  // Cuánto sube o baja el cubo por las olas que tiene debajo.
  const lift = s => s.grounded && onSea(s) ? sea.lift(seaUp) : 0;

  // Espaguetificación: el extremo que mira al agujero (+Y) se estira mucho más que el otro y se afina.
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

  // Luz: en lo que te conviertes al salir de un cañón. Una estrella menuda de cuatro puntas, dos hilos de fotones
  // que se enroscan detrás y unas motas que se van quedando atrás.
  const beam = new THREE.Group(), star = new THREE.Group(), grain = new THREE.OctahedronGeometry(0.12);
  const flare = halo(0xffd860, 0.8), thread = halo(0xffc428, 0.7), ember = halo(0xff8a20, 0.6);
  const piece = (paint, x = 1, y = x, z = x, parent = beam) => {
    const m = new THREE.Mesh(grain, paint);
    m.scale.set(x, y, z);
    parent.add(m);
    return m;
  };
  piece(goldCore, 2, 2.8, 2, star); // corazón
  piece(flare, 9, 0.5, 0.5, star); // las puntas
  piece(flare, 0.5, 0.5, 9, star);
  piece(flare, 0.7, 9, 0.7, star);
  const aura = new THREE.Mesh(ball, goldFar);
  aura.scale.setScalar(0.6);
  beam.add(star, aura);
  const helix = Array.from({ length: 32 }, (_, i) => piece(i < 8 ? flare : i < 20 ? thread : ember));
  const motes = Array.from({ length: 8 }, () => piece(thread));
  beam.scale.setScalar(1.6); // menos, y a 192x168 no se le ve el detalle
  beam.visible = false;
  scene.add(beam);
  const shine = time => { // +Y mira hacia donde vuelas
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
  let bob = 0, spin = 0;

  /** Un fotograma. camera ya colocada. Devuelve true si acabas de pisar un puente. */
  const draw = ({ player: s, time, cometTime, elapsed, facing, squash, riderUp, camera }) => {
    bob += (lift(s) - bob) * (1 - Math.exp(-15 * elapsed));
    const pull = pullOf(s);
    if (pull > 0) spin += elapsed * (2 + 14 * pull);
    spaghetti(pull);
    cubePose(player, s, { facing, squash, bob, riderUp, spin });
    beam.visible = s.light && !!s.drift; // ya cerca vuelves a ser cubo y aterrizas
    player.visible = !beam.visible;
    if (beam.visible) {
      shine(time);
      beam.position.copy(s.pos);
      beam.quaternion.setFromUnitVectors(UP, up.copy(s.vel).normalize());
    }
    upOf(s, up);
    center(s.planet, s.pos, shadow.position).addScaledVector(up, s.planet.r + 0.06 + bob);
    shadow.quaternion.setFromUnitVectors(FRONT, up);
    shadow.visible = shadowShows(s);
    moveComet(time, cometTime, s);
    const padded = bridges(time, elapsed, s);
    holes.update(time, s);
    dust.update(elapsed, camera);
    tide.update(time, elapsed);
    ambient.update(time, camera.position);
    reflect(render.renderer);
    render(scene, camera);
    return padded;
  };

  return { draw, step: splash, dust };
}
