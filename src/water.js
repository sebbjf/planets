// Olas: ecuación de ondas sobre los vértices de una esfera. Sin dibujo, así se prueba con Node.
import { IcosahedronGeometry, Vector3 } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const DT = 1 / 60;
const SPREAD = 0.12;   // velocidad de la onda: más = corre más (inestable por encima de ~1)
const DAMPING = 0.985; // menos = las olas se apagan antes
const REST = 0.002;    // empuje de vuelta al nivel del mar
const LIMIT = 0.7;     // altura máxima de una ola

export function createSea(r, detail = 24) {
  let geometry = new IcosahedronGeometry(r, detail);
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  geometry = mergeVertices(geometry);

  const position = geometry.attributes.position, n = position.count;
  const dirs = Array.from({ length: n }, (_, i) => new Vector3().fromBufferAttribute(position, i).normalize());
  const links = Array.from({ length: n }, () => new Set());
  const index = geometry.index.array;
  for (let i = 0; i < index.length; i += 3) {
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
      links[index[i + a]].add(index[i + b]);
      links[index[i + b]].add(index[i + a]);
    }
  }
  const near = links.map(s => [...s]);
  const height = new Float32Array(n), speed = new Float32Array(n);
  let pending = 0;

  return {
    geometry, dirs, height,
    /** Golpe en la dirección "dir": hunde el agua en un círculo de radio "radius". */
    poke(dir, strength, radius) {
      const min = Math.cos(radius / r);
      for (let i = 0; i < n; i++) {
        const d = dirs[i].dot(dir);
        if (d > min) speed[i] -= strength * (d - min) / (1 - min);
      }
    },
    update(dt) {
      for (pending = Math.min(pending + dt, 0.1); pending >= DT; pending -= DT) {
        for (let i = 0; i < n; i++) {
          let sum = 0;
          for (const j of near[i]) sum += height[j];
          speed[i] = (speed[i] + (sum / near[i].length - height[i]) * SPREAD - height[i] * REST) * DAMPING;
        }
        for (let i = 0; i < n; i++) height[i] = Math.max(-LIMIT, Math.min(LIMIT, height[i] + speed[i]));
      }
    },
    heightAt(dir) {
      let best = 0, top = -2;
      for (let i = 0; i < n; i++) {
        const d = dirs[i].dot(dir);
        if (d > top) { top = d; best = i; }
      }
      return height[best];
    },
  };
}
