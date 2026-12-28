// Dibujo del trato entre el agua y el fuego: las rocas del volcán caen al mar y levantan vapor, y el mar sube en un
// surtidor que se derrama sobre el volcán y deja una costra negra. Cuándo pasa cada cosa lo decide world.js.
import * as THREE from 'three';
import { SEA, VOLCANO, STEAM, SPOUT, chance } from './world.js';

const UP = new THREE.Vector3(0, 1, 0);
const PUFFS = 140, DROPS = 170;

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

  // Surtidor: dos hebras de gotas que se trenzan.
  const water = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.42), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85 }), DROPS);
  const blue = new THREE.Color(0x2878d0), white = new THREE.Color(0xd8f8ff), c = new THREE.Color();
  for (let i = 0; i < DROPS; i++) water.setColorAt(i, c.lerpColors(blue, white, chance(i) ** 2));
  water.frustumCulled = false; // se recoloca cada fotograma
  water.visible = false;
  scene.add(water);
  const from = new THREE.Vector3(), to = new THREE.Vector3(), across = new THREE.Vector3(), other = new THREE.Vector3();
  const dummy = new THREE.Object3D(), back = new THREE.Vector3();

  // La costra que deja el agua en el volcán.
  const cap = (size, colour) => new THREE.Mesh(new THREE.SphereGeometry(VOLCANO.r + size, 32, 8, 0, Math.PI * 2, 0, SPOUT.reach / VOLCANO.r),
    new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthWrite: false }));
  const crust = cap(0.12, 0x181024), shine = cap(0.16, 0x70e0ff);
  shine.material.blending = THREE.AdditiveBlending;
  scene.add(crust, shine);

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
        for (let i = 0; i < DROPS; i++) {
          const u = (i / DROPS + t * 0.8) % 1, a = u * 9 - t * 7 + (i % 2) * Math.PI;
          const waist = Math.sin(Math.PI * u), wide = 0.35 + 1.1 * (1 - waist) + 0.4 * chance(i + 0.5);
          dummy.position.lerpVectors(from, to, u).addScaledVector(across, Math.cos(a) * wide).addScaledVector(other, Math.sin(a) * wide);
          dummy.scale.setScalar(u <= head && u >= tail ? 0.5 + 0.8 * chance(i + 0.2) : 0);
          dummy.rotation.set(t * 5 + i, i, 0);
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
      for (const mesh of [crust, shine]) {
        mesh.visible = cold > 0;
        mesh.position.copy(VOLCANO.pos);
        mesh.quaternion.setFromUnitVectors(UP, back.copy(dir).negate());
      }
      crust.material.opacity = 0.9 * cold;
      shine.material.opacity = 0.16 * cold * (0.6 + 0.4 * Math.sin(t * 8));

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
