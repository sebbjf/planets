// Cámara. Nunca usa un "arriba" fijo: guarda su orientación y la gira lo justo en cada fotograma.
import { Vector3, Quaternion, Ray, Sphere } from 'three';
import { PLANETS, MARBLE, TUNE, upOf, center, wheelTurn } from './world.js';

const q = new Quaternion(), flip = new Quaternion();

const TURN = 7; // giro al cambiar de "arriba": menos = más suave, pero la cámara va más retrasada

// Sacudida al aterrizar fuerte. Un salto normal no llega a HARD_LANDING.
const HARD_LANDING = 29, KICK_TIME = 0.2, KICK = 0.4;
// Temblor de las erupciones: desplazamiento máximo y lo que tarda en apagarse.
const SHAKE = 0.7, SHAKE_TIME = 0.6;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Volando sobre el cometa se abre el objetivo: se nota la velocidad.
const FOV = 60, WIDE = 74;

/** Giro que lleva "from" a "to". Si son opuestos, da la voltereta sobre "side" (no un eje al azar). */
function rotation(from, to, side) {
  if (from.dot(to) > -0.95) return q.setFromUnitVectors(from, to);
  flip.setFromAxisAngle(side, Math.PI);
  return q.setFromUnitVectors(from.clone().negate(), to).multiply(flip);
}

/** Copia del vector tangente "dir" llevada del arriba "from" al arriba "to". */
export function transport(dir, from, to) {
  const side = new Vector3().crossVectors(dir, from).normalize();
  const out = dir.clone().applyQuaternion(rotation(from, to, side));
  return out.addScaledVector(to, -out.dot(to)).normalize();
}

export function createRig(camera, player) {
  const up = upOf(player), goal = up.clone();
  const fwd = transport(MARBLE.pos.clone().setY(0).normalize(), new Vector3(0, 1, 0), up); // empieza mirando a los vecinos
  let pitch = 0.6, dist = TUNE.dist;
  let kickAge = KICK_TIME, trauma = 0, clock = 0;
  const ray = new Ray(), sphere = new Sphere(), hit = new Vector3();
  // Lo que puede tapar la vista: una esfera por planeta, y el donut como un collar de esferas.
  const unturn = wheelTurn.clone().invert(); // los huecos se guardan sin girar, esté como esté la rueda
  const blockers = PLANETS.flatMap(p => p.ring ? Array.from({ length: 24 }, (_, i) => {
    const a = i / 24 * Math.PI * 2;
    const at = center(p, new Vector3(Math.cos(a), 0, Math.sin(a)).add(p.pos));
    return { planet: p, offset: at.sub(p.pos).applyQuaternion(unturn), r: p.r };
  }) : [{ planet: p, offset: new Vector3(), r: p.r }]);

  return {
    up, fwd,
    kick(impact) {
      if (impact < HARD_LANDING || calm.matches) return;
      kickAge = 0;
    },
    shake(strength) {
      if (!calm.matches) trauma = Math.max(trauma, strength);
    },
    update(dt, input, chase) { // chase: rumbo del cometa mientras vas agarrado
      // Dos suavizados en cadena: al cambiar de planeta el giro arranca y frena poco a poco.
      const side = new Vector3().crossVectors(fwd, up).normalize();
      const ease = 1 - Math.exp(-TURN * dt);
      let turn;
      if (chase) { // se pone detrás del cometa
        turn = new Quaternion().slerp(rotation(fwd, chase, up), 1 - Math.exp(-4 * dt));
        goal.copy(up).applyQuaternion(turn);
      } else {
        if (!player.adrift) goal.applyQuaternion(new Quaternion().slerp(rotation(goal, upOf(player), side), ease)).normalize();
        turn = new Quaternion().slerp(rotation(up, goal, side), ease);
      }
      up.applyQuaternion(turn).normalize();
      fwd.applyQuaternion(turn);
      fwd.addScaledVector(up, -fwd.dot(up)).normalize();

      // Arrastrar manda; si llevas un rato sin tocar, la cámara te sigue al girar.
      let yaw = -input.dragX * 0.006;
      if (!chase && performance.now() - input.lastDrag > 1500) yaw -= input.x * 0.8 * dt;
      fwd.applyAxisAngle(up, yaw);
      pitch = Math.min(1.4, Math.max(0.25, pitch + input.dragY * 0.005));
      input.dragX = input.dragY = 0;

      const look = player.pos.clone().addScaledVector(up, 1);
      const behind = u => u.clone().multiplyScalar(Math.sin(pitch)).addScaledVector(fwd, -Math.cos(pitch)).normalize();
      const back = behind(up);

      // Si un planeta se mete entre la cámara y tú, la cámara se acerca y luego vuelve (suave).
      // Se mira también dónde va a acabar el giro, para empezar a acercarse antes y sin tirones.
      let free = TUNE.dist;
      for (const dir of [back, behind(upOf(player))]) {
        ray.set(look, dir);
        for (const p of blockers) {
          hit.copy(p.offset);
          if (p.planet.ring) hit.applyQuaternion(wheelTurn);
          sphere.set(hit.add(p.planet.pos), p.r + 0.8);
          if (!sphere.containsPoint(look) && ray.intersectSphere(sphere, hit)) free = Math.min(free, hit.distanceTo(look));
        }
      }
      free = Math.max(free, 3);
      dist += (free - dist) * (1 - Math.exp((free < dist ? -12 : -3) * dt));

      const fov = chase && !calm.matches ? WIDE : FOV;
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov += (fov - camera.fov) * (1 - Math.exp(-2.5 * dt));
        camera.updateProjectionMatrix();
      }

      camera.position.copy(look).addScaledVector(back, dist);
      camera.up.copy(up);
      camera.lookAt(look);

      // Solo desplaza la cámara ya orientada: up y fwd no se tocan.
      kickAge = Math.min(KICK_TIME, kickAge + dt);
      camera.position.addScaledVector(up, -KICK * Math.sin(Math.PI * kickAge / KICK_TIME));
      trauma = Math.max(0, trauma - dt / SHAKE_TIME);
      clock += dt;
      const jolt = SHAKE * trauma * trauma;
      camera.position.addScaledVector(up, jolt * Math.sin(clock * 47));
      camera.position.addScaledVector(side, jolt * Math.sin(clock * 61));
    },
  };
}
