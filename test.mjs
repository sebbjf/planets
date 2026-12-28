// npm test — comprueba que los saltos, el suelo y el cometa siguen funcionando.
import assert from 'node:assert/strict';
import { Vector3, Object3D } from 'three';
import { GREEN, CHROME, MARBLE, SEA, VOLCANO, DONUT, NEON, BINARY, ASTEROID, COMETS, CANNONS, muzzle, PLANETS, ROUTES, TUNE, createPlayer, step, tick, createClock, cometAt, cometPos, altitude, center, movePlanets, upOf, createVolcano, BOOM, STEAM, SPOUT, HOLES, holePull, escape, clockRate } from './src/world.js';
import { createSea } from './src/water.js';
import { cubePose, shadowShows } from './src/pose.js';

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
// Sin cometa cerca: se busca un instante en el que esté lejos del punto de salida.
const near = (t, pos, line) => [0, 3, 6, 9].some(b => cometAt(t, b, undefined, line).distanceTo(pos) < 20) || [1, 2].some(d => cometAt(t + d, 0, undefined, line).distanceTo(pos) < 20);
const quiet = pos => { let t = 0; while (t < 500 && (near(t, pos, 0) || near(t, pos, 1))) t += 0.25; return t; };

const towards = (a, b) => createPlayer(a, b.pos.clone().sub(a.pos));

for (const [a, b] of ROUTES) {
  const gap = a.pos.distanceTo(b.pos) - a.r - b.r;
  const [min, max] = a === SEA ? [7.5, 8.5] : [50, 65]; // el volcán es la luna del mar
  assert.ok(gap >= min && gap <= max, `hueco ${a.name} -> ${b.name}: ${gap}`);
}

for (const [a, b] of ROUTES.flatMap(([a, b]) => [[a, b], [b, a]])) {
  const long = towards(a, b);
  run(long, 10, { jumpPressed: true, jumpHeld: true }, quiet(long.pos));
  assert.equal(long.planet, b, `salto largo ${a.name} -> ${b.name}`);
  assert.ok(long.grounded);

  // Entre los pegados basta sin mantenerlo; a los lejanos, no se llega.
  const normal = towards(a, b);
  const t = run(normal, 0.35, { jumpPressed: true, jumpHeld: true }, quiet(normal.pos));
  run(normal, 2.5, {}, t);
  const near = a.pos.distanceTo(b.pos) - a.r - b.r < 10;
  assert.equal(normal.planet, near ? b : a, `salto normal ${a.name} -> ${b.name}`);
  if (near) continue;
  const short = towards(a, b);
  run(short, 2, { jumpPressed: true }, quiet(short.pos));
  assert.equal(short.planet, a, `salto corto se queda en ${a.name}`);
}

// Corriendo hacia el puente y saltando sobre él también se cruza.
for (const [a, b] of ROUTES.flatMap(([a, b]) => [[a, b], [b, a]])) {
  const goal = muzzle([a, b]), axis = new Vector3(0, 0, 1).cross(b.pos.clone().sub(a.pos)).normalize();
  const s = createPlayer(a, goal.clone().sub(a.pos).applyAxisAngle(axis, -0.6));
  s.cooldown = 99; // sin cometa
  const move = new Vector3(), ahead = () => move.addScaledVector(upOf(s), -move.dot(upOf(s))).normalize();
  for (let i = 0; i < 400 && s.pos.distanceTo(goal) > 0.8; i++) {
    move.subVectors(goal, s.pos);
    step(s, { move: ahead(), jumpHeld: false, jumpPressed: false }, DT, 0);
  }
  for (let i = 0; i < 10 / DT; i++) step(s, { move: ahead(), jumpHeld: true, jumpPressed: !i }, DT, 0);
  assert.equal(s.planet, b, `salto corriendo ${a.name} -> ${b.name}`);
}

// Dar más de una vuelta entera caminando sin despegarse.
for (const planet of PLANETS) {
  const s = createPlayer(planet, new Vector3(0, -1, 0));
  const dir = new Vector3(1, 0, 0);
  let t = quiet(s.pos);
  for (let i = 0; i < 9 / DT; i++) {
    const up = upOf(s);
    dir.addScaledVector(up, -dir.dot(up)).normalize();
    step(s, { move: dir, jumpHeld: false, jumpPressed: false }, DT, t);
    assert.ok(s.grounded && s.planet === planet, 'se despegó al caminar');
    assert.ok(Math.abs(altitude(s.pos, planet) - TUNE.half) < 1e-6);
  }
}

// El cometa no atraviesa ningún planeta, estén donde estén en sus órbitas.
for (let turn = 0; turn < 1200; turn += 10) {
  movePlanets(turn, createPlayer());
  for (let t = 0; t < 60; t += 0.1) {
    const c = cometAt(t);
    for (const p of PLANETS) assert.ok(altitude(c, p) > 2, `cometa demasiado cerca del ${p.name}`);
    const c2 = cometAt(t, 0, undefined, 1);
    for (const p of PLANETS) assert.ok(altitude(c2, p) > 2, `cometa 2 demasiado cerca del ${p.name} (${turn} s)`);
  }
}

movePlanets(0, createPlayer());

// Recorridos suaves: ninguna curva es una horquilla, pasan en paralelo al suelo por cada parada y van más despacio allí.
for (const [line, { path, length, stops, pace }] of COMETS.entries()) {
  const at = k => path.getPointAt((k / 400 + 1) % 1);
  for (let k = 0; k < 400; k++) {
    const turn = at(k).sub(at(k - 2)).angleTo(at(k + 2).sub(at(k)));
    assert.ok(length / 200 / turn > 6, `curva cerrada en el cometa ${line}`);
  }
  for (const { planet, pos } of stops) {
    let best = 0, t = 0;
    for (let k = 1; k < 400; k++) if (at(k).distanceTo(pos) < at(best).distanceTo(pos)) best = k;
    const slope = at(best + 1).sub(at(best - 1)).normalize().dot(pos.clone().sub(center(planet, pos)).normalize());
    assert.ok(Math.abs(slope) < 0.1, `el cometa ${line} no pasa a ras del ${planet.name}`);
    while (Math.abs(pace.at(t) - best / 400 * length) > 2) t += DT;
    assert.ok(pace.speed(t) < 22, `no frena en el ${planet.name}: ${pace.speed(t)}`);
  }
}

// Las órbitas lejanas no cambian los huecos ni alejan el agujero blanco, y te llevan.
{
  const white = SEA.pos.distanceTo(HOLES.white), pair = SEA.pos.distanceTo(VOLCANO.pos);
  for (const p of [SEA, VOLCANO, DONUT]) {
    movePlanets(0, createPlayer());
    const s = createPlayer(p), from = p.pos.clone();
    s.cooldown = 99;
    for (const clock = createClock(); clock.time < 10;) tick(clock, s, { move: none, jumpHeld: false, jumpPressed: false }, DT);
    assert.ok(p.pos.distanceTo(from) > 5, `el ${p.name} no se mueve`);
    assert.ok(s.grounded && s.planet === p, `el ${p.name} te dejó atrás`);
    assert.ok(Math.abs(SEA.pos.distanceTo(HOLES.white) - white) < 0.01 && Math.abs(SEA.pos.distanceTo(VOLCANO.pos) - pair) < 0.01);
  }
  movePlanets(0, createPlayer());
}

// El planeta que orbita te lleva con él y no cambia los huecos.
{
  const s = createPlayer(CHROME), from = CHROME.pos.clone();
  s.cooldown = 99;
  for (const clock = createClock(quiet(s.pos)); clock.time < 10;) tick(clock, s, { move: none, jumpHeld: false, jumpPressed: false }, DT);
  assert.ok(CHROME.pos.distanceTo(from) > 5, 'no se mueve');
  assert.ok(s.grounded && s.planet === CHROME, 'te dejó atrás');
  for (const [a, b] of [[GREEN, CHROME], [CHROME, MARBLE]]) assert.ok(Math.abs(a.pos.distanceTo(b.pos) - a.r - b.r - 60) < 7);
  movePlanets(0, createPlayer());
}

// Asteroide: desde el 1 te subes con un salto largo, te lleva por el vacío hasta el otro extremo y te bajas en el 4.
{
  movePlanets(0, createPlayer());
  const s = createPlayer(GREEN, ASTEROID.pos.clone());
  s.cooldown = 999;
  const clock = createClock();
  const go = (seconds, held) => {
    for (let i = 0; i < seconds / DT; i++) tick(clock, s, { move: none, jumpHeld: held, jumpPressed: held && !i }, DT);
  };
  go(6, true);
  assert.ok(s.grounded && s.planet === ASTEROID, `no subiste: ${s.planet.name}`);
  go(60 - clock.time, false); // media vuelta: el otro extremo
  assert.ok(s.grounded && s.planet === ASTEROID, 'el asteroide te dejó atrás');
  s.pos.copy(SEA.pos).sub(ASTEROID.pos).setLength(ASTEROID.r + TUNE.half).add(ASTEROID.pos);
  go(6, true);
  assert.equal(s.planet, SEA, 'no bajaste en el mar');
  movePlanets(0, createPlayer());
}

// Cañones: saltar en la boca te lleva hasta el otro planeta, en cualquier punto de las órbitas.
for (const cannon of CANNONS) for (let start = 0; start < 400; start += 25) {
  movePlanets(start, createPlayer());
  const s = createPlayer(cannon[0], muzzle(cannon).sub(cannon[0].pos));
  s.cooldown = 0;
  const clock = createClock();
  clock.time = start;
  for (let i = 0; i < 20 / DT; i++) {
    clock.comet = quiet(s.pos);
    tick(clock, s, { move: none, jumpHeld: false, jumpPressed: !i }, DT);
    if (!i) assert.ok(s.events.has('fired') && s.light, 'no disparó hecho luz');
    if (i && s.grounded) break;
  }
  assert.ok(s.grounded && s.planet === cannon[1], `del ${cannon[0].name} acabas en ${s.planet.name} (${start} s)`);
  assert.ok(s.impact < 30, `golpe ${s.impact}`);
  assert.ok(!s.light, 'sigues hecho luz en el suelo');
}
movePlanets(0, createPlayer());

// El asteroide nunca choca con un planeta.
for (let t = 0; t < 2400; t += 0.5) {
  movePlanets(t, createPlayer());
  for (const p of PLANETS) if (p !== ASTEROID) assert.ok(altitude(ASTEROID.pos, p) > ASTEROID.r + 3, `choca con el ${p.name} en ${t}`);
}
movePlanets(0, createPlayer());

// Pilotar: el cometa sale de la ruta, se carga, te lanza y luego vuelve solo.
{
  const s = createPlayer();
  s.riding = 1; s.grounded = false;
  const steer = new Vector3(0, 1, 0);
  let t = run(s, 3, { steer });
  assert.ok(cometPos(s, t).distanceTo(cometAt(t)) > 5, 'no se desvía');
  assert.ok(s.charge > 0.7, `carga ${s.charge}`);
  t = run(s, DT, { jumpPressed: true }, t);
  assert.ok(s.riding === null && s.flung && s.vel.length() > 25, `lanzamiento ${s.vel.length()}`);
  const away = createPlayer();
  away.flight = s.flight;
  run(away, 12, {}, t);
  assert.equal(away.flight, null, 'no volvió a su ruta');
}

// En el vacío no hay gravedad, y el cometa acaba recogiéndote y devolviéndote.
{
  const s = createPlayer();
  s.pos.set(30, 100, 0); s.grounded = false;
  let t = run(s, 2);
  assert.ok(s.pos.distanceTo(new Vector3(30, 100, 0)) < 1e-6 && s.adrift > 1.9, 'no flota');
  for (let i = 0; i < 20 && s.riding === null; i++) t = run(s, 0.5, {}, t);
  assert.notEqual(s.riding, null, 'el cometa no te recogió');
  run(s, 12, {}, t);
  assert.equal(s.flight, null, 'no te devolvió a la ruta');
}

// El agujero negro traga el cometa contigo.
{
  const s = createPlayer();
  s.riding = 1; s.grounded = false;
  let t = run(s, DT, { steer: new Vector3(0, 1, 0) });
  s.flight.pos.copy(HOLES.black).x += 20;
  s.flight.dir.set(-0.8, 0.6, 0);
  const seen = [];
  for (let i = 0; i < 600 && s.warp <= 0; i++, t += DT) seen.push(...step(s, { move: none, jumpHeld: false, jumpPressed: false }, DT, t).events);
  assert.ok(s.warp > 0 && s.riding === null, 'no te tragó');
  assert.deepEqual(seen, ['release', 'swallow'], 'eventos al tragarte');
  assert.ok(s.flight.pos.distanceTo(HOLES.white) < HOLES.rs + 8, 'el cometa no salió por el blanco');
}

// Desde el hueco del donut, un salto te lleva al otro lado.
{
  const donut = DONUT;
  const s = createPlayer(donut, new Vector3(1, 0, 0));
  const inward = new Vector3().subVectors(donut.pos, s.pos).projectOnPlane(donut.axis).normalize();
  s.pos.addScaledVector(inward, 2 * (donut.r + TUNE.half)); // cara interior del tubo
  s.cooldown = 99;
  const start = s.pos.clone();
  run(s, 3, { jumpPressed: true, jumpHeld: true });
  assert.ok(s.grounded && s.pos.distanceTo(start) > 10, `no cruzó: ${s.pos.distanceTo(start)}`);
}

// Ida y vuelta: esperar en la parada, saltar, agarrarse y soltarse al pasar por la otra.
for (const [from, landing, a, b] of [[MARBLE, [SEA, VOLCANO], 0, 1], [SEA, [GREEN, CHROME, MARBLE], 1, 0]]) {
  const s = createPlayer(from);
  let t = 0;
  while (!(cometAt(t + 0.25).distanceTo(STOPS[a]) < 1)) t += DT;
  t = run(s, 1, { jumpPressed: true, jumpHeld: true }, t);
  assert.notEqual(s.riding, null, `no agarró el cometa en el ${from.name}`);
  while (cometAt(t, s.riding).distanceTo(STOPS[b]) > 2) t = run(s, DT, {}, t);
  t = run(s, DT, { jumpPressed: true }, t);
  run(s, 4, {}, t);
  assert.ok(s.grounded && landing.includes(s.planet), `aterrizó en ${s.planet.name}`);
}

// Segundo cometa: del verde al morado y vuelta.
for (const [from, a, b, to] of [[GREEN, 0, 1, MARBLE], [MARBLE, 1, 0, GREEN]]) {
  movePlanets(0, createPlayer());
  const s = createPlayer(from, GREEN_STOPS[a].clone().sub(from.pos));
  let t = 0;
  while (!(cometAt(t + 0.25, 0, undefined, 1).distanceTo(GREEN_STOPS[a]) < 1)) t += DT;
  t = run(s, 1, { jumpPressed: true, jumpHeld: true }, t);
  assert.ok(s.riding !== null && s.line === 1, 'no agarró el segundo cometa');
  while (cometAt(t, s.riding, undefined, 1).distanceTo(GREEN_STOPS[b]) > 2) t = run(s, DT, {}, t);
  t = run(s, DT, { jumpPressed: true }, t);
  run(s, 6, {}, t);
  assert.ok(s.grounded && s.planet === to, `aterrizó en ${s.planet.name}, no en ${to.name}`);
}

// Parada: también te recoge a 2 unidades del aro, sin prisas.
for (const [p, stop] of [[MARBLE, STOPS[0]], [SEA, STOPS[1]], [DONUT, STOPS[2]]]) {
  const { r } = p, on = center(p, stop);
  const s = createPlayer(p);
  const up = stop.clone().sub(on).normalize(), side = new Vector3(1, 0, 0).projectOnPlane(up).normalize();
  s.pos.copy(on).addScaledVector(up, r).addScaledVector(side, 2);
  const c = center(p, s.pos);
  s.pos.sub(c).setLength(r + TUNE.half).add(c); // sobre el suelo, también en el tubo del donut
  let t = 0;
  while (!(cometAt(t + 0.25).distanceTo(stop) < 1)) t += DT;
  run(s, 1, { jumpPressed: true, jumpHeld: true }, t);
  assert.notEqual(s.riding, null, `no recoge junto al aro del ${p.name}`);
}

// Sin esperar: al llegar a una parada el cometa ya viene, aunque lo hubieras sacado de su ruta.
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
    assert.ok(clock.time < 3, `espera ${clock.time} s en el ${p.name}`);
  }
  movePlanets(0, createPlayer());
}

// Erupción: avisa antes, lanza al que se queda encima y no toca a los de otros planetas.
for (const [planet, launched] of [[BOOM.planet, true], [GREEN, false]]) {
  const s = createPlayer(planet), volcano = createVolcano();
  let t = 0, warned = 0;
  while (!volcano.update(t, s)) { if (volcano.slots[0].spot && volcano.slots[0].time < 0) warned += DT; t += DT; assert.ok(t < 20); }
  if (launched) assert.ok(warned > 1, `aviso de ${warned} s`);
  assert.equal(!s.grounded && s.vel.length() > 20, launched, 'empujón de la erupción');
}

// El agua y el fuego: las rocas que caen al mar y el surtidor que llega al volcán lanzan al que pillan.
for (const [planet, when] of [[SEA, 'rocas'], [VOLCANO, 'surtidor']]) {
  const volcano = createVolcano();
  const spot = () => when === 'rocas' ? new Vector3(0, 1, 0) : SEA.pos.clone().sub(VOLCANO.pos);
  const s = createPlayer(planet, spot()), far = createPlayer(GREEN);
  let launched = false;
  for (let t = 0; t < 2 * SPOUT.every && !launched; t += DT) {
    s.events.clear();
    far.events.clear();
    volcano.update(t, far);
    assert.equal(far.events.size, 0, 'el vapor se oye desde el verde');
  }
  const fresh = createVolcano();
  for (let t = 0; t < 2 * SPOUT.every && !launched; t += DT) {
    // Se coloca siempre donde va a caer: encima de la roca, o bajo el chorro.
    const aim = fresh.slots.find(slot => slot.fired && !slot.sunk)?.aim;
    const dir = when === 'rocas' ? aim ?? spot().normalize() : spot().normalize();
    s.pos.copy(planet.pos).addScaledVector(dir, planet.r + TUNE.half);
    s.vel.set(0, 0, 0);
    s.events.clear();
    fresh.update(t, s);
    launched = s.events.has('geyser');
    if (launched) assert.ok(s.vel.dot(dir) >= STEAM.push - 1e-6);
  }
  assert.ok(launched, `el vapor del ${planet.name} no lanza (${when})`);
}

// Modo vuelo: sin gravedad, subes y bajas a mano, no atraviesas el suelo y al apagarlo caes.
{
  const s = createPlayer();
  TUNE.fly = true;
  run(s, 1, { jumpHeld: true });
  const high = altitude(s.pos, GREEN);
  assert.ok(high > 10 && !s.grounded, `no sube: ${high}`);
  run(s, 1);
  const still = s.pos.clone();
  run(s, 1);
  assert.ok(s.pos.distanceTo(still) < 0.05, 'no se queda quieto en el aire');
  run(s, 4, { down: true });
  assert.ok(s.grounded && Math.abs(altitude(s.pos, GREEN) - TUNE.half) < 1e-6, 'no se posa');
  run(s, 1, { jumpHeld: true });
  TUNE.fly = false;
  run(s, 4);
  assert.ok(s.grounded && s.planet === GREEN, 'no cae al apagarlo');
}

// Al alcance del agujero negro: caes dentro, cruzas y sales por el blanco hasta el planeta rojo.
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
  assert.ok(Math.abs(warped - HOLES.warp) < 0.05, `túnel de ${warped} s`);
  assert.ok(out < HOLES.rs + 16, 'no salió por el agujero blanco');
  assert.ok(seen.includes('swallow') && seen.includes('spit'), `eventos: ${seen}`);
  assert.ok(s.grounded && s.planet === BOOM.planet, `no aterrizó en el volcán, sino en ${s.planet.name}`);
}

// Gravedad de Schwarzschild: órbita estable fuera de 3 rs, caída dentro, y la velocidad de escape escapa justo.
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
  assert.ok(lo > 48 && hi < 52, `órbita a 5 rs: ${lo} a ${hi}`);
  assert.ok(orbit(25, 0.99)[0] <= HOLES.rs, 'dentro de 3 rs no hay órbita estable');
  assert.ok(Math.abs(escape(HOLES.rs) ** 2 - 2 * HOLES.gm / HOLES.rs) < 1e-9);
  const s = createPlayer();
  s.pos.copy(HOLES.black).x += 11;
  assert.ok(clockRate(s) < 0.35, 'el tiempo no se frena junto al horizonte');
}

// Entres como entres en un agujero, acabas dentro o fuera: nadie se queda atrapado en órbita. Y en el blanco no se entra.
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
      if (s.warp <= 0) assert.ok(s.pos.distanceTo(hole) >= HOLES.rs, 'dentro del horizonte');
    }
    longest = Math.max(longest, t);
    if (s.warp > 0) swallowed++;
  }
  assert.ok(longest < 45, `atrapado ${longest} s`);
  assert.ok(hole === HOLES.black ? swallowed > 30 : swallowed === 0, `tragados: ${swallowed}`);
  if (process.env.VERBOSE) console.log({ swallowed, longest });
}

// Tacto: cima a 10, cae antes de lo que sube, y el salto y el impacto solo en su paso.
{
  const s = createPlayer();
  const t0 = quiet(s.pos);
  let peak = 0, top = 0, i = 0, jumps = 0;
  do {
    step(s, { move: none, jumpHeld: true, jumpPressed: !i }, DT, t0);
    assert.equal(s.events.has('jump'), i === 0);
    assert.equal(s.impact > 0, s.grounded, 'impact solo al aterrizar');
    const h = s.pos.distanceTo(s.planet.pos) - s.planet.r - TUNE.half;
    i++;
    if (h > peak) { peak = h; top = i; }
  } while (!s.grounded && i < 240);
  assert.ok(Math.abs(peak - 10) < 0.15, `cima ${peak}`);
  assert.ok(i - top < top * 0.85, `sube ${top} pasos, cae ${i - top}`);
  run(s, DT, {}, t0);
  assert.equal(s.impact, 0);
}

// Corriendo se salta igual de alto que parado, también en el planeta más pequeño.
{
  const s = createPlayer(MARBLE, new Vector3(0, -1, 0));
  s.cooldown = 99; // sin cometa
  const move = new Vector3(1, 0, 0);
  let peak = 0;
  for (let i = 0; i < 300; i++) {
    const up = upOf(s);
    move.addScaledVector(up, -move.dot(up)).normalize();
    step(s, { move, jumpHeld: true, jumpPressed: i === 60 }, DT, 0);
    peak = Math.max(peak, s.pos.distanceTo(s.planet.pos) - s.planet.r - TUNE.half);
  }
  assert.ok(Math.abs(peak - 10) < 0.15, `cima corriendo ${peak}`);
}

// Inercia al caminar: unos 0.2 s para alcanzar la velocidad y para frenar.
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
  for (const x of [go, stop]) assert.ok(Math.abs(x - 0.2) < 0.03, `inercia ${x} s`);
}

// El mar: un golpe se propaga como onda y luego se apaga, sin desbocarse.
{
  const sea = createSea(7);
  const hit = new Vector3(0, 1, 0), far = new Vector3(0, Math.cos(0.6), Math.sin(0.6));
  sea.poke(hit, 0.2, 1);
  sea.update(DT * 2);
  assert.ok(sea.heightAt(hit) < -0.1, 'el golpe hunde el agua');
  assert.equal(sea.heightAt(far), 0, 'la onda tarda en llegar');
  let reached = 0;
  for (let i = 0; i < 120; i++) { sea.update(1 / 60); reached = Math.max(reached, Math.abs(sea.heightAt(far))); }
  assert.ok(reached > 0.005, `la onda llega lejos: ${reached}`);
  for (let i = 0; i < 900; i++) sea.update(1 / 60);
  assert.ok(sea.height.every(h => Math.abs(h) < 0.02), 'el mar se calma');
}

// Neón: el centro de masas no se mueve, la separación va de a(1-e) a a(1+e) y el cubo va pegado a su bola.
{
  const [big, small] = NEON, { center: hub, a, e, period } = BINARY;
  const rider = createPlayer(big), mass = big.r ** 3 + small.r ** 3;
  let near = Infinity, far = 0;
  for (let t = 0; t <= 20 * period; t += DT) {
    movePlanets(t, rider);
    const com = big.pos.clone().multiplyScalar(big.r ** 3 / mass).addScaledVector(small.pos, small.r ** 3 / mass);
    assert.ok(com.distanceTo(hub) < 1e-6, 'centro de masas');
    const d = big.pos.distanceTo(small.pos);
    near = Math.min(near, d);
    far = Math.max(far, d);
  }
  assert.ok(Math.abs(near - a * (1 - e)) < 0.01 && Math.abs(far - a * (1 + e)) < 0.01, `elipse: ${near} ${far}`);
  assert.ok(Math.abs(altitude(rider.pos, big) - TUNE.half) < 1e-6, 'va con su bola');
  movePlanets(0, rider);
}

// La sombra y la pose del cubo.
{
  movePlanets(0, createPlayer());
  const s = createPlayer();
  assert.ok(shadowShows(s), 'sin sombra en el suelo');
  for (const state of [{ riding: 1 }, { adrift: 1 }]) assert.ok(!shadowShows({ ...s, ...state }), `sombra con ${Object.keys(state)}`);
  assert.ok(!shadowShows({ ...s, pos: HOLES.black.clone().add(new Vector3(15, 0, 0)) }), 'sombra cayendo al agujero');
  const cube = new Object3D(), look = { facing: new Vector3(0, 0, 1), squash: -0.4, bob: 0, riderUp: new Vector3(0, 1, 0), spin: 0 };
  cubePose(cube, s, look);
  assert.ok(Math.abs(cube.scale.x * cube.scale.y * cube.scale.z - 1) < 1e-9, 'aplastado cambia de volumen');
  assert.ok(Math.abs(altitude(cube.position, s.planet) - cube.scale.y * TUNE.half) < 1e-9, 'la base se despega del suelo');
}

console.log('OK: saltos, suelo, cometa, órbita, vacío, donut y mar');
