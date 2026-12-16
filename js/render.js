// Escena Three.js: mapa, objetos (InstancedMesh por tipo), jugadores, cámaras y efectos.
import * as THREE from 'three';
import { PROPS } from './props.js';
import { DECOR } from './decor.js';
import { partsGeometry, structureGeometry, hunterParts, HUNTER_EYES, gunParts, eyesGeometry, ROUGHNESS } from './models.js';
import { buildTextureLayers, splatCanvas, blobCanvas } from './textures.js';
import { raycastWorld } from './physics.js';
import { levelAt, propBoxes } from './maps.js';
import { makeRng } from './rng.js';
import { PostFX } from './post.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

// detail: segmentos y biseles de los objetos · tex: tamaño de las texturas · post: contorno y brillo
// grass: matas de césped en el jardín
export const QUALITY = {
  baja: { shadows: 0, pixelRatio: 0.75, deco: 0.35, antialias: false, shadowRange: 0, detail: 0, tex: 256, post: false, grass: 0 },
  media: { shadows: 1024, pixelRatio: 1, deco: 0.7, antialias: true, shadowRange: 12, detail: 1, tex: 256, post: true, grass: 1400 },
  alta: { shadows: 2048, pixelRatio: 2, deco: 1, antialias: true, shadowRange: 15, detail: 2, tex: 512, post: true, grass: 3200 },
};

export const PAINT_COLORS = ['#ff3d7f', '#2ec4ff', '#ffd23f', '#7cff6b', '#b46bff', '#ff8a3d'];

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);
// Dirección de la que viene el sol (sombras algo inclinadas para que se vean)
const SUN_DIR = new THREE.Vector3(-0.3, 1, -0.4).normalize();

export class Renderer {
  constructor(canvas, quality = 'media') {
    this.qualityName = quality;
    this.q = QUALITY[quality] || QUALITY.media;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.q.antialias, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = this.q.shadows > 0;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.info.autoReset = false;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.05, 300);
    this.scene.add(this.camera);
    this.mats = [];               // materiales con brillo del entorno (se ajusta por mapa)
    this.propMat = this.makePropMaterial();
    this.tintMats = new Map();
    this.typeGeo = new Map();
    this.hunterGeo = new Map();
    this.players = new Map();
    this.hiddenProps = new Set();
    this.time = 0;
    this.rng = makeRng(4242);
    this.fov = 75;
    this.postOn = true;
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this._setupShadowDepth();
    this._setupLights();
    this._setupEffects();
    this._setupViewModel();
    this.resize();
  }

  // -------------------------------------------------------------------------
  // Materiales
  // -------------------------------------------------------------------------
  // Material de objetos y personajes: colores por vértice (con la oclusión ya horneada),
  // rugosidad y brillo propio por vértice (atributo pmat) y un grano muy suave en espacio del objeto
  makePropMaterial(o = {}) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, color: o.color ?? '#ffffff', fog: o.fog ?? true });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 pmat;\nvarying vec2 vMat;\nvarying vec3 vObj;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = pmat;\nvObj = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec2 vMat;
varying vec3 vObj;
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.95 + 0.1 * vnoise(vObj * 9.0);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vMat.x;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vMat.y * 2.5;');
    };
    mat.customProgramCacheKey = () => 'prop' + (o.fog === false ? 'nf' : '');
    this.mats.push(mat);
    return mat;
  }

  // Material de la estructura: lee la textura por capas (sampler2DArray) con UV del mundo;
  // el canal alfa de cada capa es la rugosidad
  _makeStructMaterial() {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
    const uArr = this.arrUniform;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uArr = uArr;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 tuv;\nattribute float layer;\nvarying vec3 vTex;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTex = vec3(tuv, layer);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uArr;\nvarying vec3 vTex;')
        .replace('#include <map_fragment>', 'vec4 texel = texture(uArr, vTex);\ndiffuseColor.rgb *= texel.rgb;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = texel.a;');
    };
    mat.customProgramCacheKey = () => 'texarray';
    this.mats.push(mat);
    return mat;
  }

  // Textura por capas de la estructura (se rehace si cambia el tamaño por la calidad)
  _ensureTextures() {
    if (this.texLayers && this.texLayers.size === this.q.tex) return;
    this.texLayers = buildTextureLayers(this.q.tex);
    const t = this.texLayers;
    const arr = new THREE.DataArrayTexture(t.data, t.size, t.size, t.names.length);
    arr.format = THREE.RGBAFormat;
    arr.type = THREE.UnsignedByteType;
    arr.colorSpace = THREE.SRGBColorSpace;
    arr.wrapS = arr.wrapT = THREE.RepeatWrapping;
    arr.magFilter = THREE.LinearFilter;
    arr.minFilter = THREE.LinearMipmapLinearFilter;
    arr.generateMipmaps = true;
    arr.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    arr.needsUpdate = true;
    if (this.texArray) this.texArray.dispose();
    this.texArray = arr;
    if (!this.arrUniform) this.arrUniform = { value: arr };
    this.arrUniform.value = arr;
    if (!this.structMat) this.structMat = this._makeStructMaterial();
  }

  // Sombras: los objetos por encima del techo del piso actual (dentro de la casa) no proyectan sombra.
  // Así la luz puede ir inclinada sin que el piso de arriba ensombrezca el de abajo.
  _setupShadowDepth() {
    this.shadowUniforms = { uCeil: { value: 1e9 }, uIndoor: { value: new THREE.Vector4(0, 0, 0, 0) } };
    const u = this.shadowUniforms;
    this.depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    this.depthMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
        .replace('#include <project_vertex>', `#include <project_vertex>
vec4 wp4 = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
wp4 = instanceMatrix * wp4;
#endif
vWP = (modelMatrix * wp4).xyz;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nuniform float uCeil;\nuniform vec4 uIndoor;')
        .replace('void main() {', `void main() {
  if (vWP.y > uCeil && vWP.x > uIndoor.x && vWP.x < uIndoor.z && vWP.z > uIndoor.y && vWP.z < uIndoor.w) discard;`);
    };
    this.depthMat.customProgramCacheKey = () => 'ceilcut';
  }

  _caster(mesh, on = true) {
    mesh.castShadow = on;
    if (on) mesh.customDepthMaterial = this.depthMat;
    return mesh;
  }

  // -------------------------------------------------------------------------
  // Calidad y tamaño
  // -------------------------------------------------------------------------
  setQuality(name) {
    const old = this.q;
    this.qualityName = name;
    this.q = QUALITY[name] || QUALITY.media;
    this.renderer.shadowMap.enabled = this.q.shadows > 0;
    this.sun.castShadow = this.q.shadows > 0;
    if (this.q.shadows > 0) {
      this.sun.shadow.mapSize.set(this.q.shadows, this.q.shadows);
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
      const r = this.q.shadowRange;
      Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r });
      this.sun.shadow.camera.updateProjectionMatrix();
    }
    // los materiales deben recompilarse al cambiar las sombras
    this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
    if (old.detail !== this.q.detail || old.tex !== this.q.tex) {
      // Cambia la geometría de los objetos o las texturas: se rehace todo el mapa
      this.typeGeo.clear(); this.hunterGeo.clear();
      if (this.decoGeo) this.decoGeo.clear();
      if (this.eyesGeo) this.eyesGeo.clear();
      this.hunterEyesGeo = null;
      if (this.map) { const hidden = [...this.hiddenProps]; this.loadMap(this.map); hidden.forEach((i) => this.setPropHidden(i, true)); }
    } else if (this.map) {
      this._buildDeco(this.map);
      this._buildGrass(this.map);
      this._buildBlobs(this.map);
      this._buildShadowCasters(this.map);
    }
    this.resize();
  }

  setFov(f) { this.fov = f; this.camera.fov = f; this.camera.updateProjectionMatrix(); }

  // Efectos de postprocesado (contorno y brillo); solo en calidad media y alta
  setPost(on) { this.postOn = !!on; }
  get postActive() { return this.postOn && this.q.post; }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.q.pixelRatio));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.post) {
      const v = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      this.post.setSize(v.x, v.y);
    }
  }

  // -------------------------------------------------------------------------
  // Luces: entorno (luz ambiente con dirección, generado por código) + sol con la única sombra
  // + luz de relleno fría sin sombra desde el otro lado
  // -------------------------------------------------------------------------
  _setupLights() {
    this.hemi = new THREE.HemisphereLight('#dff3ff', '#ffe2c4', 0.25);
    this.scene.add(this.hemi);
    this.key = new THREE.DirectionalLight('#cfe2ff', 0.5);
    this.key.position.set(0.6, 0.45, 0.65);
    this.scene.add(this.key, this.key.target);
    this.sun = new THREE.DirectionalLight('#ffffff', 2);
    this.sun.castShadow = this.q.shadows > 0;
    this.sun.shadow.mapSize.set(this.q.shadows || 512, this.q.shadows || 512);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.025;
    const r = this.q.shadowRange || 12;
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.05, far: 30 });
    this.scene.add(this.sun, this.sun.target);
    // Linterna del jugador local (sin sombra)
    this.flash = new THREE.SpotLight('#fff6d8', 0, 26, 0.48, 0.55, 1.2);
    this.flash.position.set(0.25, -0.2, 0);
    this.flash.target.position.set(0.1, -0.3, -5);
    this.camera.add(this.flash, this.flash.target);
    this.flashOn = false;
  }

  // Entorno para la luz ambiente y los brillos: una esfera con degradado (cielo, horizonte, suelo)
  // y un sol, convertida a mapa de entorno (PMREM). Todo generado por código.
  _buildEnvironment(map) {
    const env = new THREE.Scene();
    const sky = new THREE.Color(map.sky.top).lerp(new THREE.Color('#ffffff'), 0.55);
    const hor = new THREE.Color(map.sky.bottom).lerp(new THREE.Color('#fff1dc'), 0.5);
    const gnd = new THREE.Color(map.dark ? '#2a2440' : '#d9cbb8');
    const k = map.dark ? 0.35 : 1;
    const geo = new THREE.SphereGeometry(10, 32, 16);
    const cols = [];
    for (let i = 0; i < geo.attributes.position.count; i++) {
      const y = geo.attributes.position.getY(i) / 10;
      if (y >= 0) _c.copy(hor).lerp(sky, Math.min(1, y * 1.5)); else _c.copy(hor).lerp(gnd, Math.min(1, -y * 3)).multiplyScalar(0.8);
      _c.multiplyScalar(k);
      cols.push(_c.r, _c.g, _c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    env.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    if (!map.dark) {
      const sun = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8, 6.5) }));
      sun.position.copy(SUN_DIR).multiplyScalar(8);
      env.add(sun);
    }
    const rt = this.pmrem.fromScene(env, 0.02);
    env.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    if (this.envRT) this.envRT.dispose();
    this.envRT = rt;
    this.scene.environment = rt.texture;
  }

  // -------------------------------------------------------------------------
  // Mapa
  // -------------------------------------------------------------------------
  loadMap(map) {
    this.clearMap();
    this.map = map;
    this.hiddenProps.clear();
    const group = new THREE.Group();
    this.mapGroup = group;
    this.scene.add(group);

    // Cielo con degradado y sol
    this._buildSky(map, group);
    this.scene.fog = new THREE.Fog(map.sky.fog, map.sky.fogNear, map.sky.fogFar);
    this._buildEnvironment(map);
    const amb = map.sun.ambient;
    for (const m of this.mats) m.envMapIntensity = amb * 0.72;
    for (const m of this.tintMats.values()) m.envMapIntensity = amb * 0.72;
    this.hemi.intensity = amb * 0.12;
    this.key.intensity = map.sun.intensity * 0.22;
    this.sun.color.set(map.sun.color);
    this.sun.intensity = map.sun.intensity * 1.15;
    this.flashOn = !!map.dark;
    const ind = map.indoor || [0, 0, 0, 0];
    this.shadowUniforms.uIndoor.value.set(ind[0], ind[1], ind[2], ind[3]);

    // Estructura: una sola geometría y un solo material con textura por capas
    this._ensureTextures();
    const big = [];
    for (const p of map.props) {
      const def = PROPS[p.t];
      if (Math.max(...def.size) < 0.5 || def.ghost) continue;
      for (const bx of propBoxes(p)) big.push({ min: bx.min, max: bx.max });
    }
    const sg = structureGeometry(map.solids, this.texLayers, map.levels, big);
    this.structure = new THREE.Mesh(sg, this.structMat);
    this.structure.receiveShadow = true;
    this.structure.castShadow = false;
    group.add(this.structure);

    // Objetos: un InstancedMesh por tipo
    this.propMeshes = new Map();
    this.propRef = [];
    const byType = new Map();
    map.props.forEach((p, i) => { if (!byType.has(p.t)) byType.set(p.t, []); byType.get(p.t).push(i); });
    for (const [t, list] of byType) {
      const def = PROPS[t];
      const geo = this.getTypeGeometry(t);
      const mesh = new THREE.InstancedMesh(geo, this.propMat, list.length);
      // Los objetos fijos proyectan sombra desde una geometría fusionada (ver _buildShadowCasters);
      // los únicos llevan la suya porque se esconden cuando alguien los copia.
      this._caster(mesh, def.unique && Math.max(...def.size) >= 0.35);
      mesh.receiveShadow = true;
      list.forEach((idx, k) => {
        const p = map.props[idx];
        mesh.setMatrixAt(k, propMatrix(p.x, p.y, p.z, p.yaw));
        mesh.setColorAt(k, _c.set(def.tints ? def.tints[p.tint % def.tints.length] : '#ffffff'));
        this.propRef[idx] = { mesh, k };
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
      this.propMeshes.set(t, mesh);
    }
    this._buildDeco(map);
    this._buildGrass(map);
    this._buildBlobs(map);
    this._buildSurroundings(map, group);
    this._buildShadowCasters(map);

    // Contorno del objeto apuntado
    this.outline = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#ffe14d', side: THREE.BackSide, fog: false }));
    this.outline.visible = false;
    this.outline.matrixAutoUpdate = false;
    group.add(this.outline);
    this.outlineIdx = -1;
  }

  _buildSky(map, group) {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        top: { value: new THREE.Color(map.sky.top) }, bottom: { value: new THREE.Color(map.sky.bottom) },
        sunDir: { value: SUN_DIR.clone() }, sunOn: { value: map.dark ? 0 : 1 },
      },
      vertexShader: `varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform float sunOn; varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y * 1.6 + 0.15, 0.0, 1.0);
  vec3 c = mix(bottom, top, h);
  float s = max(dot(d, sunDir), 0.0);
  c += sunOn * (vec3(1.0, 0.85, 0.6) * pow(s, 12.0) * 0.35 + vec3(1.0, 0.95, 0.8) * smoothstep(0.9975, 0.9985, s) * 3.0);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(250, 32, 16), mat);
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    group.add(this.sky);
    // Nubes redondas que se mueven despacio (una sola llamada de dibujo)
    this.clouds = null;
    if (!map.dark) {
      if (!this.cloudMat) this.cloudMat = this.makePropMaterial({ fog: false });
      const parts = [];
      const r = makeRng(5);
      for (let i = 0; i < 7; i++) parts.push({ s: 'sph', c: '#ffffff', p: [(i - 3) * 2.2 + r.range(-0.5, 0.5), r.range(0, 1.2), r.range(-1, 1)], d: [r.range(1.6, 2.8)], k: [1, 0.75, 1], g: 1, e: 0.22 });
      parts.push({ s: 'sph', c: '#eef4ff', p: [0, -0.4, 0], d: [5.5], k: [1.6, 0.35, 0.8], g: 1, e: 0.2 });
      const geo = partsGeometry(parts, 1, { detail: 1, flat: true });
      const n = 14;
      this.clouds = new THREE.InstancedMesh(geo, this.cloudMat, n);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r.range(-0.2, 0.2), d = r.range(150, 210);
        _e.set(0, r.range(0, 6), 0);
        _m.compose(_v.set(Math.cos(a) * d, r.range(45, 75), Math.sin(a) * d), _q.setFromEuler(_e), _s.setScalar(r.range(2.2, 3.6)));
        this.clouds.setMatrixAt(i, _m);
      }
      this.clouds.frustumCulled = false;
      group.add(this.clouds);
    }
  }

  _buildDeco(map) {
    if (this.decoGroup) { this.mapGroup.remove(this.decoGroup); this.decoGroup.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); }
    const g = new THREE.Group();
    this.decoGroup = g;
    const byType = new Map();
    const rng = makeRng(77);
    for (const d of map.deco) {
      const def = DECOR[d.d];
      const keep = rng() < this.q.deco;
      if (def.fine && !keep) continue;
      if (!byType.has(d.d)) byType.set(d.d, []);
      byType.get(d.d).push(d);
    }
    this.decoGeo = this.decoGeo || new Map();
    for (const [id, list] of byType) {
      if (!this.decoGeo.has(id)) this.decoGeo.set(id, partsGeometry(DECOR[id].parts, 1, { flat: !DECOR[id].ground, detail: this.q.detail, rough: DECOR[id].rough ?? 0.8 }));
      const mesh = new THREE.InstancedMesh(this.decoGeo.get(id), this.propMat, list.length);
      mesh.receiveShadow = true;
      list.forEach((d, k) => {
        _e.set(d.rx || 0, d.yaw || 0, 0, 'YXZ');
        _q.setFromEuler(_e);
        _m.compose(_v.set(d.x, d.y, d.z), _q, d.sx ? _s.set(d.sx, d.sy ?? 1, d.sz ?? 1) : _s.setScalar(d.k || 1));
        mesh.setMatrixAt(k, _m);
      });
      mesh.computeBoundingSphere();
      g.add(mesh);
    }
    this.mapGroup.add(g);
  }

  // Sombras de todo lo fijo (objetos no únicos y decoración) en UNA sola geometría sencilla.
  // Solo se ve en el mapa de sombras: en la vista normal no escribe ni color ni profundidad.
  _buildShadowCasters(map) {
    if (this.shadowCasters) { this.mapGroup.remove(this.shadowCasters); this.shadowCasters.geometry.dispose(); this.shadowCasters = null; }
    if (!this.q.shadows) return;
    this.shadowGeo = this.shadowGeo || new Map();
    const simple = (key, parts, h, flat) => {
      if (!this.shadowGeo.has(key)) {
        const g = partsGeometry(parts, h, { detail: 0, ao: false, flat });
        const only = new THREE.BufferGeometry();
        only.setAttribute('position', g.attributes.position);
        this.shadowGeo.set(key, only);
      }
      return this.shadowGeo.get(key);
    };
    const geos = [];
    const add = (g, x, y, z, yaw, rx = 0, sc = null) => {
      const c = g.clone();
      _e.set(rx, yaw, 0, 'YXZ');
      c.applyMatrix4(_m.compose(_v.set(x, y, z), _q.setFromEuler(_e), sc || _s.set(1, 1, 1)));
      geos.push(c);
    };
    for (const p of map.props) {
      const def = PROPS[p.t];
      if (def.unique || Math.max(...def.size) < 0.35) continue;
      add(simple('p' + p.t, def.parts, def.size[1], false), p.x, p.y, p.z, p.yaw);
    }
    {
      // la decoración fina (cuadros, flores…) no da sombra; la gruesa se dibuja siempre
      for (const d of map.deco) {
        const def = DECOR[d.d];
        if (def.fine) continue;
        add(simple('d' + d.d, def.parts, 1, !def.ground), d.x, d.y, d.z, d.yaw || 0, d.rx || 0, d.sx ? new THREE.Vector3(d.sx, d.sy ?? 1, d.sz ?? 1) : new THREE.Vector3().setScalar(d.k || 1));
      }
    }
    if (!geos.length) return;
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    merged.computeBoundingSphere();
    if (!this.shadowOnlyMat) this.shadowOnlyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const mesh = new THREE.Mesh(merged, this.shadowOnlyMat);
    this._caster(mesh);
    mesh.frustumCulled = false;
    this.shadowCasters = mesh;
    this.mapGroup.add(mesh);
  }

  // Alrededores (más allá de la valla): prado, árboles y colinas lejanas, todo fusionado en una geometría
  _buildSurroundings(map, group) {
    if (!map.outside) return;
    const o = map.outside;
    const cx = (map.bounds.min[0] + map.bounds.max[0]) / 2, cz = (map.bounds.min[2] + map.bounds.max[2]) / 2;
    const half = Math.max(map.bounds.max[0] - map.bounds.min[0], map.bounds.max[2] - map.bounds.min[2]) / 2;
    const geos = [];
    // Con «sea» el suelo de fuera es mar (más bajo, sin árboles) y las colinas son islas lejanas
    const gy = o.y ?? -0.04;
    const ground = new THREE.CircleGeometry(260, 48).rotateX(-Math.PI / 2).translate(cx, gy, cz).toNonIndexed();
    const n = ground.attributes.position.count;
    ground.deleteAttribute('uv');
    _c.set(o.ground).convertSRGBToLinear();
    ground.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n).fill(0).flatMap(() => [_c.r, _c.g, _c.b]), 3));
    ground.setAttribute('pmat', new THREE.Float32BufferAttribute(new Array(n).fill(0).flatMap(() => [1, 0]), 2));
    geos.push(ground);
    const r = makeRng(hashStr(map.id) + 3);
    const trees = [['arbol', 0.55], ['pino', 1]];
    const tg = trees.map(([id]) => partsGeometry(DECOR[id].parts, 1, { detail: 0, rough: 0.9 }));
    const hill = partsGeometry([{ s: 'ico', c: o.hill || '#8fd27e', p: [0, 0, 0], d: [1] }], 1, { detail: 0, ao: false, flat: true, rough: 1 });
    const place = (g, x, y, z, yaw, sx, sy = sx, sz = sx) => {
      const c = g.clone();
      c.applyMatrix4(_m.compose(_v.set(x, y, z), _q.setFromAxisAngle(UP, yaw), _s.set(sx, sy, sz)));
      geos.push(c);
    };
    for (let i = 0; i < (o.sea ? 0 : 90); i++) {
      const a = r() * Math.PI * 2, d = half + 6 + Math.pow(r(), 0.7) * 70;
      const t = r() < trees[0][1] ? 0 : 1;
      place(tg[t], cx + Math.cos(a) * d * 1.05, 0, cz + Math.sin(a) * d, r() * 6, 1 + r() * 1.2);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + r() * 0.4, d = 115 + r() * 30;
      place(hill, cx + Math.cos(a) * d, gy - 4, cz + Math.sin(a) * d, r() * 6, 30 + r() * 25, 10 + r() * 12, 22 + r() * 14);
    }
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose()); tg.forEach((g) => g.dispose()); hill.dispose();
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, this.propMat);
    mesh.receiveShadow = true;
    this.surroundings = mesh;
    group.add(mesh);
  }

  // Matas de césped y florecillas sobre el césped (solo decoración; cantidad según la calidad)
  _buildGrass(map) {
    if (this.grassGroup) { this.mapGroup.remove(this.grassGroup); this.grassGroup.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); }
    this.grassGroup = null;
    const n = this.q.grass;
    if (!n) return;
    const lawns = map.solids.filter((s) => !s.hidden && (s.m === 'cesped' || s.m?.py === 'cesped'));
    if (!lawns.length) return;
    const blockers = map.solids.filter((s) => !s.hidden || s.ao).map((s) => s.b)
      .concat(map.props.flatMap((p) => propBoxes(p).map((b) => [...b.min, ...b.max])));
    const area = lawns.map((s) => (s.b[3] - s.b[0]) * (s.b[5] - s.b[2]));
    const total = area.reduce((a, b) => a + b, 0);
    const rng = makeRng(31);
    const pick = () => { let t = rng() * total; for (let i = 0; i < lawns.length; i++) { t -= area[i]; if (t <= 0) return lawns[i]; } return lawns[0]; };
    const tufts = [], flowers = [];
    for (let tries = 0; tries < n * 3 && tufts.length + flowers.length < n; tries++) {
      const s = pick().b;
      const x = s[0] + rng() * (s[3] - s[0]), z = s[2] + rng() * (s[5] - s[2]), y = s[4];
      let free = true;
      for (const b of blockers) {
        if (x > b[0] - 0.12 && x < b[3] + 0.12 && z > b[2] - 0.12 && z < b[5] + 0.12 && b[4] > y + 0.005 && b[1] < y + 0.4) { free = false; break; }
      }
      if (!free) continue;
      (rng() < 0.12 ? flowers : tufts).push([x, y, z, rng() * 6.28, 0.7 + rng() * 0.7]);
    }
    if (!this.grassGeo) {
      const blades = [];
      const r = makeRng(8);
      const greens = ['#4fae52', '#5cc96b', '#3f9e46', '#6cd06a'];
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + r.range(-0.3, 0.3), d = r.range(0.02, 0.07), h = r.range(0.14, 0.26);
        blades.push({ s: 'cone', c: greens[i % 4], p: [Math.cos(a) * d, h / 2, Math.sin(a) * d], d: [0.022, h], n: 3, r: [Math.sin(a) * 0.35, a, Math.cos(a) * 0.35] });
      }
      this.grassGeo = partsGeometry(blades, 0.25, { detail: 0, ao: false, rough: 0.9 });
      const fl = [{ s: 'cyl', c: '#3f9e46', p: [0, 0.1, 0], d: [0.008, 0.008, 0.2], n: 4 }];
      ['#ffffff', '#ffd23f', '#ff8fc1'].forEach((c, i) => fl.push({ s: 'sph', c, p: [Math.cos(i * 2.1) * 0.03, 0.2, Math.sin(i * 2.1) * 0.03], d: [0.028], k: [1, 0.6, 1] }));
      fl.push({ s: 'sph', c: '#ffc94a', p: [0, 0.215, 0], d: [0.018] });
      this.flowerGeo = partsGeometry(fl, 0.22, { detail: 0, ao: false, rough: 0.7 });
      this.grassMat = this.makeWindMaterial();
    }
    const g = new THREE.Group();
    for (const [list, geo] of [[tufts, this.grassGeo], [flowers, this.flowerGeo]]) {
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(geo, this.grassMat, list.length);
      list.forEach(([x, y, z, yaw, k], i) => {
        _m.compose(_v.set(x, y, z), _q.setFromAxisAngle(UP, yaw), _s.setScalar(k));
        mesh.setMatrixAt(i, _m);
      });
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      g.add(mesh);
    }
    this.grassGroup = g;
    this.mapGroup.add(g);
  }

  // Material del césped: como el de los objetos, con un vaivén suave por el viento
  makeWindMaterial() {
    const mat = this.makePropMaterial();
    const base = mat.onBeforeCompile;
    this.windTime = this.windTime || { value: 0 };
    const t = this.windTime;
    mat.onBeforeCompile = (sh) => {
      base(sh);
      sh.uniforms.uTime = t;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
vec2 ip = instanceMatrix[3].xz;
#else
vec2 ip = vec2(0.0);
#endif
float sway = sin(uTime * 1.7 + ip.x * 0.6 + ip.y * 0.4) * 0.5 + sin(uTime * 3.1 + ip.x * 1.3) * 0.25;
transformed.xz += vec2(0.7, 0.4) * sway * transformed.y * 0.35;`);
    };
    mat.customProgramCacheKey = () => 'wind';
    return mat;
  }

  // Sombras de contacto: manchas suaves bajo los objetos que no proyectan sombra y bajo los jugadores
  _buildBlobs(map) {
    if (!this.blobMat) {
      const tex = new THREE.CanvasTexture(blobCanvas());
      this.blobMat = new THREE.MeshBasicMaterial({ map: tex, color: '#2a1a10', transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
      this.blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    }
    if (this.blobs) { this.mapGroup.remove(this.blobs); this.blobs.dispose(); }
    const list = [];
    const shadows = this.q.shadows > 0;
    map.props.forEach((p, i) => {
      const def = PROPS[p.t];
      if (def.wall || def.ghost) return;
      const casts = Math.max(...def.size) >= 0.35;
      if (shadows && casts) return;
      list.push(i);
    });
    this.blobs = new THREE.InstancedMesh(this.blobGeo, this.blobMat, Math.max(1, list.length));
    this.blobs.count = list.length;
    this.blobRef = new Map();
    list.forEach((i, k) => { this.blobRef.set(i, k); this._setBlob(i, false); });
    this.blobs.renderOrder = 1;
    this.mapGroup.add(this.blobs);
    if (!this.playerBlobs) {
      this.playerBlobs = new THREE.InstancedMesh(this.blobGeo, this.blobMat, 16);
      this.playerBlobs.count = 0;
      this.playerBlobs.frustumCulled = false;
      this.playerBlobs.renderOrder = 1;
      this.scene.add(this.playerBlobs);
    }
  }

  _setBlob(idx, hidden) {
    const k = this.blobRef?.get(idx);
    if (k === undefined) return;
    const p = this.map.props[idx], def = PROPS[p.t];
    const w = def.size[0] * 1.25 + 0.06, d = def.size[2] * 1.25 + 0.06;
    _m.compose(_v.set(p.x, p.y + 0.004, p.z), _q.setFromAxisAngle(UP, p.yaw), hidden ? _s.set(0, 0, 0) : _s.set(w, 1, d));
    this.blobs.setMatrixAt(k, _m);
    this.blobs.instanceMatrix.needsUpdate = true;
  }

  clearMap() {
    this.setReveal(null);
    if (!this.mapGroup) return;
    this.scene.remove(this.mapGroup);
    this.mapGroup.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o === this.structure || o === this.sky || o === this.surroundings) o.geometry.dispose();
    });
    if (this.shadowCasters) this.shadowCasters.geometry.dispose();
    this.shadowCasters = null;
    this.mapGroup = null;
    this.decoGroup = null;
    this.grassGroup = null;
    this.blobs = null;
    for (const p of this.players.values()) this.scene.remove(p.root);
    this.players.clear();
  }

  getTypeGeometry(t) {
    if (!this.typeGeo.has(t)) {
      const def = PROPS[t];
      this.typeGeo.set(t, partsGeometry(def.parts, def.size[1], { detail: this.q.detail, rough: ROUGHNESS[def.mat] ?? 0.6 }));
    }
    return this.typeGeo.get(t);
  }

  // Esconde o muestra un objeto del mapa (cuando un jugador copia un objeto único)
  setPropHidden(idx, hidden) {
    const r = this.propRef[idx];
    if (!r) return;
    if (hidden) this.hiddenProps.add(idx); else this.hiddenProps.delete(idx);
    const p = this.map.props[idx];
    r.mesh.setMatrixAt(r.k, hidden ? _m.makeScale(0, 0, 0) : propMatrix(p.x, p.y, p.z, p.yaw));
    r.mesh.instanceMatrix.needsUpdate = true;
    this._setBlob(idx, hidden);
  }

  // Resalta el objeto que se va a copiar
  setOutline(idx) {
    if (idx === this.outlineIdx) return;
    this.outlineIdx = idx;
    if (idx < 0) { this.outline.visible = false; return; }
    const p = this.map.props[idx];
    const def = PROPS[p.t];
    this.outline.geometry = this.getTypeGeometry(p.t);
    const h = def.size[1];
    const s = 1 + Math.min(0.12, 0.035 / Math.max(0.05, Math.min(...def.size)) + 0.03);
    this.outline.matrix.copy(propMatrix(p.x, p.y, p.z, p.yaw))
      .multiply(_m.makeTranslation(0, h / 2, 0))
      .multiply(new THREE.Matrix4().makeScale(s, s, s))
      .multiply(new THREE.Matrix4().makeTranslation(0, -h / 2, 0));
    this.outline.visible = true;
  }

  // -------------------------------------------------------------------------
  // Jugadores
  // -------------------------------------------------------------------------
  // states: [{ id, team (1 cazador, 2 objeto), alive, x,y,z, yaw, bodyYaw, ptype, tint, color, hat, local }]
  // viewerTeam: equipo de quien mira (para enseñar los ojos solo a los compañeros)
  // xray: ids de jugadores que se dibujan también a través de las paredes (fin de ronda)
  syncPlayers(states, viewerTeam, firstPersonId, xray = null) {
    const seen = new Set();
    let nb = 0;
    for (const s of states) {
      seen.add(s.id);
      let r = this.players.get(s.id);
      if (!r) { r = { root: new THREE.Group(), key: '', blink: 2 + this.rng() * 3 }; this.scene.add(r.root); this.players.set(s.id, r); }
      const visible = s.alive && s.team !== 0;
      r.root.visible = visible && s.id !== firstPersonId;
      if (!visible) continue;
      const key = s.team === 1 ? `h${s.color}:${s.hat}` : `p${s.ptype}:${s.tint}`;
      if (key !== r.key) this._rebuildPlayer(r, s, key);
      const ghost = !!(xray && xray.has(s.id));
      if (ghost && !r.ghost) {
        r.ghost = new THREE.Mesh(r.mesh.geometry, this._ghostMat());
        r.ghost.renderOrder = 19;
        r.mesh.add(r.ghost);
      }
      if (r.ghost) r.ghost.visible = ghost;
      if (r.eyes) r.eyes.visible = viewerTeam === 2;
      r.root.position.set(s.x, s.y, s.z);
      const sp = Math.min(1, (s.speed || 0) / 4);
      if (s.team === 1) {
        r.root.rotation.set(0, s.yaw, 0);
        // balanceo al andar, inclinación hacia delante y parpadeo de vez en cuando
        r.mesh.position.y = Math.abs(Math.sin(this.time * 10)) * 0.06 * sp;
        r.mesh.rotation.set(-0.1 * sp, 0, Math.sin(this.time * 10) * 0.06 * sp);
        r.blink -= 1 / 60;
        if (r.blink < -0.12) r.blink = 2 + this.rng() * 3.5;
        r.hEyes.scale.y = r.blink < 0 ? 0.12 : 1;
      } else {
        r.root.rotation.set(0, s.bodyYaw || 0, 0);
        // los objetos se tambalean un poquito al moverse
        r.mesh.rotation.z = Math.sin(this.time * 14) * 0.05 * sp;
        r.mesh.position.y = Math.abs(Math.sin(this.time * 14)) * 0.03 * sp;
        if (r.eyes) { r.eyes.rotation.z = r.mesh.rotation.z; r.eyes.position.y = r.mesh.position.y; }
      }
      // Sombra de contacto en el suelo que hay debajo
      if (r.root.visible && nb < 16) {
        let gy = s.y;
        if (this.world) {
          const hit = raycastWorld(this.world, s.x, s.y + 0.1, s.z, 0, -1, 0, 4, -2);
          gy = hit ? s.y + 0.1 - hit.t : s.y - 4;
        }
        const fade = Math.max(0, 1 - (s.y - gy) / 2.5);
        const w = (s.team === 1 ? 0.75 : r.blobW) * (0.5 + 0.5 * fade), d = (s.team === 1 ? 0.75 : r.blobD) * (0.5 + 0.5 * fade);
        _m.compose(_v.set(s.x, gy + 0.006, s.z), _q.setFromAxisAngle(UP, s.team === 1 ? s.yaw : (s.bodyYaw || 0)), _s.set(w * fade, 1, d * fade));
        this.playerBlobs.setMatrixAt(nb++, _m);
      }
    }
    if (this.playerBlobs) { this.playerBlobs.count = nb; this.playerBlobs.instanceMatrix.needsUpdate = true; }
    for (const [id, r] of this.players) if (!seen.has(id)) { this.scene.remove(r.root); this.players.delete(id); }
  }

  _rebuildPlayer(r, s, key) {
    r.root.clear();
    r.key = key;
    r.ghost = null;
    r.eyes = null;
    r.hEyes = null;
    if (s.team === 1) {
      const gk = `${s.color}:${s.hat}`;
      if (!this.hunterGeo.has(gk)) this.hunterGeo.set(gk, partsGeometry(hunterParts(s.color, s.hat, false), 1.6, { detail: this.q.detail, rough: 0.5 }));
      if (!this.hunterEyesGeo) {
        this.hunterEyesGeo = partsGeometry(HUNTER_EYES.map((p) => ({ ...p, p: [p.p[0], p.p[1] - 1.4, p.p[2]] })), 1, { flat: true, ao: false, detail: this.q.detail });
      }
      r.mesh = new THREE.Mesh(this.hunterGeo.get(gk), this.propMat);
      r.hEyes = new THREE.Mesh(this.hunterEyesGeo, this.propMat);
      r.hEyes.position.y = 1.4;
      r.mesh.add(r.hEyes);
    } else {
      const def = PROPS[s.ptype];
      r.mesh = new THREE.Mesh(this.getTypeGeometry(s.ptype), this.tintMat(def.tints ? def.tints[s.tint % def.tints.length] : '#ffffff'));
      this.eyesGeo = this.eyesGeo || new Map();
      if (!this.eyesGeo.has(s.ptype)) this.eyesGeo.set(s.ptype, eyesGeometry(def.size));
      r.eyes = new THREE.Mesh(this.eyesGeo.get(s.ptype), this.propMat);
      r.root.add(r.eyes);
      r.blobW = def.size[0] * 1.2 + 0.1; r.blobD = def.size[2] * 1.2 + 0.1;
    }
    this._caster(r.mesh);
    r.mesh.receiveShadow = true;
    r.root.add(r.mesh);
  }

  tintMat(hex) {
    if (!this.tintMats.has(hex)) {
      const m = this.makePropMaterial({ color: hex });
      m.envMapIntensity = this.propMat.envMapIntensity;
      this.tintMats.set(hex, m);
    }
    return this.tintMats.get(hex);
  }

  // -------------------------------------------------------------------------
  // Cámaras
  // -------------------------------------------------------------------------
  setFirstPerson(x, y, z, yaw, pitch) {
    this.camera.position.set(x, y, z);
    this.camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }

  // Tercera persona alrededor de un punto; la cámara no atraviesa paredes
  setThirdPerson(tx, ty, tz, yaw, pitch, dist, world, skipRef = -2) {
    const cp = Math.cos(pitch);
    const dx = Math.sin(yaw) * cp, dy = -Math.sin(pitch), dz = Math.cos(yaw) * cp;
    let d = dist;
    if (world) {
      const hit = raycastWorld(world, tx, ty, tz, dx, dy, dz, dist + 0.3, skipRef);
      if (hit) d = Math.max(0.3, hit.t - 0.3);
    }
    this.camera.position.set(tx + dx * d, ty + dy * d, tz + dz * d);
    this.camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }

  // -------------------------------------------------------------------------
  // Arma en primera persona
  // -------------------------------------------------------------------------
  _setupViewModel() {
    this.viewModel = new THREE.Group();
    this.guns = [0, 1].map((k) => {
      const m = new THREE.Mesh(partsGeometry(gunParts(k), 0.2, { flat: true }), this.propMat);
      m.visible = false;
      this.viewModel.add(m);
      return m;
    });
    this.viewModel.position.set(0.17, -0.16, -0.45);
    this.viewModel.scale.setScalar(0.5);
    this.camera.add(this.viewModel);
    this.recoil = 0;
    this.viewModel.visible = false;
  }

  showViewModel(on, weapon = 0, speed = 0) {
    this.viewModel.visible = on;
    this.guns.forEach((g, i) => { g.visible = i === weapon; });
    const bob = Math.min(1, speed / 4);
    this.viewModel.position.set(0.17 + Math.sin(this.time * 8) * 0.01 * bob, -0.16 + Math.abs(Math.cos(this.time * 8)) * 0.01 * bob, -0.45 + this.recoil * 0.04);
    this.viewModel.rotation.x = this.recoil * 0.25;
  }

  muzzleWorld(out = new THREE.Vector3()) {
    out.set(0, 0.02, -0.32);
    return this.guns[0].localToWorld(out);
  }

  // -------------------------------------------------------------------------
  // Efectos: salpicaduras, gotas, proyectiles, granadas, notas, radar
  // -------------------------------------------------------------------------
  _setupEffects() {
    const tex = new THREE.CanvasTexture(splatCanvas());
    tex.colorSpace = THREE.SRGBColorSpace;
    this.splats = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({
      map: tex, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }), 260);
    this.splats.count = 0;
    this.splats.frustumCulled = false;
    this.splatNext = 0;
    this.scene.add(this.splats);

    this.parts = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial(), 500);
    this.parts.frustumCulled = false;
    this.parts.count = 0;
    this.partList = [];
    this.scene.add(this.parts);

    this.radarMat = new THREE.MeshBasicMaterial({ color: '#ff4d6d', transparent: true, opacity: 0.45, depthWrite: false, fog: false });
    this.radarMarks = [];
    this.grenadeMeshes = new Map();
    this.grenadeGeo = partsGeometry([
      { s: 'sph', c: '#ff3d7f', p: [0, 0, 0], d: [0.11] },
      { s: 'cyl', c: '#ffd23f', p: [0, 0.11, 0], d: [0.03, 0.03, 0.06], n: 8 },
    ], 1, { flat: true });
  }

  addSplat(pos, normal, color, size = 0.35) {
    const k = this.splatNext;
    this.splatNext = (this.splatNext + 1) % 260;
    this.splats.count = Math.max(this.splats.count, k + 1);
    _v.set(normal[0], normal[1], normal[2]).normalize();
    _q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _v);
    // giro aleatorio sobre la normal
    _q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), this.rng() * 6.28));
    _m.compose(new THREE.Vector3(pos[0] + _v.x * 0.012, pos[1] + _v.y * 0.012, pos[2] + _v.z * 0.012), _q, _s.setScalar(size));
    this.splats.setMatrixAt(k, _m);
    this.splats.setColorAt(k, _c.set(color));
    this.splats.instanceMatrix.needsUpdate = true;
    this.splats.instanceColor.needsUpdate = true;
  }

  clearSplats() { this.splats.count = 0; this.splatNext = 0; }

  // Partícula: { p, v, life, max, size, color, grav, onEnd }
  addParticle(o) {
    if (this.partList.length >= 500) this.partList.shift();
    this.partList.push({ grav: 9, size: 0.04, ...o, max: o.life });
  }

  burst(pos, color, n = 10, speed = 3, size = 0.04) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2, u = this.rng() * 2 - 1, s = Math.sqrt(1 - u * u);
      const sp = speed * (0.4 + this.rng() * 0.8);
      this.addParticle({ p: [...pos], v: [Math.cos(a) * s * sp, Math.abs(u) * sp + 1, Math.sin(a) * s * sp], life: 0.4 + this.rng() * 0.4, color, size: size * (0.6 + this.rng() * 0.8) });
    }
  }

  // Disparo visual: proyectil del arma al punto de impacto, salpicadura al llegar
  shotEffect(from, to, weapon, kind, normal, color, isLocal) {
    const start = isLocal ? this.muzzleWorld(new THREE.Vector3()).toArray() : from;
    const d = Math.hypot(to[0] - start[0], to[1] - start[1], to[2] - start[2]);
    const speed = weapon === 1 ? 70 : 38;
    const life = Math.max(0.03, d / speed);
    const v = [(to[0] - start[0]) / life, (to[1] - start[1]) / life, (to[2] - start[2]) / life];
    const col = weapon === 1 ? color : '#7fd6ff';
    const onEnd = () => {
      if (kind > 0) {
        this.burst(to, col, weapon === 1 ? 8 : 5, 2.5, weapon === 1 ? 0.04 : 0.03);
        if (normal && kind !== 3) this.addSplat(to, normal, col, weapon === 1 ? 0.3 + this.rng() * 0.15 : 0.18 + this.rng() * 0.1);
      }
    };
    this.addParticle({ p: [...start], v, life, color: col, size: weapon === 1 ? 0.05 : 0.035, grav: 0, onEnd });
    if (weapon === 0) {
      for (let i = 1; i < 3; i++) this.addParticle({ p: [...start], v: v.map((x) => x * (0.85 - i * 0.1)), life: life / (0.85 - i * 0.1), color: col, size: 0.025, grav: 0 });
    }
    if (isLocal) this.recoil = 1;
  }

  boomEffect(pos, color) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + this.rng();
      const r = 0.6 + this.rng() * 1.8;
      // salpicaduras en el suelo alrededor
      this.addSplat([pos[0] + Math.cos(a) * r, pos[1] - 0.0, pos[2] + Math.sin(a) * r], [0, 1, 0], PAINT_COLORS[i % PAINT_COLORS.length], 0.6 + this.rng() * 0.6);
    }
    this.addSplat(pos, [0, 1, 0], color, 1.8);
    for (let i = 0; i < 6; i++) this.burst(pos, PAINT_COLORS[i], 8, 7, 0.07);
  }

  grenadeSpawn(id, pos, vel) {
    const m = this._caster(new THREE.Mesh(this.grenadeGeo, this.propMat));
    m.position.set(pos[0], pos[1], pos[2]);
    this.scene.add(m);
    this.grenadeMeshes.set(id, { m, v: [...vel] });
  }

  grenadeRemoveNear(pos) {
    let best = null, bd = Infinity;
    for (const [id, g] of this.grenadeMeshes) {
      const d = g.m.position.distanceTo(_v.set(pos[0], pos[1], pos[2]));
      if (d < bd) { bd = d; best = id; }
    }
    if (best !== null) { this.scene.remove(this.grenadeMeshes.get(best).m); this.grenadeMeshes.delete(best); }
  }

  notes(pos, color = '#ffd23f') {
    for (let i = 0; i < 6; i++) {
      this.addParticle({ p: [pos[0] + (this.rng() - 0.5) * 0.3, pos[1] + 0.2, pos[2] + (this.rng() - 0.5) * 0.3], v: [(this.rng() - 0.5) * 1.2, 1.6 + this.rng(), (this.rng() - 0.5) * 1.2], life: 1.0 + this.rng() * 0.5, color: PAINT_COLORS[(i + 2) % PAINT_COLORS.length] || color, size: 0.06, grav: -0.5 });
    }
  }

  // Zonas rojas del radar: el objeto está en algún sitio dentro del círculo (radio = error del radar)
  radar(pts, radius = 7) {
    for (const r of this.radarMarks) if (!r.dead) { this.scene.remove(r.m); r.m.geometry.dispose(); }
    this.radarMarks = pts.map((p) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 4, 40, 1, true), this.radarMat);
      m.position.set(p[0], p[1] + 2, p[2]);
      this.scene.add(m);
      return { m, t: 0 };
    });
  }

  // Silueta amarilla que se ve a través de todo (para los rayos X del fin de ronda)
  _ghostMat() {
    if (!this.ghostMat) this.ghostMat = new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.5, depthTest: false, depthWrite: false });
    return this.ghostMat;
  }

  // Fin de ronda: una marca con el nombre en el sitio donde estaba cada objeto, visible a través de las paredes.
  // items: [{ x, y, z, name, alive }] (alive: aguantó hasta el final; si no, es donde lo encontraron)
  setReveal(items) {
    if (this.revealGroup) {
      this.scene.remove(this.revealGroup);
      this.revealGroup.traverse((o) => { if (o.material && o.material.map) o.material.map.dispose(); if (o.isSprite) o.material.dispose(); });
      this.revealGroup = null;
    }
    if (!items || !items.length) return;
    const g = new THREE.Group();
    if (!this.revealGeo) {
      const cone = new THREE.ConeGeometry(0.2, 0.42, 12); cone.rotateX(Math.PI); cone.translate(0, 0.21, 0);
      const ball = new THREE.SphereGeometry(0.2, 14, 10); ball.translate(0, 0.5, 0);
      const ring = new THREE.RingGeometry(0.32, 0.46, 24); ring.rotateX(-Math.PI / 2);
      this.revealGeo = { pin: mergeGeometries([cone, ball]), ring };
      this.revealMats = {
        alive: new THREE.MeshBasicMaterial({ color: '#ffd23f', depthTest: false, depthWrite: false, transparent: true }),
        found: new THREE.MeshBasicMaterial({ color: '#ff6b6b', depthTest: false, depthWrite: false, transparent: true, opacity: 0.85 }),
      };
    }
    for (const it of items) {
      const mat = it.alive ? this.revealMats.alive : this.revealMats.found;
      const m = new THREE.Group();
      m.position.set(it.x, it.y, it.z);
      const ring = new THREE.Mesh(this.revealGeo.ring, mat); ring.position.y = 0.03; ring.renderOrder = 20;
      const pin = new THREE.Mesh(this.revealGeo.pin, mat); pin.position.y = 1.2; pin.renderOrder = 21;
      const label = this._label(it.name, it.alive ? '¡Aguantó aquí!' : 'Lo encontraron aquí', it.alive ? '#ffd23f' : '#ff9a9a');
      label.position.y = 2.0; label.renderOrder = 22;
      m.add(ring, pin, label);
      m.userData.pin = pin; m.userData.label = label; m.userData.phase = g.children.length * 0.7;
      g.add(m);
    }
    this.revealGroup = g;
    this.scene.add(g);
  }

  // Cartelito con nombre (sprite con textura de canvas) que se ve siempre
  _label(name, sub, color) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 160;
    const x = c.getContext('2d');
    x.fillStyle = 'rgba(51,41,43,0.88)';
    x.beginPath(); x.roundRect(8, 8, 496, 144, 40); x.fill();
    x.lineWidth = 8; x.strokeStyle = color; x.stroke();
    x.textAlign = 'center'; x.fillStyle = '#ffffff';
    x.font = '900 58px system-ui, sans-serif';
    x.fillText(String(name).slice(0, 16), 256, 76);
    x.fillStyle = color; x.font = '800 36px system-ui, sans-serif';
    x.fillText(sub, 256, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
    sp.scale.set(1.9, 0.6, 1);
    return sp;
  }

  _updateEffects(dt) {
    // Marcas del fin de ronda: botan un poco
    if (this.revealGroup) {
      for (const m of this.revealGroup.children) {
        const b = Math.sin(this.time * 3 + m.userData.phase) * 0.1;
        m.userData.pin.position.y = 1.2 + b;
        m.userData.label.position.y = 2.0 + b;
      }
    }
    // Partículas
    const list = this.partList;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) { if (p.onEnd) p.onEnd(); continue; }
      p.v[1] -= p.grav * dt;
      p.p[0] += p.v[0] * dt; p.p[1] += p.v[1] * dt; p.p[2] += p.v[2] * dt;
      const k = Math.min(1, p.life / p.max * 2.5);
      _m.compose(_v.set(p.p[0], p.p[1], p.p[2]), _q.identity(), _s.setScalar(p.size * k));
      this.parts.setMatrixAt(n, _m);
      this.parts.setColorAt(n, _c.set(p.color));
      list[n++] = p;
    }
    list.length = n;
    this.parts.count = n;
    this.parts.instanceMatrix.needsUpdate = true;
    if (this.parts.instanceColor) this.parts.instanceColor.needsUpdate = true;
    // Granadas (trayectoria prevista)
    for (const g of this.grenadeMeshes.values()) {
      g.v[1] -= 24 * dt;
      g.m.position.x += g.v[0] * dt; g.m.position.y += g.v[1] * dt; g.m.position.z += g.v[2] * dt;
      g.m.rotation.x += dt * 8;
    }
    // Radar
    for (const r of this.radarMarks) {
      r.t += dt;
      const s = 1 + Math.sin(r.t * 6) * 0.08;
      r.m.scale.set(s, 1, s);
      if (r.t > 4.5) { this.scene.remove(r.m); r.m.geometry.dispose(); r.dead = true; }
    }
    this.radarMarks = this.radarMarks.filter((r) => !r.dead);
    this.recoil = Math.max(0, this.recoil - dt * 8);
  }

  // -------------------------------------------------------------------------
  // Dibujo
  // -------------------------------------------------------------------------
  render(dt, focusY = 0) {
    this.time += dt;
    this._updateEffects(dt);
    const cam = this.camera.position;
    if (this.sky) this.sky.position.copy(cam);
    if (this.clouds) { this.clouds.position.set(cam.x, 0, cam.z); this.clouds.rotation.y = this.time * 0.004; }
    if (this.windTime) this.windTime.value = this.time;
    // Sombra: la luz sigue a la cámara (ajustada a los píxeles del mapa de sombras para que no tiemble)
    // y los objetos por encima del techo del piso actual no proyectan sombra (ver _setupShadowDepth).
    if (this.map && this.sun.castShadow) {
      const lv = levelAt(this.map, focusY);
      const floorY = this.map.levels[lv];
      const ceil = this.map.levels[lv + 1] !== undefined ? this.map.levels[lv + 1] - 0.22 : focusY + 6;
      this.shadowUniforms.uCeil.value = ceil;
      const r = this.q.shadowRange;
      const texel = (2 * r) / this.q.shadows;
      // Base de la luz: x = derecha, y = arriba (vistas desde el sol)
      const zA = SUN_DIR, xA = _s.crossVectors(UP, zA).normalize(), yA = new THREE.Vector3().crossVectors(zA, xA);
      _v.set(cam.x, floorY, cam.z);
      const px = _v.dot(xA), py = _v.dot(yA);
      _v.addScaledVector(xA, Math.round(px / texel) * texel - px).addScaledVector(yA, Math.round(py / texel) * texel - py);
      const D = 14;
      this.sun.target.position.copy(_v);
      this.sun.position.copy(_v).addScaledVector(SUN_DIR, D);
      this.sun.shadow.camera.near = 0.5;
      this.sun.shadow.camera.far = D + 8;
      this.sun.shadow.camera.updateProjectionMatrix();
    }
    this.flash.intensity = this.flashOn ? 40 : 0;
    this.renderer.info.reset();
    if (this.postActive) {
      if (!this.post) { this.post = new PostFX(this.renderer); this.resize(); }
      this.post.render(this.scene, this.camera, {
        exposure: 1.0, bloom: this.map?.dark ? 0.6 : 0.3, bloomThreshold: this.map?.dark ? 0.6 : 1.15,
        outline: 0.7, saturation: 1.08, vignette: 0.2,
      });
    } else {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
    }
  }

  get drawCalls() { return this.renderer.info.render.calls; }
  get triangles() { return this.renderer.info.render.triangles; }
}

function hashStr(t) { let h = 7; for (const ch of t) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); }

export function propMatrix(x, y, z, yaw) {
  _q.setFromAxisAngle(UP, yaw);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(1, 1, 1));
}
