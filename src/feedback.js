// Cómo responde el juego a lo que pasa: sonido, temblor, polvo y estirar y aplastar el cubo.
import { BOOM, CLASH, HOLES, NEON, TUNE, altitude, cometPos, tide, upOf } from './world.js';
import { sfx } from './sound.js';
import { Vector3 } from 'three';

// Estirar y aplastar: un muelle sobre la altura del cubo (0 = sin deformar).
const SPRING = 900, DAMPING = 30; // más SPRING = vuelve antes; menos DAMPING = más rebote
const STRETCH = 0.3, SQUASH = [0.15, 0.4], DUST = [3, 8]; // [aterrizaje suave, fuerte]
const SOFT = 16, HARD = 32; // velocidades de impacto entre las que se gradúan
const STRIDE = 1.6; // distancia entre pisadas

export function createFeedback({ rig, dust, fear, volcano }) {
  let squash = 0, squashVel = 0, walked = 0, rumble = 0, clashing = false;
  const comet = new Vector3();

  // Lo que acaba de pasarle al jugador.
  function react(player, dt) {
    squashVel -= (SPRING * squash + DAMPING * squashVel) * dt;
    squash += squashVel * dt;
    const { events } = player;
    if (events.has('jump')) {
      squash = STRETCH; squashVel = 0;
      dust.puff(player.pos, upOf(player), 3);
      sfx.jump();
    }
    if (events.has('fired')) { sfx.blast(); rig.shake(1); dust.puff(player.pos, upOf(player), 10); }
    else if (events.has('depart')) sfx.depart();
    if (player.impact > 3) {
      const k = Math.min(1, Math.max(0, (player.impact - SOFT) / (HARD - SOFT)));
      const small = Math.min(1, player.impact / SOFT); // caídas de poca altura: aún menos
      squash = -small * (SQUASH[0] + (SQUASH[1] - SQUASH[0]) * k); squashVel = 0;
      dust.puff(player.pos, upOf(player), Math.round(small * (DUST[0] + (DUST[1] - DUST[0]) * k)));
      rig.kick(player.impact);
      sfx.land(k);
    }
    walked = player.grounded ? walked + player.vel.length() * dt : STRIDE / 2;
    if (walked >= STRIDE) { walked = 0; sfx.step(player.planet); }
    if (events.has('grab')) sfx.grab();
    if (events.has('release')) sfx.release();
    if (events.has('geyser')) { squash = STRETCH; squashVel = 0; rig.shake(0.7); sfx.blast(); }
    else if (events.has('steam')) sfx.hiss();
    if (events.has('swallow')) sfx.warp(HOLES.warp);
    if (events.has('spit')) { fear.flash(); rig.shake(1); sfx.blast(); } // te escupe el agujero blanco
  }

  // Lo que ruge alrededor: el volcán y el agujero negro.
  function roar(player, boom, dt) {
    // Temblor y estruendo solo si estás en el planeta rojo.
    if (boom && player.planet === BOOM.planet) {
      rig.shake(Math.max(0.35, 1 - player.pos.distanceTo(boom) / 12));
      sfx.boom(player.pos.distanceTo(boom));
    }
    // Antes de reventar, el suelo tiembla y ruge cada vez más.
    rumble -= dt;
    for (const { spot, time: since } of volcano.slots) {
      if (!spot || since >= 0 || player.planet !== BOOM.planet || player.warp > 0) continue;
      const near = 1 + since / BOOM.warn;
      rig.shake(0.15 + 0.25 * near);
      if (rumble <= 0) { sfx.rumble(near); rumble = 0.12; }
    }
    // Las gemelas chocan: si estás en una, retumba.
    const close = NEON[0].pos.distanceTo(NEON[1].pos) < CLASH;
    if (close && !clashing && NEON.includes(player.planet) && player.warp <= 0) { rig.shake(0.6); sfx.boom(8); }
    clashing = close;
    // El agujero negro zarandea y ruge más cuanto más cerca.
    const pull = player.warp > 0 ? 1 - 0.7 * player.warp / HOLES.warp : tide(player.pos);
    if (pull > 0.02) {
      rig.shake(0.2 + 0.8 * pull);
      if (rumble <= 0) { sfx.rumble(pull); rumble = 0.1; }
    }
  }

  return {
    get squash() { return squash; },
    /** Tras cada paso del mundo: los eventos solo duran ese paso. */
    step(player, boom, dt) {
      react(player, dt);
      roar(player, boom, dt);
    },
    /** Una vez por fotograma: los sonidos continuos. */
    frame(player, cometTime, padded) {
      if (padded) sfx.pad();
      sfx.air(player.planet,
        player.warp > 0 ? 0 : Math.min(1, Math.max(0, 1 - altitude(player.pos, player.planet) / TUNE.field)),
        player.grounded || player.riding !== null ? 0 : player.vel.length());
      sfx.comet(player.riding === null ? player.pos.distanceTo(cometPos(player, cometTime, 0, comet)) : 0, player.charge);
    },
  };
}
