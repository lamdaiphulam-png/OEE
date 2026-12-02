// Hiệu ứng đồ họa cho thế giới 3D: bầu trời, mặt nước, hạt (tia lửa, bụi, tuyết), mây, cỏ, bloom.
import * as THREE from './vendor/three.module.min.js';
import { EffectComposer } from './vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/addons/postprocessing/OutputPass.js';

// ---------- Mức chất lượng theo sức máy ----------
export function detectQuality() {
  try {
    const q = new URLSearchParams(location.search).get('gfx') || localStorage.getItem('tl_gfx');
    if (q === 'high' || q === 'low') return q;
  } catch {}
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  return (!mobile && cores >= 4) || (mobile && cores >= 8 && mem >= 6) ? 'high' : 'low';
}

// ---------- Bầu trời: dải màu từ đỉnh xuống chân trời, mặt trời có quầng sáng ----------
export const SKIES = {
  city:   { top: 0x4f8fd6, hor: 0xd6e8f4, low: 0x9fb88a, sun: 0xfff1d6, elev: 0.75, az: 0.7, exposure: 0.9 },
  fort:   { top: 0x5f98cc, hor: 0xf3dfb6, low: 0xc9a46a, sun: 0xfff0cf, elev: 0.65, az: 0.4, exposure: 1.0 },
  oasis:  { top: 0x3f8bd0, hor: 0xfae2b0, low: 0xd8b070, sun: 0xffefc8, elev: 0.9, az: 1.0, exposure: 1.02 },
  canyon: { top: 0x6c7fc8, hor: 0xf5b48a, low: 0xa04a30, sun: 0xffc896, elev: 0.38, az: 2.4, exposure: 1.05 },
  snow:   { top: 0x7aa4d4, hor: 0xe8f0f7, low: 0xd6e0ea, sun: 0xffffff, elev: 0.55, az: 0.9, exposure: 0.95 },
  port:   { top: 0x3a4f8f, hor: 0xffb07a, low: 0x8a5a4a, sun: 0xffb070, elev: 0.3, az: 2.7, exposure: 1.3 },
  island: { top: 0x1f8fe0, hor: 0xbff0ff, low: 0x2f9fc0, sun: 0xffffff, elev: 0.95, az: 0.6, exposure: 1.05 },
  cloud:  { top: 0x8a9ff0, hor: 0xffe6f4, low: 0xffffff, sun: 0xfff0e0, elev: 0.5, az: 1.4, exposure: 1.05 },
  volcano:{ top: 0x2a1020, hor: 0xff5a2a, low: 0x2a0a08, sun: 0xff7a30, elev: 0.5, az: 2.2, exposure: 1.35 },
  relic:  { top: 0x3a5fd0, hor: 0xffd890, low: 0xc89a40, sun: 0xffe2a0, elev: 0.6, az: 0.9, exposure: 1.1 },
  tomb:   { top: 0x120a2a, hor: 0x6a3aa0, low: 0x1a0a2a, sun: 0xb08aff, elev: 0.85, az: 2.6, exposure: 1.45 },
};

export function sunDirection(sky) {
  const e = sky.elev, a = sky.az;
  return new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)).normalize();
}

export function makeSky(sky) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(sky.top) }, hor: { value: new THREE.Color(sky.hor) }, low: { value: new THREE.Color(sky.low) },
      sunColor: { value: new THREE.Color(sky.sun) }, sunDir: { value: sunDirection(sky) },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 top; uniform vec3 hor; uniform vec3 low; uniform vec3 sunColor; uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 c = h > 0.0 ? mix(hor, top, pow(clamp(h, 0.0, 1.0), 0.5)) : mix(hor, low, pow(clamp(-h * 3.0, 0.0, 1.0), 0.6));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        c += sunColor * (pow(s, 900.0) * 6.0 + pow(s, 64.0) * 0.5 + pow(s, 6.0) * 0.18);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), mat);
  m.frustumCulled = false;
  m.renderOrder = -1;
  return m;
}

// Ánh sáng môi trường lấy từ chính bầu trời, cho vật thể và mặt nước phản chiếu màu trời.
export function skyEnvironment(renderer, sky) {
  const pm = new THREE.PMREMGenerator(renderer);
  const sc = new THREE.Scene();
  const s = makeSky(sky);
  s.material.uniforms.sunColor.value.multiplyScalar(0.3);
  sc.add(s);
  const tex = pm.fromScene(sc, 0.02).texture;
  pm.dispose(); s.geometry.dispose(); s.material.dispose();
  return tex;
}

// ---------- Mặt nước: bản đồ pháp tuyến dựng bằng code, trôi chậm để tạo sóng gợn ----------
let waterNormals = null;
function getWaterNormals() {
  if (waterNormals) return waterNormals;
  const N = 128, h = new Float32Array(N * N);
  const waves = [];
  for (let i = 0; i < 14; i++) waves.push([1 + Math.floor(Math.random() * 6), Math.floor(Math.random() * 6) - 3, Math.random() * 6.28, 0.3 + Math.random()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    for (const [fx, fy, ph, a] of waves) v += Math.sin(((x * fx + y * fy) / N) * 6.2832 + ph) * a / (fx + Math.abs(fy));
    h[y * N + x] = v;
  }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x - 1 + N) % N)];
    const dy = h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x];
    const v = new THREE.Vector3(-dx * 2, -dy * 2, 1).normalize();
    const i = (y * N + x) * 4;
    data[i] = (v.x * 0.5 + 0.5) * 255; data[i + 1] = (v.y * 0.5 + 0.5) * 255; data[i + 2] = (v.z * 0.5 + 0.5) * 255; data[i + 3] = 255;
  }
  waterNormals = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  waterNormals.wrapS = waterNormals.wrapT = THREE.RepeatWrapping;
  waterNormals.needsUpdate = true;
  return waterNormals;
}

export const waterMaterials = [];
export function waterMaterial(color = 0x2f7fa0, repeat = 4) {
  const tex = getWaterNormals().clone();
  tex.needsUpdate = true;
  tex.repeat.set(repeat, repeat);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.9,
    normalMap: tex, normalScale: new THREE.Vector2(0.6, 0.6), envMapIntensity: 1.3 });
  m.userData.speed = 0.02 + Math.random() * 0.01;
  waterMaterials.push(m);
  return m;
}
export function animateWater(dt) {
  for (const m of waterMaterials) { m.normalMap.offset.x += dt * m.userData.speed; m.normalMap.offset.y += dt * m.userData.speed * 0.6; }
}
export function clearWater() { for (const m of waterMaterials) { m.normalMap.dispose(); m.dispose(); } waterMaterials.length = 0; }

// ---------- Hệ hạt: tia lửa, bụi, tuyết, ánh sáng lên cấp ----------
export class Particles {
  constructor(max = 600, additive = false) {
    this.max = max; this.list = [];
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max); this.alpha = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('psize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('palpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.uniforms = { scale: { value: 400 } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: /* glsl */`
        attribute vec3 pcolor; attribute float psize; attribute float palpha;
        uniform float scale; varying vec3 vColor; varying float vAlpha;
        void main() {
          vColor = pcolor; vAlpha = palpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = psize * scale / max(-mv.z, 0.1);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vColor; varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          gl_FragColor = vec4(vColor, vAlpha * smoothstep(0.5, 0.05, d));
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.geo = g;
  }
  emit(n, o) {
    const c = new THREE.Color(o.color ?? 0xffffff);
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.max) this.list.shift();
      const sp = o.speed ?? 2, a = Math.random() * Math.PI * 2, up = o.up ?? 1;
      const spread = o.spread ?? 0.3;
      this.list.push({
        x: o.x + (Math.random() - 0.5) * spread, y: o.y + (Math.random() - 0.5) * spread * (o.flat ? 0.1 : 1), z: o.z + (Math.random() - 0.5) * spread,
        vx: Math.cos(a) * sp * Math.random(), vy: (o.vy ?? 0) + Math.random() * sp * up, vz: Math.sin(a) * sp * Math.random(),
        life: 0, max: (o.life ?? 0.8) * (0.6 + Math.random() * 0.6), size: (o.size ?? 0.15) * (0.6 + Math.random() * 0.8),
        g: o.gravity ?? 4, drag: o.drag ?? 1.5, r: c.r, gc: c.g, b: c.b, fadeIn: o.fadeIn ?? 0, op: o.opacity ?? 1,
      });
    }
  }
  update(dt) {
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life += dt;
      if (p.life >= p.max) { this.list.splice(i, 1); continue; }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
    for (const p of this.list) {
      const t = p.life / p.max;
      this.pos[n * 3] = p.x; this.pos[n * 3 + 1] = p.y; this.pos[n * 3 + 2] = p.z;
      this.col[n * 3] = p.r; this.col[n * 3 + 1] = p.gc; this.col[n * 3 + 2] = p.b;
      this.size[n] = p.size;
      this.alpha[n] = p.op * (p.fadeIn ? Math.min(1, t / p.fadeIn) : 1) * (1 - t);
      n++;
    }
    this.geo.setDrawRange(0, n);
    for (const k of ['position', 'pcolor', 'psize', 'palpha']) this.geo.attributes[k].needsUpdate = true;
  }
  clear() { this.list.length = 0; }
}

// Hạt không khí bay quanh người chơi theo từng vùng: phấn hoa, bụi cát, tuyết rơi.
export class Ambient {
  constructor(kind, count) {
    this.kind = kind;
    const look = {
      city: { color: 0xfff3b0, size: 0.06, fall: -0.05, drift: 0.4, op: 0.7 },
      fort: { color: 0xf3dcb0, size: 0.07, fall: 0.05, drift: 1.6, op: 0.5 },
      oasis: { color: 0xf6e2b4, size: 0.07, fall: 0.03, drift: 1.2, op: 0.45 },
      canyon: { color: 0xf0b48a, size: 0.08, fall: 0.05, drift: 1.8, op: 0.5 },
      snow: { color: 0xffffff, size: 0.16, fall: 1.4, drift: 0.6, op: 0.95 },
      port: { color: 0xffe2c4, size: 0.07, fall: -0.02, drift: 0.8, op: 0.55 },
      island: { color: 0xffffff, size: 0.06, fall: -0.03, drift: 0.9, op: 0.5 },
      cloud: { color: 0xffe6f8, size: 0.12, fall: -0.15, drift: 0.5, op: 0.8 },
      volcano: { color: 0xff7a2a, size: 0.1, fall: -0.6, drift: 0.7, op: 0.9 },
      relic: { color: 0xffe27a, size: 0.09, fall: -0.1, drift: 0.4, op: 0.85 },
      tomb: { color: 0xb08aff, size: 0.11, fall: -0.2, drift: 0.4, op: 0.85 },
    }[kind] || {};
    this.look = look;
    this.n = count;
    this.p = new Particles(count, ['city', 'volcano', 'relic', 'tomb', 'cloud'].includes(kind));
    this.p.list = [];
    this.data = [];
    for (let i = 0; i < count; i++) this.data.push({ x: (Math.random() - 0.5) * 40, y: Math.random() * 14, z: (Math.random() - 0.5) * 40, ph: Math.random() * 6.28 });
  }
  update(dt, t, cx, cz) {
    const L = this.look, P = this.p;
    let n = 0;
    const c = new THREE.Color(L.color);
    for (const d of this.data) {
      d.y -= L.fall * dt;
      d.x += Math.sin(t * 0.5 + d.ph) * L.drift * dt + L.drift * 0.3 * dt;
      d.z += Math.cos(t * 0.4 + d.ph) * L.drift * 0.5 * dt;
      if (d.y < 0) d.y += 14; if (d.y > 14) d.y -= 14;
      let rx = d.x - cx, rz = d.z - cz;
      if (rx > 20) d.x -= 40; if (rx < -20) d.x += 40; if (rz > 20) d.z -= 40; if (rz < -20) d.z += 40;
      P.pos[n * 3] = d.x; P.pos[n * 3 + 1] = d.y; P.pos[n * 3 + 2] = d.z;
      P.col[n * 3] = c.r; P.col[n * 3 + 1] = c.g; P.col[n * 3 + 2] = c.b;
      P.size[n] = L.size;
      P.alpha[n] = L.op * (['city', 'relic', 'tomb', 'volcano'].includes(this.kind) ? 0.5 + 0.5 * Math.sin(t * 3 + d.ph) : 1);
      n++;
    }
    P.geo.setDrawRange(0, n);
    for (const k of ['position', 'pcolor', 'psize', 'palpha']) P.geo.attributes[k].needsUpdate = true;
  }
}

// ---------- Mây low-poly trôi chậm ----------
export function makeClouds(kind, rand) {
  const g = new THREE.Group();
  const tint = kind === 'port' ? 0xffd2b0 : kind === 'canyon' ? 0xffe6d2 : kind === 'volcano' ? 0x5a3a3a : kind === 'tomb' ? 0x6a4a9a : kind === 'cloud' ? 0xfff0fa : 0xffffff;
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 1, flatShading: true, emissive: tint, emissiveIntensity: 0.25, transparent: true, opacity: 0.95, fog: false });
  const n = kind === 'oasis' ? 5 : 11;
  for (let i = 0; i < n; i++) {
    const c = new THREE.Group();
    const parts = 4 + Math.floor(rand() * 4);
    for (let k = 0; k < parts; k++) {
      const s = 2 + rand() * 3;
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), m);
      b.position.set(k * 2.6 - parts * 1.3, rand() * 1.5, (rand() - 0.5) * 3);
      b.scale.y = 0.6; b.castShadow = false;
      c.add(b);
    }
    const a = rand() * Math.PI * 2, r = 50 + rand() * 90;
    c.position.set(Math.cos(a) * r, 34 + rand() * 18, Math.sin(a) * r);
    c.userData.speed = 0.6 + rand() * 0.8;
    g.add(c);
  }
  g.userData.clouds = true;
  return g;
}
export function animateClouds(g, dt) {
  for (const c of g.children) { c.position.x += c.userData.speed * dt; if (c.position.x > 150) c.position.x = -150; }
}

// ---------- Cỏ, hoa, bụi cây (vẽ hàng nghìn bản sao trong một lần) ----------
export function scatterGround(kind, heightAt, rand, density = 1) {
  const g = new THREE.Group();
  const spots = (n, rmin, rmax, avoid) => {
    const out = [];
    for (let i = 0; i < n * 3 && out.length < n; i++) {
      const a = rand() * Math.PI * 2, r = rmin + rand() * (rmax - rmin);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (avoid && avoid(x, z)) continue;
      out.push([x, z]);
    }
    return out;
  };
  const inst = (geo, color, list, scaleMin, scaleMax, jitter = 0.12) => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
    const im = new THREE.InstancedMesh(geo, m, list.length);
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const base = new THREE.Color(color), c = new THREE.Color();
    list.forEach(([x, z], i) => {
      const sc = scaleMin + rand() * (scaleMax - scaleMin);
      e.set((rand() - 0.5) * 0.3, rand() * 6.28, (rand() - 0.5) * 0.3); q.setFromEuler(e);
      s.set(sc, sc * (0.8 + rand() * 0.5), sc); p.set(x, heightAt(x, z), z);
      im.setMatrixAt(i, mx.compose(p, q, s));
      c.copy(base).offsetHSL((rand() - 0.5) * 0.04, (rand() - 0.5) * 0.1, (rand() - 0.5) * jitter);
      im.setColorAt(i, c);
    });
    im.receiveShadow = true;
    im.castShadow = false;
    g.add(im);
  };
  const tuft = new THREE.ConeGeometry(0.12, 0.6, 4).translate(0, 0.3, 0);
  const blades = mergeGeos([tuft.clone().rotateZ(0.25).translate(0.06, 0, 0), tuft.clone().rotateZ(-0.25).translate(-0.06, 0, 0), tuft.clone().rotateX(0.25).translate(0, 0, 0.06)]);
  const flower = mergeGeos([new THREE.CylinderGeometry(0.015, 0.015, 0.45, 3).translate(0, 0.22, 0), new THREE.IcosahedronGeometry(0.09, 0).translate(0, 0.47, 0)]);
  const shrub = new THREE.IcosahedronGeometry(0.45, 0).translate(0, 0.25, 0);
  const pebble = new THREE.DodecahedronGeometry(0.18, 0).translate(0, 0.05, 0);
  const plaza = (x, z) => Math.hypot(x, z) < 10.5;
  const N = (n) => Math.round(n * density);
  if (kind === 'city') {
    inst(blades, 0x6f9a45, spots(N(1400), 9, 55, plaza), 0.7, 1.4);
    inst(flower, 0xf2c94c, spots(N(160), 10, 45, plaza), 0.8, 1.3, 0.2);
    inst(flower, 0xe86a8a, spots(N(140), 10, 45, plaza), 0.8, 1.3, 0.2);
    inst(flower, 0xffffff, spots(N(120), 10, 45, plaza), 0.8, 1.2, 0.1);
  } else if (kind === 'snow') {
    inst(shrub, 0xdfe8ef, spots(N(160), 11, 50, plaza), 0.5, 1.2, 0.05);
    inst(pebble, 0x9aa7b3, spots(N(200), 10, 50, plaza), 0.6, 1.6);
  } else if (kind === 'island') {
    inst(blades, 0x5fbf4a, spots(N(900), 10, 45, (x, z) => plaza(x, z) || z > 13), 0.7, 1.3);
    inst(flower, 0xff6aa0, spots(N(160), 10, 40, (x, z) => plaza(x, z) || z > 13), 0.8, 1.3, 0.2);
  } else if (kind === 'cloud') {
    inst(blades, 0x8fd08a, spots(N(700), 10, 50, plaza), 0.6, 1.2);
    inst(flower, 0xffc8f0, spots(N(260), 10, 45, plaza), 0.8, 1.3, 0.2);
    inst(flower, 0xffffff, spots(N(200), 10, 45, plaza), 0.8, 1.2, 0.1);
  } else if (kind === 'volcano') {
    inst(pebble, 0x2a1a18, spots(N(400), 10, 55, plaza), 0.8, 2.2);
    inst(shrub, 0x3a2a24, spots(N(90), 12, 55, plaza), 0.4, 0.9, 0.1);
  } else if (kind === 'relic') {
    inst(pebble, 0xd9b45a, spots(N(260), 10, 50, plaza), 0.6, 1.6);
    inst(flower, 0xffd24a, spots(N(160), 10, 45, plaza), 0.8, 1.3, 0.15);
  } else if (kind === 'tomb') {
    inst(pebble, 0x3a3048, spots(N(320), 10, 55, plaza), 0.7, 1.8);
    inst(blades, 0x4a3a6a, spots(N(300), 10, 55, plaza), 0.6, 1.2);
  } else if (kind === 'port') {
    inst(blades, 0xa9a35a, spots(N(500), 10, 45, (x, z) => plaza(x, z) || z > 13), 0.6, 1.2);
    inst(pebble, 0xbfa77a, spots(N(250), 10, 45, (x, z) => plaza(x, z) || z > 16), 0.6, 1.4);
  } else {
    const dry = kind === 'canyon' ? 0x8a6a3a : 0x9a8a4a;
    inst(shrub, dry, spots(N(140), 11, 55, plaza), 0.35, 0.9, 0.15);
    inst(blades, kind === 'oasis' ? 0x8aa04a : 0xb59a5a, spots(N(420), 10, 55, plaza), 0.5, 1.1);
    inst(pebble, kind === 'canyon' ? 0x8e4a32 : 0xb89868, spots(N(320), 10, 55, plaza), 0.6, 1.8);
  }
  return g;
}

// Ghép nhiều hình khối nhỏ thành một (đủ dùng cho hình không có chỉ mục).
export function mergeGeos(list) {
  const geos = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let total = 0; for (const g of geos) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
  let o = 0;
  for (const g of geos) {
    g.computeVertexNormals();
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

// Gạch lát quảng trường: các viên đá lệch màu, mạch vữa tối, vẽ bằng canvas.
export function plazaTexture(base, grout, rand) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#' + new THREE.Color(grout).getHexString(); x.fillRect(0, 0, 512, 512);
  const b = new THREE.Color(base), t = new THREE.Color();
  const rings = 9;
  for (let r = 0; r < rings; r++) {
    const r0 = (r / rings) * 256, r1 = ((r + 1) / rings) * 256 - 1.6;
    const n = Math.max(6, Math.round(r * 7));
    for (let k = 0; k < n; k++) {
      const gap = 1.4 / Math.max(20, r1); const a0 = (k / n) * Math.PI * 2 + (r % 2) * 0.2 + gap, a1 = ((k + 1) / n) * Math.PI * 2 + (r % 2) * 0.2 - gap;
      t.copy(b).offsetHSL((rand() - 0.5) * 0.03, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.12);
      x.fillStyle = '#' + t.getHexString();
      x.beginPath(); x.arc(256, 256, r1, a0, a1); x.arc(256, 256, Math.max(0, r0), a1, a0, true); x.closePath(); x.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Sân lát đá vuông (đá xám/vàng lệch màu, mạch vữa), lặp lại trên mặt sân lớn.
export function flagstoneTexture(base, grout, rand) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#' + new THREE.Color(grout).getHexString(); x.fillRect(0, 0, 256, 256);
  const b = new THREE.Color(base), t = new THREE.Color();
  const rows = [[0, 64], [64, 64], [128, 64], [192, 64]];
  rows.forEach(([y, h], ri) => {
    let px = ri % 2 ? -32 : 0;
    while (px < 256) {
      const w = 48 + Math.floor(rand() * 40);
      t.copy(b).offsetHSL((rand() - 0.5) * 0.02, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.1);
      x.fillStyle = '#' + t.getHexString();
      x.fillRect(px + 2, y + 2, w - 4, h - 4);
      // vết nứt, rêu nhẹ
      x.globalAlpha = 0.12; x.fillStyle = '#000';
      for (let k = 0; k < 6; k++) x.fillRect(px + 4 + rand() * (w - 10), y + 4 + rand() * (h - 10), 2 + rand() * 6, 1 + rand() * 2);
      x.globalAlpha = 1;
      px += w;
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// Dãy núi xa mờ trong sương quanh bản đồ.
export function makeMountains(color, rand) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rand() * 0.2, r = 150 + rand() * 50, h = 35 + rand() * 55;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(25 + rand() * 25, h, 5 + Math.floor(rand() * 3)), m);
    cone.position.set(Math.cos(a) * r, h / 2 - 6, Math.sin(a) * r);
    cone.rotation.y = rand() * 6;
    g.add(cone);
  }
  return g;
}

// Quầng sáng mềm (dùng cho đèn lồng, quả cầu phép).
let glowTex = null;
export function glowSprite(color, size = 1.2, opacity = 0.9) {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    glowTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
}

// ---------- Hậu kỳ: bloom làm vật phát sáng (đèn, mắt quái, mặt trời) toả sáng ----------
export function makeComposer(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.55, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return { composer, bloom };
}

// Vân cỏ phủ mặt đất: nền gần trắng với nét lá sáng/tối, nhân với màu đỉnh của địa hình.
// lush = đồng cỏ xanh (thêm nét vàng, nét xanh đậm như cỏ vẽ tay).
export function groundDetailTexture(lush, rand) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#e6e6e6'; x.fillRect(0, 0, 256, 256);
  // loang mảng lớn
  for (let i = 0; i < 40; i++) {
    const px = rand() * 256, py = rand() * 256, r = 20 + rand() * 50, v = 205 + rand() * 50;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(${v},${v},${v},.5)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`);
    x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  // nét lá ngắn
  const n = lush ? 2600 : 1200;
  x.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const px = rand() * 256, py = rand() * 256, len = (lush ? 3 : 2) + rand() * (lush ? 6 : 4), a = -Math.PI / 2 + (rand() - 0.5) * 1.1;
    const t = rand();
    x.strokeStyle = lush
      ? (t < 0.45 ? `rgba(140,${150 + rand() * 30 | 0},110,.55)` : t < 0.8 ? `rgba(255,255,${200 + rand() * 55 | 0},.6)` : 'rgba(255,240,170,.55)')
      : (t < 0.5 ? 'rgba(170,170,170,.35)' : 'rgba(255,255,255,.35)');
    x.lineWidth = 0.8 + rand() * 1.2;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); x.stroke();
    // vẽ lặp ở mép để ảnh liền mạch khi lặp
    if (px < 10 || py < 10) { x.beginPath(); x.moveTo(px + (px < 10 ? 256 : 0), py + (py < 10 ? 256 : 0)); x.lineTo(px + (px < 10 ? 256 : 0) + Math.cos(a) * len, py + (py < 10 ? 256 : 0) + Math.sin(a) * len); x.stroke(); }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Bụi cỏ cao: hai tấm cắt chéo có ảnh lá (alpha), lay theo gió.
const grassUniforms = { uTime: { value: 0 } };
export function animateGrass(t) { grassUniforms.uTime.value = t; }
function bladeTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const x = c.getContext('2d');
  for (let i = 0; i < 22; i++) {
    const bx = 64 + (Math.random() - 0.5) * 70, h = 60 + Math.random() * 64, lean = (Math.random() - 0.5) * 50, w = 3 + Math.random() * 4;
    const g = x.createLinearGradient(0, 128, 0, 128 - h);
    g.addColorStop(0, '#2f5a1c'); g.addColorStop(0.55, '#6fae3c'); g.addColorStop(1, '#d8eb8a');
    x.fillStyle = g;
    x.beginPath(); x.moveTo(bx - w, 128); x.quadraticCurveTo(bx + lean * 0.3, 128 - h * 0.6, bx + lean, 128 - h); x.quadraticCurveTo(bx + lean * 0.3 + w * 0.4, 128 - h * 0.55, bx + w, 128); x.closePath(); x.fill();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
export function tallGrass(kind, heightAt, rand, density = 1) {
  const cfg = { city: [0x9fdc6a, 900], island: [0x8fd06a, 600], port: [0xb8c878, 300], oasis: [0xb0c870, 260], relic: [0xc8d070, 380] }[kind];
  if (!cfg) return null;
  const n = Math.round(cfg[1] * density);
  const p1 = new THREE.PlaneGeometry(1.4, 1.1).translate(0, 0.55, 0);
  // gộp hai tấm, giữ toạ độ ảnh; pháp tuyến hướng lên để bụi cỏ sáng đều như cỏ vẽ
  const parts = [p1, p1.clone().rotateY(Math.PI / 2)].map((g) => g.toNonIndexed());
  const geo = new THREE.BufferGeometry();
  for (const k of ['position', 'uv']) {
    const sz = parts[0].attributes[k].itemSize;
    geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array([...parts[0].attributes[k].array, ...parts[1].attributes[k].array]), sz));
  }
  const nn = new Float32Array(geo.attributes.position.count * 3); for (let i = 1; i < nn.length; i += 3) nn[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  const mat = new THREE.MeshStandardMaterial({ map: bladeTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, color: 0xffffff });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = grassUniforms.uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5;
      #else
      float ph = 0.0;
      #endif
      float sw = position.y * position.y;
      transformed.x += sin(uTime * 1.8 + ph) * 0.16 * sw;
      transformed.z += cos(uTime * 1.3 + ph) * 0.08 * sw;`);
  };
  const im = new THREE.InstancedMesh(geo, mat, n);
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const base = new THREE.Color(cfg[0]), col = new THREE.Color();
  let k = 0;
  for (let i = 0; i < n * 3 && k < n; i++) {
    // gom thành từng đám như bãi cỏ thật
    const a = rand() * Math.PI * 2, r = 18 + rand() * 42;
    const x = Math.cos(a) * r + (rand() - 0.5) * 3, z = Math.sin(a) * r + (rand() - 0.5) * 3;
    if (Math.sin(x * 0.35) + Math.cos(z * 0.29) < -0.2) continue;
    const sc = 0.7 + rand() * 0.9;
    e.set(0, rand() * 6.28, 0); q.setFromEuler(e); s.set(sc, sc * (0.8 + rand() * 0.5), sc); p.set(x, heightAt(x, z) - 0.03, z);
    im.setMatrixAt(k, mx.compose(p, q, s));
    col.copy(base).offsetHSL((rand() - 0.5) * 0.05, 0, (rand() - 0.5) * 0.14); im.setColorAt(k, col);
    k++;
  }
  im.count = k;
  im.receiveShadow = true;
  return im;
}
