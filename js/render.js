// Escena Three.js: mapa, objetos (InstancedMesh por tipo), jugadores, cámaras y efectos.
import * as THREE from 'three';
import { PROPS } from './props.js';
import { DECOR } from './decor.js';
import { partsGeometry, structureGeometry, hunterParts, gunParts, eyesGeometry } from './models.js';
import { buildTextureLayers, splatCanvas } from './textures.js';
import { raycastWorld } from './physics.js';
import { levelAt } from './maps.js';
import { makeRng } from './rng.js';

export const QUALITY = {
  baja: { shadows: 0, pixelRatio: 0.75, deco: 0.35, antialias: false, shadowRange: 0 },
  media: { shadows: 1024, pixelRatio: 1, deco: 0.7, antialias: true, shadowRange: 12 },
  alta: { shadows: 2048, pixelRatio: 2, deco: 1, antialias: true, shadowRange: 15 },
};

export const PAINT_COLORS = ['#ff3d7f', '#2ec4ff', '#ffd23f', '#7cff6b', '#b46bff', '#ff8a3d'];

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

export class Renderer {
  constructor(canvas, quality = 'media') {
    this.qualityName = quality;
    this.q = QUALITY[quality] || QUALITY.media;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.q.antialias, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = this.q.shadows > 0;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.05, 300);
    this.scene.add(this.camera);
    this.propMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.tintMats = new Map();
    this.typeGeo = new Map();
    this.hunterGeo = new Map();
    this.players = new Map();
    this.time = 0;
    this.rng = makeRng(4242);
    this.fov = 75;
    this._setupLights();
    this._setupEffects();
    this._setupViewModel();
    this.resize();
  }

  // -------------------------------------------------------------------------
  // Calidad y tamaño
  // -------------------------------------------------------------------------
  setQuality(name) {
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
    if (this.map) this._buildDeco(this.map);
    this.resize();
  }

  setFov(f) { this.fov = f; this.camera.fov = f; this.camera.updateProjectionMatrix(); }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.q.pixelRatio));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // -------------------------------------------------------------------------
  // Luces: hemisférica + luz principal sin sombra + "sol" casi vertical con la única sombra
  // -------------------------------------------------------------------------
  _setupLights() {
    this.hemi = new THREE.HemisphereLight('#dff3ff', '#ffe2c4', 1.2);
    this.scene.add(this.hemi);
    this.key = new THREE.DirectionalLight('#fff1dc', 1.1);
    this.key.position.set(0.5, 1, 0.35);
    this.scene.add(this.key, this.key.target);
    this.sun = new THREE.DirectionalLight('#ffffff', 0.9);
    this.sun.castShadow = this.q.shadows > 0;
    this.sun.shadow.mapSize.set(this.q.shadows || 512, this.q.shadows || 512);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 3;
    const r = this.q.shadowRange || 12;
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.05, far: 14 });
    this.scene.add(this.sun, this.sun.target);
    // Linterna del jugador local (sin sombra)
    this.flash = new THREE.SpotLight('#fff6d8', 0, 26, 0.48, 0.55, 1.2);
    this.flash.position.set(0.25, -0.2, 0);
    this.flash.target.position.set(0.1, -0.3, -5);
    this.camera.add(this.flash, this.flash.target);
    this.flashOn = false;
  }

  // -------------------------------------------------------------------------
  // Mapa
  // -------------------------------------------------------------------------
  loadMap(map) {
    this.clearMap();
    this.map = map;
    const group = new THREE.Group();
    this.mapGroup = group;
    this.scene.add(group);

    // Cielo
    const sky = new THREE.SphereGeometry(250, 24, 12);
    const top = new THREE.Color(map.sky.top), bot = new THREE.Color(map.sky.bottom);
    const cols = [];
    for (let i = 0; i < sky.attributes.position.count; i++) {
      const y = sky.attributes.position.getY(i) / 250;
      _c.copy(bot).lerp(top, Math.max(0, Math.min(1, y * 1.6 + 0.15)));
      cols.push(_c.r, _c.g, _c.b);
    }
    sky.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    this.sky = new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    this.sky.renderOrder = -1;
    group.add(this.sky);
    this.scene.fog = new THREE.Fog(map.sky.fog, map.sky.fogNear, map.sky.fogFar);
    this.hemi.intensity = map.sun.ambient;
    this.key.intensity = map.sun.intensity * 0.45;
    this.sun.intensity = map.sun.intensity * 0.8;
    this.flashOn = !!map.dark;

    // Estructura: una sola geometría y un solo material con textura por capas
    if (!this.texLayers) {
      this.texLayers = buildTextureLayers();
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
      this.texArray = arr;
      this.structMat = makeArrayMaterial(arr);
    }
    const sg = structureGeometry(map.solids, this.texLayers, map.levels);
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
      const big = Math.max(...def.size) >= 0.35;
      mesh.castShadow = big;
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

    // Contorno del objeto apuntado
    this.outline = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#ffe14d', side: THREE.BackSide, fog: false }));
    this.outline.visible = false;
    this.outline.matrixAutoUpdate = false;
    group.add(this.outline);
    this.outlineIdx = -1;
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
      if (!this.decoGeo.has(id)) this.decoGeo.set(id, partsGeometry(DECOR[id].parts, 1, { flat: true }));
      const mesh = new THREE.InstancedMesh(this.decoGeo.get(id), this.propMat, list.length);
      mesh.castShadow = !DECOR[id].fine;
      mesh.receiveShadow = true;
      list.forEach((d, k) => {
        _e.set(d.rx || 0, d.yaw || 0, 0, 'YXZ');
        _q.setFromEuler(_e);
        _m.compose(_v.set(d.x, d.y, d.z), _q, _s.setScalar(d.k || 1));
        mesh.setMatrixAt(k, _m);
      });
      mesh.computeBoundingSphere();
      g.add(mesh);
    }
    this.mapGroup.add(g);
  }

  clearMap() {
    if (!this.mapGroup) return;
    this.scene.remove(this.mapGroup);
    this.mapGroup.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o === this.structure) o.geometry.dispose();
    });
    this.mapGroup = null;
    this.decoGroup = null;
    for (const p of this.players.values()) this.scene.remove(p.root);
    this.players.clear();
  }

  getTypeGeometry(t) {
    if (!this.typeGeo.has(t)) this.typeGeo.set(t, partsGeometry(PROPS[t].parts, PROPS[t].size[1]));
    return this.typeGeo.get(t);
  }

  // Esconde o muestra un objeto del mapa (cuando un jugador copia un objeto único)
  setPropHidden(idx, hidden) {
    const r = this.propRef[idx];
    if (!r) return;
    const p = this.map.props[idx];
    r.mesh.setMatrixAt(r.k, hidden ? _m.makeScale(0, 0, 0) : propMatrix(p.x, p.y, p.z, p.yaw));
    r.mesh.instanceMatrix.needsUpdate = true;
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
  syncPlayers(states, viewerTeam, firstPersonId) {
    const seen = new Set();
    for (const s of states) {
      seen.add(s.id);
      let r = this.players.get(s.id);
      if (!r) { r = { root: new THREE.Group(), key: '' }; this.scene.add(r.root); this.players.set(s.id, r); }
      const visible = s.alive && s.team !== 0;
      r.root.visible = visible && s.id !== firstPersonId;
      if (!visible) continue;
      const key = s.team === 1 ? `h${s.color}:${s.hat}` : `p${s.ptype}:${s.tint}`;
      if (key !== r.key) this._rebuildPlayer(r, s, key);
      if (r.eyes) r.eyes.visible = viewerTeam === 2;
      r.root.position.set(s.x, s.y, s.z);
      if (s.team === 1) {
        r.root.rotation.set(0, s.yaw, 0);
        // pequeño balanceo al andar
        const sp = Math.min(1, (s.speed || 0) / 4);
        r.mesh.position.y = Math.abs(Math.sin(this.time * 10)) * 0.06 * sp;
        r.mesh.rotation.z = Math.sin(this.time * 10) * 0.06 * sp;
      } else {
        r.root.rotation.set(0, s.bodyYaw || 0, 0);
        // los objetos se tambalean un poquito al moverse
        const sp = Math.min(1, (s.speed || 0) / 4);
        r.mesh.rotation.z = Math.sin(this.time * 14) * 0.05 * sp;
        r.mesh.position.y = Math.abs(Math.sin(this.time * 14)) * 0.03 * sp;
        if (r.eyes) { r.eyes.rotation.z = r.mesh.rotation.z; r.eyes.position.y = r.mesh.position.y; }
      }
    }
    for (const [id, r] of this.players) if (!seen.has(id)) { this.scene.remove(r.root); this.players.delete(id); }
  }

  _rebuildPlayer(r, s, key) {
    r.root.clear();
    r.key = key;
    r.eyes = null;
    if (s.team === 1) {
      const gk = `${s.color}:${s.hat}`;
      if (!this.hunterGeo.has(gk)) this.hunterGeo.set(gk, partsGeometry(hunterParts(s.color, s.hat), 1.6));
      r.mesh = new THREE.Mesh(this.hunterGeo.get(gk), this.propMat);
    } else {
      const def = PROPS[s.ptype];
      r.mesh = new THREE.Mesh(this.getTypeGeometry(s.ptype), this.tintMat(def.tints ? def.tints[s.tint % def.tints.length] : '#ffffff'));
      this.eyesGeo = this.eyesGeo || new Map();
      if (!this.eyesGeo.has(s.ptype)) this.eyesGeo.set(s.ptype, eyesGeometry(def.size));
      r.eyes = new THREE.Mesh(this.eyesGeo.get(s.ptype), this.propMat);
      r.root.add(r.eyes);
    }
    r.mesh.castShadow = true;
    r.mesh.receiveShadow = true;
    r.root.add(r.mesh);
  }

  tintMat(hex) {
    if (!this.tintMats.has(hex)) this.tintMats.set(hex, new THREE.MeshLambertMaterial({ vertexColors: true, color: hex }));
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
    const m = new THREE.Mesh(this.grenadeGeo, this.propMat);
    m.castShadow = true;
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

  radar(pts) {
    for (const r of this.radarMarks) this.scene.remove(r.m);
    this.radarMarks = pts.map((p) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 4, 20, 1, true), this.radarMat);
      m.position.set(p[0], p[1] + 2, p[2]);
      this.scene.add(m);
      return { m, t: 0 };
    });
  }

  _updateEffects(dt) {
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
      if (r.t > 4.5) { this.scene.remove(r.m); r.dead = true; }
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
    // Sombra: sigue a la cámara y su plano cercano queda justo bajo el techo del piso actual,
    // así los objetos del piso de arriba no ensombrecen el de abajo.
    if (this.map && this.sun.castShadow) {
      const lv = levelAt(this.map, focusY);
      const ceil = this.map.levels[lv + 1] !== undefined ? this.map.levels[lv + 1] - 0.22 : focusY + 6;
      const r = this.q.shadowRange;
      const texel = (2 * r) / this.q.shadows;
      const cx = Math.round(cam.x / texel) * texel, cz = Math.round(cam.z / texel) * texel;
      // Luz exactamente vertical: así el plano cercano queda a la misma altura en todo el mapa
      this.sun.position.set(cx, ceil, cz);
      this.sun.target.position.set(cx, 0, cz);
      this.sun.shadow.camera.near = 0.02;
      this.sun.shadow.camera.far = ceil - (this.map.levels[Math.max(0, lv - 1)] ?? 0) + 1.5;
      this.sun.shadow.camera.updateProjectionMatrix();
    }
    this.flash.intensity = this.flashOn ? 40 : 0;
    this.renderer.render(this.scene, this.camera);
  }

  get drawCalls() { return this.renderer.info.render.calls; }
  get triangles() { return this.renderer.info.render.triangles; }
}

export function propMatrix(x, y, z, yaw) {
  _q.setFromAxisAngle(UP, yaw);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(1, 1, 1));
}

// Material Lambert que lee la textura por capas (sampler2DArray) con UV del mundo
function makeArrayMaterial(arr) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uArr = { value: arr };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 tuv;\nattribute float layer;\nvarying vec3 vTex;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTex = vec3(tuv, layer);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uArr;\nvarying vec3 vTex;')
      .replace('#include <map_fragment>', 'diffuseColor *= texture(uArr, vTex);');
  };
  mat.customProgramCacheKey = () => 'texarray';
  return mat;
}
