// Mundo y físicas. Sin nada de dibujo: así se puede probar con Node (npm test).
import { Vector3, Quaternion } from 'three';
import { spline, pace, closed } from './path.js';

const v = (x, y, z) => new Vector3(x, y, z);

// Huecos de unos 60 entre vecinos (se cruzan a la deriva con un salto largo), salvo el 5, luna del 4, a 8.
// El último es el donut: "ring" es el radio del anillo y "r" el del tubo. Está solo, lejos de todo.
// "air": su ambiente y su pisada: [filtro, Hz, Q, volumen, vaivenes por segundo, corte de la pisada en Hz]
export const PLANETS = [
  { name: 'verde', pos: v(0, 0, 0), r: 8, color: 0x58a05a, air: ['lowpass', 500, 0.7, 0.14, 0.13, 900] }, // brisa
  { name: 'cromo', pos: v(64.5, 37.2, 0), r: 6, color: 0xc07a48, air: ['bandpass', 2600, 14, 0.09, 0.07, 3200] }, // silbido metálico
  { name: 'mármol', pos: v(112.5, 3.4, -39.6), r: 5, color: 0x8a6cc0, air: ['bandpass', 900, 10, 0.14, 0.2, 2200] }, // cueva
  { name: 'mar', pos: v(256.5, 57.4, -40.5), r: 7, color: 0x4a8fc4, air: ['lowpass', 800, 1, 0.22, 0.18, 500] }, // olas
  { name: 'volcán', pos: v(256.5, 45.93, -24.11), r: 5, color: 0xc4a23c, air: ['lowpass', 260, 4, 0.45, 2.3, 400] }, // rugido
  { name: 'donut', pos: v(90, 90, 225), r: 3.5, ring: 12, axis: v(0.25, 1, -0.35).normalize(), color: 0xd0608c, air: ['bandpass', 420, 5, 0.16, 0.1, 1400] },
  { name: 'asteroide', pos: v(30, 0, 0), r: 3.5, color: 0x8a8078, air: ['lowpass', 120, 1, 0.2, 0.05, 300] }, // su sitio lo pone ferry()
  // Las dos bolas de neón, una alrededor de la otra: su sitio lo pone binary().
  { name: 'neón rosa', pos: v(0, 75, 125), r: 4, color: 0xff2bd6, neon: true, air: ['bandpass', 240, 18, 0.3, 4, 1800] },
  { name: 'neón azul', pos: v(0, 75, 125), r: 4, color: 0x20f0ff, neon: true, air: ['bandpass', 480, 18, 0.25, 6, 2400] },
];
export const [GREEN, CHROME, MARBLE, SEA, VOLCANO, DONUT, ASTEROID, PINK, BLUE] = PLANETS;
export const NEON = [PINK, BLUE];
/** A menos de esto entre centros, las dos bolas chocan: onda, rayos y estruendo. */
export const CLASH = 13;

/** El punto hacia el que tira "p" desde "pos": su centro o, en el donut, el más cercano del anillo. */
export function center(p, pos, out = new Vector3()) {
  if (!p.ring) return out.copy(p.pos);
  out.copy(pos).sub(p.pos);
  out.addScaledVector(p.axis, -out.dot(p.axis));
  if (out.lengthSq() < 1e-9) out.set(1, 0, 0).addScaledVector(p.axis, -p.axis.x);
  return out.setLength(p.ring).add(p.pos);
}

// Saltos entre vecinos.
export const ROUTES = [[GREEN, CHROME], [CHROME, MARBLE], [SEA, VOLCANO]];

// Cada cometa es dueño de su recorrido, de su ritmo y de sus paradas (cada una sabe su planeta). "turns": gira con
// la rueda. El recorrido se calcula una vez, sin girar; cometAt le aplica la rueda.
const CRUISE = 20; // velocidad con la que se calcula el ritmo (TUNE.cometSpeed lo acelera o lo frena entero)
function comet(turns, stops, knots) {
  const path = closed(spline(knots(stops.map(s => s.pos))));
  return { turns, stops, path, length: path.getLength(), pace: pace(path, stops.map(s => s.pos), CRUISE) };
}
// La parada con un punto antes y otro después, a ras de suelo: así el cometa la sobrevuela en paralelo.
// El rumbo va de "from" hacia "to", girado "twist" radianes; "lead", lo lejos que quedan los dos puntos.
function level({ planet, pos }, from, to, lead, twist) {
  const up = pos.clone().sub(center(planet, pos)).normalize();
  const along = to.clone().sub(from);
  along.addScaledVector(up, -along.dot(up)).normalize().applyAxisAngle(up, twist);
  return [pos.clone().addScaledVector(along, -lead), pos.clone(), pos.clone().addScaledVector(along, lead)];
}
const overPole = planet => ({ planet, pos: v(0, planet.r + 5, 0).add(planet.pos) });
export const COMETS = [
  // Paradas: 5 unidades sobre el polo del mármol y del mar, y 3 sobre el lado del donut que mira al resto
  // (más baja: el tubo es muy curvo y saltando te alejas).
  comet(true, [overPole(MARBLE), overPole(SEA), { planet: DONUT, pos: center(DONUT, v(150, 60, 0)).addScaledVector(DONUT.axis, DONUT.r + 3) }],
    ([marble, sea, donut]) => {
      const m = { planet: MARBLE, pos: marble }, s = { planet: SEA, pos: sea }, d = { planet: DONUT, pos: donut }, a = v(191, 68, -118), b = v(292, 114, 27), c = v(122, 147, 123);
      return [...level(m, c, a, 10.9, -0.66), a, ...level(s, a, b, 10.9, -0.45), b, ...level(d, b, c, 10.9, -2.01), c];
    }),
  // Del verde al mármol y vuelta: un bucle ancho que da media vuelta redonda en cada parada.
  comet(false, [
    { planet: GREEN, pos: v(0, -GREEN.r - 5, 0) },
    { planet: MARBLE, pos: MARBLE.pos.clone().setLength(MARBLE.pos.length() - MARBLE.r - 5) }, // en la cara que mira al verde
  ], ([green, marble]) => {
    const g = { planet: GREEN, pos: green }, m = { planet: MARBLE, pos: marble }, a = v(7, 0, -39), b = v(30, -18, -22);
    return [...level(g, b, a, 5, -0.29), a, ...level(m, a, b, 5, -1.32), b];
  }),
];
const stopNear = (pos, range) => COMETS.flatMap((c, line) => c.stops.map(stop => ({ ...stop, line }))).find(s => s.pos.distanceTo(pos) < range);

// Agujero negro y agujero blanco: la misma métrica de Schwarzschild por fuera. Los dos atraen; lo que cambia
// es el horizonte: del negro no se sale y en el blanco no se entra.
export const HOLES = {
  black: v(-100, 0, 0), white: v(256.5, -8, 52.9),
  rs: 10, gm: 12000, field: 60, // horizonte, masa (GM) y alcance de los dos
  axis: v(0, Math.sin(1.25), Math.cos(1.25)), // eje de giro del disco de acreción
  disk: [30, 60],  // del disco: borde interior (3 rs, la última órbita estable) y exterior
  thick: 2,        // medio grosor del disco
  drag: 1.5,       // roce con el gas del disco; fuera de él, vacío: no frena nada
  drift: 5,        // velocidad con la que el gas va cayendo hacia dentro
  warp: 6,         // segundos dentro del agujero de gusano
};
const C2 = 2 * HOLES.gm / HOLES.rs; // velocidad de la luz al cuadrado: la fija el horizonte, rs = 2GM/c²

// Órbitas (segundos por vuelta). El 2 gira alrededor de la línea 1-3. El 4, el donut y la ruta del cometa giran
// juntos y muy despacio, como una rueda, alrededor de la línea que une el 3 y el agujero blanco: así no cambian
// los huecos, la distancia a ninguno de los dos ni el recorrido visto desde ellos. El 5 es la luna del 4, dentro de la rueda.
const ORBIT = { brown: 120, wheel: 400, moon: 60 };
function orbit(point, pivot, axis, period) {
  const home = point.clone();
  return t => point.copy(home).sub(pivot).applyAxisAngle(axis, t / period * Math.PI * 2).add(pivot);
}
const hub = MARBLE.pos, wheel = HOLES.white.clone().sub(hub).normalize();
/** Cuánto lleva girada la rueda. */
export const wheelTurn = new Quaternion();
/** Gira "point" con la rueda, alrededor del mármol. */
const turnWithWheel = point => point.sub(hub).applyQuaternion(wheelTurn).add(hub);
const orbits = [
  orbit(CHROME.pos, GREEN.pos, hub.clone().sub(GREEN.pos).normalize(), ORBIT.brown),
  ...[SEA.pos, DONUT.pos, ...COMETS.filter(c => c.turns).flatMap(c => c.stops.map(s => s.pos))].map(p => orbit(p, hub, wheel, ORBIT.wheel)),
  orbit(DONUT.axis, v(0, 0, 0), wheel, ORBIT.wheel),
];
const moonOffset = VOLCANO.pos.clone().sub(SEA.pos);
const moon = orbit(moonOffset, v(0, 0, 0), v(0, 1, 0), ORBIT.moon);

// El asteroide va y viene en una elipse entre el 1 y el 4: te subes, cruzas el vacío encima y te bajas.
const FERRY = { period: 120, clear: 30, width: 70 }; // vuelta, a cuánto se queda de cada extremo y ancho
const along = new Vector3(), side = new Vector3();
function ferry(t) {
  const from = GREEN.pos, to = SEA.pos, a = Math.PI + t / FERRY.period * Math.PI * 2;
  along.subVectors(to, from);
  const half = along.length() / 2 - FERRY.clear;
  along.normalize();
  side.set(0, 1, 0).addScaledVector(along, -along.y).normalize();
  ASTEROID.pos.lerpVectors(from, to, 0.5).addScaledVector(along, half * Math.cos(a)).addScaledVector(side, FERRY.width * Math.sin(a));
}
ferry(0);

// Problema de dos cuerpos: las dos describen elipses de Kepler alrededor del centro de masas, que no se mueve.
// La masa va con el volumen (iguales: giran a la par) y corren más cuanto más juntas están. Para que sea un caos,
// además van a trompicones ("jolt") y el plano de la órbita da volteretas sobre dos ejes ("tumble", segundos por vuelta).
// Los periodos no casan entre sí: el baile tarda muchísimo en repetirse.
export const BINARY = { center: v(0, 75, 125), a: 18, e: 0.35, period: 4, jolt: 0.9, tumble: [13, 7.3], tilt: v(0.3, 1, 0.2).normalize() };
const plane = new Quaternion().setFromUnitVectors(v(0, 1, 0), BINARY.tilt), apart = new Vector3();
const tumbleX = v(1, 0, 0), tumbleY = v(0, 1, 0);
function binary(t) {
  const { center: hub, a, e, period, jolt, tumble: [roll, yaw] } = BINARY, turn = Math.PI * 2;
  const mean = (t / period % 1) * turn + jolt * Math.sin(t * 1.3);
  let E = mean; // ecuación de Kepler, E - e·sin E = M, por Newton
  for (let i = 0; i < 5; i++) E -= (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E));
  apart.set(a * (Math.cos(E) - e), 0, -a * Math.sqrt(1 - e * e) * Math.sin(E)).applyQuaternion(plane);
  apart.applyAxisAngle(tumbleX, t / roll * turn).applyAxisAngle(tumbleY, t / yaw * turn);
  const [one, two] = NEON, share = two.r ** 3 / (one.r ** 3 + two.r ** 3);
  one.pos.copy(hub).addScaledVector(apart, -share);
  two.pos.copy(hub).addScaledVector(apart, 1 - share);
}
binary(0);

/** Cómo estás viajando: 'warp' (dentro del agujero de gusano), 'ride', 'drift', 'adrift', 'flung' o 'walk'. */
export const modeOf = s => s.warp > 0 ? 'warp' : s.riding !== null ? 'ride' : s.drift ? 'drift' : s.adrift ? 'adrift' : s.flung ? 'flung' : 'walk';

const before = new Vector3(), undo = new Quaternion();
export function movePlanets(t, s) {
  before.copy(s.planet.pos);
  undo.copy(wheelTurn).invert();
  wheelTurn.setFromAxisAngle(wheel, t / ORBIT.wheel * Math.PI * 2);
  for (const move of orbits) move(t);
  VOLCANO.pos.copy(moon(t)).applyQuaternion(wheelTurn).add(SEA.pos);
  ferry(t);
  binary(t);
  // Si es tu planeta, te lleva con él. El donut además gira sobre sí mismo.
  if (modeOf(s) !== 'walk') return;
  s.pos.sub(before);
  if (s.planet.ring) s.pos.applyQuaternion(undo.premultiply(wheelTurn));
  s.pos.add(s.planet.pos);
}

/** El reloj del mundo: segundos de juego y tiempo del cometa. */
export const createClock = (comet = 0) => ({ time: 0, comet });

/** Un paso del mundo entero, en este orden. Es el que dan el juego y las pruebas. Devuelve dónde acaba de estallar algo, o null. */
export function tick(clock, s, input, dt, volcano) {
  movePlanets(clock.time, s);
  summon(clock, s);
  step(s, input, dt * clockRate(s), clock.comet); // dilatación del tiempo: cerca del horizonte todo se frena
  const boom = volcano?.update(clock.time, s) ?? null;
  clock.time += dt;
  clock.comet += dt * cometRate(s);
  return boom;
}

/** Velocidad de escape a "d" del centro de un agujero. En el horizonte es la de la luz. */
export const escape = d => Math.sqrt(2 * HOLES.gm / d);

/**
 * Aceleración de un agujero en tu tiempo propio: la geodésica exacta de Schwarzschild, GM/d² · (1 + 3h²/c²d²).
 * El segundo término es lo que Newton no tiene: sin él podrías orbitar pegado al horizonte.
 */
const swirl = new Vector3();
export function holePull(hole, pos, vel, out = new Vector3()) {
  out.copy(hole).sub(pos);
  const d2 = out.lengthSq(), h2 = swirl.crossVectors(out, vel).lengthSq();
  return out.multiplyScalar(HOLES.gm / d2 ** 1.5 * (1 + 3 * h2 / (C2 * d2)));
}

/** A qué ritmo corre tu reloj visto desde lejos: raíz de (1 - rs/d). Dentro del túnel, normal. */
export function clockRate(s) {
  if (s.warp > 0) return 1;
  const d = Math.min(s.pos.distanceTo(HOLES.black), s.pos.distanceTo(HOLES.white));
  return d < HOLES.field ? Math.sqrt(Math.max(0.04, 1 - HOLES.rs / d)) : 1;
}

/** Fuerza de marea sobre "pos": crece con 1/d³, de 0 (fuera de alcance) a 1 (en el horizonte del agujero negro). */
export function tide(pos) {
  const far = (HOLES.rs / HOLES.field) ** 3, near = (HOLES.rs / Math.max(HOLES.rs, pos.distanceTo(HOLES.black))) ** 3;
  return Math.max(0, (near - far) / (1 - far));
}

// Roce con el disco: el gas te arrastra a su órbita (kepleriana) y, poco a poco, hacia dentro.
const gas = new Vector3(), radial = new Vector3();
function diskDrag(s, dt) {
  const { black, axis, disk, thick, drag, drift, gm, rs } = HOLES;
  radial.copy(s.pos).sub(black);
  const d = radial.length();
  if (Math.abs(radial.dot(axis)) > thick || d < disk[0] || d > disk[1]) return;
  radial.divideScalar(d);
  gas.crossVectors(axis, radial).normalize().multiplyScalar(Math.sqrt(gm / (d - 1.5 * rs))).addScaledVector(radial, -drift);
  s.vel.lerp(gas, 1 - Math.exp(-drag * dt));
}

/** Miedo que da un agujero desde "pos": empieza mucho antes de que su gravedad te alcance (0 a 1). */
export const dread = (pos, hole) => Math.min(1, Math.max(0, (130 - pos.distanceTo(hole)) / 120));

// Valores de "tacto": cambia aquí para ajustar cómo se siente.
export const TUNE = {
  half: 0.5,        // medio lado del cubo
  speed: 8,         // velocidad al caminar
  accel: 40,        // aceleración y frenada en el suelo
  airAccel: 30,     // control en el aire
  gravity: 16,
  jump: 17.8,       // velocidad inicial del salto
  release: 2.5,     // gravedad extra al soltar saltar (altura variable)
  fall: 2,          // gravedad al caer (multiplicador)
  hang: 0.5,        // gravedad cerca de la cima, con saltar pulsado
  hangSpeed: 2,     // velocidad vertical por debajo de la cual se "flota"
  maxFall: 32,
  switchMargin: 0.3, // histéresis entre planetas
  coyote: 0.1,      // puedes saltar justo después de dejar el suelo
  buffer: 0.12,     // o pulsar justo antes de aterrizar
  cometSpeed: 20,
  tail: 9,          // largo de la cola del cometa
  grab: 4,          // distancia a la cola para engancharse
  dist: 14,         // distancia de la cámara
  turn: 1.8,        // lo que gira el cometa al pilotarlo
  sling: 0.5,       // cuánto más corre con el tirachinas a tope (0.5 = 1,5 veces)
  charge: 4,        // segundos agarrado hasta el tope
  field: 24,        // más lejos de la superficie no hay gravedad
  rescue: 3,        // segundos flotando hasta que el cometa va a por ti
  drift: 10,        // velocidad al cruzar a la deriva hasta un vecino
  reach: 70,        // hueco máximo para saltar al asteroide, o desde él
  cannon: 40,       // velocidad al salir de un cañón
  fly: false,       // modo vuelo (se activa en los ajustes): sin gravedad, saltar sube y Mayús baja
  flySpeed: 30,
  aim: 0.85,        // cuánto de frente hay que tener al vecino (coseno: 1 = justo encima)
};

// El vecino lejano que tienes encima, si lo hay: con un salto largo te vas hasta él.
// El asteroide es vecino de todos (menos del donut) mientras lo tengas a tiro.
function neighbour(s, up) {
  return PLANETS.find(to => {
    if (to === s.planet || to.ring || s.planet.ring) return false;
    const gap = to.pos.distanceTo(s.planet.pos) - to.r - s.planet.r;
    const ferried = to === ASTEROID || s.planet === ASTEROID;
    const linked = ferried ? gap < TUNE.reach : gap > 20 && ROUTES.some(r => r.every(p => p === to || p === s.planet));
    return linked && up.dot(over.copy(to.pos).sub(s.pos).normalize()) > TUNE.aim;
  }) ?? null;
}

// Cañones (marrón-azul y verde-neón): cada uno está siempre en la cara que mira a su destino. Saltas dentro de la boca y te dispara hasta allí.
export const CANNONS = [[CHROME, SEA], [SEA, CHROME], [GREEN, PINK], [PINK, GREEN]]; // [de, a]
export function muzzle([from, to], out = new Vector3()) {
  return out.copy(to.pos).sub(from.pos).setLength(from.r + TUNE.half).add(from.pos);
}

const TRAIL = 30; // largo de la estela que se recuerda cuando el cometa se sale de su ruta

// Punto del cometa a "back" unidades por detrás de la cabeza en el instante t.
export function cometAt(t, back = 0, out = new Vector3(), line = 0) {
  const { path, length, pace, turns } = COMETS[line];
  path.getPointAt((((pace.at(t * TUNE.cometSpeed / CRUISE) - back) / length) % 1 + 1) % 1, out);
  return turns ? turnWithWheel(out) : out;
}

/** Lo que corre el cometa "line" por su ruta en el instante t: más en las rectas, menos en curvas y paradas. */
export const routeSpeed = (t, line) => COMETS[line].pace.speed(t * TUNE.cometSpeed / CRUISE) * TUNE.cometSpeed / CRUISE;

/** Ritmo del reloj de los cometas: solo lo apura cargar el tirachinas. El reloj es uno para todos a propósito. */
export const cometRate = s => s.riding !== null ? 1 + TUNE.sling * s.charge : 1;

/**
 * Esperando en una parada no se espera: si el cometa está lejos, salta por su ruta hasta quedar a LEAD segundos.
 * ponytail: el reloj es uno, así que el otro cometa salta a la vez; si se nota, un reloj por cometa.
 */
const LEAD = 2;
function summon(clock, s) {
  const stop = s.riding === null && s.grounded && stopNear(s.pos, 7);
  if (!stop) return;
  const here = d => cometAt(clock.comet + d, 0, undefined, stop.line).distanceTo(stop.pos) < 6;
  const mine = s.flight && stop.line === s.line; // lo sacaste de la ruta: se compara donde está de verdad
  if (!mine && [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2].some(here)) return; // viene o se acaba de ir
  if (mine) s.flight = null;
  for (let i = 0; i < 400 && !here(LEAD); i++) clock.comet += 0.25;
}

const bend = new Quaternion(), over = new Vector3();
const mid = new Vector3(), want = new Vector3();
export const altitude = (pos, p) => pos.distanceTo(center(p, pos, mid)) - p.r;
export const upOf = (s, out = new Vector3()) => out.copy(s.pos).sub(center(s.planet, s.pos, mid)).normalize();

/** El cometa "line" (por defecto, el último que has cogido): en su ruta, salvo que lo hayan sacado de ella (entonces se lee su estela). */
export function cometPos(s, t, back = 0, out = new Vector3(), line = s.line) {
  if (!s.flight || line !== s.line) return cometAt(t, back, out, line);
  const { trail } = s.flight;
  let prev = trail[0];
  for (let i = 1; i < trail.length; i++) {
    const d = prev.distanceTo(trail[i]);
    if (back <= d) return out.lerpVectors(prev, trail[i], d ? back / d : 0);
    back -= d;
    prev = trail[i];
  }
  return out.copy(prev);
}

export function cometDir(s, t, out = new Vector3()) {
  return s.flight ? out.copy(s.flight.dir) : cometAt(t + 0.05, 0, out, s.line).sub(cometAt(t, 0, undefined, s.line)).normalize();
}

function takeOff(s, t) {
  const trail = [];
  for (let back = 0; back <= TRAIL; back += 0.5) trail.push(cometAt(t, back, undefined, s.line));
  s.flight = { pos: trail[0].clone(), dir: cometDir(s, t), speed: routeSpeed(t, s.line), bend: v(0, 0, 0), trail, home: false, settled: 0 };
}

// El agujero negro se traga el cometa (y a ti con él) y el blanco lo escupe.
function swallow(s) {
  const f = s.flight, out = BOOM.planet.pos.clone().sub(HOLES.white).normalize();
  f.pos.copy(HOLES.white).addScaledVector(out, HOLES.rs + 2);
  f.dir.copy(out);
  f.speed = TUNE.cometSpeed;
  f.rel = null;
  f.trail.length = 0;
  f.home = false;
  if (s.riding === null) return;
  Object.assign(s, { riding: null, warp: HOLES.warp, charge: 0, cooldown: HOLES.warp + 1 });
  s.pos.copy(HOLES.black);
  s.vel.set(0, 0, 0);
}

// El agujero blanco te expulsa desde su horizonte, justo a la velocidad de escape.
function spit(s, out) {
  const d = HOLES.rs + TUNE.half;
  s.pos.copy(HOLES.white).addScaledVector(out, d);
  s.vel.copy(out).multiplyScalar(escape(d));
}

// Un paso del cometa fuera de su ruta: pilotado, volviendo a ella o yendo a recogerte.
function fly(s, t, steer, dt) {
  const f = s.flight, T = TUNE, ridden = s.riding !== null;
  if (ridden && !f.home) {
    f.rel = null;
    // El timón tiene inercia: el giro entra y sale poco a poco.
    want.set(0, 0, 0);
    if (steer?.lengthSq()) want.copy(steer).addScaledVector(f.dir, -steer.dot(f.dir));
    f.bend.lerp(want, 1 - Math.exp(-6 * dt));
    f.dir.addScaledVector(want.copy(f.bend).addScaledVector(f.dir, -f.bend.dot(f.dir)), T.turn * dt).normalize();
    f.speed += (T.cometSpeed * (1 + T.sling * s.charge) - f.speed) * (1 - Math.exp(-2 * dt));
    // Cerca de un agujero cae como todo: gana velocidad (conserva la energía) y se le curva el rumbo.
    let speed = f.speed;
    for (const hole of [HOLES.black, HOLES.white]) {
      const d = f.pos.distanceTo(hole);
      if (d >= HOLES.field) continue;
      speed = Math.sqrt(speed ** 2 + escape(d) ** 2 - escape(HOLES.field) ** 2);
      f.dir.addScaledVector(holePull(hole, f.pos, f.dir.clone().multiplyScalar(speed)), dt / speed).normalize();
    }
    f.pos.addScaledVector(f.dir, speed * dt);
  } else {
    // Vuelve a la ruta (o va a por ti) sin volantazos: se mira su velocidad respecto al sitio al que va, y esa
    // se acerca poco a poco a un tirón hacia él. Así llega pegado, sin saltos al reengancharse.
    const rescue = !ridden && s.adrift > T.rescue;
    const to = (rescue ? s.pos.clone() : cometAt(t, 0, undefined, s.line)).sub(f.pos), far = to.length();
    const route = rescue ? mid.set(0, 0, 0) : cometAt(t + 0.01, 0, mid, s.line).sub(cometAt(t, 0, over, s.line)).multiplyScalar(100);
    if (!f.rel || f.rescue !== rescue) Object.assign(f, { rescue, rel: f.dir.clone().multiplyScalar(f.speed).sub(route) });
    f.rel.lerp(to.multiplyScalar(1.6).clampLength(0, rescue ? 45 : 30), 1 - Math.exp(-3 * dt));
    const vel = want.copy(route).add(f.rel);
    f.speed = vel.length();
    if (f.speed > 1e-6) f.dir.copy(vel).divideScalar(f.speed);
    f.pos.addScaledVector(vel, dt);
    f.settled = far < 0.8 && !rescue ? f.settled + dt : 0;
    if (f.settled > (ridden ? 0 : 1.5)) { s.flight = null; return; }
  }
  for (const p of PLANETS) { // nunca atraviesa un planeta
    if (altitude(f.pos, p) >= 2.5) continue;
    const c = center(p, f.pos);
    f.pos.sub(c).setLength(p.r + 2.5).add(c);
  }
  if (f.pos.distanceTo(HOLES.black) < HOLES.rs + 1) swallow(s);
  const out = f.pos.clone().sub(HOLES.white);
  if (out.length() < HOLES.rs + 1) { // en el blanco no se entra
    f.dir.copy(out.normalize());
    f.pos.copy(HOLES.white).addScaledVector(out, HOLES.rs + 1);
  }
  f.trail.unshift(f.pos.clone());
  for (let i = 1, length = 0; i < f.trail.length; i++) {
    length += f.trail[i - 1].distanceTo(f.trail[i]);
    if (length > TRAIL) { f.trail.length = i + 1; break; }
  }
}

export function createPlayer(planet = GREEN, dir = v(0, 1, 0)) {
  const out = dir.clone().normalize();
  const from = center(planet, out.clone().multiplyScalar((planet.ring ?? 0) + planet.r).add(planet.pos));
  return {
    pos: out.multiplyScalar(planet.r + TUNE.half).add(from),
    vel: v(0, 0, 0), planet, grounded: true,
    coyote: 0, buffer: 0, riding: null, cooldown: 0,
    // Solo duran un paso: qué ha pasado ('jump', 'fired', 'depart', 'grab', 'release', 'swallow', 'spit') y la velocidad al aterrizar.
    events: new Set(), impact: 0,
    warp: 0, // segundos que quedan dentro del agujero de gusano
    flight: null, charge: 0, line: 0, // cometa fuera de su ruta / carga del tirachinas (0 a 1)
    flung: false, adrift: 0, // lanzado por el tirachinas / segundos flotando en el vacío
    drift: null, // planeta hacia el que cruzas a la deriva
    light: false, // vas convertido en luz (disparado por un cañón)
    aimed: null, // vecino que tenías encima al saltar
    pace: 0, // velocidad del cruce
  };
}

/** Avanza un paso y deja en s.events lo que ha pasado en él. input: { move: Vector3 tangente (largo <= 1), steer (rumbo del cometa, opcional), jumpHeld, jumpPressed }. t: tiempo del cometa. */
export function step(s, input, dt, t) {
  const rode = s.riding !== null, warped = s.warp > 0;
  s.events.clear();
  advance(s, input, dt, t);
  if ((s.riding !== null) !== rode) s.events.add(rode ? 'release' : 'grab');
  if ((s.warp > 0) !== warped) s.events.add(warped ? 'spit' : 'swallow');
  return s;
}

function advance(s, input, dt, t) {
  const T = TUNE;
  s.buffer = input.jumpPressed ? T.buffer : s.buffer - dt;
  s.cooldown -= dt;
  s.impact = 0;

  for (const p of PLANETS) {
    if (altitude(s.pos, p) + T.switchMargin < altitude(s.pos, s.planet)) s.planet = p;
  }

  // Modo vuelo: ni gravedad, ni agujeros, ni cometas. Te mueves a tu aire; al tocar suelo, lo pisas.
  if (T.fly && s.warp <= 0) {
    if (s.flight) fly(s, t, null, dt); // el que hubieras sacado de su ruta, vuelve
    const up = upOf(s), rise = (input.jumpHeld ? 1 : 0) - (input.down ? 1 : 0);
    const want = input.move.clone().addScaledVector(up, -input.move.dot(up)).addScaledVector(up, rise * 0.7).multiplyScalar(T.flySpeed);
    s.vel.lerp(want, 1 - Math.exp(-6 * dt));
    s.pos.addScaledVector(s.vel, dt);
    Object.assign(s, { riding: null, grounded: false, coyote: 0, buffer: 0, charge: 0, adrift: 0, flung: false, drift: null, light: false, aimed: null });
    for (const p of PLANETS) {
      if (altitude(s.pos, p) >= T.half) continue;
      const c = center(p, s.pos), n = s.pos.clone().sub(c).normalize();
      s.pos.copy(c).addScaledVector(n, p.r + T.half);
      s.vel.addScaledVector(n, -Math.min(0, s.vel.dot(n)));
      s.planet = p;
      s.grounded = rise <= 0;
    }
    return s;
  }

  // Al pilotar, el cometa deja la ruta.
  if (s.riding !== null && !s.flight && input.steer?.lengthSq()) takeOff(s, t);
  if (s.riding === null && !s.flight && s.adrift > T.rescue) takeOff(s, t);
  if (s.flight) {
    if (s.flight.home && input.steer?.lengthSq() && s.riding !== null) s.flight.home = false;
    fly(s, t, input.steer, dt);
  }

  if (s.riding !== null) {
    cometPos(s, t, s.riding, s.pos);
    s.charge = Math.min(1, s.charge + dt / T.charge);
    s.grounded = false;
    if (s.buffer > 0) { // soltarse: sales lanzado hacia donde va el cometa
      const near = altitude(s.pos, s.planet) < T.field;
      cometDir(s, t, s.vel).multiplyScalar(s.flight ? s.flight.speed : routeSpeed(t, s.line) * (1 + T.sling * s.charge));
      if (near) s.vel.addScaledVector(upOf(s), 8);
      s.riding = null;
      s.flung = true;
      // Soltarse en una parada no lanza: te dejas caer sobre su planeta.
      if (stopNear(s.pos, 14)) {
        s.vel.copy(center(s.planet, s.pos, mid)).sub(s.pos).setLength(8);
        s.flung = false;
      }
      s.charge = 0;
      s.cooldown = 0.8;
      s.buffer = 0;
    }
    return s;
  }

  if (s.warp > 0) {
    s.warp -= dt;
    if (s.warp <= 0) { // sale por el agujero blanco, lanzado hacia el planeta rojo
      const out = BOOM.planet.pos.clone().sub(HOLES.white).normalize();
      spit(s, out); // la caída al negro, al revés
      s.planet = BOOM.planet;
    }
    return s;
  }
  // Dentro de un agujero solo manda su gravedad: caída libre, sin control.
  for (const hole of [HOLES.black, HOLES.white]) {
    if (s.pos.distanceTo(hole) >= HOLES.field) continue;
    const black = hole === HOLES.black;
    s.vel.addScaledVector(holePull(hole, s.pos, s.vel), dt);
    if (black) diskDrag(s, dt);
    s.pos.addScaledVector(s.vel, dt);
    s.grounded = false;
    s.coyote = 0;
    s.adrift = 0;
    s.flung = !black; // el blanco te lanza: el frenado de llegada vale también aquí
    if (s.pos.distanceTo(hole) < HOLES.rs + T.half) {
      if (black) {
        s.pos.copy(hole);
        s.vel.set(0, 0, 0);
        s.warp = HOLES.warp;
      } else spit(s, s.pos.clone().sub(hole).normalize()); // su horizonte solo se cruza hacia fuera
    }
    return s;
  }

  const cannon = s.grounded && s.buffer > 0 && CANNONS.find(c => c[0] === s.planet && muzzle(c, over).distanceTo(s.pos) < 2);
  if (cannon) {
    s.vel.copy(cannon[1].pos).sub(s.pos).setLength(T.cannon);
    Object.assign(s, { drift: cannon[1], pace: T.cannon, light: true, grounded: false, coyote: 0, buffer: 0, cooldown: 1 });
    s.events.add('fired');
  }

  const wasGrounded = s.grounded;
  const up = upOf(s);
  let rise = 0;
  if (s.drift && altitude(s.pos, s.drift) < (s.pace > T.drift ? 2 : 9)) { s.planet = s.drift; s.drift = null; } // ya cerca: su gravedad te posa
  const floating = !s.grounded && (s.drift || altitude(s.pos, s.planet) > T.field);
  s.adrift = floating && !s.drift ? s.adrift + dt : 0;
  if (floating) { // en el vacío: sin gravedad ni control, solo inercia
    s.coyote = 0;
    if (s.drift) s.vel.lerp(over.copy(s.drift.pos).sub(s.pos).setLength(Math.min(s.pace, Math.max(T.drift, altitude(s.pos, s.drift) * 0.6))), 1 - Math.exp(-2 * dt)); // frena al llegar
    else s.vel.multiplyScalar(Math.exp(-0.4 * dt));
    s.pos.addScaledVector(s.vel, dt);
  } else {
    rise = s.vel.dot(up);
    const flat = s.vel.clone().addScaledVector(up, -rise);
    if (!s.flung) {
      const want = input.move.clone().addScaledVector(up, -input.move.dot(up)).multiplyScalar(T.speed);
      // En el aire y sin tocar nada se conserva casi toda la inercia.
      const rate = s.grounded ? T.accel : want.lengthSq() ? T.airAccel : 6;
      flat.add(want.sub(flat).clampLength(0, rate * dt));
    }

    s.coyote = s.grounded ? T.coyote : s.coyote - dt;
    if (s.buffer > 0 && s.coyote > 0) {
      rise = T.jump;
      s.buffer = s.coyote = 0;
      s.events.add('jump');
      s.aimed = neighbour(s, up); // corriendo, en la cima ya no lo tendrás encima
    }
    // Subir ligero, flotar en la cima y caer pesado. En el suelo y al salir lanzado, gravedad normal.
    let g = 1;
    if ((!s.grounded || s.events.has('jump')) && !s.flung) {
      if (input.jumpHeld && Math.abs(rise) < T.hangSpeed) g = T.hang;
      else if (rise < 0) g = T.fall;
      else if (!input.jumpHeld) g = T.release;
    }
    const rising = !s.grounded && rise > 0; // en el suelo, rise es ruido numérico
    rise = Math.max(rise - T.gravity * g * dt, -T.maxFall);
    // En la cima de un salto largo, con un vecino encima, te sueltas.
    if (rising && rise <= 0 && input.jumpHeld && !s.flung) {
      s.drift = s.aimed && s.aimed !== s.planet ? s.aimed : neighbour(s, up);
      s.pace = T.drift;
      if (s.drift) s.events.add('depart');
    }

    s.vel.copy(flat).addScaledVector(up, rise);
    if (s.flung && altitude(s.pos, s.planet) < 10) s.vel.multiplyScalar(Math.exp(-1.5 * dt)); // el aire te frena al llegar
    s.pos.addScaledVector(s.vel, dt);
    // La velocidad gira con la curva del planeta: corriendo saltas igual de alto que parado, sin entrar en órbita.
    // Lanzado no: te saldrías en círculo. Y en el centro del donut "arriba" da la vuelta de golpe: tampoco.
    upOf(s, over);
    if (!s.flung && up.dot(over) > 0.9) s.vel.applyQuaternion(bend.setFromUnitVectors(up, over));
  }

  // Suelo. Si ya estabas apoyado, se te pega a la curva del planeta.
  const stick = s.grounded && !s.events.has('jump') && rise <= 0;
  s.grounded = false;
  for (const p of PLANETS) {
    const alt = altitude(s.pos, p);
    const onCurrent = p === s.planet && (alt <= T.half || (stick && alt < T.half + 0.5));
    if (!onCurrent && alt >= T.half) continue;
    const c = center(p, s.pos);
    const n = s.pos.clone().sub(c).normalize();
    s.pos.copy(c).addScaledVector(n, p.r + T.half);
    if (s.drift && p !== s.drift) continue; // cruzando, lo que se meta en medio se rodea
    if (!wasGrounded) s.impact = Math.max(s.impact, -s.vel.dot(n));
    s.vel.addScaledVector(n, -s.vel.dot(n));
    s.planet = p;
    s.grounded = true;
    s.flung = false;
    s.drift = null;
    s.light = false;
    s.aimed = null;
    s.adrift = 0;
  }

  // Agarrar la cola del cometa: solo en el aire.
  if (!s.grounded && s.cooldown <= 0) {
    for (const line of COMETS.keys()) for (let back = 0; back <= T.tail && s.riding === null; back += 0.75) {
      if (cometPos(s, t, back, over, line).distanceTo(s.pos) >= T.grab) continue;
      if (line !== s.line) s.flight = null; // el otro vuelve a su ruta
      s.line = line;
      if (s.flight) s.flight.home = s.adrift > T.rescue; // si te ha rescatado, te lleva de vuelta
      Object.assign(s, { riding: back, buffer: 0, charge: 0, adrift: 0, flung: false, drift: null });
      s.vel.set(0, 0, 0);
    }
  }
  return s;
}

// Erupciones del planeta rojo: cada hueco estalla una vez por "every" segundos. Antes avisa en el suelo.
export const BOOM = { planet: VOLCANO, slots: 2, every: 24, jitter: 8, warn: 2, life: 1.8, reach: 3.5, push: 26, away: 7 };
// Número "al azar" entre 0 y 1, siempre el mismo para la misma n.
export const chance = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

// El agua y el fuego se tratan. Las rocas de cada erupción caen al mar del azul y, donde entran, revienta vapor.
export const STEAM = { flight: 1.5, reach: 3.5, push: 24 };
// Y cada "every" segundos el mar sube en un surtidor hasta el volcán: "rise" tarda en llegar, "pour" dura el chorro
// y "cool" lo que aguanta la costra. Si te pilla donde cae, el vapor te lanza.
export const SPOUT = { every: 17, rise: 2.2, pour: 4, cool: 4, reach: 3.5 };

// Un chorro de vapor en "dir" del planeta: lanza al que esté encima. Se oye desde cualquiera de los dos.
function geyser(s, planet, dir, reach) {
  if (s.warp > 0 || (s.planet !== SEA && s.planet !== VOLCANO)) return;
  s.events.add('steam');
  if (s.planet !== planet || s.riding !== null || altitude(s.pos, planet) > 2) return;
  const up = upOf(s);
  if (up.angleTo(dir) * planet.r >= reach) return;
  s.vel.copy(up).multiplyScalar(STEAM.push);
  s.grounded = false;
  s.coyote = 0;
  s.events.add('geyser');
}

export function createVolcano() {
  const slots = Array.from({ length: BOOM.slots }, () => ({ id: null, time: -Infinity, spot: null, power: 1, fired: false, aim: null, sunk: false }));
  // El surtidor: segundos desde que empezó (negativo: aún no) y hacia dónde queda el volcán visto desde el mar.
  const spout = { time: -1, dir: v(0, 1, 0), landed: -1 };
  const { planet } = BOOM;

  return {
    slots,
    spout,
    /** Un paso físico. t: segundos de juego. Devuelve dónde acaba de estallar algo (y empuja a "s"), o null. */
    update(t, s) {
      let born = null;
      spout.dir.subVectors(VOLCANO.pos, SEA.pos).normalize();
      spout.time = t % SPOUT.every - (SPOUT.every - SPOUT.rise - SPOUT.pour); // cierra cada ciclo
      const turn = Math.floor(t / SPOUT.every);
      if (spout.time >= SPOUT.rise && spout.landed !== turn) {
        spout.landed = turn;
        geyser(s, VOLCANO, spout.dir.clone().negate(), SPOUT.reach);
      }
      slots.forEach((slot, i) => {
        const clock = t / BOOM.every + i / BOOM.slots, cycle = Math.floor(clock), id = cycle * BOOM.slots + i;
        slot.time = (clock - cycle) * BOOM.every - BOOM.warn - chance(id) * BOOM.jitter; // negativo: aún no ha estallado
        if (slot.id !== id) Object.assign(slot, { id, spot: null, power: 0.6 + 0.8 * chance(id + 0.25), fired: slot.time >= 0, aim: null, sunk: true });
        if (!slot.spot && slot.time >= -BOOM.warn) {
          const z = 2 * chance(id + 0.5) - 1, a = 2 * Math.PI * chance(id + 0.75), flat = Math.sqrt(1 - z * z);
          slot.spot = v(flat * Math.cos(a), z, flat * Math.sin(a));
          // Uno de los huecos apunta cerca de ti, para que te toque esquivarlo (o aprovecharlo).
          if (i === 0 && s.planet === planet && s.riding === null) slot.spot.multiplyScalar(0.25).add(upOf(s)).normalize();
        }
        if (slot.fired && !slot.sunk && slot.time >= STEAM.flight) {
          slot.sunk = true;
          geyser(s, SEA, slot.aim, STEAM.reach);
        }
        if (slot.fired || slot.time < 0) return;
        slot.fired = true;
        slot.sunk = false;
        // Dónde caerán las rocas: en la cara del mar que mira al volcán. Si estás allí, cerca de ti.
        slot.aim = v(chance(id + 0.1) - 0.5, chance(id + 0.2) - 0.5, chance(id + 0.3) - 0.5).add(spout.dir).normalize();
        if (i === 0 && s.planet === SEA && s.riding === null) slot.aim.multiplyScalar(0.2).add(upOf(s)).normalize();
        born = slot.spot.clone().multiplyScalar(planet.r).add(planet.pos);
        if (s.planet !== planet || s.riding !== null || born.distanceTo(s.pos) >= BOOM.reach) return;
        const up = upOf(s), away = s.pos.clone().sub(born);
        away.addScaledVector(up, -away.dot(up)).normalize();
        s.vel.copy(up).multiplyScalar(BOOM.push).addScaledVector(away, BOOM.away);
        s.grounded = false;
        s.coyote = 0;
      });
      return born;
    },
  };
}
