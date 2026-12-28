import * as THREE from 'three';
import { SEA, VOLCANO, STEAM, SPOUT, chance } from '../game/world.js';
import { NOISE, quench } from './effects.js';

const UP = new THREE.Vector3(0, 1, 0);
const PUFFS = 260, DROPS = 520, SPRAY = 220;
const SURFACE = SEA.r - 0.15, FALL = 14, SINK = 3;
const { smoothstep, clamp } = THREE.MathUtils;

// The skin water freezes onto the lava: it spreads from where the jet lands, cracks as it cools and, once
// the water stops, the heat from below opens the cracks and swallows the plates from the rim inwards.
function crustCap() {
  const edge = SPOUT.reach / VOLCANO.r;
  return new THREE.Mesh(new THREE.SphereGeometry(VOLCANO.r + 0.12, 48, 16, 0, Math.PI * 2, 0, edge), new THREE.ShaderMaterial({
    uniforms: { edge: { value: edge }, grow: { value: 0 }, heat: { value: 0 }, melt: { value: 0 } },
    vertexShader: `varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float edge, grow, heat, melt; varying vec3 at; ${NOISE}
      void main() {
        float far = acos(clamp(normalize(at).y, -1.0, 1.0)) / edge, rough = noise(at * 1.7) - 0.5;
        if (far + rough * 0.6 > grow || noise(at * 1.1 + 5.0) * 0.6 + (1.0 - far) * 0.4 < melt) discard;
        float line = 1.0 - smoothstep(0.02, 0.06 + 0.16 * melt, abs(noise(at * 1.8) - 0.5));
        float rim = smoothstep(grow - 0.25, grow, far + rough * 0.6) * step(grow, 0.99);
        vec3 rock = mix(vec3(0.008, 0.005, 0.006), vec3(0.04, 0.028, 0.026), noise(at * 3.5));
        vec3 glow = mix(vec3(0.5, 0.03, 0.0), vec3(1.0, 0.45, 0.04), heat);
        gl_FragColor = vec4(mix(rock, glow, clamp(max(line, rim) * heat, 0.0, 1.0)), 1.0);
      }`,
  }));
}

export function createTide(scene, volcano, sea) {
  const ball = new THREE.IcosahedronGeometry(1, 1);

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
      p.age = -0.5 * i / count;
      p.life = 1.2 + Math.random() * 1.2;
      p.size = 0.35 + Math.random() * 0.55;
    }
  };

  // Liquid water thrown off: it flies ballistically and falls back to its planet.
  const spray = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: 0xb8e8ff }), SPRAY);
  spray.frustumCulled = false;
  scene.add(spray);
  const beads = Array.from({ length: SPRAY }, () => ({ planet: SEA, floor: 0, at: new THREE.Vector3(), vel: new THREE.Vector3(), age: 1, life: 0 }));
  let bead = 0;
  const side = new THREE.Vector3(), rise = new THREE.Vector3();
  const splash = (planet, floor, dir, count, up, out, life) => {
    for (let i = 0; i < count; i++) {
      const b = beads[bead++ % SPRAY];
      side.randomDirection().addScaledVector(dir, -side.dot(dir)).normalize();
      b.planet = planet;
      b.floor = floor;
      b.at.copy(dir).multiplyScalar(floor + 0.1).addScaledVector(side, 0.3 + 0.5 * Math.random());
      b.vel.copy(dir).multiplyScalar(up * (0.4 + 0.6 * Math.random())).addScaledVector(side, out * (0.5 + 0.5 * Math.random()));
      b.age = 0;
      b.life = life * (0.6 + 0.4 * Math.random());
    }
  };

  const lava = new THREE.MeshBasicMaterial({ color: 0xff7020 }), lump = new THREE.IcosahedronGeometry(0.5, 0);
  const molten = lava.color.clone(), basalt = new THREE.Color(0x141014);
  const loose = paint => {
    const mesh = new THREE.Mesh(lump, paint);
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  };
  const rocks = volcano.slots.map(slot => ({ slot, sunk: null, meshes: [0, 1, 2].map(() => loose(lava)),
    stone: loose(new THREE.MeshBasicMaterial()), dir: new THREE.Vector3(), age: SINK, boil: 0 }));
  const high = new THREE.Vector3(), low = new THREE.Vector3();

  const water = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.24, 0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85 }), DROPS);
  const blue = new THREE.Color(0x2878d0), white = new THREE.Color(0xd8f8ff), c = new THREE.Color();
  for (let i = 0; i < DROPS; i++) water.setColorAt(i, c.lerpColors(blue, white, chance(i) ** 2));
  water.frustumCulled = false;
  water.visible = false;
  scene.add(water);
  const from = new THREE.Vector3(), to = new THREE.Vector3(), across = new THREE.Vector3(), other = new THREE.Vector3();
  const dummy = new THREE.Object3D(), back = new THREE.Vector3();

  const crust = crustCap();
  scene.add(crust);
  const vent = new THREE.Vector3();
  // A random point of the crust, to let steam out of it.
  const onCrust = dir => vent.randomDirection().multiplyScalar(0.4).add(dir).normalize();

  let spat = 0, fume = 0;
  return {
    update(t, dt) {
      for (const rock of rocks) {
        const { slot, meshes } = rock;
        const k = slot.fired && slot.aim ? slot.time / STEAM.flight : -1;
        meshes.forEach((mesh, i) => {
          const u = k - i * 0.07;
          mesh.visible = u >= 0 && u < 1;
          if (!mesh.visible) return;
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
          splash(SEA, SURFACE, slot.aim, 60, 9, 4, 1.4);
          rock.dir.copy(slot.aim);
          rock.age = rock.boil = 0;
        }
        // Quenching: the rock goes dark as it sinks and keeps the water above it boiling, less and less.
        const { stone, dir } = rock;
        stone.visible = rock.age < SINK;
        if (!stone.visible) continue;
        rock.age += dt;
        rock.boil -= dt;
        const gone = Math.min(1, rock.age / SINK);
        stone.position.copy(dir).multiplyScalar(SURFACE + 0.3 - 1.4 * gone * gone).add(SEA.pos);
        stone.rotation.set(rock.age, rock.age * 0.6, 0);
        stone.material.color.lerpColors(molten, basalt, Math.sqrt(Math.min(1, gone * 1.6)));
        if (rock.boil < 0) {
          rock.boil = 0.08 + 0.3 * gone;
          sea.poke(dir, (Math.random() - 0.5) * 0.14 * (1 - gone), 1.1);
          steam(SEA, dir, 2, 3 * (1 - gone));
          splash(SEA, SURFACE, dir, Math.round(3 * (1 - gone)), 3, 1, 0.5);
        }
      }

      const { time: since, dir } = volcano.spout;
      const pouring = since >= 0 && since < SPOUT.rise + SPOUT.pour;
      water.visible = pouring;
      spat -= dt;
      if (pouring) {
        back.copy(dir).negate();
        from.copy(dir).multiplyScalar(SEA.r).add(SEA.pos);
        to.copy(back).multiplyScalar(VOLCANO.r).add(VOLCANO.pos);
        across.crossVectors(dir, UP).normalize();
        other.crossVectors(dir, across);
        const head = Math.min(1, since / SPOUT.rise), tail = Math.max(0, (since - SPOUT.pour) / SPOUT.rise);
        const sway = Math.sin(t * 1.3) * 0.9;
        for (let i = 0; i < DROPS; i++) {
          const p = (chance(i + 0.7) + t * 0.55) % 1, u = p + 0.7 * Math.sin(2 * Math.PI * p) / (2 * Math.PI);
          const fall = Math.max(0, u - 0.7) / 0.3;
          const thick = 0.25 + 2.2 * (1 - u) ** 4 + 2.4 * fall ** 2;
          const a = chance(i) * 2 * Math.PI, far = Math.sqrt(chance(i + 0.3)) * thick;
          const wave = Math.sin(u * 14 - t * 9) * 0.25 * Math.sin(Math.PI * u), bow = sway * Math.sin(Math.PI * u);
          dummy.position.lerpVectors(from, to, u)
            .addScaledVector(across, Math.cos(a) * far + bow + wave).addScaledVector(other, Math.sin(a) * far);
          const size = p <= head && p >= tail ? (0.5 + chance(i + 0.2)) * (1 - 0.45 * fall) : 0;
          dummy.quaternion.setFromUnitVectors(UP, back);
          dummy.scale.set(size, size * (1 + 1.6 * Math.abs(Math.cos(2 * Math.PI * p))), size);
          dummy.updateMatrix();
          water.setMatrixAt(i, dummy.matrix);
        }
        water.instanceMatrix.needsUpdate = true;
        if (spat < 0) {
          spat = 0.07;
          sea.poke(dir, -0.09, 1.8);
          // Water on rock this hot does not wet it: it skitters off on its own steam while it flashes away.
          if (head === 1 && tail < 1) {
            steam(VOLCANO, onCrust(back), 2, 5);
            splash(VOLCANO, VOLCANO.r + 0.2, back, 5, 3, 8, 0.6);
          }
        }
      }

      // Seconds of water on the lava, or since it stopped (the spout clock wraps to negative right then).
      const set = since - SPOUT.rise;
      const dry = set >= 0 || volcano.spout.landed < 0 ? -1 : since + SPOUT.every - SPOUT.rise - SPOUT.pour;
      const melt = dry < 0 ? 0 : clamp(dry / SPOUT.cool, 0, 1);
      crust.visible = set >= 0 || (dry >= 0 && melt < 1);
      back.copy(dir).negate();
      crust.position.copy(VOLCANO.pos);
      crust.quaternion.setFromUnitVectors(UP, back);
      const u = crust.material.uniforms;
      u.grow.value = set < 0 ? 1.3 : 1.3 * smoothstep(set, 0, 1.5);
      u.melt.value = melt;
      u.heat.value = melt > 0 ? smoothstep(melt, 0, 0.5) * 0.75 + 0.25 : 1 - 0.75 * smoothstep(set, 0.5, SPOUT.pour);
      quench.dir.value.copy(back);
      quench.cos.value = Math.cos(u.edge.value);
      quench.amount.value = !crust.visible ? 0 : set >= 0 ? smoothstep(set, 0, 0.6) : 1 - smoothstep(melt, 0.2, 0.9);
      // The fresh crust is still hot underneath and keeps steaming for a while.
      fume -= dt;
      if (dry >= 0 && dry < 2 && fume < 0) {
        fume = 0.08 + 0.2 * dry;
        steam(VOLCANO, onCrust(back), 1, 2);
      }

      beads.forEach((b, i) => {
        if (b.age < b.life) {
          b.age += dt;
          b.vel.addScaledVector(side.copy(b.at).normalize(), -FALL * dt);
          b.at.addScaledVector(b.vel, dt);
          if (b.at.length() < b.floor) b.age = b.life;
        }
        dummy.position.copy(b.planet.pos).add(b.at);
        dummy.scale.setScalar(b.age < b.life ? 1 - 0.6 * b.age / b.life : 0);
        dummy.updateMatrix();
        spray.setMatrixAt(i, dummy.matrix);
      });
      spray.instanceMatrix.needsUpdate = true;

      for (const p of puffs) {
        if (p.life <= p.age) { p.mesh.visible = false; continue; }
        p.age += dt;
        p.mesh.visible = p.age >= 0 && p.age < p.life;
        if (p.age < 0) continue;
        // Hot vapour: the burst is braked by the air and then buoyancy carries it up, swelling as it cools.
        p.vel.multiplyScalar(Math.exp(-2.5 * dt)).addScaledVector(rise.copy(p.at).normalize(), 6 * dt);
        p.at.addScaledVector(p.vel, dt);
        const k = p.age / p.life;
        p.mesh.position.copy(p.planet.pos).add(p.at);
        p.mesh.scale.setScalar(p.size * (0.5 + 1.8 * Math.sqrt(k)));
        p.mesh.material.opacity = 0.4 * (1 - k) ** 1.5;
      }
    },
  };
}
