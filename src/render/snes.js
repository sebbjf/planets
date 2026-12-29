import * as THREE from 'three';

export const WIDTH = 192, HEIGHT = 168;

export function createSnesRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.setSize(WIDTH, HEIGHT, false);

  const target = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, { type: THREE.HalfFloatType });
  const post = new THREE.Scene();
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = { image: { value: target.texture }, levels: { value: 15 }, rush: { value: 0 }, wave: { value: new THREE.Vector4() } };
  post.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      uniform sampler2D image;
      uniform float levels, rush; uniform vec4 wave; // strain, phase and the source on screen
      float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
      void main() {
        ivec2 size = textureSize(image, 0);
        // A gravitational wave stretches one way while it squeezes the other, in ripples running out from the source.
        vec2 off = gl_FragCoord.xy / vec2(size) - wave.zw;
        vec2 rim = gl_FragCoord.xy / vec2(size);
        rim = smoothstep(0.0, 0.12, min(rim, 1.0 - rim)); // nothing to show past the edges
        // It grows away from the source, but only so far, or one well off the screen would shred the picture.
        off *= vec2(1.0, -1.0) * rim * wave.x * sin(length(off) * 28.0 - wave.y) / max(1.0, length(off));
        ivec2 at = clamp(ivec2(gl_FragCoord.xy + off * vec2(size)), ivec2(0), size - 1);
        vec2 p = gl_FragCoord.xy / vec2(size) - 0.5;
        float r = length(p);
        ivec2 split = ivec2(round(p / max(r, 0.001) * rush * 3.0 * smoothstep(0.15, 0.6, r)));
        vec3 c = texelFetch(image, at, 0).rgb;
        c.r = texelFetch(image, clamp(at + split, ivec2(0), size - 1), 0).r;
        c.b = texelFetch(image, clamp(at - split, ivec2(0), size - 1), 0).b;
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
  draw.speed = amount => {
    uniforms.rush.value = amount;
  };
  draw.ripple = (strain, phase, { x, y }) => uniforms.wave.value.set(strain, phase, x / 2 + 0.5, y / 2 + 0.5);
  return draw;
}
