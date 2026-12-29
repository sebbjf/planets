import { PLANETS, HOLES, KILO, NOVA, TUNE, altitude, createPlayer, modeOf, startTde } from '../game/world.js';
import { createCinema } from '../render/cinema.js';

const SLIDERS = [
  ['speed', 'Walk speed', 3, 16, 0.5],
  ['jump', 'Jump', 8, 35, 0.1],
  ['gravity', 'Gravity', 5, 70, 1],
  ['dist', 'Camera distance', 6, 30, 0.5],
];
const CINEMA = [['off', 'Off'], ['auto', 'Automatic tour'], ['demo', 'Event demo'], ['manual', 'Manual']];
const TIMES = [[0, 'Paused'], [0.25, 'Slow (x0.25)'], [1, 'Normal'], [4, 'Fast (x4)']];
// Each event and the cinema shot that watches it.
const EVENTS = {
  supernova: ['supernova', player => { if (player.novas[0] >= NOVA.rebirth) player.novas[0] = 0; }],
  kilonova: ['neon', player => { if (player.merger.age === Infinity) Object.assign(player.merger, { hops: KILO.hops, age: 0 }); }],
  'black hole': ['black hole', player => teleport(player, 'hole')],
  'tidal disruption': ['black hole', startTde],
  eruption: ['volcano', (player, volcano) => volcano.erupt()],
};
const HELP = [
  ['Move', 'WASD / arrows, or the left half of the screen'],
  ['Jump', 'Space or the Jump button. Drag to look around'],
  ['Comet', 'Stand on a ring and jump as it passes'],
  ['Drift', 'Hold jump with a neighbour planet above you'],
  ['Cannon', 'Jump inside a small golden sun'],
  ['Supernova', 'Steer a comet into that sun'],
  ['Kilonova', 'Hop four times between the two neon balls'],
  ['Black hole', 'Ride a comet into it'],
  ['Disruption', 'Every five minutes the black hole tears the chrome planet apart. Ride it down, or watch from afar'],
  ['Steam', 'Stand where the spout or a volcano rock lands'],
];

function teleport(player, target) {
  if (target !== 'hole') {
    Object.assign(player, createPlayer(PLANETS[target]));
    return;
  }
  // Only the cube moves: whatever is going off elsewhere carries on.
  const { novas, merger, wrecked, tde } = player;
  Object.assign(player, createPlayer(), { grounded: false, novas, merger, wrecked, tde });
  player.pos.copy(HOLES.black).x += 30;
}
// Drops the cube between the camera and the black hole, far enough for the camera to catch up with it on the way down,
// and off the plane of the disk, which would sweep it into orbit.
function drop(player, view) {
  teleport(player, 'hole');
  player.pos.copy(HOLES.black).addScaledVector(view, 57).addScaledVector(HOLES.axis, 8 * (Math.sign(view.dot(HOLES.axis)) || 1));
  player.pos.sub(HOLES.black).setLength(58).add(HOLES.black);
}

export function createPanel(player, debug) {
  const option = (value, text, selected) => `<option value="${value}" ${selected ? 'selected' : ''}>${text}</option>`;
  const panel = document.createElement('details');
  panel.id = 'debug';
  panel.innerHTML = `<summary aria-label="Debug (P)" title="Debug (P)">•••</summary><div>
    <pre></pre>
    <label>Go to<select id="go">${option('', 'Choose…', true)}${PLANETS.map((p, i) => option(i, p.name)).join('')}${option('hole', 'black hole')}</select></label>
    <label>Event<select id="event">${option('', 'Choose…', true)}${Object.keys(EVENTS).map(name => option(name, name))}</select></label>
    <label>Time<select id="time">${TIMES.map(([v, text]) => option(v, text, v === 1)).join('')}</select></label>
    <label>Cinema<select id="cinema">${CINEMA.map(([v, text]) => option(v, text, v === 'off')).join('')}</select></label>
    <small>A/D or Space: next shot. Manual: drag to orbit, W/S zoom. H hides this panel.</small>
    <label class="check"><input type="checkbox" id="fly">Fly (space up, Shift down)</label>
    ${SLIDERS.map(([key, name, min, max, step]) =>
      `<label><span>${name}</span><b>${TUNE[key]}</b><input type="range" data-key="${key}" min="${min}" max="${max}" step="${step}" value="${TUNE[key]}"></label>`).join('')}
  </div>`;
  const help = document.createElement('details');
  help.id = 'help';
  help.innerHTML = `<summary aria-label="Help (?)" title="Help (?)">?</summary><div>
    ${HELP.map(([name, how]) => `<p><b>${name}</b><br>${how}</p>`).join('')}
  </div>`;
  const style = document.createElement('style');
  style.textContent = `
    :is(#debug, #help) { position:fixed; top:8px; left:8px; z-index:2; font-size:11px; color:#fffc; touch-action:auto }
    :is(#debug, #help) summary { list-style:none; width:max-content; padding:2px 8px; border-radius:6px; cursor:pointer; opacity:.35 }
    :is(#debug, #help) summary::-webkit-details-marker { display:none }
    :is(#debug, #help) summary:hover, :is(#debug, #help) summary:focus-visible, #debug[open] summary, #help[open] summary { opacity:1 }
    :is(#debug, #help) div { display:flex; flex-direction:column; gap:6px; width:190px; margin-top:4px; padding:10px; border-radius:8px; background:#14141ccc; box-sizing:border-box; max-height:calc(100dvh - 44px); overflow-y:auto }
    #help { left:auto; right:8px }
    #help summary { margin-left:auto }
    #help div { width:230px }
    #help p { margin:0; opacity:.8 }
    #help b { opacity:1; color:#fff }
    #debug pre { margin:0; font:inherit; opacity:.7 }
    #debug label { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:4px }
    #debug label.check { flex-wrap:nowrap; justify-content:flex-start; cursor:pointer }
    #debug b { font-weight:400; opacity:.6 }
    #debug input[type=range] { width:100%; margin:0; accent-color:#bbb }
    #debug select { width:130px; font:inherit; color:inherit; background:#14141c; border:1px solid #fff3; border-radius:6px }`;
  document.head.append(style);
  document.body.append(panel, help);

  const set = name => () => EVENTS[name][1](player, debug.volcano);
  // The supernova goes last: it shatters the planet that the disruption needs.
  debug.cinema = createCinema(player, [
    ['whole map', 5, () => teleport(player, 0)], // a fresh world on every loop
    ['chrome', 11.5, set('tidal disruption')], // along with the planet; the camera must leave it before it is torn
    ['black hole', 18.5],
    ['neon', 19, set('kilonova')],
    ['cube', 15, view => drop(player, view)], // down the black hole and out of the white one
    ['supernova', 3], // the camera gets there first
    ['supernova', 15, set('supernova')],
  ]);
  addEventListener('keydown', e => { if (e.code === 'KeyH' && !e.repeat && !e.ctrlKey && !e.metaKey) panel.hidden = help.hidden = !panel.hidden; });
  addEventListener('keydown', e => { if (e.key === '?' && !e.repeat) help.open = !help.open; });
  addEventListener('keydown', e => { if (e.code === 'KeyP' && !e.repeat && !e.ctrlKey && !e.metaKey) panel.open = !panel.open; });
  for (const menu of [panel, help]) {
    menu.addEventListener('pointerdown', e => e.stopPropagation());
    menu.querySelector('summary').addEventListener('click', e => e.currentTarget.blur());
  }
  panel.addEventListener('input', ({ target }) => {
    if (target.type !== 'range') return;
    TUNE[target.dataset.key] = Number(target.value);
    target.previousElementSibling.textContent = target.value;
  });
  panel.addEventListener('change', ({ target }) => {
    if (target.id === 'cinema') debug.cinema.mode = target.value;
    if (target.id === 'fly') TUNE.fly = target.checked;
    if (target.id === 'time') debug.timeScale = Number(target.value);
    if (target.id === 'event') {
      const [shot, start] = EVENTS[target.value];
      start(player, debug.volcano);
      debug.cinema.show(shot);
      panel.querySelector('#cinema').value = 'manual';
      target.value = '';
    }
    if (target.id === 'go') {
      teleport(player, target.value);
      target.value = '';
    }
    target.blur();
  });

  let frames = 0, since = performance.now();
  const readout = panel.querySelector('pre');
  const tick = now => {
    frames++;
    if (now - since >= 500) {
      if (panel.open) {
        readout.textContent = [
          `fps      ${Math.round(frames * 1000 / (now - since))}`,
          `planet   ${player.planet.name}`,
          ...(debug.cinema.active ? [`shot     ${debug.cinema.shot}`] : []),
          `state    ${player.grounded ? 'grounded' : modeOf(player) === 'walk' ? 'air' : modeOf(player)}`,
          `speed    ${player.vel.length().toFixed(1)}`,
          `altitude ${(altitude(player.pos, player.planet) - TUNE.half).toFixed(1)}`,
        ].join('\n');
      }
      frames = 0;
      since = now;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
