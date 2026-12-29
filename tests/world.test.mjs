import assert from 'node:assert/strict';
import { Vector3, Object3D } from 'three';
import { GREEN, CHROME, MARBLE, SEA, VOLCANO, DONUT, NEON, BINARY, ASTEROID, COMETS, CANNONS, muzzle, PLANETS, ROUTES, TUNE, createPlayer, step, tick, createClock, cometAt, cometPos, altitude, center, movePlanets, upOf, createVolcano, BOOM, STEAM, SPOUT, HOLES, holePull, escape, clockRate , buzz, NOVA, sunAt, KILO, spread, chirp, TDE, startTde } from '../src/game/world.js';
import { createSea } from '../src/game/water.js';
import { fallAt, lensed } from '../src/render/holes.js';
import { reachAt } from '../src/render/nova.js';
import { ROCHE, createStream } from '../src/render/tde.js';
import { cubePose, shadowShows } from '../src/game/pose.js';

const DT = 1 / 120;
const [STOPS, GREEN_STOPS] = COMETS.map(c => c.stops.map(s => s.pos));
const none = new Vector3();
const run = (s, seconds, input = {}, t = 0) => {
  for (let i = 0; i < seconds / DT; i++) {
    step(s, { move: none, jumpHeld: false, jumpPressed: false, ...input, ...(i && { jumpPressed: false }) }, DT, t);
    t += DT;
  }
  return t;
};
const near = (t, pos, line) => [0, 3, 6, 9].some(b => cometAt(t, b, undefined, line).distanceTo(pos) < 20) || [1, 2].some(d => cometAt(t + d, 0, undefined, line).distanceTo(pos) < 20);
const quiet = pos => { let t = 0; while (t < 500 && (near(t, pos, 0) || near(t, pos, 1))) t += 0.25; return t; };

const towards = (a, b) => createPlayer(a, b.pos.clone().sub(a.pos));

for (const [a, b] of ROUTES) {
  const gap = a.pos.distanceTo(b.pos) - a.r - b.r;
  const [min, max] = a === SEA ? [7.5, 8.5] : [50, 65];
  assert.ok(gap >= min && gap <= max, `gap ${a.name} -> ${b.name}: ${gap}`);
}

// The asteroid starts out between green and chrome, in the way of a floaty jump: these jumps go once it has moved on.
movePlanets(20, createPlayer());

for (const [a, b] of ROUTES.flatMap(([a, b]) => [[a, b], [b, a]])) {
  const long = towards(a, b);
  run(long, 10, { jumpPressed: true, jumpHeld: true }, quiet(long.pos));
  assert.equal(long.planet, b, `long jump ${a.name} -> ${b.name}`);
  assert.ok(long.grounded);

  const normal = towards(a, b);
  const t = run(normal, 0.35, { jumpPressed: true, jumpHeld: true }, quiet(normal.pos));
  run(normal, 2.5, {}, t);
  const near = a.pos.distanceTo(b.pos) - a.r - b.r < 10;
  assert.equal(normal.planet, near ? b : a, `normal jump ${a.name} -> ${b.name}`);
  if (near) continue;
  const short = towards(a, b);
  run(short, 2, { jumpPressed: true }, quiet(short.pos));
  assert.equal(short.planet, a, `short jump stays on ${a.name}`);
}

for (const [a, b] of ROUTES.flatMap(([a, b]) => [[a, b], [b, a]])) {
  const goal = muzzle([a, b]), axis = new Vector3(0, 0, 1).cross(b.pos.clone().sub(a.pos)).normalize();
  const s = createPlayer(a, goal.clone().sub(a.pos).applyAxisAngle(axis, -0.6));
  s.cooldown = 99;
  const move = new Vector3(), ahead = () => move.addScaledVector(upOf(s), -move.dot(upOf(s))).normalize();
  for (let i = 0; i < 400 && s.pos.distanceTo(goal) > 0.8; i++) {
    move.subVectors(goal, s.pos);
    step(s, { move: ahead(), jumpHeld: false, jumpPressed: false }, DT, 0);
  }
  for (let i = 0; i < 10 / DT; i++) step(s, { move: ahead(), jumpHeld: true, jumpPressed: !i }, DT, 0);
  assert.equal(s.planet, b, `running jump ${a.name} -> ${b.name}`);
}
movePlanets(0, createPlayer());

for (const planet of PLANETS) {
  const s = createPlayer(planet, new Vector3(0, -1, 0));
  const dir = new Vector3(1, 0, 0);
  let t = quiet(s.pos);
  for (let i = 0; i < 9 / DT; i++) {
    const up = upOf(s);
    dir.addScaledVector(up, -dir.dot(up)).normalize();
    step(s, { move: dir, jumpHeld: false, jumpPressed: false }, DT, t);
    assert.ok(s.grounded && s.planet === planet, 'lifted off while walking');
    assert.ok(Math.abs(altitude(s.pos, planet) - TUNE.half) < 1e-6);
  }
}

for (let turn = 0; turn < 1200; turn += 10) {
  movePlanets(turn, createPlayer());
  for (let t = 0; t < 60; t += 0.1) {
    const c = cometAt(t);
    for (const p of PLANETS) assert.ok(altitude(c, p) > 2, `comet too close to ${p.name}`);
    const c2 = cometAt(t, 0, undefined, 1);
    for (const p of PLANETS) assert.ok(altitude(c2, p) > 2, `comet 2 too close to ${p.name} (${turn} s)`);
  }
}

movePlanets(0, createPlayer());

for (const [line, { path, length, stops, pace }] of COMETS.entries()) {
  const at = k => path.getPointAt((k / 400 + 1) % 1);
  for (let k = 0; k < 400; k++) {
    const turn = at(k).sub(at(k - 2)).angleTo(at(k + 2).sub(at(k)));
    assert.ok(length / 200 / turn > 6, `sharp curve on comet ${line}`);
  }
  for (const { planet, pos } of stops) {
    let best = 0, t = 0;
    for (let k = 1; k < 400; k++) if (at(k).distanceTo(pos) < at(best).distanceTo(pos)) best = k;
    const slope = at(best + 1).sub(at(best - 1)).normalize().dot(pos.clone().sub(center(planet, pos)).normalize());
    assert.ok(Math.abs(slope) < 0.1, `comet ${line} does not skim ${planet.name}`);
    while (Math.abs(pace.at(t) - best / 400 * length) > 2) t += DT;
    assert.ok(pace.speed(t) < 22, `does not slow down at ${planet.name}: ${pace.speed(t)}`);
  }
}

{
  const white = SEA.pos.distanceTo(HOLES.white), pair = SEA.pos.distanceTo(VOLCANO.pos);
  for (const p of [SEA, VOLCANO, DONUT]) {
    movePlanets(0, createPlayer());
    const s = createPlayer(p), from = p.pos.clone();
    s.cooldown = 99;
    for (const clock = createClock(); clock.time < 10;) tick(clock, s, { move: none, jumpHeld: false, jumpPressed: false }, DT);
    assert.ok(p.pos.distanceTo(from) > 5, `${p.name} does not move`);
    assert.ok(s.grounded && s.planet === p, `${p.name} left you behind`);
    assert.ok(Math.abs(SEA.pos.distanceTo(HOLES.white) - white) < 0.01 && Math.abs(SEA.pos.distanceTo(VOLCANO.pos) - pair) < 0.01);
  }
  movePlanets(0, createPlayer());
}

{
  const s = createPlayer(CHROME), from = CHROME.pos.clone();
  s.cooldown = 99;
  for (const clock = createClock(quiet(s.pos)); clock.time < 10;) tick(clock, s, { move: none, jumpHeld: false, jumpPressed: false }, DT);
  assert.ok(CHROME.pos.distanceTo(from) > 5, 'does not move');
  assert.ok(s.grounded && s.planet === CHROME, 'left you behind');
  for (const [a, b] of [[GREEN, CHROME], [CHROME, MARBLE]]) assert.ok(Math.abs(a.pos.distanceTo(b.pos) - a.r - b.r - 60) < 7);
  movePlanets(0, createPlayer());
}

{
  movePlanets(0, createPlayer());
  const s = createPlayer(GREEN, ASTEROID.pos.clone());
  s.cooldown = 999;
  const clock = createClock();
  const go = (seconds, held) => {
    for (let i = 0; i < seconds / DT; i++) tick(clock, s, { move: none, jumpHeld: held, jumpPressed: held && !i }, DT);
  };
  go(6, true);
  assert.ok(s.grounded && s.planet === ASTEROID, `you did not get on: ${s.planet.name}`);
  go(60 - clock.time, false);
  assert.ok(s.grounded && s.planet === ASTEROID, 'the asteroid left you behind');
  s.pos.copy(SEA.pos).sub(ASTEROID.pos).setLength(ASTEROID.r + TUNE.half).add(ASTEROID.pos);
  go(6, true);
  assert.equal(s.planet, SEA, 'you did not get off at the sea');
  movePlanets(0, createPlayer());
}

for (const cannon of CANNONS) for (let start = 0; start < 400; start += 25) {
  movePlanets(start, createPlayer());
  const s = createPlayer(cannon[0], muzzle(cannon).sub(cannon[0].pos));
  s.cooldown = 0;
  const clock = createClock();
  clock.time = start;
  for (let i = 0; i < 20 / DT; i++) {
    clock.comet = quiet(s.pos);
    tick(clock, s, { move: none, jumpHeld: false, jumpPressed: !i }, DT);
    if (!i) assert.ok(s.events.has('fired') && s.light, 'did not fire you as light');
    if (i && s.grounded) break;
  }
  assert.ok(s.grounded && s.planet === cannon[1], `from ${cannon[0].name} you end up on ${s.planet.name} (${start} s)`);
  assert.ok(s.impact < 30, `impact ${s.impact}`);
  assert.ok(!s.light, 'still light on the ground');
}
movePlanets(0, createPlayer());

for (let t = 0; t < 2400; t += 0.5) {
  movePlanets(t, createPlayer());
  for (const p of PLANETS) if (p !== ASTEROID) assert.ok(altitude(ASTEROID.pos, p) > ASTEROID.r + 3, `crashes into ${p.name} at ${t}`);
}
movePlanets(0, createPlayer());

{
  const s = createPlayer();
  s.riding = 1; s.grounded = false;
  const steer = new Vector3(0, 1, 0);
  let t = run(s, 3, { steer });
  assert.ok(cometPos(s, t).distanceTo(cometAt(t)) > 5, 'does not leave the route');
  assert.ok(s.charge > 0.7, `charge ${s.charge}`);
  t = run(s, DT, { jumpPressed: true }, t);
  assert.ok(s.riding === null && s.flung && s.vel.length() > 25, `launch ${s.vel.length()}`);
  const away = createPlayer();
  away.flight = s.flight;
  run(away, 12, {}, t);
  assert.equal(away.flight, null, 'did not return to its route');
}

{
  const s = createPlayer();
  s.pos.set(30, 100, 0); s.grounded = false;
  let t = run(s, 2);
  assert.ok(s.pos.distanceTo(new Vector3(30, 100, 0)) < 1e-6 && s.adrift > 1.9, 'does not float');
  for (let i = 0; i < 20 && s.riding === null; i++) t = run(s, 0.5, {}, t);
  assert.notEqual(s.riding, null, 'the comet did not pick you up');
  run(s, 12, {}, t);
  assert.equal(s.flight, null, 'did not take you back to the route');
}

{
  const s = createPlayer();
  s.riding = 1; s.grounded = false;
  let t = run(s, DT, { steer: new Vector3(0, 1, 0) });
  s.flight.pos.copy(HOLES.black).x += 20;
  s.flight.dir.set(-0.8, 0.6, 0);
  const seen = [];
  for (let i = 0; i < 600 && s.warp <= 0; i++, t += DT) seen.push(...step(s, { move: none, jumpHeld: false, jumpPressed: false }, DT, t).events);
  assert.ok(s.warp > 0 && s.riding === null, 'did not swallow you');
  assert.deepEqual(seen, ['release', 'swallow'], 'events on swallow');
  assert.ok(s.flight.pos.distanceTo(HOLES.white) < HOLES.rs + 8, 'the comet did not come out of the white hole');
}

{
  const donut = DONUT;
  const s = createPlayer(donut, new Vector3(1, 0, 0));
  const inward = new Vector3().subVectors(donut.pos, s.pos).projectOnPlane(donut.axis).normalize();
  s.pos.addScaledVector(inward, 2 * (donut.r + TUNE.half));
  s.cooldown = 99;
  const start = s.pos.clone();
  run(s, 3, { jumpPressed: true, jumpHeld: true });
  assert.ok(s.grounded && s.pos.distanceTo(start) > 10, `did not cross: ${s.pos.distanceTo(start)}`);
}

for (const [from, landing, a, b] of [[MARBLE, [SEA, VOLCANO], 0, 1], [SEA, [GREEN, CHROME, MARBLE], 1, 0]]) {
  const s = createPlayer(from);
  let t = 0;
  while (!(cometAt(t + 0.25).distanceTo(STOPS[a]) < 1)) t += DT;
  t = run(s, 1, { jumpPressed: true, jumpHeld: true }, t);
  assert.notEqual(s.riding, null, `did not grab the comet at ${from.name}`);
  while (cometAt(t, s.riding).distanceTo(STOPS[b]) > 2) t = run(s, DT, {}, t);
  t = run(s, DT, { jumpPressed: true }, t);
  run(s, 4, {}, t);
  assert.ok(s.grounded && landing.includes(s.planet), `landed on ${s.planet.name}`);
}

for (const [from, a, b, to] of [[GREEN, 0, 1, MARBLE], [MARBLE, 1, 0, GREEN]]) {
  movePlanets(0, createPlayer());
  const s = createPlayer(from, GREEN_STOPS[a].clone().sub(from.pos));
  let t = 0;
  while (!(cometAt(t + 0.25, 0, undefined, 1).distanceTo(GREEN_STOPS[a]) < 1)) t += DT;
  t = run(s, 1, { jumpPressed: true, jumpHeld: true }, t);
  assert.ok(s.riding !== null && s.line === 1, 'did not grab the second comet');
  while (cometAt(t, s.riding, undefined, 1).distanceTo(GREEN_STOPS[b]) > 2) t = run(s, DT, {}, t);
  t = run(s, DT, { jumpPressed: true }, t);
  run(s, 6, {}, t);
  assert.ok(s.grounded && s.planet === to, `landed on ${s.planet.name}, not on ${to.name}`);
}

for (const [p, stop] of [[MARBLE, STOPS[0]], [SEA, STOPS[1]], [DONUT, STOPS[2]]]) {
  const { r } = p, on = center(p, stop);
  const s = createPlayer(p);
  const up = stop.clone().sub(on).normalize(), side = new Vector3(1, 0, 0).projectOnPlane(up).normalize();
  s.pos.copy(on).addScaledVector(up, r).addScaledVector(side, 2);
  const c = center(p, s.pos);
  s.pos.sub(c).setLength(r + TUNE.half).add(c);
  let t = 0;
  while (!(cometAt(t + 0.25).distanceTo(stop) < 1)) t += DT;
  run(s, 1, { jumpPressed: true, jumpHeld: true }, t);
  assert.notEqual(s.riding, null, `no pickup next to the ring of ${p.name}`);
}

for (const [p, stop, line] of [[MARBLE, STOPS[0], 0], [SEA, STOPS[1], 0], [DONUT, STOPS[2], 0], [GREEN, GREEN_STOPS[0], 1]]) {
  for (const start of [0, 9, 20]) for (const piloted of [false, true]) {
    movePlanets(0, createPlayer());
    const s = createPlayer(p, stop.clone().sub(center(p, stop)));
    s.pos.copy(stop).sub(center(p, stop)).setLength(p.r + TUNE.half).add(center(p, stop));
    s.cooldown = 999;
    if (piloted && line === 0) {
      const pilot = createPlayer();
      Object.assign(pilot, { riding: 0, cooldown: 99 });
      run(pilot, 2, { steer: new Vector3(0, 1, 0) });
      s.flight = pilot.flight;
      movePlanets(0, createPlayer());
    }
    const clock = createClock(start);
    do tick(clock, s, { move: none, jumpHeld: false, jumpPressed: false }, DT);
    while (cometPos(s, clock.comet, 0, undefined, line).distanceTo(stop) > 3 && clock.time < 5);
    assert.ok(clock.time < 3, `waited ${clock.time} s at ${p.name}`);
  }
  movePlanets(0, createPlayer());
}

for (const [planet, launched] of [[BOOM.planet, true], [GREEN, false]]) {
  const s = createPlayer(planet), volcano = createVolcano();
  let t = 0, warned = 0;
  while (!volcano.update(t, s)) { if (volcano.slots[0].spot && volcano.slots[0].time < 0) warned += DT; t += DT; assert.ok(t < 20); }
  if (launched) assert.ok(warned > 1, `warning of ${warned} s`);
  assert.equal(!s.grounded && s.vel.length() > 20, launched, 'eruption push');
}

for (const [planet, when] of [[SEA, 'rocks'], [VOLCANO, 'spout']]) {
  const volcano = createVolcano();
  const spot = () => when === 'rocks' ? new Vector3(0, 1, 0) : SEA.pos.clone().sub(VOLCANO.pos);
  const s = createPlayer(planet, spot()), far = createPlayer(GREEN);
  let launched = false;
  for (let t = 0; t < 2 * SPOUT.every && !launched; t += DT) {
    s.events.clear();
    far.events.clear();
    volcano.update(t, far);
    assert.equal(far.events.size, 0, 'steam is heard from the green planet');
  }
  const fresh = createVolcano();
  for (let t = 0; t < 2 * SPOUT.every && !launched; t += DT) {
    const aim = fresh.slots.find(slot => slot.fired && !slot.sunk)?.aim;
    const dir = when === 'rocks' ? aim ?? spot().normalize() : spot().normalize();
    s.pos.copy(planet.pos).addScaledVector(dir, planet.r + TUNE.half);
    s.vel.set(0, 0, 0);
    s.events.clear();
    fresh.update(t, s);
    launched = s.events.has('geyser');
    if (launched) assert.ok(s.vel.dot(dir) >= STEAM.push - 1e-6);
  }
  assert.ok(launched, `steam on ${planet.name} does not launch (${when})`);
}

{
  const s = createPlayer();
  TUNE.fly = true;
  run(s, 1, { jumpHeld: true });
  const high = altitude(s.pos, GREEN);
  assert.ok(high > 10 && !s.grounded, `does not go up: ${high}`);
  run(s, 1);
  const still = s.pos.clone();
  run(s, 1);
  assert.ok(s.pos.distanceTo(still) < 0.05, 'does not hover in place');
  run(s, 4, { down: true });
  assert.ok(s.grounded && Math.abs(altitude(s.pos, GREEN) - TUNE.half) < 1e-6, 'does not touch down');
  run(s, 1, { jumpHeld: true });
  run(s, 1); // stop climbing first, or it coasts off into space
  TUNE.fly = false;
  run(s, 4);
  assert.ok(s.grounded && s.planet === GREEN, 'does not fall when turned off');
}

{
  const s = createPlayer();
  s.pos.copy(HOLES.black).x += 30;
  s.grounded = false;
  let t = 0, warped = 0, out = Infinity;
  const seen = [];
  for (let i = 0; i < 12 / DT; i++, t += DT) {
    seen.push(...step(s, { move: none, jumpHeld: true, jumpPressed: !i }, DT, quiet(s.pos)).events);
    if (s.warp > 0) warped += DT;
    else if (warped) out = Math.min(out, s.pos.distanceTo(HOLES.white));
  }
  assert.ok(Math.abs(warped - HOLES.warp) < 0.05, `tunnel of ${warped} s`);
  assert.ok(out < HOLES.rs + 16, 'did not come out of the white hole');
  assert.ok(seen.includes('swallow') && seen.includes('spit'), `events: ${seen}`);
  assert.ok(s.grounded && s.planet === BOOM.planet, `did not land on the volcano but on ${s.planet.name}`);
}

{
  const orbit = (d, nudge) => {
    const pos = new Vector3(d, 0, 0), vel = new Vector3(0, Math.sqrt(HOLES.gm / (d - 1.5 * HOLES.rs)), 0).multiplyScalar(nudge);
    let min = d, max = d;
    for (let i = 0; i < 60 / DT && min > HOLES.rs && max < 200; i++) {
      vel.addScaledVector(holePull(none, pos, vel), DT);
      pos.addScaledVector(vel, DT);
      min = Math.min(min, pos.length()); max = Math.max(max, pos.length());
    }
    return [min, max];
  };
  const [lo, hi] = orbit(50, 1);
  assert.ok(lo > 48 && hi < 52, `orbit at 5 rs: ${lo} to ${hi}`);
  assert.ok(orbit(25, 0.99)[0] <= HOLES.rs, 'no stable orbit inside 3 rs');
  assert.ok(Math.abs(escape(HOLES.rs) ** 2 - 2 * HOLES.gm / HOLES.rs) < 1e-9);
  const s = createPlayer();
  s.pos.copy(HOLES.black).x += 11;
  assert.ok(clockRate(s) < 0.35, 'time does not slow near the horizon');
}

for (const hole of [HOLES.black, HOLES.white]) {
  let swallowed = 0, longest = 0;
  for (let n = 0; n < 300; n++) {
    const rand = k => { const x = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
    const dir = k => new Vector3(rand(k) - 0.5, rand(k + 1) - 0.5, rand(k + 2) - 0.5).normalize();
    const s = createPlayer(), out = dir(1);
    s.pos.copy(hole).addScaledVector(out, HOLES.field - 0.1);
    s.vel.copy(dir(4)).multiplyScalar(2 + 28 * rand(7));
    if (s.vel.dot(out) > 0) s.vel.negate();
    s.grounded = false;
    s.cooldown = 999;
    let t = 0;
    while (s.warp <= 0 && s.pos.distanceTo(hole) < HOLES.field && t < 60) {
      step(s, { move: none, jumpHeld: false, jumpPressed: false }, DT, 0);
      t += DT;
      if (s.warp <= 0) assert.ok(s.pos.distanceTo(hole) >= HOLES.rs, 'inside the horizon');
    }
    longest = Math.max(longest, t);
    if (s.warp > 0) swallowed++;
  }
  assert.ok(longest < 45, `trapped for ${longest} s`);
  assert.ok(hole === HOLES.black ? swallowed > 30 : swallowed === 0, `swallowed: ${swallowed}`);
  if (process.env.VERBOSE) console.log({ swallowed, longest });
}

{
  const s = createPlayer();
  const t0 = quiet(s.pos);
  let peak = 0, top = 0, i = 0, jumps = 0;
  do {
    step(s, { move: none, jumpHeld: true, jumpPressed: !i }, DT, t0);
    assert.equal(s.events.has('jump'), i === 0);
    assert.equal(s.impact > 0, s.grounded, 'impact only on landing');
    const h = s.pos.distanceTo(s.planet.pos) - s.planet.r - TUNE.half;
    i++;
    if (h > peak) { peak = h; top = i; }
  } while (!s.grounded && i < 240);
  assert.ok(Math.abs(peak - 16.35) < 0.15, `peak ${peak}`);
  assert.ok(i - top < top * 0.85, `rises ${top} steps, falls ${i - top}`);
  run(s, DT, {}, t0);
  assert.equal(s.impact, 0);
}

{
  const s = createPlayer(MARBLE, new Vector3(0, -1, 0));
  s.cooldown = 99;
  const move = new Vector3(1, 0, 0);
  let peak = 0;
  for (let i = 0; i < 300; i++) {
    const up = upOf(s);
    move.addScaledVector(up, -move.dot(up)).normalize();
    step(s, { move, jumpHeld: true, jumpPressed: i === 60 }, DT, 0);
    peak = Math.max(peak, s.pos.distanceTo(s.planet.pos) - s.planet.r - TUNE.half);
  }
  assert.ok(Math.abs(peak - 16.35) < 0.15, `running peak ${peak}`);
}

{
  const s = createPlayer();
  const t0 = quiet(s.pos);
  const seconds = (move, done) => {
    let i = 0;
    while (!done(s.vel.length()) && i < 120) {
      step(s, { move, jumpHeld: false, jumpPressed: false }, DT, t0);
      assert.ok(!s.events.has('jump') && s.impact === 0);
      i++;
    }
    return i * DT;
  };
  const go = seconds(new Vector3(1, 0, 0), v => v > TUNE.speed * 0.99);
  const stop = seconds(none, v => v < TUNE.speed * 0.01);
  for (const x of [go, stop]) assert.ok(Math.abs(x - 0.2) < 0.03, `inertia ${x} s`);
}

{
  const sea = createSea(7);
  const hit = new Vector3(0, 1, 0), far = new Vector3(0, Math.cos(0.6), Math.sin(0.6));
  sea.poke(hit, 0.2, 1);
  sea.update(DT * 2);
  assert.ok(sea.heightAt(hit) < -0.1, 'the hit pushes the water down');
  assert.equal(sea.heightAt(far), 0, 'the wave takes time to arrive');
  let reached = 0;
  for (let i = 0; i < 120; i++) { sea.update(1 / 60); reached = Math.max(reached, Math.abs(sea.heightAt(far))); }
  assert.ok(reached > 0.005, `the wave travels far: ${reached}`);
  for (let i = 0; i < 900; i++) sea.update(1 / 60);
  assert.ok(sea.height.every(h => Math.abs(h) < 0.02), 'the sea calms down');
}

{
  const [big, small] = NEON, { center: hub, a, e, period } = BINARY;
  const rider = createPlayer(big), mass = big.r ** 3 + small.r ** 3;
  let near = Infinity, far = 0;
  for (let t = 0; t <= 20 * period; t += DT) {
    movePlanets(t, rider);
    const com = big.pos.clone().multiplyScalar(big.r ** 3 / mass).addScaledVector(small.pos, small.r ** 3 / mass);
    assert.ok(com.distanceTo(hub) < 1e-6, 'center of mass');
    const d = big.pos.distanceTo(small.pos);
    near = Math.min(near, d);
    far = Math.max(far, d);
  }
  assert.ok(Math.abs(near - a * (1 - e)) < 0.01 && Math.abs(far - a * (1 + e)) < 0.01, `ellipse: ${near} ${far}`);
  assert.ok(Math.abs(altitude(rider.pos, big) - TUNE.half) < 1e-6, 'rides with its ball');
  movePlanets(0, rider);
}

{
  movePlanets(0, createPlayer());
  const s = createPlayer();
  assert.ok(shadowShows(s), 'no shadow on the ground');
  for (const state of [{ riding: 1 }, { adrift: 1 }]) assert.ok(!shadowShows({ ...s, ...state }), `shadow with ${Object.keys(state)}`);
  assert.ok(!shadowShows({ ...s, pos: HOLES.black.clone().add(new Vector3(15, 0, 0)) }), 'shadow while falling into the hole');
  const cube = new Object3D(), look = { facing: new Vector3(0, 0, 1), squash: -0.4, bob: 0, riderUp: new Vector3(0, 1, 0), spin: 0 };
  cubePose(cube, s, look);
  assert.ok(Math.abs(cube.scale.x * cube.scale.y * cube.scale.z - 1) < 1e-9, 'squash changes volume');
  assert.ok(Math.abs(altitude(cube.position, s.planet) - cube.scale.y * TUNE.half) < 1e-9, 'the base leaves the ground');
}

{
  movePlanets(0, createPlayer());
  const s = createPlayer();
  buzz(s, new Vector3(1, 0, 0));
  let closest = Infinity;
  const clock = createClock();
  while (clock.time < 20) {
    tick(clock, s, { move: none, jumpHeld: false, jumpPressed: false }, DT);
    if (s.flight) closest = Math.min(closest, s.flight.pos.distanceTo(s.pos));
  }
  assert.ok(closest < TUNE.grab, `the opening comet passes ${closest} away`);
  assert.equal(s.riding, null, 'the opening comet grabs a standing cube');
  const off = s.flight ? s.flight.pos.distanceTo(cometAt(clock.comet)) : 0;
  assert.ok(off < 5, `the opening comet ends ${off} off its route`);
}

console.log('OK: jumps, ground, comet, orbit, void, donut and sea');

{
  movePlanets(0, createPlayer());
  const s = createPlayer(), cannon = CANNONS.findIndex(c => c[0] === GREEN);
  const clock = createClock(), seen = new Set();
  const idle = { move: none, jumpHeld: false, jumpPressed: false };
  buzz(s, new Vector3(1, 0, 0));
  Object.assign(s, { riding: 1 });
  s.flight.buzz = 0;
  const sun = sunAt(CANNONS[cannon]);
  s.flight.dir.set(1, 0, 0).cross(sun).normalize();
  s.flight.pos.copy(sun).addScaledVector(s.flight.dir, -4);
  s.flight.trail = [s.flight.pos.clone()];
  while (clock.time < 3) {
    tick(clock, s, { ...idle, steer: new Vector3() }, DT);
    for (const e of s.events) seen.add(e);
  }
  assert.ok(seen.has('nova') && seen.has('supernova'), `no supernova: ${[...seen]}`);
  assert.equal(s.riding, null, 'the blast leaves the cube on the comet');
  while (clock.time < 15) tick(clock, s, idle, DT);
  assert.ok(s.wrecked.has(GREEN) && s.wrecked.has(CHROME), 'the blast breaks nothing');
  assert.ok(!s.wrecked.has(SEA), 'the blast reaches too far');
  assert.ok(!s.wrecked.has(s.planet), 'the cube stands on a shattered planet');
  while (clock.time < NOVA.rebirth + 2) tick(clock, s, idle, DT);
  assert.equal(s.wrecked.size, 0, 'the planets never come back');
  const fire = () => {
    Object.assign(s, createPlayer(GREEN, muzzle(CANNONS[cannon]).sub(GREEN.pos)), { novas: s.novas });
    step(s, { ...idle, jumpPressed: true }, DT, 0);
    return s.events.has('fired');
  };
  s.novas[cannon] = 5;
  assert.ok(!fire(), 'a dead sun fires');
  s.novas[cannon] = NOVA.rebirth;
  assert.ok(fire(), 'the reborn sun does not fire');
}
console.log('OK: supernova');

{
  assert.ok(Math.abs(reachAt(6.2499) - reachAt(6.2501)) < 8, 'the ejecta jump as they slow down');
  let last = 0;
  for (let t = 0; t < NOVA.rebirth; t += 0.1) {
    assert.ok(reachAt(t) > last, 'the ejecta fall back');
    last = reachAt(t);
  }
  assert.ok(fallAt(0) > 5 && fallAt(1) < -5, 'the trip does not go from one side to the other');
  for (let k = 0; k < 1; k += 0.01) assert.ok(fallAt(k + 0.01) < fallAt(k), 'the fall stops halfway');
  assert.ok(Math.abs(fallAt(0.5)) < 0.1, 'the throat is not halfway through the trip');
}
console.log('OK: ejecta and fall');

{
  const [pink, blue] = NEON, clock = createClock(), seen = new Set(), s = createPlayer(pink);
  const idle = { move: none, jumpHeld: false, jumpPressed: false };
  const go = (who, until, check = () => {}) => {
    while (clock.time < until) {
      tick(clock, who, idle, DT);
      for (const e of who.events) seen.add(e);
      assert.ok([...who.pos, ...who.vel, ...pink.pos].every(Number.isFinite), `lost at ${clock.time}`);
      check();
    }
  };
  go(s, 60);
  assert.equal(s.merger.hops, 0, 'standing still counts as hopping');
  // A bot that waits for the other ball to come by overhead and jumps.
  let hops = 0;
  while (clock.time < 300 && s.merger.age === Infinity) {
    const other = s.planet === pink ? blue : pink;
    const over = NEON.includes(s.planet) && upOf(s).dot(other.pos.clone().sub(s.pos).normalize()) > 0.6 && altitude(s.pos, other) < 12;
    const toward = other.pos.clone().sub(s.pos);
    toward.addScaledVector(upOf(s), -toward.dot(upOf(s))).normalize();
    tick(clock, s, { move: toward, jumpHeld: true, jumpPressed: over && s.grounded }, DT);
    if (s.events.has('hop')) hops++;
  }
  assert.equal(hops, KILO.hops, `${hops} hops in ${clock.time.toFixed(0)} s`);
  const start = clock.time;
  let size = spread(s.merger), pitch = 0;
  go(s, start + KILO.spiral - 0.05, () => {
    const { rate } = chirp(s, clock.time);
    assert.ok(spread(s.merger) <= size && rate >= pitch, 'the spiral backs off');
    size = spread(s.merger);
    pitch = rate;
  });
  assert.ok(!s.grounded && s.pos.distanceTo(BINARY.center) > 15, `still ${s.pos.distanceTo(BINARY.center)} from the merger`);
  go(s, start + KILO.spiral + 1);
  assert.ok(altitude(s.pos, pink) > 15, `too close to the merger: ${altitude(s.pos, pink)}`);
  assert.ok(seen.has('merger') && pink.pos.distanceTo(blue.pos) < 1e-6 && pink.r === 4, 'they do not merge');

  const far = createPlayer(GREEN);
  far.merger = { ...s.merger, axis: s.merger.axis.clone() };
  go(far, start + KILO.spiral + 4);
  assert.ok(seen.has('wave') && far.grounded, 'the wave tosses nobody on the green planet');
  go(far, start + KILO.spiral + KILO.rest + KILO.split + 1);
  assert.equal(far.merger.age, Infinity, 'they never split');
  assert.ok(pink.r === 4 && spread(far.merger) === BINARY.a, 'the split leaves them changed');
  movePlanets(0, createPlayer());
}
console.log('OK: kilonova');

{
  const volcano = createVolcano(), s = createPlayer(GREEN);
  volcano.update(0, s);
  for (let t = 0; t < 200; t += 7.3) {
    volcano.update(t, s);
    volcano.erupt();
    let born = null, u = t;
    while (!born && u < t + BOOM.warn + 0.5) born = volcano.update(u += DT, s);
    assert.ok(born, `no rock after erupting at ${t}`);
  }
}
console.log('OK: forced eruption');

{
  // The handover of gravity: however you change planet in the air, your acceleration never jumps.
  movePlanets(20, createPlayer()); // asteroid out of the way, as above
  for (const [a, b] of ROUTES) {
    const s = towards(a, b), was = new Vector3(), last = new Vector3(), now = new Vector3();
    s.cooldown = 99;
    let switched = Infinity, worst = 0;
    for (let i = 0; i < 10 / DT && !(i > 10 && s.grounded); i++) {
      const from = s.planet;
      was.copy(s.vel);
      step(s, { move: none, jumpHeld: true, jumpPressed: !i }, DT, 0);
      now.subVectors(s.vel, was).divideScalar(DT);
      if (s.planet !== from) switched = 0;
      if (switched++ < 30 && !s.grounded) worst = Math.max(worst, now.distanceTo(last));
      last.copy(now);
    }
    assert.ok(switched < Infinity && s.planet === b, `never reached ${b.name}`);
    assert.ok(worst < 6, `tug of ${worst.toFixed(1)} from ${a.name} to ${b.name}`);
  }
}
console.log('OK: smooth gravity');

{
  const idle = { move: none, jumpHeld: false, jumpPressed: false };
  for (let start = 0; start < 1200; start += 10) {
    const s = createPlayer(), clock = { time: start, comet: 0 };
    startTde(s);
    const last = new Vector3(), step = new Vector3(), before = new Vector3();
    for (let i = 0; s.tde < TDE.approach; i++) {
      s.cooldown = 99;
      movePlanets(clock.time, s);
      for (const p of PLANETS) if (p !== CHROME) assert.ok(altitude(CHROME.pos, p) > CHROME.r + 1, `chrome hits ${p.name} (${start} s, age ${s.tde.toFixed(1)})`);
      step.subVectors(CHROME.pos, last);
      if (i > 1) assert.ok(step.distanceTo(before) < 0.02, 'chrome lurches');
      before.copy(step);
      last.copy(CHROME.pos);
      s.tde += DT * 2;
      clock.time += DT * 2;
    }
    assert.ok(Math.abs(last.distanceTo(HOLES.black) - TDE.tear) < 1, 'chrome does not reach the hole');
  }

  // Whoever stays on it goes down the hole, and it comes back to its orbit.
  const s = createPlayer(CHROME), clock = createClock(), seen = new Set();
  clock.time = TDE.first - 1;
  while (clock.time < TDE.first + TDE.approach + TDE.rest + 60 && (s.tde !== Infinity || clock.time < TDE.first + 1)) {
    if (s.warp <= 0) s.cooldown = 99;
    tick(clock, s, idle, DT);
    for (const e of s.events) seen.add(e);
    if (s.tde < TDE.approach - 0.1) assert.ok(s.grounded && s.planet === CHROME, 'chrome leaves you behind');
  }
  assert.ok(seen.has('torn') && seen.has('swallow') && seen.has('spit'), `events: ${[...seen]}`);
  assert.ok(!s.wrecked.has(CHROME) && s.tde === Infinity, 'chrome never comes back');
  movePlanets(clock.time, s);
  assert.ok(Math.abs(CHROME.pos.length() - 74.5) < 1, 'chrome comes back elsewhere');

  // A supernova that breaks it first calls the event off.
  const t = createPlayer();
  startTde(t);
  t.novas[0] = NOVA.collapse;
  run(t, 2);
  assert.ok(t.tde === Infinity && t.wrecked.has(CHROME), 'the hole eats rubble');
  movePlanets(0, createPlayer());
}
console.log('OK: tidal disruption');

{
  const s = createPlayer();
  s.tde = TDE.approach - 1e-6;
  movePlanets(0, s);
  const stream = createStream(600), { grains } = stream;
  stream.start(CHROME.pos);
  let peak = 0, when = 0;
  for (let t = 0; t < TDE.rest; t += 1 / 60) {
    stream.step(1 / 60);
    if (stream.split < 0) assert.ok(stream.heart.pos.distanceTo(HOLES.black) > ROCHE, 'breaks before its limit');
    if (stream.power > peak) [peak, when] = [stream.power, stream.split];
  }
  assert.ok(stream.split > 0, 'never reaches the Roche limit');
  const share = test => grains.filter(test).length / grains.length, far = g => g.pos.distanceTo(HOLES.black);
  assert.ok(Math.abs(share(g => g.bound) - 0.6) < 0.2, `bound: ${share(g => g.bound)}`);
  assert.ok(share(g => !g.eaten && far(g) > 150) > 0.15, 'nothing escapes');
  assert.ok(share(g => !g.eaten && far(g) < 70) > 0.4, 'no disk');
  assert.ok(when > 2 && when < 8 && stream.power < peak / 5, `flare peaks at ${when} s and does not fade`);

  // Right behind the hole both images sit on the Einstein ring; far to the side, the light hardly bends.
  const eye = new Vector3(0, 0, 0), ahead = new Vector3(0, 0, -1), out = new Vector3();
  const angle = side => { lensed(new Vector3(0.001, 0, -400), eye, ahead, 200, side, out); return Math.abs(out.x / out.z); };
  assert.ok(Math.abs(angle(1) - Math.sqrt(2 * HOLES.rs * 200 / (200 * 400))) < 1e-3 && Math.abs(angle(1) - angle(-1)) < 1e-3, 'no Einstein ring');
  const gain = lensed(new Vector3(900, 0, -400), eye, ahead, 200, 1, out);
  assert.ok(Math.abs(gain - 1) < 0.01 && Math.abs(out.x - 900) < 20, 'bends too much far away');
  movePlanets(0, createPlayer());
}
console.log('OK: stream and lens');
