import { Vector3, Quaternion } from 'three';
import { spline, pace, closed } from './path.js';

const v = (x, y, z) => new Vector3(x, y, z);

export const PLANETS = [
  { name: 'green', pos: v(0, 0, 0), r: 8, color: 0x58a05a, air: ['lowpass', 500, 0.7, 0.14, 0.13, 900] },
  { name: 'chrome', pos: v(64.5, 37.2, 0), r: 6, color: 0xc07a48, air: ['bandpass', 2600, 14, 0.09, 0.07, 3200] },
  { name: 'marble', pos: v(112.5, 3.4, -39.6), r: 5, color: 0x8a6cc0, air: ['bandpass', 900, 10, 0.14, 0.2, 2200] },
  { name: 'sea', pos: v(256.5, 57.4, -40.5), r: 7, color: 0x4a8fc4, air: ['lowpass', 800, 1, 0.22, 0.18, 500] },
  { name: 'volcano', pos: v(256.5, 45.93, -24.11), r: 5, color: 0xc4a23c, air: ['lowpass', 260, 4, 0.45, 2.3, 400] },
  { name: 'donut', pos: v(90, 90, 225), r: 3.5, ring: 12, axis: v(0.25, 1, -0.35).normalize(), color: 0xd0608c, air: ['bandpass', 420, 5, 0.16, 0.1, 1400] },
  { name: 'asteroid', pos: v(30, 0, 0), r: 3.5, color: 0x8a8078, air: ['lowpass', 120, 1, 0.2, 0.05, 300] },
  { name: 'pink neon', pos: v(0, 75, 125), r: 4, color: 0xff2bd6, neon: true, air: ['bandpass', 240, 18, 0.3, 4, 1800] },
  { name: 'blue neon', pos: v(0, 75, 125), r: 4, color: 0x20f0ff, neon: true, air: ['bandpass', 480, 18, 0.25, 6, 2400] },
];
export const [GREEN, CHROME, MARBLE, SEA, VOLCANO, DONUT, ASTEROID, PINK, BLUE] = PLANETS;
export const NEON = [PINK, BLUE];
export const CLASH = 13;

export function center(p, pos, out = new Vector3()) {
  if (!p.ring) return out.copy(p.pos);
  out.copy(pos).sub(p.pos);
  out.addScaledVector(p.axis, -out.dot(p.axis));
  if (out.lengthSq() < 1e-9) out.set(1, 0, 0).addScaledVector(p.axis, -p.axis.x);
  return out.setLength(p.ring).add(p.pos);
}

export const ROUTES = [[GREEN, CHROME], [CHROME, MARBLE], [SEA, VOLCANO]];

const CRUISE = 20;
function comet(turns, stops, knots) {
  const path = closed(spline(knots(stops.map(s => s.pos))));
  return { turns, stops, path, length: path.getLength(), pace: pace(path, stops.map(s => s.pos), CRUISE) };
}
function level({ planet, pos }, from, to, lead, twist) {
  const up = pos.clone().sub(center(planet, pos)).normalize();
  const along = to.clone().sub(from);
  along.addScaledVector(up, -along.dot(up)).normalize().applyAxisAngle(up, twist);
  return [pos.clone().addScaledVector(along, -lead), pos.clone(), pos.clone().addScaledVector(along, lead)];
}
const overPole = planet => ({ planet, pos: v(0, planet.r + 5, 0).add(planet.pos) });
export const COMETS = [
  comet(true, [overPole(MARBLE), overPole(SEA), { planet: DONUT, pos: center(DONUT, v(150, 60, 0)).addScaledVector(DONUT.axis, DONUT.r + 3) }],
    ([marble, sea, donut]) => {
      const m = { planet: MARBLE, pos: marble }, s = { planet: SEA, pos: sea }, d = { planet: DONUT, pos: donut }, a = v(191, 68, -118), b = v(292, 114, 27), c = v(122, 147, 123);
      return [...level(m, c, a, 10.9, -0.66), a, ...level(s, a, b, 10.9, -0.45), b, ...level(d, b, c, 10.9, -2.01), c];
    }),
  comet(false, [
    { planet: GREEN, pos: v(0, -GREEN.r - 5, 0) },
    { planet: MARBLE, pos: MARBLE.pos.clone().setLength(MARBLE.pos.length() - MARBLE.r - 5) },
  ], ([green, marble]) => {
    const g = { planet: GREEN, pos: green }, m = { planet: MARBLE, pos: marble }, a = v(7, 0, -39), b = v(30, -18, -22);
    return [...level(g, b, a, 5, -0.29), a, ...level(m, a, b, 5, -1.32), b];
  }),
];
const stopNear = (pos, range) => COMETS.flatMap((c, line) => c.stops.map(stop => ({ ...stop, line }))).find(s => s.pos.distanceTo(pos) < range);

export const HOLES = {
  black: v(-100, 0, 0), white: v(256.5, -8, 52.9),
  rs: 10, gm: 12000, field: 60,
  axis: v(0, Math.sin(1.25), Math.cos(1.25)),
  disk: [30, 60],
  thick: 2,
  drag: 1.5,
  drift: 5,
  warp: 6,
};
const C2 = 2 * HOLES.gm / HOLES.rs;

const ORBIT = { brown: 120, wheel: 400, moon: 60 };
function orbit(point, pivot, axis, period) {
  const home = point.clone();
  return t => point.copy(home).sub(pivot).applyAxisAngle(axis, t / period * Math.PI * 2).add(pivot);
}
const hub = MARBLE.pos, wheel = HOLES.white.clone().sub(hub).normalize();
export const wheelTurn = new Quaternion();
const turnWithWheel = point => point.sub(hub).applyQuaternion(wheelTurn).add(hub);
const orbits = [
  orbit(CHROME.pos, GREEN.pos, hub.clone().sub(GREEN.pos).normalize(), ORBIT.brown),
  ...[SEA.pos, DONUT.pos, ...COMETS.filter(c => c.turns).flatMap(c => c.stops.map(s => s.pos))].map(p => orbit(p, hub, wheel, ORBIT.wheel)),
  orbit(DONUT.axis, v(0, 0, 0), wheel, ORBIT.wheel),
];
const moonOffset = VOLCANO.pos.clone().sub(SEA.pos);
const moon = orbit(moonOffset, v(0, 0, 0), v(0, 1, 0), ORBIT.moon);

const FERRY = { period: 120, clear: 30, width: 70 };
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

export const BINARY = { center: v(0, 75, 125), a: 18, e: 0.35, period: 4, jolt: 0.9, tumble: [13, 7.3], tilt: v(0.3, 1, 0.2).normalize() };
const plane = new Quaternion().setFromUnitVectors(v(0, 1, 0), BINARY.tilt), apart = new Vector3();
const tumbleX = v(1, 0, 0), tumbleY = v(0, 1, 0);
export const orbitAxis = v(0, 1, 0);

// Every hop from one neon to the other robs their orbit of energy. After KILO.hops of them they can no longer hold:
// they spiral in, merge in a kilonova, stay as one ball for a while and split again.
export const KILO = { hops: 4, step: 1.5, spiral: 8, plunge: 3, fling: 9.5, push: 45, rest: 120, split: 4, wave: 100 };
export const createMerger = () => ({ hops: 0, age: Infinity, turn: 0, last: null, axis: v(0, 1, 0) });
const splitting = m => m.age === Infinity ? 1 : Math.min(1, Math.max(0, (m.age - KILO.spiral - KILO.rest) / KILO.split));
// Gravitational waves drain an orbit so that its size falls as (time left)^1/4 (Peters 1964).
export function spread({ hops, age }) {
  const from = BINARY.a - hops * KILO.step;
  if (age === Infinity) return from;
  if (age < KILO.spiral) return (KILO.plunge ** 4 + (from ** 4 - KILO.plunge ** 4) * (1 - age / KILO.spiral)) ** 0.25;
  const k = splitting({ age });
  return BINARY.a * k * k * (3 - 2 * k);
}
const spinRate = a => Math.PI * 2 / BINARY.period * (BINARY.a / Math.max(a, KILO.plunge)) ** 1.5; // Kepler's third law
// The gravitational wave: its strain grows as 1 / separation, at twice the pace of the orbit, and rings down after the merger.
export function chirp({ merger: m }, t) {
  const since = m.age - KILO.spiral, a = spread(m);
  if (m.age === Infinity || since > 4) return { strain: 0, rate: 0, phase: 0 };
  const top = 2 * spinRate(0);
  if (since >= 0) return { strain: Math.exp(-1.5 * since), rate: top, phase: top * since };
  return { strain: KILO.plunge / a * Math.min(1, m.age), rate: 2 * spinRate(a), phase: 2 * (m.turn + t * spinRate(BINARY.a)) };
}

function binary(t, merger = createMerger()) {
  const { center: hub, period, jolt, tumble: [roll, yaw] } = BINARY, turn = Math.PI * 2;
  const a = spread(merger), e = BINARY.e * (a / BINARY.a) ** (19 / 12); // the same waves also round the orbit
  const mean = (t / period % 1) * turn + jolt * Math.sin(t * 1.3) + merger.turn;
  let E = mean;
  for (let i = 0; i < 5; i++) E -= (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E));
  apart.set(a * (Math.cos(E) - e), 0, -a * Math.sqrt(1 - e * e) * Math.sin(E)).applyQuaternion(plane);
  for (const way of [apart, orbitAxis.copy(BINARY.tilt)]) way.applyAxisAngle(tumbleX, t / roll * turn).applyAxisAngle(tumbleY, t / yaw * turn);
  const [one, two] = NEON, share = two.r ** 3 / (one.r ** 3 + two.r ** 3);
  one.pos.copy(hub).addScaledVector(apart, -share);
  two.pos.copy(hub).addScaledVector(apart, 1 - share);
}
binary(0);

export const modeOf = s => s.warp > 0 ? 'warp' : s.riding !== null ? 'ride' : s.drift ? 'drift' : s.adrift ? 'adrift' : s.flung ? 'flung' : 'walk';

const before = new Vector3(), undo = new Quaternion();
export function movePlanets(t, s) {
  before.copy(s.planet.pos);
  undo.copy(wheelTurn).invert();
  wheelTurn.setFromAxisAngle(wheel, t / ORBIT.wheel * Math.PI * 2);
  for (const move of orbits) move(t);
  VOLCANO.pos.copy(moon(t)).applyQuaternion(wheelTurn).add(SEA.pos);
  ferry(t);
  binary(t, s.merger);
  if (s.tde < TDE.approach) lure(s.tde);
  if (modeOf(s) !== 'walk') return;
  s.pos.sub(before);
  if (s.planet.ring) s.pos.applyQuaternion(undo.premultiply(wheelTurn));
  s.pos.add(s.planet.pos);
}

// A tidal disruption event: every so often the black hole drags the chrome planet off its orbit and past itself, and
// the tides tear it into a stream that feeds the disk. Later it gathers again where it used to be.
export const TDE = { planet: CHROME, first: 240, every: 300, approach: 16, tear: 70, dive: 46, rest: 45, grow: 4 };
const smooth = k => k * k * (3 - 2 * k);
const FALL = 1 / 60;
let infall = null;
export const tornVel = v(0, 0, 0);
// The parabolic orbit that ends at TDE.tear in the plane of the disk, followed backwards in time.
function plunge() {
  const { black, axis, gm } = HOLES, { tear, dive, approach } = TDE;
  const out = v(1, 0, 0).cross(axis).normalize(), ahead = axis.clone().cross(out), speed = Math.sqrt(2 * gm / tear);
  if (out.z > 0) { out.negate(); ahead.negate(); }
  tornVel.copy(ahead).multiplyScalar(speed * Math.sqrt(dive / tear)).addScaledVector(out, -speed * Math.sqrt(1 - dive / tear));
  const pos = out.multiplyScalar(tear).add(black), vel = tornVel.clone(), path = [pos.clone()];
  for (let i = 0; i <= approach / FALL; i++) {
    vel.addScaledVector(holePull(black, pos, vel), -FALL);
    path.push(pos.addScaledVector(vel, -FALL).clone());
  }
  return path;
}
const swing = new Quaternion(), still = new Quaternion(), goal = new Vector3();
// From its orbit to that one, turning around the green planet so that it never cuts through it.
function lure(age) {
  infall ??= plunge();
  const { pos } = TDE.planet, back = (TDE.approach - age) / FALL, i = Math.floor(back), k = smooth(age / TDE.approach);
  goal.lerpVectors(infall[i], infall[i + 1], back - i).sub(GREEN.pos);
  pos.sub(GREEN.pos);
  const far = pos.length() + (goal.length() - pos.length()) * k;
  swing.setFromUnitVectors(pos.normalize(), goal.normalize());
  pos.applyQuaternion(still.identity().slerp(swing, k)).multiplyScalar(far).add(GREEN.pos);
}
function devour(s, dt) {
  const { planet, approach, rest } = TDE;
  if (s.tde === Infinity) return;
  // A supernova got there first.
  if (s.tde < approach && s.wrecked.has(planet)) return void (s.tde = Infinity);
  const was = s.tde;
  s.tde += dt;
  if (was < approach && s.tde >= approach) {
    // Thrown from the outer side: whoever is still on it falls into the hole.
    s.wrecked.set(planet, { torn: true, from: planet.pos.clone().multiplyScalar(2).sub(HOLES.black), pos: planet.pos.clone() });
    s.events.add('torn');
  }
  if (s.tde >= approach + rest) {
    s.wrecked.delete(planet);
    s.tde = Infinity;
  }
}
export function startTde(s) {
  if (s.tde === Infinity && !s.wrecked.has(TDE.planet)) s.tde = 0;
}

export const createClock = (comet = 0) => ({ time: 0, comet });

export function tick(clock, s, input, dt, volcano) {
  const due = clock.time - TDE.first;
  if (due >= 0 && due % TDE.every < dt) startTde(s);
  movePlanets(clock.time, s);
  summon(clock, s);
  step(s, input, dt * clockRate(s), clock.comet);
  const boom = volcano?.update(clock.time, s) ?? null;
  clock.time += dt;
  clock.comet += dt * cometRate(s);
  return boom;
}

export const escape = d => Math.sqrt(2 * HOLES.gm / d);

const swirl = new Vector3();
export function holePull(hole, pos, vel, out = new Vector3()) {
  out.copy(hole).sub(pos);
  const d2 = out.lengthSq(), h2 = swirl.crossVectors(out, vel).lengthSq();
  return out.multiplyScalar(HOLES.gm / d2 ** 1.5 * (1 + 3 * h2 / (C2 * d2)));
}

export function clockRate(s) {
  if (s.warp > 0) return 1;
  const d = Math.min(s.pos.distanceTo(HOLES.black), s.pos.distanceTo(HOLES.white));
  return d < HOLES.field ? Math.sqrt(Math.max(0.04, 1 - HOLES.rs / d)) : 1;
}

export function tide(pos) {
  const far = (HOLES.rs / HOLES.field) ** 3, near = (HOLES.rs / Math.max(HOLES.rs, pos.distanceTo(HOLES.black))) ** 3;
  return Math.max(0, (near - far) / (1 - far));
}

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

export const dread = (pos, hole) => Math.min(1, Math.max(0, (130 - pos.distanceTo(hole)) / 120));

export const TUNE = {
  half: 0.5,
  speed: 8,
  accel: 40,
  airAccel: 30,
  gravity: 16,
  jump: 17.8,
  release: 2.5,
  fall: 2,
  hang: 0.5,
  hangSpeed: 2,
  maxFall: 32,
  settle: 0.5,
  letGo: 0.12,
  switchMargin: 0.3,
  coyote: 0.1,
  buffer: 0.12,
  cometSpeed: 20,
  tail: 9,
  grab: 4,
  dist: 14,
  turn: 1.8,
  sling: 0.5,
  charge: 4,
  field: 24,
  rescue: 3,
  drift: 10,
  reach: 70,
  cannon: 40,
  fly: false,
  flySpeed: 30,
  aim: 0.85,
};

function neighbour(s, up) {
  return PLANETS.find(to => {
    if (to === s.planet || to.ring || s.planet.ring || s.wrecked.has(to)) return false;
    const gap = to.pos.distanceTo(s.planet.pos) - to.r - s.planet.r;
    const ferried = to === ASTEROID || s.planet === ASTEROID;
    const linked = ferried ? gap < TUNE.reach : gap > 20 && ROUTES.some(r => r.every(p => p === to || p === s.planet));
    return linked && up.dot(over.copy(to.pos).sub(s.pos).normalize()) > TUNE.aim;
  }) ?? null;
}

export const CANNONS = [[CHROME, SEA], [SEA, CHROME], [GREEN, PINK], [PINK, GREEN]];
export function muzzle([from, to], out = new Vector3()) {
  return out.copy(to.pos).sub(from.pos).setLength(from.r + TUNE.half).add(from.pos);
}

// Steer a comet into a cannon's sun and it goes supernova: it swells, bursts and is later born again.
export const NOVA = { height: 1.3, reach: 2.2, collapse: 1.8, rebirth: 60, push: 30, speed: 24, kill: 150 };
export function sunAt([from, to], out = new Vector3()) {
  return out.copy(to.pos).sub(from.pos).setLength(from.r + NOVA.height).add(from.pos);
}
// The front shatters every planet it reaches, out to NOVA.kill. They come back together when that sun is born again.
function wreck(s) {
  for (const [p, { i, torn }] of s.wrecked) if (!torn && s.novas[i] >= NOVA.rebirth) s.wrecked.delete(p);
  s.novas.forEach((age, i) => {
    const front = Math.min(NOVA.kill, NOVA.speed * (age - NOVA.collapse));
    if (age >= NOVA.rebirth || front <= 0) return;
    sunAt(CANNONS[i], mid);
    for (const p of PLANETS) {
      if (!s.wrecked.has(p) && p.pos.distanceTo(mid) - p.r < front) s.wrecked.set(p, { i, at: age, from: mid.clone(), pos: p.pos.clone() });
    }
  });
  if (s.drift && s.wrecked.has(s.drift)) s.drift = null;
  if (!s.wrecked.has(s.planet)) return;
  if (s.grounded) {
    s.vel.copy(s.pos).sub(s.wrecked.get(s.planet).from).setLength(NOVA.push);
    Object.assign(s, { grounded: false, flung: true, coyote: 0 });
  }
  s.aimed = null;
  const left = PLANETS.filter(p => !s.wrecked.has(p));
  if (left.length) s.planet = left.reduce((a, b) => altitude(s.pos, b) < altitude(s.pos, a) ? b : a);
}
function crash(s) {
  const i = CANNONS.findIndex((c, i) => s.novas[i] >= NOVA.rebirth && !s.wrecked.has(c[0]) && sunAt(c, over).distanceTo(s.flight.pos) < NOVA.reach);
  if (i < 0) return;
  s.novas[i] = 0;
  Object.assign(s, { planet: CANNONS[i][0], riding: null, grounded: false, flung: true, charge: 0, coyote: 0, buffer: 0, cooldown: 1 });
  upOf(s, s.vel).multiplyScalar(NOVA.push);
  s.events.add('nova');
}

const clear = s => s.riding === null && s.warp <= 0;
function coalesce(s, dt) {
  const m = s.merger;
  if (NEON.some(p => s.wrecked.has(p))) return void Object.assign(m, { hops: 0, age: Infinity, last: null });
  const was = m.age;
  m.age += dt;
  const since = m.age - KILO.spiral, a = spread(m);
  if (since < 0 || m.age === Infinity) m.turn += dt * (spinRate(a) - spinRate(BINARY.a));
  if (m.age === Infinity) return;
  if (since < 0 && a < KILO.fling && clear(s) && NEON.includes(s.planet) && altitude(s.pos, s.planet) < 4) {
    // Thrown out along the axis of the orbit, the one way with no ball coming round.
    mid.copy(s.pos).sub(BINARY.center);
    s.vel.copy(orbitAxis).multiplyScalar(Math.sign(mid.dot(orbitAxis)) || 1).addScaledVector(mid.normalize(), 0.5).setLength(KILO.push);
    Object.assign(s, { grounded: false, flung: true, drift: null, coyote: 0 });
  }
  if (was < KILO.spiral && since >= 0) {
    m.axis.copy(orbitAxis);
    s.events.add('merger');
  }
  // The last and strongest wave tosses whoever stands in its way, wherever they are.
  const far = s.pos.distanceTo(BINARY.center), front = KILO.wave * since;
  if (s.grounded && front >= far && front - KILO.wave * dt < far) {
    s.vel.addScaledVector(upOf(s), Math.max(5, 14 - far / 30));
    Object.assign(s, { grounded: false, coyote: 0 });
    s.events.add('wave');
  }
  if (since >= KILO.rest + KILO.split) Object.assign(m, { hops: 0, age: Infinity, last: null });
}
function hop(s) {
  const m = s.merger;
  if (!s.grounded) return;
  if (m.age === Infinity && m.last && m.last !== s.planet && NEON.includes(s.planet)) {
    s.events.add('hop');
    if (++m.hops >= KILO.hops) m.age = 0;
  }
  m.last = NEON.includes(s.planet) ? s.planet : null;
}

const TRAIL = 30;

export function cometAt(t, back = 0, out = new Vector3(), line = 0) {
  const { path, length, pace, turns } = COMETS[line];
  path.getPointAt((((pace.at(t * TUNE.cometSpeed / CRUISE) - back) / length) % 1 + 1) % 1, out);
  return turns ? turnWithWheel(out) : out;
}

export const routeSpeed = (t, line) => COMETS[line].pace.speed(t * TUNE.cometSpeed / CRUISE) * TUNE.cometSpeed / CRUISE;

export const cometRate = s => s.riding !== null ? 1 + TUNE.sling * s.charge : 1;

const LEAD = 2;
function summon(clock, s) {
  const stop = s.riding === null && s.grounded && stopNear(s.pos, 7);
  if (!stop) return;
  const here = d => cometAt(clock.comet + d, 0, undefined, stop.line).distanceTo(stop.pos) < 6;
  const mine = s.flight && stop.line === s.line;
  if (!mine && [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2].some(here)) return;
  if (mine) s.flight = null;
  for (let i = 0; i < 400 && !here(LEAD); i++) clock.comet += 0.25;
}

const bend = new Quaternion(), over = new Vector3();
const mid = new Vector3(), want = new Vector3();
export const altitude = (pos, p) => pos.distanceTo(center(p, pos, mid)) - p.r;
export const upOf = (s, out = new Vector3()) => out.copy(s.pos).sub(center(s.planet, s.pos, mid)).normalize();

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

const BUZZ = { from: 44, speed: 22, over: 2.6, time: 3.2 };
export function buzz(s, fwd) {
  const up = upOf(s), right = new Vector3().crossVectors(fwd, up).normalize();
  const pos = s.pos.clone().addScaledVector(up, BUZZ.over).addScaledVector(right, -BUZZ.from);
  s.flight = { pos, dir: right, speed: BUZZ.speed, bend: v(0, 0, 0), trail: [pos.clone()], home: false, settled: 0, buzz: BUZZ.time };
}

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

function spit(s, out) {
  const d = HOLES.rs + TUNE.half;
  s.pos.copy(HOLES.white).addScaledVector(out, d);
  s.vel.copy(out).multiplyScalar(escape(d));
}

function fly(s, t, steer, dt) {
  const f = s.flight, T = TUNE, ridden = s.riding !== null;
  if (f.buzz > 0 && !ridden) {
    f.buzz -= dt;
    f.pos.addScaledVector(f.dir, f.speed * dt);
  } else if (ridden && !f.home) {
    f.rel = null;
    want.set(0, 0, 0);
    if (steer?.lengthSq()) want.copy(steer).addScaledVector(f.dir, -steer.dot(f.dir));
    f.bend.lerp(want, 1 - Math.exp(-6 * dt));
    f.dir.addScaledVector(want.copy(f.bend).addScaledVector(f.dir, -f.bend.dot(f.dir)), T.turn * dt).normalize();
    f.speed += (T.cometSpeed * (1 + T.sling * s.charge) - f.speed) * (1 - Math.exp(-2 * dt));
    let speed = f.speed;
    for (const hole of [HOLES.black, HOLES.white]) {
      const d = f.pos.distanceTo(hole);
      if (d >= HOLES.field) continue;
      speed = Math.sqrt(speed ** 2 + escape(d) ** 2 - escape(HOLES.field) ** 2);
      f.dir.addScaledVector(holePull(hole, f.pos, f.dir.clone().multiplyScalar(speed)), dt / speed).normalize();
    }
    f.pos.addScaledVector(f.dir, speed * dt);
  } else {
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
  for (const p of PLANETS) {
    if (s.wrecked.has(p) || altitude(f.pos, p) >= 2.5) continue;
    const c = center(p, f.pos);
    f.pos.sub(c).setLength(p.r + 2.5).add(c);
  }
  if (f.pos.distanceTo(HOLES.black) < HOLES.rs + 1) swallow(s);
  const out = f.pos.clone().sub(HOLES.white);
  if (out.length() < HOLES.rs + 1) {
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
    events: new Set(), impact: 0,
    warp: 0,
    flight: null, charge: 0, line: 0,
    flung: false, adrift: 0,
    drift: null,
    light: false,
    aimed: null,
    pace: 0,
    novas: CANNONS.map(() => Infinity),
    merger: createMerger(),
    wrecked: new Map(),
    tde: Infinity,
    // The planet pulling on you, the pull it took over from and how far along that handover is.
    puller: planet, pull: v(0, 0, 0), pulled: v(0, 0, 0), settled: 1,
  };
}

export function step(s, input, dt, t) {
  const rode = s.riding !== null, warped = s.warp > 0;
  s.events.clear();
  coalesce(s, dt);
  devour(s, dt);
  advance(s, input, dt, t);
  hop(s);
  if ((s.riding !== null) !== rode) s.events.add(rode ? 'release' : 'grab');
  if ((s.warp > 0) !== warped) s.events.add(warped ? 'spit' : 'swallow');
  return s;
}

function advance(s, input, dt, t) {
  const T = TUNE;
  s.buffer = input.jumpPressed ? T.buffer : s.buffer - dt;
  s.cooldown -= dt;
  s.impact = 0;
  // Out in the void nothing pulls, so the next planet starts from zero.
  if (T.fly) Object.assign(s, { puller: s.planet, settled: 1 });
  else if (!['walk', 'flung'].includes(modeOf(s))) { s.puller = null; s.pull.set(0, 0, 0); }
  s.novas.forEach((age, i) => {
    s.novas[i] = age + dt;
    if (age < NOVA.collapse && age + dt >= NOVA.collapse) s.events.add('supernova');
  });

  wreck(s);

  for (const p of PLANETS) {
    if (!s.wrecked.has(p) && altitude(s.pos, p) + T.switchMargin < altitude(s.pos, s.planet)) s.planet = p;
  }

  if (T.fly && s.warp <= 0) {
    if (s.flight) fly(s, t, null, dt);
    const up = upOf(s), rise = (input.jumpHeld ? 1 : 0) - (input.down ? 1 : 0);
    const want = input.move.clone().addScaledVector(up, -input.move.dot(up)).addScaledVector(up, rise * 0.7).multiplyScalar(T.flySpeed);
    s.vel.lerp(want, 1 - Math.exp(-6 * dt));
    s.pos.addScaledVector(s.vel, dt);
    Object.assign(s, { riding: null, grounded: false, coyote: 0, buffer: 0, charge: 0, adrift: 0, flung: false, drift: null, light: false, aimed: null });
    for (const p of PLANETS) {
      if (s.wrecked.has(p) || altitude(s.pos, p) >= T.half) continue;
      const c = center(p, s.pos), n = s.pos.clone().sub(c).normalize();
      s.pos.copy(c).addScaledVector(n, p.r + T.half);
      s.vel.addScaledVector(n, -Math.min(0, s.vel.dot(n)));
      s.planet = p;
      s.grounded = rise <= 0;
    }
    return s;
  }

  if (s.riding !== null && !s.flight && input.steer?.lengthSq()) takeOff(s, t);
  if (s.riding === null && !s.flight && s.adrift > T.rescue) takeOff(s, t);
  if (s.flight) {
    if (s.flight.home && input.steer?.lengthSq() && s.riding !== null) s.flight.home = false;
    fly(s, t, input.steer, dt);
    if (s.riding !== null && s.flight && !s.flight.home) crash(s);
  }

  if (s.riding !== null) {
    cometPos(s, t, s.riding, s.pos);
    s.charge = Math.min(1, s.charge + dt / T.charge);
    s.grounded = false;
    if (s.buffer > 0) {
      const near = altitude(s.pos, s.planet) < T.field;
      cometDir(s, t, s.vel).multiplyScalar(s.flight ? s.flight.speed : routeSpeed(t, s.line) * (1 + T.sling * s.charge));
      if (near) s.vel.addScaledVector(upOf(s), 8);
      s.riding = null;
      s.flung = true;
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
    if (s.warp <= 0) {
      const out = BOOM.planet.pos.clone().sub(HOLES.white).normalize();
      spit(s, out);
      s.planet = BOOM.planet;
    }
    return s;
  }
  for (const hole of [HOLES.black, HOLES.white]) {
    if (s.pos.distanceTo(hole) >= HOLES.field) continue;
    const black = hole === HOLES.black;
    s.vel.addScaledVector(holePull(hole, s.pos, s.vel), dt);
    if (black) diskDrag(s, dt);
    s.pos.addScaledVector(s.vel, dt);
    s.grounded = false;
    s.coyote = 0;
    s.adrift = 0;
    s.flung = !black;
    if (s.pos.distanceTo(hole) < HOLES.rs + T.half) {
      if (black) {
        s.pos.copy(hole);
        s.vel.set(0, 0, 0);
        s.warp = HOLES.warp;
      } else spit(s, s.pos.clone().sub(hole).normalize());
    }
    return s;
  }

  const cannon = s.grounded && s.buffer > 0 && CANNONS.find((c, i) => c[0] === s.planet && s.novas[i] >= NOVA.rebirth && !s.wrecked.has(c[0]) && !s.wrecked.has(c[1]) && muzzle(c, over).distanceTo(s.pos) < 2);
  if (cannon) {
    s.vel.copy(cannon[1].pos).sub(s.pos).setLength(T.cannon);
    Object.assign(s, { drift: cannon[1], pace: T.cannon, light: true, grounded: false, coyote: 0, buffer: 0, cooldown: 1 });
    s.events.add('fired');
  }

  const wasGrounded = s.grounded;
  const up = upOf(s);
  let rise = 0;
  if (s.drift && altitude(s.pos, s.drift) < (s.pace > T.drift ? 2 : 9)) { s.planet = s.drift; s.drift = null; }
  const floating = !s.grounded && (s.drift || s.wrecked.has(s.planet) || altitude(s.pos, s.planet) > T.field);
  s.adrift = floating && !s.drift ? s.adrift + dt : 0;
  if (floating) {
    s.coyote = 0;
    if (s.drift) s.vel.lerp(over.copy(s.drift.pos).sub(s.pos).setLength(Math.min(s.pace, Math.max(T.drift, altitude(s.pos, s.drift) * 0.6))), 1 - Math.exp(-2 * dt));
    else s.vel.multiplyScalar(Math.exp(-0.4 * dt));
    s.pos.addScaledVector(s.vel, dt);
  } else {
    // Gravity passes from one planet to the next little by little, never in one tug.
    if (s.grounded) Object.assign(s, { puller: s.planet, settled: 1 });
    else if (s.puller !== s.planet) {
      s.pulled.copy(s.pull);
      Object.assign(s, { puller: s.planet, settled: 0 });
    }
    s.settled = Math.min(1, s.settled + dt / T.settle);
    // The old planet lets go at once, or it would drag you back from halfway; the new one takes its time.
    const hold = smooth(s.settled), old = 1 - smooth(Math.min(1, s.settled * T.settle / T.letGo));
    s.pull.copy(s.pulled).multiplyScalar(old).addScaledVector(up, -hold);
    if (old > 0) s.vel.addScaledVector(s.pulled, T.gravity * old * dt);
    rise = s.vel.dot(up);
    const flat = s.vel.clone().addScaledVector(up, -rise);
    if (!s.flung) {
      const want = input.move.clone().addScaledVector(up, -input.move.dot(up)).multiplyScalar(T.speed);
      const rate = s.grounded ? T.accel : want.lengthSq() ? T.airAccel : 6;
      flat.add(want.sub(flat).clampLength(0, rate * dt));
    }

    s.coyote = s.grounded ? T.coyote : s.coyote - dt;
    if (s.buffer > 0 && s.coyote > 0) {
      rise = T.jump;
      s.buffer = s.coyote = 0;
      s.events.add('jump');
      s.aimed = neighbour(s, up);
    }
    let g = 1;
    if ((!s.grounded || s.events.has('jump')) && !s.flung) {
      if (input.jumpHeld && Math.abs(rise) < T.hangSpeed) g = T.hang;
      else if (rise < 0) g = T.fall;
      else if (!input.jumpHeld) g = T.release;
    }
    const rising = !s.grounded && rise > 0;
    rise = Math.max(rise - T.gravity * g * hold * dt, -T.maxFall);
    if (rising && rise <= 0 && input.jumpHeld && !s.flung) {
      s.drift = s.aimed && s.aimed !== s.planet ? s.aimed : neighbour(s, up);
      s.pace = T.drift;
      if (s.drift) s.events.add('depart');
    }

    s.vel.copy(flat).addScaledVector(up, rise);
    if (s.flung && altitude(s.pos, s.planet) < 10) s.vel.multiplyScalar(Math.exp(-1.5 * dt));
    s.pos.addScaledVector(s.vel, dt);
    upOf(s, over);
    if (!s.flung && up.dot(over) > 0.9) s.vel.applyQuaternion(bend.setFromUnitVectors(up, over));
  }

  const stick = s.grounded && !s.events.has('jump') && rise <= 0;
  s.grounded = false;
  for (const p of PLANETS) {
    const alt = altitude(s.pos, p);
    const onCurrent = p === s.planet && (alt <= T.half || (stick && alt < T.half + 0.5));
    if (s.wrecked.has(p) || (!onCurrent && alt >= T.half)) continue;
    const c = center(p, s.pos);
    const n = s.pos.clone().sub(c).normalize();
    s.pos.copy(c).addScaledVector(n, p.r + T.half);
    if (s.drift && p !== s.drift) continue;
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

  if (!s.grounded && s.cooldown <= 0) {
    for (const line of COMETS.keys()) for (let back = 0; back <= T.tail && s.riding === null; back += 0.75) {
      if (cometPos(s, t, back, over, line).distanceTo(s.pos) >= T.grab) continue;
      if (line !== s.line) s.flight = null;
      s.line = line;
      if (s.flight) {
        s.flight.home = s.adrift > T.rescue || s.flight.buzz > 0;
        s.flight.buzz = 0;
      }
      Object.assign(s, { riding: back, buffer: 0, charge: 0, adrift: 0, flung: false, drift: null });
      s.vel.set(0, 0, 0);
    }
  }
  return s;
}

export const BOOM = { planet: VOLCANO, slots: 2, every: 24, jitter: 8, warn: 2, life: 1.8, reach: 3.5, push: 26, away: 7 };
export const chance = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

export const STEAM = { flight: 1.5, reach: 3.5, push: 24 };
export const SPOUT = { every: 17, rise: 2.2, pour: 4, cool: 4, reach: 3.5 };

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
  const spout = { time: -1, dir: v(0, 1, 0), landed: -1 };
  const { planet } = BOOM;
  let skip = 0;

  return {
    slots,
    spout,
    // Debug: jumps the first slot ahead to the warning of its next rock.
    erupt() {
      const { id, time } = slots[0];
      skip += BOOM.every - (time + BOOM.warn + chance(id) * BOOM.jitter) + chance(id + BOOM.slots) * BOOM.jitter + 0.01;
    },
    update(t, s) {
      let born = null;
      spout.dir.subVectors(VOLCANO.pos, SEA.pos).normalize();
      spout.time = t % SPOUT.every - (SPOUT.every - SPOUT.rise - SPOUT.pour);
      const turn = Math.floor(t / SPOUT.every);
      if (spout.time >= SPOUT.rise && spout.landed !== turn) {
        spout.landed = turn;
        geyser(s, VOLCANO, spout.dir.clone().negate(), SPOUT.reach);
      }
      slots.forEach((slot, i) => {
        const clock = (t + skip) / BOOM.every + i / BOOM.slots, cycle = Math.floor(clock), id = cycle * BOOM.slots + i;
        slot.time = (clock - cycle) * BOOM.every - BOOM.warn - chance(id) * BOOM.jitter;
        if (slot.id !== id) Object.assign(slot, { id, spot: null, power: 0.6 + 0.8 * chance(id + 0.25), fired: slot.time >= 0, aim: null, sunk: true });
        if (!slot.spot && slot.time >= -BOOM.warn) {
          const z = 2 * chance(id + 0.5) - 1, a = 2 * Math.PI * chance(id + 0.75), flat = Math.sqrt(1 - z * z);
          slot.spot = v(flat * Math.cos(a), z, flat * Math.sin(a));
          if (i === 0 && s.planet === planet && s.riding === null) slot.spot.multiplyScalar(0.25).add(upOf(s)).normalize();
        }
        if (slot.fired && !slot.sunk && slot.time >= STEAM.flight) {
          slot.sunk = true;
          geyser(s, SEA, slot.aim, STEAM.reach);
        }
        if (slot.fired || slot.time < 0) return;
        slot.fired = true;
        slot.sunk = false;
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
