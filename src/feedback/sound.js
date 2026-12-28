import { PLANETS } from '../game/world.js';
const VOLUME = 0.35;
const SAMPLES = 1.6;
const STEPS = { green: 'grass', chrome: 'metal', marble: 'stone', asteroid: 'stone', sea: 'water', volcano: 'ash', donut: 'soft', 'pink neon': 'neon', 'blue neon': 'neon' };
const FILES = import.meta.glob('./sfx/*.mp3', { eager: true, query: '?url', import: 'default' });
const buffers = {}, last = {};
const COMET = { base: 0.005, near: 0.12, range: 30 };

let airs, rush;

const Context = window.AudioContext || window.webkitAudioContext;
let ctx, master, noiseBuffer, comet, whine, abyss, scream, hum;

function init() {
  ctx = new Context();
  master = ctx.createGain();
  master.gain.value = VOLUME;
  master.connect(ctx.destination);

  for (const [path, url] of Object.entries(FILES)) {
    const name = path.match(/([a-z_]+)_\d+\.mp3$/)[1];
    fetch(url).then((r) => r.arrayBuffer()).then((data) => ctx.decodeAudioData(data))
      .then((buffer) => (buffers[name] ??= []).push(buffer))
      .catch((error) => console.warn('sound failed to load', path, error));
  }

  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0, v = 0; i < data.length; i++) data[i] = i % 4 ? v : (v = Math.random() * 2 - 1);

  const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), depth = ctx.createGain();
  src.buffer = noiseBuffer;
  src.loop = true;
  band.type = 'bandpass';
  band.frequency.value = 1500;
  band.Q.value = 6;
  lfo.frequency.value = 5;
  depth.gain.value = 500;
  comet = ctx.createGain();
  comet.gain.value = 0;
  lfo.connect(depth).connect(band.frequency);
  src.connect(band).connect(comet).connect(master);
  whine = band.frequency;
  src.start();
  lfo.start();

  const drone = (type, freqs, cutoff) => {
    const gain = ctx.createGain(), filter = ctx.createBiquadFilter();
    gain.gain.value = 0;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = f;
      osc.connect(filter);
      osc.start();
    }
    filter.connect(gain).connect(master);
    return gain;
  };
  const loop = (type, hz, q, rate) => {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = noiseBuffer;
    src.loop = true;
    src.playbackRate.value = rate;
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = q;
    gain.gain.value = 0;
    src.connect(filter).connect(gain);
    src.start();
    return { filter, gain };
  };
  airs = PLANETS.map(({ air: [type, hz, q, , swell] }, i) => {
    const air = loop(type, hz, q, 0.7 + i * 0.09), wave = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = swell;
    depth.gain.value = 0.6;
    lfo.connect(depth).connect(wave.gain);
    lfo.start();
    air.gain.connect(wave).connect(master);
    return air.gain;
  });
  rush = loop('bandpass', 600, 1.5, 1);
  rush.gain.connect(master);

  abyss = drone('sawtooth', [36, 38.5, 54], 220);
  scream = drone('square', [932, 988, 1397], 3000);
  hum = { osc: ctx.createOscillator(), gain: ctx.createGain() };
  hum.osc.type = 'triangle';
  hum.gain.gain.value = 0;
  hum.osc.connect(hum.gain).connect(master);
  hum.osc.start();
}

function unlock() {
  try {
    if (!ctx) init();
    if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
  } catch {  }
}
if (Context) {
  for (const type of ['keydown', 'pointerdown', 'pointerup']) addEventListener(type, unlock, true);
  document.addEventListener('visibilitychange', () => {
    if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
  });
}

const ready = () => ctx?.state === 'running';

function play(name, vol = 1) {
  const list = buffers[name];
  if (!ready() || !list) return;
  let i = Math.floor(Math.random() * list.length);
  if (i === last[name]) i = (i + 1) % list.length;
  last[name] = i;
  const src = ctx.createBufferSource(), gain = ctx.createGain();
  src.buffer = list[i];
  gain.gain.value = vol * SAMPLES;
  src.connect(gain).connect(master);
  src.start();
}

export const sfx = {
  jump() { play('jump'); },
  step(planet) { play(`step_${STEPS[planet.name]}`); },
  air(planet, near, speed) {
    if (!ready()) return;
    airs.forEach((gain, i) => gain.gain.setTargetAtTime(PLANETS[i] === planet ? planet.air[3] * near : 0, ctx.currentTime, 0.4));
    const k = Math.min(1, Math.max(0, (speed - 12) / 28));
    rush.gain.gain.setTargetAtTime(0.25 * k, ctx.currentTime, 0.15);
    rush.filter.frequency.setTargetAtTime(400 + 1400 * k, ctx.currentTime, 0.15);
  },
  pad() { play('pad'); },
  depart() { play('depart'); },
  land(k) { play(k < 0.5 ? 'land_soft' : 'land_hard', 0.6 + 0.4 * k); },
  grab() { play('grab'); },
  release() { play('release'); },
  boom(distance) {
    const near = 1 - distance / 40;
    if (near > 0) play('boom', near * near);
  },
  hiss() { play('hiss'); },
  rumble(k) { play('rumble', 0.3 + 0.7 * k); },
  warp(dur) {
    if (!ready()) return;
    play('warp');
    for (let at = 0.3, gap = 0.95; at < dur * 0.9; at += gap, gap *= 0.85) setTimeout(() => this.heart(0.5 + 0.5 * at / dur), at * 1000);
  },
  heart(k) { play('heart', k); },
  blast() { play('blast'); },
  nova() {
    play('blast');
    play('boom');
    for (const [name, vol, at] of [['boom', 0.8, 250], ['rumble', 1, 500], ['rumble', 0.6, 900]]) setTimeout(() => play(name, vol), at);
  },
  // The gravitational wave of the two neons, raised to what we can hear.
  chirp(rate, strain) {
    if (!ready()) return;
    if (strain > 0) hum.osc.frequency.setTargetAtTime(12 * rate, ctx.currentTime, 0.03);
    hum.gain.gain.setTargetAtTime(0.5 * strain, ctx.currentTime, 0.05);
  },
  dread(black, white) {
    if (!ready()) return;
    abyss.gain.setTargetAtTime(0.7 * black * black, ctx.currentTime, 0.2);
    scream.gain.setTargetAtTime(0.12 * white ** 3, ctx.currentTime, 0.1);
  },
  comet(distance, charge = 0) {
    if (!ready()) return;
    whine.setTargetAtTime(1500 + 2500 * charge, ctx.currentTime, 0.1);
    const near = Math.max(0, 1 - distance / COMET.range);
    comet.gain.setTargetAtTime(COMET.base + COMET.near * near * near, ctx.currentTime, 0.1);
  },
};
