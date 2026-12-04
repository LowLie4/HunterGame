// Postprocesado propio y ligero: contorno de dibujo animado (a partir de la profundidad), brillo suave
// (bloom) en lo muy iluminado, saturación, viñeta, curva de tono ACES y paso a sRGB.
// Coste: la escena se dibuja en una textura con antialias (MSAA) y luego 4 pasadas de pantalla completa
// (brillo a 1/4 de resolución, desenfoque horizontal y vertical, y composición final).
import * as THREE from 'three';

const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Extrae lo más brillante y reduce a 1/4 de tamaño
const BRIGHT = /* glsl */`
uniform sampler2D tColor;
uniform vec2 texel;
uniform float threshold;
varying vec2 vUv;
void main() {
  vec3 c = vec3(0.0);
  c += texture2D(tColor, vUv + texel * vec2(-1.0, -1.0)).rgb;
  c += texture2D(tColor, vUv + texel * vec2(1.0, -1.0)).rgb;
  c += texture2D(tColor, vUv + texel * vec2(-1.0, 1.0)).rgb;
  c += texture2D(tColor, vUv + texel * vec2(1.0, 1.0)).rgb;
  c *= 0.25;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float k = smoothstep(threshold, threshold * 1.8, l);
  gl_FragColor = vec4(c * k, 1.0);
}`;

const BLUR = /* glsl */`
uniform sampler2D tColor;
uniform vec2 dir;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tColor, vUv).rgb * 0.2270;
  c += texture2D(tColor, vUv + dir * 1.3846).rgb * 0.3162;
  c += texture2D(tColor, vUv - dir * 1.3846).rgb * 0.3162;
  c += texture2D(tColor, vUv + dir * 3.2308).rgb * 0.0703;
  c += texture2D(tColor, vUv - dir * 3.2308).rgb * 0.0703;
  gl_FragColor = vec4(c, 1.0);
}`;

const FINAL = /* glsl */`
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tBloom;
uniform vec2 texel;
uniform float cameraNear;
uniform float cameraFar;
uniform float exposure;
uniform float bloomStrength;
uniform float outline;
uniform float saturation;
uniform float vignette;
uniform float debug;   // herramienta de desarrollo: 1 = ver bordes, 0.5 = ver profundidad
varying vec2 vUv;

float invDepth(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  float viewZ = (cameraNear * cameraFar) / ((cameraFar - cameraNear) * d - cameraFar);
  return -1.0 / viewZ; // 1/distancia: varía en línea recta sobre cualquier plano
}

// Igual que ACESFilmicToneMapping de Three.js
vec3 RRTAndODTFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 aces(vec3 color) {
  const mat3 ACESInputMat = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 ACESOutputMat = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  color *= exposure / 0.6;
  color = ACESInputMat * color;
  color = RRTAndODTFit(color);
  color = ACESOutputMat * color;
  return clamp(color, 0.0, 1.0);
}
vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, pow(c, vec3(0.41666)) * 1.055 - 0.055, step(0.0031308, c));
}

void main() {
  vec3 col = texture2D(tColor, vUv).rgb;
  // Contorno: laplaciano de 1/distancia (cero en planos; salta en siluetas y pliegues)
  if (outline > 0.0) {
    float c = invDepth(vUv);
    float l = invDepth(vUv - vec2(texel.x, 0.0)), r = invDepth(vUv + vec2(texel.x, 0.0));
    float u = invDepth(vUv + vec2(0.0, texel.y)), d = invDepth(vUv - vec2(0.0, texel.y));
    float lap = (l + r + u + d - 4.0 * c) / c;
    // Bordes que salen hacia la cámara (siluetas de objetos) fuertes; rincones hacia dentro, suaves
    float e = smoothstep(0.006, 0.03, -lap) + 0.55 * smoothstep(0.008, 0.04, lap);
    float dist = 1.0 / c;
    e *= 1.0 - smoothstep(18.0, 45.0, dist);
    col *= 1.0 - outline * min(e, 1.0);
    if (debug > 0.5) { gl_FragColor = vec4(vec3(min(e, 1.0)), 1.0); return; }
    if (debug > 0.0) { gl_FragColor = vec4(vec3(fract(1.0 / c)), 1.0); return; }
  }
  col += texture2D(tBloom, vUv).rgb * bloomStrength;
  col = aces(col);
  float g = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(mix(vec3(g), col, saturation), 0.0);
  vec2 q = vUv - 0.5;
  col *= 1.0 - vignette * smoothstep(0.25, 0.85, dot(q, q) * 2.2);
  gl_FragColor = vec4(toSRGB(col), 1.0);
}`;

export class PostFX {
  constructor(renderer) {
    this.renderer = renderer;
    this.size = new THREE.Vector2(1, 1);
    const hf = THREE.HalfFloatType;
    this.rtScene = new THREE.WebGLRenderTarget(1, 1, { type: hf, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.rtA = new THREE.WebGLRenderTarget(1, 1, { type: hf, depthBuffer: false });
    this.rtB = new THREE.WebGLRenderTarget(1, 1, { type: hf, depthBuffer: false });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    // Triángulo que cubre toda la pantalla
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const mk = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    this.mBright = mk(BRIGHT, { tColor: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 1.5 } });
    this.mBlur = mk(BLUR, { tColor: { value: null }, dir: { value: new THREE.Vector2() } });
    this.mFinal = mk(FINAL, {
      tColor: { value: this.rtScene.texture }, tDepth: { value: this.rtScene.depthTexture }, tBloom: { value: this.rtA.texture },
      texel: { value: new THREE.Vector2() }, cameraNear: { value: 0.05 }, cameraFar: { value: 300 },
      exposure: { value: 1 }, bloomStrength: { value: 0.35 }, outline: { value: 0.55 }, saturation: { value: 1.1 }, vignette: { value: 0.22 }, debug: { value: 0 },
    });
    this.quad = new THREE.Mesh(g, this.mFinal);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
  }

  setSize(w, h) {
    w = Math.max(1, Math.floor(w)); h = Math.max(1, Math.floor(h));
    if (this.size.x === w && this.size.y === h) return;
    this.size.set(w, h);
    this.rtScene.setSize(w, h);
    const qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    this.rtA.setSize(qw, qh);
    this.rtB.setSize(qw, qh);
    this.mBright.uniforms.texel.value.set(1 / w, 1 / h);
    // El contorno mide 1 píxel lógico (más fino en pantallas de mucha densidad no se vería)
    const px = Math.max(1, Math.round(h / 900));
    this.mFinal.uniforms.texel.value.set(px / w, px / h);
  }

  _pass(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.cam);
  }

  render(scene, camera, opts) {
    const r = this.renderer;
    r.setRenderTarget(this.rtScene);
    r.render(scene, camera);
    const qw = this.rtA.width, qh = this.rtA.height;
    this.mBright.uniforms.tColor.value = this.rtScene.texture;
    this.mBright.uniforms.threshold.value = opts.bloomThreshold;
    this._pass(this.mBright, this.rtA);
    this.mBlur.uniforms.tColor.value = this.rtA.texture;
    this.mBlur.uniforms.dir.value.set(1 / qw, 0);
    this._pass(this.mBlur, this.rtB);
    this.mBlur.uniforms.tColor.value = this.rtB.texture;
    this.mBlur.uniforms.dir.value.set(0, 1 / qh);
    this._pass(this.mBlur, this.rtA);
    const u = this.mFinal.uniforms;
    u.cameraNear.value = camera.near; u.cameraFar.value = camera.far;
    u.exposure.value = opts.exposure;
    u.bloomStrength.value = opts.bloom;
    u.outline.value = opts.outline;
    u.saturation.value = opts.saturation;
    u.vignette.value = opts.vignette;
    this._pass(this.mFinal, null);
  }

  dispose() {
    for (const t of [this.rtScene, this.rtA, this.rtB]) t.dispose();
  }
}
