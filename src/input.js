// Teclado, ratón y táctil reunidos en un solo objeto.
export const input = { x: 0, y: 0, jumpHeld: false, jumpPressed: false, down: false, dragX: 0, dragY: 0, lastDrag: -Infinity };

const keys = new Set();
const touch = { x: 0, y: 0, jump: false };
const RADIUS = 50;
let stickId = null, dragId = null, origin, last;

const sync = () => {
  const has = (...c) => c.some(k => keys.has(k));
  input.x = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft') || touch.x;
  input.y = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown') || touch.y;
  input.jumpHeld = has('Space') || touch.jump;
  input.down = has('ShiftLeft', 'ShiftRight'); // solo en modo vuelo
};

addEventListener('keydown', e => {
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.code === 'Space' && !e.repeat) input.jumpPressed = true;
  keys.add(e.code); sync();
});
addEventListener('keyup', e => { keys.delete(e.code); sync(); });

const jump = document.getElementById('jump');
const release = () => { touch.jump = false; sync(); };
jump.addEventListener('pointerdown', e => {
  e.stopPropagation();
  jump.setPointerCapture(e.pointerId);
  touch.jump = input.jumpPressed = true; sync();
});
jump.addEventListener('pointerup', release);
jump.addEventListener('pointercancel', release);

// Táctil: mitad izquierda = joystick, mitad derecha = cámara. Ratón: arrastrar = cámara.
const stick = document.getElementById('stick');
addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' && e.clientX < innerWidth / 2 && stickId === null) {
    stickId = e.pointerId;
    origin = { x: e.clientX, y: e.clientY };
    stick.hidden = false;
    stick.style.left = `${origin.x}px`; stick.style.top = `${origin.y}px`;
    stick.firstChild.style.transform = '';
  } else if (dragId === null) {
    dragId = e.pointerId;
    last = { x: e.clientX, y: e.clientY };
  }
});
addEventListener('pointermove', e => {
  if (e.pointerId === stickId) {
    let dx = (e.clientX - origin.x) / RADIUS, dy = (e.clientY - origin.y) / RADIUS;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    stick.firstChild.style.transform = `translate(${dx * RADIUS}px, ${dy * RADIUS}px)`;
    touch.x = len < 0.15 ? 0 : dx; touch.y = len < 0.15 ? 0 : -dy; sync();
  } else if (e.pointerId === dragId) {
    input.dragX += e.clientX - last.x; input.dragY += e.clientY - last.y;
    input.lastDrag = performance.now();
    last = { x: e.clientX, y: e.clientY };
  }
});
const end = e => {
  if (e.pointerId === stickId) { stickId = null; stick.hidden = true; touch.x = touch.y = 0; sync(); }
  if (e.pointerId === dragId) dragId = null;
};
addEventListener('pointerup', end);
addEventListener('pointercancel', end);
addEventListener('contextmenu', e => e.preventDefault());

// Al cambiar de ventana no quedan teclas "pegadas".
addEventListener('blur', () => {
  keys.clear(); touch.jump = false; touch.x = touch.y = 0;
  stickId = dragId = null; stick.hidden = true; sync();
});
