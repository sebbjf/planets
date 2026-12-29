import { Vector3 } from 'three';
import { BINARY, CANNONS, HOLES, NEON, PLANETS, cometPos, sunAt } from '../game/world.js';

const SHOT = 14, BLEND = { auto: 9, manual: 2.5, demo: 4 }, FOV = 50;
const FADE = 0.8, DRIFT = 0.07, ARC = 0.25, FLOAT = 0.025;

// Zero speed and acceleration at both ends, so a transition never starts or stops with a tug.
const smooth = k => { const x = Math.min(1, Math.max(0, k)); return x * x * x * (x * (x * 6 - 15) + 10); };

// `script` is the demo: [shot, seconds, what to set off as it starts], played in a loop that fades through black.
export function createCinema(player, script) {
  const fixed = (name, pos, dist) => ({ name, dist, at: out => out.copy(pos) });
  const shots = [
    fixed('whole map', new Vector3(90, 40, 40), 320),
    { name: 'cube', dist: 11, at: out => out.copy(player.pos) },
    ...PLANETS.filter(p => !NEON.includes(p)).map(p => fixed(p.name, p.pos, p.ring ? 42 : p.r * 4.5)),
    fixed('neon', BINARY.center, 65),
    { name: 'supernova', dist: 120, at: out => sunAt(CANNONS[0], out) },
    ...[0, 1].map(line => ({ name: `comet ${line + 1}`, dist: 22, at: (out, t) => cometPos(player, t, 0, out, line) })),
    fixed('black hole', HOLES.black, 130),
    fixed('white hole', HOLES.white, 90),
  ];
  const screen = document.getElementById('screen');
  const pos = new Vector3(), look = new Vector3(), at = new Vector3();
  const startLook = new Vector3(), startUp = new Vector3(), UP = new Vector3(0, 1, 0), view = new Vector3();
  let mode = 'off', beat = 0, index = 0, age = 0, clock = 0, yaw = 0, pitch = 0.35, startFov = FOV, startFar = 14, entering = true;
  // Every shot still fading in, oldest first. Each one stays live, so skipping mid-way bends the path instead of cutting it.
  let layers = [];

  const go = i => {
    index = (i + shots.length) % shots.length;
    age = 0;
    layers.push({ shot: shots[index], age: 0, blend: BLEND[mode], zoom: mode === 'auto' ? 1.2 : 1 });
  };
  const named = name => shots.findIndex(shot => shot.name === name);
  const play = i => {
    beat = i % script.length;
    const [name, , start] = script[beat];
    start?.(view);
    // Two beats in a row on the same shot: the camera stays put.
    if (i > 0 && shots[index].name === name) age = 0;
    else go(named(name));
  };
  addEventListener('keydown', e => {
    if (mode === 'off' || mode === 'demo' || e.repeat) return;
    if (e.code === 'KeyD' || e.code === 'ArrowRight' || e.code === 'Space') go(index + 1);
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') go(index - 1);
  });

  return {
    get active() { return mode !== 'off'; },
    get shot() { return shots[index].name; },
    // Goes straight to a shot by name, in manual mode.
    show(name) {
      if (mode === 'off') {
        layers = [];
        entering = true;
      }
      mode = 'manual';
      screen.style.opacity = 1;
      go(named(name));
    },
    set mode(value) {
      if (mode === 'off') {
        layers = [];
        entering = true;
      }
      mode = value;
      screen.style.opacity = 1;
      if (mode === 'demo') play(0);
      else if (mode !== 'off' && !layers.length) go(0);
    },
    // `worldDt` is the time that went by in the world, which the panel can slow down or stop: the demo follows it.
    update(camera, input, dt, cometTime, worldDt = dt) {
      if (entering) {
        entering = false;
        clock = 0;
        camera.getWorldDirection(view).negate();
        startLook.copy(camera.position).addScaledVector(view, -startFar);
        startUp.copy(camera.up);
        startFov = camera.fov;
        // Carry on from the angle the game camera was looking from, so entering never swings around.
        yaw = Math.atan2(view.x, view.z);
        pitch = Math.asin(Math.min(0.96, Math.max(-0.96, view.y)));
      }
      clock += dt;
      age += mode === 'demo' ? worldDt : dt;
      const auto = mode === 'auto' || mode === 'demo';
      if (auto) {
        if (mode === 'demo') {
          if (age > script[beat][1]) play(beat + 1);
          const left = beat === 0 ? age : beat === script.length - 1 ? script[beat][1] - age : FADE;
          screen.style.opacity = Math.min(1, Math.max(0, left / FADE));
        } else if (age > SHOT) go(index + 1);
        yaw += DRIFT * dt;
        pitch += (0.3 + 0.22 * Math.sin(clock * 0.11) - pitch) * (1 - Math.exp(-0.5 * dt));
        for (const layer of layers) {
          const dolly = 1.2 - 0.3 * smooth(layer.age / (SHOT + BLEND.auto));
          layer.zoom += (dolly - layer.zoom) * (1 - Math.exp(-dt));
        }
      } else {
        yaw -= input.dragX * 0.006;
        pitch = Math.min(1.3, Math.max(-1.3, pitch + input.dragY * 0.005));
        const top = layers.at(-1);
        top.zoom = Math.min(3, Math.max(0.35, top.zoom * Math.exp(-input.y * dt)));
      }
      input.dragX = input.dragY = 0;

      // Every shot is seen from the same angle, so travelling between them only slides and zooms, never whips round.
      view.set(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw));
      look.copy(startLook);
      let far = startFar, fov = startFov, done = -1;
      layers.forEach((layer, i) => {
        layer.age += dt;
        const k = layer.age / layer.blend, ease = smooth(k);
        const { shot, zoom } = layer;
        shot.at(at, cometTime);
        const pullBack = ARC * Math.sin(Math.PI * ease) * look.distanceTo(at);
        far += (shot.dist * zoom - far) * ease + pullBack;
        look.lerp(at, ease);
        fov += (FOV - fov) * ease;
        if (k >= 1) done = i;
      });
      // A fully faded-in shot hides everything under it.
      if (done > 0) layers = layers.slice(done);

      pos.copy(look).addScaledVector(view, far);

      // The float: a slow sway that never repeats in step, sized to the shot.
      const sway = FLOAT * far * smooth(clock / 3);
      pos.x += sway * Math.sin(clock * 0.37);
      pos.y += sway * Math.sin(clock * 0.53 + 2);
      pos.z += sway * Math.sin(clock * 0.29 + 4);

      camera.position.copy(pos);
      camera.up.copy(startUp).lerp(UP, smooth(clock / 4)).normalize();
      camera.lookAt(look);
      camera.fov = fov;
      camera.updateProjectionMatrix();
    },
  };
}
