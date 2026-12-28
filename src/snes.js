// Look SNES: se dibuja a 192x168 (algo menos que una SNES) y se reducen los colores con un patrón de puntos (dithering).
import * as THREE from 'three';

export const WIDTH = 192, HEIGHT = 168;

export function createSnesRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.setSize(WIDTH, HEIGHT, false);

  const target = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, { type: THREE.HalfFloatType });
  const post = new THREE.Scene();
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  post.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { image: { value: target.texture }, levels: { value: 15 } },
    vertexShader: `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      uniform sampler2D image;
      uniform float levels;
      float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
      void main() {
        vec3 c = texelFetch(image, ivec2(gl_FragCoord.xy), 0).rgb;
        c = pow(c, vec3(1.0 / 2.2));
        float d = bayer2(0.5 * gl_FragCoord.xy) * 0.25 + bayer2(gl_FragCoord.xy);
        gl_FragColor = vec4(floor(c * levels + d) / levels, 1.0);
      }`,
  })));

  const draw = (scene, camera) => {
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(post, flat);
  };
  draw.renderer = renderer;
  return draw;
}
