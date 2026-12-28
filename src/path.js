// Recorridos de los cometas: un spline cúbico cerrado (la curvatura no da saltos) y un ritmo natural,
// que frena en las curvas y en las paradas y se lanza en las rectas. Sin dibujo: se prueba con Node.
import { CatmullRomCurve3, Vector3 } from 'three';

/** Puntos, muy juntos, del spline cúbico cerrado que pasa por "knots". */
export function spline(knots, samples = 600) {
  const n = knots.length, at = i => knots[(i + n) % n];
  const h = knots.map((p, i) => p.distanceTo(at(i + 1))), total = h.reduce((a, b) => a + b);
  // Segundas derivadas M: sistema cíclico de diagonal dominante, sale iterando.
  const M = knots.map(() => new Vector3()), want = new Vector3();
  for (let pass = 0; pass < 60; pass++) {
    for (let i = 0; i < n; i++) {
      const before = h[(i + n - 1) % n], after = h[i];
      want.subVectors(at(i + 1), at(i)).divideScalar(after).addScaledVector(at(i - 1).clone().sub(at(i)), 1 / before).multiplyScalar(6);
      want.addScaledVector(M[(i + n - 1) % n], -before).addScaledVector(M[(i + 1) % n], -after);
      M[i].copy(want).divideScalar(2 * (before + after));
    }
  }
  return knots.flatMap((p, i) => {
    const q = at(i + 1), m = M[i], next = M[(i + 1) % n], len = h[i];
    return Array.from({ length: Math.max(2, Math.round(samples * len / total)) }, (_, k, all) => {
      const b = k / Math.round(samples * len / total || 1), a = 1 - b;
      return p.clone().multiplyScalar(a).addScaledVector(q, b)
        .addScaledVector(m, (a ** 3 - a) * len * len / 6).addScaledVector(next, (b ** 3 - b) * len * len / 6);
    });
  });
}

const STEPS = 800;
const GRIP = 26;               // aceleración lateral que aguanta: más = corre más en las curvas
const SLOW = 0.6, FAST = 1.7;  // límites del ritmo, respecto a la velocidad de crucero
const DOCK = [8, 55];          // a menos de [0] de una parada va a paso de parada; a partir de [1], suelto

/**
 * Ritmo sobre "path": cuánto lleva recorrido en cada instante. "stops": puntos donde pasa despacio.
 * Devuelve { period, at(t) -> distancia, speed(t) }.
 */
export function pace(path, stops, cruise) {
  const length = path.getLength(), ds = length / STEPS;
  const points = Array.from({ length: STEPS }, (_, i) => path.getPointAt(i / STEPS));
  const point = i => points[(i + STEPS) % STEPS];
  const a = new Vector3(), b = new Vector3();
  let speed = points.map((p, i) => {
    a.subVectors(p, point(i - 3)).normalize();
    b.subVectors(point(i + 3), p).normalize();
    const bend = a.angleTo(b) / (3 * ds);
    const dock = Math.min(...stops.map(s => s.distanceTo(p)));
    const open = Math.min(1, Math.max(0, (dock - DOCK[0]) / (DOCK[1] - DOCK[0])));
    const top = cruise * (0.85 + (FAST - 0.85) * open * open * (3 - 2 * open));
    return Math.max(cruise * SLOW, Math.min(top, Math.sqrt(GRIP / Math.max(bend, 1e-6))));
  });
  // Frena antes de llegar y acelera poco a poco: se promedia con los vecinos varias veces.
  for (let pass = 0; pass < 4; pass++) {
    speed = speed.map((_, i) => {
      let sum = 0;
      for (let k = -12; k <= 12; k++) sum += speed[(i + k + STEPS) % STEPS];
      return sum / 25;
    });
  }
  const times = new Float64Array(STEPS + 1);
  for (let i = 0; i < STEPS; i++) times[i + 1] = times[i] + 2 * ds / (speed[i] + speed[(i + 1) % STEPS]);
  const period = times[STEPS];
  const find = t => {
    const when = ((t % period) + period) % period;
    let lo = 0, hi = STEPS;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (times[mid] <= when) lo = mid; else hi = mid;
    }
    return [lo, (when - times[lo]) / (times[lo + 1] - times[lo])];
  };
  return {
    period,
    at(t) { const [i, k] = find(t); return (i + k) * ds; },
    speed(t) { const [i, k] = find(t); return speed[i] + (speed[(i + 1) % STEPS] - speed[i]) * k; },
  };
}

export const closed = points => {
  const path = new CatmullRomCurve3(points, true, 'centripetal');
  path.arcLengthDivisions = 1200;
  return path;
};
