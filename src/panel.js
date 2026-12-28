// Ajustes del tacto, para probar mientras juegas. Se abre con la tecla P o el punto de la esquina. Solo en desarrollo.
import { TUNE } from './world.js';

const CONTROLS = [ // clave de TUNE, nombre, mínimo, máximo, paso
  ['speed', 'Velocidad', 3, 16, 0.5],
  ['accel', 'Aceleración y frenada', 10, 120, 5],
  ['jump', 'Salto', 8, 35, 0.1],
  ['gravity', 'Gravedad', 5, 70, 1],
  ['release', 'Gravedad al soltar', 1, 5, 0.1],
  ['fall', 'Peso al caer', 1, 3, 0.1],
  ['hang', 'Gravedad en la cima', 0.1, 1, 0.05],
  ['hangSpeed', 'Margen de flote', 0, 8, 0.1],
  ['maxFall', 'Caída máxima', 10, 50, 1],
  ['airAccel', 'Control en el aire', 0, 80, 1],
  ['dist', 'Distancia de cámara', 6, 30, 0.5],
  ['flySpeed', 'Velocidad de vuelo', 10, 80, 1],
];
const initial = { ...TUNE };

const panel = document.createElement('details');
panel.id = 'tune';
panel.innerHTML = '<summary aria-label="Ajustes (P)" title="Ajustes (P)">•••</summary><div><label class="check"><input type="checkbox" id="fly">Volar (espacio sube, Mayús baja)</label>' + CONTROLS.map(([key, name, min, max, step]) =>
  `<label><span>${name}</span><b></b><input type="range" data-key="${key}" min="${min}" max="${max}" step="${step}"></label>`).join('') +
  '<button id="copy">Copiar</button><button id="reset">Restaurar</button><output></output></div>';
const style = document.createElement('style');
style.textContent = `
  #tune { position:fixed; top:8px; left:8px; z-index:2; font-size:11px; color:#fffc; touch-action:auto }
  #tune summary { list-style:none; width:max-content; padding:2px 8px; border-radius:6px; cursor:pointer; opacity:.35 }
  #tune summary::-webkit-details-marker { display:none }
  #tune summary:hover, #tune summary:focus-visible, #tune[open] summary { opacity:1 }
  #tune div { display:flex; flex-wrap:wrap; gap:6px; width:180px; margin-top:4px; padding:10px; border-radius:8px; background:#14141ccc; box-sizing:border-box; max-height:calc(100dvh - 44px); overflow-y:auto }
  #tune label { display:flex; flex-wrap:wrap; justify-content:space-between; width:100% }
  #tune label.check { flex-wrap:nowrap; justify-content:flex-start; align-items:center; gap:6px; cursor:pointer }
  #tune label.check input { width:auto; margin:0 }
  #tune b { font-weight:400; opacity:.6 }
  #tune input { width:100%; margin:2px 0 0; accent-color:#bbb }
  #tune button { font:inherit; color:inherit; background:none; border:1px solid #fff3; border-radius:6px; padding:3px 8px; cursor:pointer }
  #tune output { width:100%; user-select:text }
  #tune output:empty { display:none }`;
document.head.append(style);
document.body.append(panel);

const sliders = [...panel.querySelectorAll('input[type=range]')];
const flying = panel.querySelector('#fly');
const show = s => s.previousElementSibling.textContent = s.value;
const load = () => { flying.checked = TUNE.fly; sliders.forEach(s => { s.value = TUNE[s.dataset.key]; show(s); }); };
load();

addEventListener('keydown', e => { if (e.code === 'KeyP' && !e.repeat && !e.ctrlKey && !e.metaKey) panel.open = !panel.open; });
panel.addEventListener('pointerdown', e => e.stopPropagation()); // arrastrar aquí no gira la cámara
panel.addEventListener('input', e => {
  if (e.target === flying) { TUNE.fly = flying.checked; return; }
  TUNE[e.target.dataset.key] = Number(e.target.value);
  show(e.target);
});
panel.addEventListener('change', e => e.target.blur()); // el teclado vuelve al juego
panel.querySelector('summary').addEventListener('click', e => e.currentTarget.blur());
panel.querySelector('#reset').onclick = e => { Object.assign(TUNE, initial); load(); e.target.blur(); };
panel.querySelector('#copy').onclick = e => {
  const text = CONTROLS.map(([key]) => `${key}: ${TUNE[key]}`).join(', ');
  panel.querySelector('output').textContent = text; // a la vista por si el portapapeles falla
  navigator.clipboard?.writeText(text).catch(() => {});
  e.target.blur();
};
