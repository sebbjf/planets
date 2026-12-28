import * as THREE from 'three';
import { CELLS, NOISE, time } from './effects.js';

// Each ground says how high it is at a point (only the light notices: you walk on a smooth ball), its colour and its own glow.
const GROUNDS = {
  meadow: `
    float relief(vec3 p) { return 0.5 * noise(p * 0.55) + 0.22 * noise(p * 1.7) + 0.05 * noise(p * 6.0); }
    vec3 paint(vec3 p, float h, out vec3 glow) {
      float blades = noise(p * vec3(7.0, 3.0, 7.0)), patchy = noise(p * 0.8 + 4.0);
      vec3 c = mix(vec3(0.035, 0.17, 0.075), vec3(0.16, 0.42, 0.1), smoothstep(0.25, 0.6, h));
      c = mix(c, vec3(0.42, 0.6, 0.13), smoothstep(0.5, 0.8, patchy) * 0.6) * (0.75 + 0.5 * blades);
      // Little flowers in drifts, which light up at night.
      vec3 f = cells(p * 1.5);
      float drift = smoothstep(0.35, 0.5, noise(p * 0.6 + 9.0)), petal = step(f.x, 0.24) * step(0.3, f.z) * drift;
      vec3 bloom = f.z > 0.8 ? vec3(1.0, 0.75, 0.2) : f.z > 0.58 ? vec3(1.0, 0.4, 0.65) : vec3(0.85, 0.9, 1.0);
      glow = petal * bloom * 0.3 + vec3(0.0, 0.05, 0.035) * smoothstep(0.42, 0.2, h);
      return mix(c, bloom, petal);
    }`,
  regolith: `
    float bowl(vec3 p, float size) {
      vec3 c = cells(p / size);
      float x = c.x / (0.3 + 0.25 * c.z);
      return size * (x < 1.0 ? 0.55 * (x * x - 1.0) + 0.2 : 0.2 * exp(-5.0 * (x - 1.0)));
    }
    float relief(vec3 p) { return bowl(p, 2.6) + bowl(p + 7.0, 1.1) + 0.15 * noise(p * 3.0); }
    vec3 paint(vec3 p, float h, out vec3 glow) {
      vec3 c = mix(vec3(0.1, 0.085, 0.09), vec3(0.42, 0.36, 0.31), smoothstep(-0.9, 0.5, h));
      c = mix(c, vec3(0.3, 0.17, 0.12), 0.6 * smoothstep(0.5, 0.75, noise(p * 0.7 + 3.0)));
      // Seams of ice, showing where the rock is broken.
      float seam = 1.0 - smoothstep(0.0, 0.06, abs(noise(p * 0.85 + 20.0) - 0.5));
      seam *= smoothstep(0.45, 0.7, noise(p * 1.1 + 40.0));
      glow = seam * vec3(0.05, 0.4, 0.5);
      return mix(c * (0.8 + 0.4 * noise(p * 5.0)), vec3(0.5, 0.9, 1.0), seam);
    }`,
  quartz: `
    float band(vec3 p) { return p.y * 0.55 + 1.9 * noise(p * 0.22) + 0.7 * noise(p * 0.7); }
    float relief(vec3 p) { return 0.3 * noise(p * 0.8) + 0.1 * abs(sin(band(p) * 5.0)); }
    vec3 paint(vec3 p, float h, out vec3 glow) {
      float b = band(p), layer = 0.5 + 0.5 * sin(b * 5.0), thin = 0.5 + 0.5 * sin(b * 17.0 + 2.0);
      vec3 c = mix(vec3(0.38, 0.04, 0.16), vec3(0.95, 0.36, 0.5), layer);
      c = mix(c, vec3(1.0, 0.82, 0.8), pow(thin, 6.0) * 0.7);
      c = mix(c, vec3(0.28, 0.08, 0.36), smoothstep(0.55, 0.8, noise(p * 0.3 + 11.0)) * 0.7);
      // Cracks mended with gold, with light running along them.
      vec3 e = cells(p * 0.42);
      float gold = 1.0 - smoothstep(0.015, 0.05, e.y - e.x);
      glow = gold * vec3(1.0, 0.5, 0.1) * (0.25 + 0.9 * pow(0.5 + 0.5 * sin(noise(p * 0.3) * 18.0 - time * 1.6), 6.0));
      return mix(c, vec3(1.0, 0.66, 0.2), gold);
    }`,
};

// The usual toon material, so every lamp, comet and supernova still lights it, with a painted ground on top.
export function ground(kind, gradientMap) {
  const material = new THREE.MeshToonMaterial({ gradientMap });
  material.customProgramCacheKey = () => kind;
  material.onBeforeCompile = shader => {
    shader.uniforms.time = time;
    shader.vertexShader = 'varying vec3 vOn, vOut;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOn = position; vOut = normal;');
    shader.fragmentShader = `uniform float time; uniform mat3 normalMatrix; varying vec3 vOn, vOut; ${NOISE} ${CELLS} ${GROUNDS[kind]}\n` + shader.fragmentShader
      .replace('#include <color_fragment>', `
        vec3 selfGlow;
        float high = relief(vOn);
        diffuseColor.rgb = paint(vOn, high, selfGlow);`)
      .replace('#include <normal_fragment_maps>', `
        {
          vec2 e = vec2(0.07, 0.0);
          vec3 out1 = normalize(vOut), slope = (vec3(relief(vOn + e.xyy), relief(vOn + e.yxy), relief(vOn + e.yyx)) - high) / e.x;
          normal = normalize(normalMatrix * (out1 - 0.9 * (slope - dot(slope, out1) * out1)));
        }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += selfGlow;');
  };
  return material;
}

// Light around a ball that dies away smoothly towards the edge.
export function glowShell(r, color, strength, power = 3) {
  return new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), new THREE.ShaderMaterial({
    uniforms: { glow: { value: new THREE.Color(color) }, strength: { value: strength } },
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 n, at; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; at = v.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform vec3 glow; uniform float strength; varying vec3 n, at;
      void main() { gl_FragColor = vec4(glow, strength * pow(abs(dot(normalize(n), normalize(at))), ${power.toFixed(1)})); }`,
  }));
}

// A ball of plasma: a dark heart, currents wandering over it, and a bright rim.
export function plasma(color, other) {
  return new THREE.ShaderMaterial({
    uniforms: { time, tint: { value: new THREE.Color(color) }, other: { value: new THREE.Color(other) } },
    vertexShader: `varying vec3 n, at, on; void main() { on = position; vec4 v = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; at = v.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float time; uniform vec3 tint, other; varying vec3 n, at, on; ${NOISE}
      void main() {
        vec3 q = on * 0.55 + 1.6 * noise(on * 0.6 + time * 0.25);
        float arc = 1.0 - abs(2.0 * noise(q + time * 0.15) - 1.0), fine = 1.0 - abs(2.0 * noise(q * 2.6 - time * 0.4) - 1.0);
        float rim = pow(1.0 - abs(dot(normalize(n), normalize(at))), 2.5);
        vec3 c = tint * (0.04 + 0.12 * noise(on * 0.5 - time * 0.1)) + tint * pow(arc, 9.0) * 0.9 + mix(tint, vec3(1.0), 0.6) * pow(arc, 40.0) * 0.8;
        c += mix(tint, other, 0.7) * pow(fine, 14.0) * 0.45 + mix(tint, vec3(1.0), 0.25) * rim * 1.2;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}
