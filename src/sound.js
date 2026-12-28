import { PLANETS } from './world.js';
// Sonido sintetizado al estilo SNES: sin archivos y sin música. Cada planeta tiene su aire; en el vacío, silencio. No hace nada hasta que tocas algo.
const VOLUME = 0.35; // volumen general
const COMET = { base: 0.005, near: 0.12, range: 30 }; // zumbido del cometa: lejos, cerca y alcance

let airs, rush;

const Context = window.AudioContext || window.webkitAudioContext;
let ctx, master, noiseBuffer, comet, whine, abyss, scream;

function init() {
  ctx = new Context();
  master = ctx.createGain();
  master.gain.value = VOLUME;
  master.connect(ctx.destination);

  // Ruido con cada muestra repetida: suena granulado, como de consola.
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0, v = 0; i < data.length; i++) data[i] = i % 4 ? v : (v = Math.random() * 2 - 1);

  // Cometa: ruido en bucle por un filtro estrecho que ondula.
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

  // Dos zumbidos continuos, callados hasta que te acercas: uno grave y desafinado, otro agudo y disonante.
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
}

// Los navegadores solo dejan sonar a partir de un gesto (en móvil cuenta al levantar el dedo).
function unlock() {
  try {
    if (!ctx) init();
    if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
  } catch { /* sin WebAudio se juega en silencio */ }
}
if (Context) {
  for (const type of ['keydown', 'pointerdown', 'pointerup']) addEventListener(type, unlock, true);
  document.addEventListener('visibilitychange', () => {
    if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
  });
}

const ready = () => ctx?.state === 'running';

// Conecta "src" al volumen general con una envolvente que se apaga en "dur" segundos.
function voice(src, vol, dur, filter) {
  const t = ctx.currentTime, gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  (filter ? src.connect(filter) : src).connect(gain).connect(master);
  src.start(t);
  src.stop(t + dur);
}

// Nota que se desliza de "from" a "to" Hz.
function tone(type, from, to, dur, vol) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + dur);
  voice(osc, vol, dur);
}

// Golpe de ruido filtrado por debajo de "cutoff" Hz.
function noise(cutoff, dur, vol) {
  const src = ctx.createBufferSource(), low = ctx.createBiquadFilter();
  src.buffer = noiseBuffer;
  low.type = 'lowpass';
  low.frequency.value = cutoff;
  voice(src, vol, dur, low);
}

let foot = 0;
export const sfx = {
  jump() { if (ready()) tone('square', 220, 520, 0.14, 0.18); },
  step(planet) { if (ready()) noise(planet.air[5] * ((foot ^= 1) ? 1 : 0.8), 0.05, 0.12); },
  // "near": cuánto te envuelve el planeta (0 en el vacío). "speed": lo que silba el aire al volar.
  air(planet, near, speed) {
    if (!ready()) return;
    airs.forEach((gain, i) => gain.gain.setTargetAtTime(PLANETS[i] === planet ? planet.air[3] * near : 0, ctx.currentTime, 0.4));
    const k = Math.min(1, Math.max(0, (speed - 12) / 28));
    rush.gain.gain.setTargetAtTime(0.25 * k, ctx.currentTime, 0.15);
    rush.filter.frequency.setTargetAtTime(400 + 1400 * k, ctx.currentTime, 0.15);
  },
  pad() { if (ready()) { tone('sine', 520, 780, 0.25, 0.25); tone('triangle', 780, 1170, 0.4, 0.15); } },
  depart() { if (ready()) { tone('sine', 200, 900, 0.9, 0.25); noise(1500, 0.6, 0.12); } },
  land(k) { // k: 0 suave, 1 fuerte
    if (!ready()) return;
    tone('triangle', 160, 45, 0.18, 0.25 + 0.55 * k);
    noise(600, 0.1, 0.1 + 0.3 * k);
  },
  grab() { if (ready()) { tone('square', 440, 880, 0.1, 0.15); tone('triangle', 660, 1320, 0.25, 0.3); } },
  release() { if (ready()) { tone('square', 700, 250, 0.16, 0.15); noise(2500, 0.2, 0.15); } },
  boom(distance) {
    const near = 1 - distance / 40;
    if (!ready() || near <= 0) return;
    tone('triangle', 110, 30, 0.45, 0.6 * near * near);
    noise(900, 0.5, 0.5 * near * near);
  },
  // Vapor: un siseo agudo que se apaga.
  hiss() {
    if (!ready()) return;
    const src = ctx.createBufferSource(), high = ctx.createBiquadFilter();
    src.buffer = noiseBuffer;
    high.type = 'highpass';
    high.frequency.value = 2500;
    voice(src, 0.22, 0.9, high);
  },
  rumble(k) { if (ready()) noise(120 + 200 * k, 0.3, 0.15 + 0.4 * k); },
  warp(dur) {
    if (!ready()) return;
    // Dos graves desafinados que baten, y un chirrido que crece hasta cortarse de golpe.
    const t = ctx.currentTime;
    for (const [type, from, to, vol] of [['sawtooth', 38, 58, 0.22], ['sawtooth', 41, 66, 0.22], ['square', 190, 1700, 0.07], ['triangle', 900, 45, 0.2]]) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + dur);
      gain.gain.setValueAtTime(vol * 0.2, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + dur * 0.92);
      gain.gain.linearRampToValueAtTime(0, t + dur * 0.95);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + dur);
    }
    for (let at = 0.3, gap = 0.95; at < dur * 0.9; at += gap, gap *= 0.85) setTimeout(() => this.heart(0.5 + 0.5 * at / dur), at * 1000);
  },
  heart(k) { // dos golpes: pum-pum
    if (!ready()) return;
    tone('sine', 90, 35, 0.16, 0.9 * k);
    setTimeout(() => ready() && tone('sine', 70, 30, 0.14, 0.6 * k), 170);
  },
  blast() { if (ready()) { noise(5000, 1.4, 0.9); tone('sawtooth', 500, 25, 1.4, 0.6); } },
  dread(black, white) {
    if (!ready()) return;
    abyss.gain.setTargetAtTime(0.7 * black * black, ctx.currentTime, 0.2);
    scream.gain.setTargetAtTime(0.12 * white ** 3, ctx.currentTime, 0.1);
  },
  comet(distance, charge = 0) {
    if (!ready()) return;
    whine.setTargetAtTime(1500 + 2500 * charge, ctx.currentTime, 0.1); // el tirachinas sube de tono
    const near = Math.max(0, 1 - distance / COMET.range);
    comet.gain.setTargetAtTime(COMET.base + COMET.near * near * near, ctx.currentTime, 0.1);
  },
};
