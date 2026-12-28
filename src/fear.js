// El miedo: lo que le pasa a la pantalla, a la lente y al oído cerca de un agujero.
import { HOLES, dread } from './world.js';
import { sfx } from './sound.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const FOV = 60, WARP_FOV = 42; // cuánto se abre la lente junto al agujero negro

export function createFear(camera, rig) {
  const veil = document.createElement('div');
  veil.style.cssText = 'position:fixed;inset:0;pointer-events:none';
  document.body.appendChild(veil);
  let beat = 0, thump = 0, flash = 0, glide = 0;

  const fear = (t, dt, player) => {
    const inside = player.warp > 0;
    const black = inside ? 0 : dread(player.pos, HOLES.black), white = inside ? 0 : dread(player.pos, HOLES.white);
    flash = Math.max(0, flash - dt / 1.2);

    // Negro: la luz se apaga desde los bordes y el corazón se acelera.
    beat -= dt;
    thump = Math.max(0, thump - dt * 4);
    if (black > 0.15 && beat <= 0) { sfx.heart(black); thump = 1; beat = 1.3 - 0.95 * black; }
    const dark = Math.min(0.97, black * 1.25 + thump * black * 0.25), hole = 75 - 55 * black - 8 * thump * black;
    // Blanco: un resplandor que late despacio y quema los bordes.
    const throb = calm.matches ? 0 : Math.max(0, Math.sin(t * 7)) ** 6;
    const glare = Math.min(0.85, white * white * (0.5 + 0.7 * throb));
    veil.style.background = [
      `linear-gradient(rgba(255,255,255,${flash}), rgba(255,255,255,${flash}))`,
      `radial-gradient(circle, transparent ${55 - 35 * white}%, rgba(225,240,255,${glare}) 100%)`,
      `radial-gradient(circle, transparent ${hole}%, rgba(8,0,0,${dark}) ${hole + 40}%)`,
    ].join(',');
    if (white > 0.3) rig.shake(white * (0.2 + 0.4 * throb));

    glide += ((player.drift ? 1 : 0) - glide) * (1 - Math.exp(-3 * dt)); // cruzando, la lente se abre
    const fov = FOV + (calm.matches ? 0 : WARP_FOV * black ** 2 + 18 * player.charge + 14 * glide); // y con el tirachinas y a la deriva
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
    sfx.dread(black, white);
  };
  fear.flash = () => { flash = 1; }; // el fogonazo al salir del blanco
  return fear;
}
