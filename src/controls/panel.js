import { PLANETS, HOLES, TUNE, altitude, createPlayer, modeOf } from '../game/world.js';
import { createCinema } from '../render/cinema.js';

const SLIDERS = [
  ['speed', 'Walk speed', 3, 16, 0.5],
  ['jump', 'Jump', 8, 35, 0.1],
  ['gravity', 'Gravity', 5, 70, 1],
  ['dist', 'Camera distance', 6, 30, 0.5],
];
const CINEMA = [['off', 'Off'], ['auto', 'Automatic tour'], ['manual', 'Manual']];
const TIMES = [[0, 'Paused'], [0.25, 'Slow (x0.25)'], [1, 'Normal'], [4, 'Fast (x4)']];

function teleport(player, target) {
  if (target !== 'hole') {
    Object.assign(player, createPlayer(PLANETS[target]));
    return;
  }
  Object.assign(player, createPlayer(), { grounded: false });
  player.pos.copy(HOLES.black).x += 30;
}

export function createPanel(player, debug) {
  const option = (value, text, selected) => `<option value="${value}" ${selected ? 'selected' : ''}>${text}</option>`;
  const panel = document.createElement('details');
  panel.id = 'debug';
  panel.innerHTML = `<summary aria-label="Debug (P)" title="Debug (P)">•••</summary><div>
    <pre></pre>
    <label>Go to<select id="go">${option('', 'Choose…', true)}${PLANETS.map((p, i) => option(i, p.name)).join('')}${option('hole', 'black hole')}</select></label>
    <label>Time<select id="time">${TIMES.map(([v, text]) => option(v, text, v === 1)).join('')}</select></label>
    <label>Cinema<select id="cinema">${CINEMA.map(([v, text]) => option(v, text, v === 'off')).join('')}</select></label>
    <small>A/D or Space: next shot. Manual: drag to orbit, W/S zoom. H hides this panel.</small>
    <label class="check"><input type="checkbox" id="fly">Fly (space up, Shift down)</label>
    ${SLIDERS.map(([key, name, min, max, step]) =>
      `<label><span>${name}</span><b>${TUNE[key]}</b><input type="range" data-key="${key}" min="${min}" max="${max}" step="${step}" value="${TUNE[key]}"></label>`).join('')}
  </div>`;
  const style = document.createElement('style');
  style.textContent = `
    #debug { position:fixed; top:8px; left:8px; z-index:2; font-size:11px; color:#fffc; touch-action:auto }
    #debug summary { list-style:none; width:max-content; padding:2px 8px; border-radius:6px; cursor:pointer; opacity:.35 }
    #debug summary::-webkit-details-marker { display:none }
    #debug summary:hover, #debug summary:focus-visible, #debug[open] summary { opacity:1 }
    #debug div { display:flex; flex-direction:column; gap:6px; width:190px; margin-top:4px; padding:10px; border-radius:8px; background:#14141ccc; box-sizing:border-box; max-height:calc(100dvh - 44px); overflow-y:auto }
    #debug pre { margin:0; font:inherit; opacity:.7 }
    #debug label { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:4px }
    #debug label.check { flex-wrap:nowrap; justify-content:flex-start; cursor:pointer }
    #debug b { font-weight:400; opacity:.6 }
    #debug input[type=range] { width:100%; margin:0; accent-color:#bbb }
    #debug select { width:130px; font:inherit; color:inherit; background:#14141c; border:1px solid #fff3; border-radius:6px }`;
  document.head.append(style);
  document.body.append(panel);

  debug.cinema = createCinema(player);
  addEventListener('keydown', e => { if (e.code === 'KeyH' && !e.repeat && !e.ctrlKey && !e.metaKey) panel.hidden = !panel.hidden; });
  addEventListener('keydown', e => { if (e.code === 'KeyP' && !e.repeat && !e.ctrlKey && !e.metaKey) panel.open = !panel.open; });
  panel.addEventListener('pointerdown', e => e.stopPropagation());
  panel.addEventListener('input', ({ target }) => {
    if (target.type !== 'range') return;
    TUNE[target.dataset.key] = Number(target.value);
    target.previousElementSibling.textContent = target.value;
  });
  panel.addEventListener('change', ({ target }) => {
    if (target.id === 'cinema') debug.cinema.mode = target.value;
    if (target.id === 'fly') TUNE.fly = target.checked;
    if (target.id === 'time') debug.timeScale = Number(target.value);
    if (target.id === 'go') {
      teleport(player, target.value);
      target.value = '';
    }
    target.blur();
  });
  panel.querySelector('summary').addEventListener('click', e => e.currentTarget.blur());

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
