// Dibujo del trato entre el agua y el fuego: las rocas del volcán caen al mar y levantan vapor, y el mar sube en un
// surtidor que se derrama sobre el volcán y deja una costra negra. Cuándo pasa cada cosa lo decide world.js.
import * as THREE from 'three';
import { SEA, VOLCANO, STEAM, SPOUT, chance } from './world.js';

const UP = new THREE.Vector3(0, 1, 0);
const PUFFS = 140, DROPS = 520;

export function createTide(scene, volcano, sea) {
  const ball = new THREE.IcosahedronGeometry(1, 1);

  // Vapor: bocanadas reutilizadas. Van pegadas a su planeta, que se mueve.
  const puffs = Array.from({ length: PUFFS }, () => {
    const mesh = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: 0xe8f0ff, transparent: true, depthWrite: false }));
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, planet: SEA, at: new THREE.Vector3(), vel: new THREE.Vector3(), age: 0, life: 1, size: 1 };
  });
  let next = 0;
  const jitter = new THREE.Vector3();
  const steam = (planet, dir, count, power) => {
    for (let i = 0; i < count; i++) {
      const p = puffs[next++ % PUFFS];
      p.planet = planet;
      p.at.copy(dir).multiplyScalar(planet.r).addScaledVector(jitter.randomDirection(), 0.6);
      p.vel.copy(dir).multiplyScalar(power * (0.4 + 0.8 * Math.random())).addScaledVector(jitter.randomDirection(), 1.6);
      p.age = -0.5 * i / count; // no salen todas a la vez: hacen columna
      p.life = 0.9 + Math.random() * 0.8;
      p.size = 0.35 + Math.random() * 0.55;
    }
  };

  // Rocas incandescentes, en el aire de un planeta al otro.
  const lava = new THREE.MeshBasicMaterial({ color: 0xff7020 }), lump = new THREE.IcosahedronGeometry(0.5, 0);
  const rocks = volcano.slots.map(slot => ({ slot, sunk: null, meshes: [0, 1, 2].map(() => {
    const mesh = new THREE.Mesh(lump, lava);
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  }) }));
  const high = new THREE.Vector3(), low = new THREE.Vector3();

  // Surtidor: el volcán tira del mar; sube en columna, se estira y cae roto en gotas.
  const water = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.24, 0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85 }), DROPS);
  const blue = new THREE.Color(0x2878d0), white = new THREE.Color(0xd8f8ff), c = new THREE.Color();
  for (let i = 0; i < DROPS; i++) water.setColorAt(i, c.lerpColors(blue, white, chance(i) ** 2));
  water.frustumCulled = false; // se recoloca cada fotograma
  water.visible = false;
  scene.add(water);
  const from = new THREE.Vector3(), to = new THREE.Vector3(), across = new THREE.Vector3(), other = new THREE.Vector3();
  const dummy = new THREE.Object3D(), back = new THREE.Vector3();

  // La costra que deja el agua en el volcán.
  const crust = new THREE.Mesh(new THREE.SphereGeometry(VOLCANO.r + 0.12, 32, 8, 0, Math.PI * 2, 0, SPOUT.reach / VOLCANO.r),
    new THREE.MeshBasicMaterial({ color: 0x2a0e08, transparent: true, depthWrite: false }));
  scene.add(crust);

  let spat = 0;
  return {
    /** Un fotograma. t: segundos de juego; dt: lo que ha pasado desde el anterior. */
    update(t, dt) {
      for (const rock of rocks) {
        const { slot, meshes } = rock;
        const k = slot.fired && slot.aim ? slot.time / STEAM.flight : -1;
        meshes.forEach((mesh, i) => {
          const u = k - i * 0.07; // en fila: la de delante y dos que la siguen
          mesh.visible = u >= 0 && u < 1;
          if (!mesh.visible) return;
          // Curva: sale disparada del cráter y cae al mar. Los planetas se mueven: se recalcula cada vez.
          low.copy(slot.aim).multiplyScalar(SEA.r).add(SEA.pos);
          high.copy(slot.spot).multiplyScalar(VOLCANO.r + 8).add(VOLCANO.pos);
          mesh.position.copy(slot.spot).multiplyScalar(VOLCANO.r).add(VOLCANO.pos).lerp(high, u).lerp(high.lerp(low, u), u);
          mesh.scale.setScalar(1 - 0.25 * i);
          mesh.rotation.set(t * 7 + i, t * 5, 0);
        });
        if (slot.sunk && slot.aim && rock.sunk !== slot.id && slot.time < STEAM.flight + 0.5) {
          rock.sunk = slot.id;
          sea.poke(slot.aim, 0.9, 2.5);
          steam(SEA, slot.aim, 26, 7);
        }
      }

      const { time: since, dir } = volcano.spout;
      const pouring = since >= 0 && since < SPOUT.rise + SPOUT.pour;
      water.visible = pouring;
      spat -= dt;
      if (pouring) {
        back.copy(dir).negate(); // del volcán al mar es "dir": el agua hace el camino contrario
        from.copy(dir).multiplyScalar(SEA.r).add(SEA.pos);
        to.copy(back).multiplyScalar(VOLCANO.r).add(VOLCANO.pos);
        across.crossVectors(dir, UP).normalize();
        other.crossVectors(dir, across);
        const head = Math.min(1, since / SPOUT.rise), tail = Math.max(0, (since - SPOUT.pour) / SPOUT.rise);
        const sway = Math.sin(t * 1.3) * 0.9; // la columna entera cabecea
        for (let i = 0; i < DROPS; i++) {
          // Sale deprisa, se frena a medio camino (tiran de ella por los dos lados) y cae acelerando.
          const p = (chance(i + 0.7) + t * 0.55) % 1, u = p + 0.7 * Math.sin(2 * Math.PI * p) / (2 * Math.PI);
          const fall = Math.max(0, u - 0.7) / 0.3; // al final se rompe y salpica
          const thick = 0.25 + 2.2 * (1 - u) ** 4 + 2.4 * fall ** 2;
          const a = chance(i) * 2 * Math.PI, far = Math.sqrt(chance(i + 0.3)) * thick;
          const wave = Math.sin(u * 14 - t * 9) * 0.25 * Math.sin(Math.PI * u), bow = sway * Math.sin(Math.PI * u);
          dummy.position.lerpVectors(from, to, u)
            .addScaledVector(across, Math.cos(a) * far + bow + wave).addScaledVector(other, Math.sin(a) * far);
          const size = p <= head && p >= tail ? (0.5 + chance(i + 0.2)) * (1 - 0.45 * fall) : 0;
          dummy.quaternion.setFromUnitVectors(UP, back);
          // Cuanto más corre, más estirada.
          dummy.scale.set(size, size * (1 + 1.6 * Math.abs(Math.cos(2 * Math.PI * p))), size);
          dummy.updateMatrix();
          water.setMatrixAt(i, dummy.matrix);
        }
        water.instanceMatrix.needsUpdate = true;
        if (spat < 0) {
          spat = 0.07;
          sea.poke(dir, -0.09, 1.8); // el mar se hincha donde nace
          if (head === 1) steam(VOLCANO, back, 3, 5);
        }
      }

      // La costra cuaja cuando llega el agua y se va deshaciendo.
      const set = since - SPOUT.rise, cold = set < 0 ? 0 : Math.min(1, set * 2) * Math.max(0, 1 - (set - SPOUT.pour) / SPOUT.cool);
      crust.visible = cold > 0;
      crust.position.copy(VOLCANO.pos);
      crust.quaternion.setFromUnitVectors(UP, back.copy(dir).negate());
      crust.material.opacity = 0.85 * cold;

      for (const p of puffs) {
        if (p.life <= p.age) { p.mesh.visible = false; continue; }
        p.age += dt;
        p.mesh.visible = p.age >= 0 && p.age < p.life;
        if (p.age < 0) continue;
        p.at.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(Math.exp(-1.6 * dt));
        const k = p.age / p.life;
        p.mesh.position.copy(p.planet.pos).add(p.at);
        p.mesh.scale.setScalar(p.size * (0.5 + 1.8 * k));
        p.mesh.material.opacity = 0.5 * (1 - k) ** 1.5;
      }
    },
  };
}
