import { TDE, BINARY, BOOM, CANNONS, CLASH, HOLES, NEON, NOVA, TUNE, sunAt, altitude, cometPos, tide, upOf } from '../game/world.js';
import { sfx } from './sound.js';
import { Vector3 } from 'three';

const SPRING = 900, DAMPING = 30;
const STRETCH = 0.3, SQUASH = [0.15, 0.4], DUST = [3, 8];
const SOFT = 16, HARD = 32;
const STRIDE = 1.6;
const HITSTOP = { grab: 0.07, fired: 0.09, land: 0.06 };
const BUZZ_NEAR = 9;

export function createFeedback({ rig, dust, fear, volcano }) {
  let squash = 0, squashVel = 0, walked = 0, rumble = 0, clashing = false, hold = 0, buzzed = false;
  const comet = new Vector3(), sun = new Vector3();

  function react(player, dt) {
    squashVel -= (SPRING * squash + DAMPING * squashVel) * dt;
    squash += squashVel * dt;
    const { events } = player;
    hold = events.has('fired') ? HITSTOP.fired : events.has('grab') ? HITSTOP.grab : events.has('supernova') ? HITSTOP.fired : player.impact >= HARD ? HITSTOP.land : 0;
    if (events.has('jump')) {
      squash = STRETCH; squashVel = 0;
      dust.puff(player.pos, upOf(player), 3);
      sfx.jump();
    }
    if (events.has('fired')) { sfx.blast(); rig.shake(1); dust.puff(player.pos, upOf(player), 10); }
    else if (events.has('depart')) sfx.depart();
    if (player.impact > 3) {
      const k = Math.min(1, Math.max(0, (player.impact - SOFT) / (HARD - SOFT)));
      const small = Math.min(1, player.impact / SOFT);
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
    if (events.has('nova')) { rig.shake(0.5); sfx.depart(); }
    if (events.has('supernova')) { fear.flash(); rig.shake(1); sfx.nova(); }
    if (events.has('hop')) { rig.shake(0.3 + 0.15 * player.merger.hops); sfx.boom(20 - 5 * player.merger.hops); }
    if (events.has('merger')) { if (player.pos.distanceTo(BINARY.center) < 200) fear.flash(); rig.shake(1); sfx.nova(); }
    if (events.has('torn')) {
      const near = Math.max(0, 1 - player.pos.distanceTo(HOLES.black) / 300);
      rig.shake(near);
      sfx.rumble(near);
      sfx.boom(40 * (1 - near));
    }
    if (events.has('wave')) { rig.shake(0.8); sfx.rumble(0.8); }
    if (events.has('spit')) { fear.flash(); rig.shake(1); sfx.blast(); }
  }

  function roar(player, boom, dt) {
    if (boom && player.planet === BOOM.planet) {
      rig.shake(Math.max(0.35, 1 - player.pos.distanceTo(boom) / 12));
      sfx.boom(player.pos.distanceTo(boom));
    }
    rumble -= dt;
    for (const { spot, time: since } of volcano.slots) {
      if (!spot || since >= 0 || player.planet !== BOOM.planet || player.warp > 0) continue;
      const near = 1 + since / BOOM.warn;
      rig.shake(0.15 + 0.25 * near);
      if (rumble <= 0) { sfx.rumble(near); rumble = 0.12; }
    }
    const close = NEON[0].pos.distanceTo(NEON[1].pos) < CLASH;
    if (close && !clashing && NEON.includes(player.planet) && player.warp <= 0) { rig.shake(0.6); sfx.boom(8); }
    clashing = close;
    // The front of the ejecta shakes you as it goes by.
    player.novas.forEach((age, i) => {
      const since = age - NOVA.collapse;
      if (since < 0 || since > 8) return;
      const gap = Math.abs(sunAt(CANNONS[i], sun).distanceTo(player.pos) - NOVA.speed * since);
      const k = Math.max(0, 1 - gap / 40, 1 - since / 2.5) * (1 - since / 8);
      if (k <= 0.02) return;
      rig.shake(k);
      if (rumble <= 0) { sfx.rumble(k); rumble = 0.1; }
    });
    // The chrome planet groans as the black hole drags it away with you on top.
    if (player.tde < TDE.approach && player.planet === TDE.planet && player.grounded) {
      const k = 0.15 + 0.5 * player.tde / TDE.approach;
      rig.shake(k);
      if (rumble <= 0) { sfx.rumble(k); rumble = 0.3; }
    }
    const pull = player.warp > 0 ? 1 - 0.7 * player.warp / HOLES.warp : tide(player.pos);
    if (pull > 0.02) {
      rig.shake(0.2 + 0.8 * pull);
      if (rumble <= 0) { sfx.rumble(pull); rumble = 0.1; }
    }
  }

  return {
    get squash() { return squash; },
    step(player, boom, dt) {
      react(player, dt);
      roar(player, boom, dt);
      return hold;
    },
    frame(player, cometTime, padded, wave) {
      sfx.chirp(wave.rate, wave.strain * Math.max(0.15, 1 - player.pos.distanceTo(BINARY.center) / 250));
      if (padded) sfx.pad();
      sfx.air(player.planet,
        player.warp > 0 ? 0 : Math.min(1, Math.max(0, 1 - altitude(player.pos, player.planet) / TUNE.field)),
        player.grounded || player.riding !== null ? 0 : player.vel.length());
      const far = player.riding === null ? player.pos.distanceTo(cometPos(player, cometTime, 0, comet)) : 0;
      sfx.comet(far, player.charge);
      if (!buzzed && player.flight?.buzz > 0 && player.riding === null && far < BUZZ_NEAR) {
        buzzed = true;
        rig.shake(0.9);
        sfx.depart();
        dust.puff(player.pos, upOf(player), 8);
      }
    },
  };
}
