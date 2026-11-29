// Thế giới 3D của Thương Lộ: mỗi thành là một khung cảnh low-poly dựng bằng code (không dùng mô hình tải ngoài).
// Nhân vật đi lại, chạy tới đánh quái (kết quả trận do máy chủ quyết định), thấy người chơi khác cùng thành theo thời gian thực.
import * as THREE from './vendor/three.module.min.js'; // three.js r160 (MIT)

const W = { active: false };
window.World3D = W;

const box = document.getElementById('world3d');
const card = document.getElementById('worldCard');
const labelsEl = document.getElementById('worldLabels');
if (!box || !hasWebGL()) throw new Error('Không hỗ trợ WebGL');

function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

// ---------- Cảnh, máy quay, ánh sáng ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
box.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
const hemi = new THREE.HemisphereLight(0xffffff, 0x80604a, 1.1);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 });
sun.shadow.bias = -0.0005;
scene.add(hemi, sun, sun.target);

const clock = new THREE.Clock();
let townGroup = null, townId = null, theme = null;
let S = null;

// ---------- Chủ đề từng thành ----------
const THEMES = {
  donglac:   { g1: 0x8fb35f, g2: 0x6f9447, sky: 0xbcd8f0, fog: 0xd4e6f2, sunC: 0xfff3d6, kind: 'city',   wall: 0xf3e3c3, roof: 0xb3262e, hills: 1.6 },
  ngocmon:   { g1: 0xd8b676, g2: 0xc49a58, sky: 0xf2dcae, fog: 0xead2a0, sunC: 0xfff0cf, kind: 'fort',   wall: 0xc8a26a, roof: 0x7a5434, hills: 2.2 },
  luctuyen:  { g1: 0xe6c483, g2: 0xd2a861, sky: 0xf8dca5, fog: 0xf1d49c, sunC: 0xffe9bd, kind: 'oasis',  wall: 0xead2a6, roof: 0x3f8a7d, hills: 2.6 },
  hongthach: { g1: 0xb8613f, g2: 0x8e4029, sky: 0xeaa87e, fog: 0xe2a27a, sunC: 0xffd6ae, kind: 'canyon', wall: 0xb25a3d, roof: 0x6b2a1d, hills: 3.4 },
  bachngoc:  { g1: 0xeef3f7, g2: 0xcbd7e2, sky: 0xc9dcec, fog: 0xdbe7f1, sunC: 0xffffff, kind: 'snow',   wall: 0xe6dccb, roof: 0x2f4f7a, hills: 3.0 },
  hoanghon:  { g1: 0xdcc08a, g2: 0xbf9d63, sky: 0xf2a26e, fog: 0xeea377, sunC: 0xffc38a, kind: 'port',   wall: 0xefe1c5, roof: 0x1f6f6b, hills: 1.8 },
};

// Hình dạng và màu của 18 loại quái, theo thứ tự thành × quái.
const LOOKS = [
  { k: 'quad', c: 0xd9c7a8, s: 0.55, ears: 1 },            // Thỏ rừng
  { k: 'quad', c: 0x7b7f86, s: 0.85 },                     // Sói hoang
  { k: 'human', c: 0x8a5a3a, s: 1, hat: 0x3a2a1a },         // Thổ phỉ non
  { k: 'snake', c: 0xc9a54a, s: 0.9 },                     // Rắn cát
  { k: 'scorp', c: 0xb3262e, s: 0.9 },                     // Bọ cạp đỏ
  { k: 'human', c: 0x3b2f2a, s: 1.05, hat: 0x111111 },      // Mã tặc
  { k: 'quad', c: 0xb08a55, s: 0.9 },                      // Linh cẩu
  { k: 'quad', c: 0xc79c62, s: 1.35, hump: 1 },            // Lạc đà điên
  { k: 'human', c: 0x5b3a8a, s: 1.05, hat: 0x2d1a4a, mage: 1 }, // Phù thủy cát
  { k: 'golem', c: 0x8c8a85, s: 1.5 },                     // Người đá
  { k: 'quad', c: 0xe0612a, s: 1.0, glow: 0xff7a1a, low: 1 }, // Thằn lằn lửa
  { k: 'human', c: 0x1d1b26, s: 1.2, hat: 0x0d0b12, glow: 0x9b5cff }, // Kỵ binh bóng đêm
  { k: 'quad', c: 0xf2f0ea, s: 1.25 },                     // Hổ tuyết
  { k: 'golem', c: 0x5d7a4a, s: 1.6 },                     // Yêu tinh núi
  { k: 'human', c: 0x8e1e25, s: 1.45, hat: 0xc8901e },      // Đại đầu lĩnh cướp
  { k: 'snake', c: 0x2f6f9a, s: 1.6 },                     // Thủy quái
  { k: 'human', c: 0x23395b, s: 1.1, hat: 0x111111 },      // Hải tặc
  { k: 'dragon', c: 0xc8901e, s: 2.6, glow: 0xff5a1a },    // Rồng cát cổ đại
];
const CLASS_COLORS = { kiem: [0x2f5d9a, 0xc0c6cf], cung: [0x2f7d3e, 0x8a5a2b], dao: [0xf2efe6, 0x6b3fa0] };

// ---------- Tiện ích dựng hình ----------
const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, flatShading: true, ...opts }));
  return matCache.get(key);
}
function mesh(geo, m, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = shadow; o.receiveShadow = true;
  return o;
}
const rnd = (a, b) => a + Math.random() * (b - a);
function seeded(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

// Độ cao mặt đất: phẳng quanh quảng trường, gợn đồi ra phía ngoài.
function heightAt(x, z) {
  if (!theme) return 0;
  const d = Math.hypot(x, z);
  const t = Math.min(1, Math.max(0, (d - 11) / 14));
  const f = t * t * (3 - 2 * t);
  const n = Math.sin(x * 0.16) * Math.cos(z * 0.13) * 1.1 + Math.sin(x * 0.05 + z * 0.07) * 1.4 + Math.cos(z * 0.21 - x * 0.04) * 0.5;
  const h = n * theme.hills * 0.55 * f + (d > 40 ? (d - 40) * 0.9 : 0);
  if (theme.kind !== 'port') return h;
  const k = Math.min(1, Math.max(0, (z - 14) / 6)); // bờ biển phía Nam thoải dần xuống nước
  return h * (1 - k) - k * 1.2;
}

// ---------- Nhân vật hình người ----------
function makeFigure({ body, accent, skin = 0xe8c39e, hat = null, scale = 1, weapon = 'sword', glow = null, mage = false }) {
  const g = new THREE.Group();
  const rig = new THREE.Group(); g.add(rig);
  const legGeo = new THREE.BoxGeometry(0.22, 0.7, 0.24);
  const legL = mesh(legGeo, mat(accent), -0.14, 0.35, 0), legR = mesh(legGeo, mat(accent), 0.14, 0.35, 0);
  legL.geometry = legGeo.clone().translate(0, -0.35, 0); legR.geometry = legL.geometry;
  legL.position.y = 0.7; legR.position.y = 0.7;
  const torso = mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.8, 7), mat(body), 0, 1.1, 0);
  const head = mesh(new THREE.SphereGeometry(0.24, 10, 8), mat(skin), 0, 1.72, 0);
  const armGeo = new THREE.BoxGeometry(0.16, 0.62, 0.18).translate(0, -0.28, 0);
  const armL = mesh(armGeo, mat(body), -0.42, 1.45, 0), armR = mesh(armGeo, mat(body), 0.42, 1.45, 0);
  rig.add(legL, legR, torso, head, armL, armR);
  if (hat !== null) {
    const h = mage ? mesh(new THREE.ConeGeometry(0.3, 0.7, 7), mat(hat), 0, 2.15, 0)
      : mesh(new THREE.ConeGeometry(0.42, 0.22, 10), mat(hat), 0, 1.93, 0);
    rig.add(h);
  }
  if (glow) {
    const eyes = mesh(new THREE.BoxGeometry(0.3, 0.05, 0.05), mat(glow, { emissive: glow, emissiveIntensity: 2 }), 0, 1.75, 0.22, false);
    rig.add(eyes);
  }
  let w;
  if (weapon === 'bow') w = mesh(new THREE.TorusGeometry(0.45, 0.03, 4, 12, Math.PI), mat(0x6b4423), 0, -0.55, 0.1);
  else if (weapon === 'staff') w = mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 5), mat(0x7a5434), 0, -0.55, 0.12);
  else w = mesh(new THREE.BoxGeometry(0.07, 0.9, 0.04), mat(0xd9dde3, { metalness: 0.6, roughness: 0.3 }), 0, -0.85, 0.12);
  if (weapon === 'bow') w.rotation.y = Math.PI / 2;
  armR.add(w);
  g.scale.setScalar(scale);
  g.userData.parts = { legL, legR, armL, armR, rig };
  return g;
}

function animateFigure(g, t, moving, attacking) {
  const p = g.userData.parts; if (!p) return;
  const sw = moving ? Math.sin(t * 11) * 0.7 : 0;
  p.legL.rotation.x = sw; p.legR.rotation.x = -sw;
  p.armL.rotation.x = -sw * 0.8;
  p.armR.rotation.x = attacking > 0 ? -2.2 + (1 - attacking) * 2.6 : sw * 0.8;
  p.rig.position.y = moving ? Math.abs(Math.sin(t * 11)) * 0.06 : Math.sin(t * 2) * 0.015;
}

// ---------- Quái vật ----------
function makeMonster(look) {
  const g = new THREE.Group();
  const rig = new THREE.Group(); g.add(rig);
  const m = mat(look.c, look.glow ? { emissive: look.glow, emissiveIntensity: 0.25 } : {});
  const dark = mat(new THREE.Color(look.c).multiplyScalar(0.6).getHex());
  const legs = [];
  if (look.k === 'quad') {
    const h = look.low ? 0.45 : 0.75;
    rig.add(mesh(new THREE.BoxGeometry(0.7, 0.55, 1.3), m, 0, h + 0.2, 0));
    rig.add(mesh(new THREE.BoxGeometry(0.45, 0.45, 0.5), m, 0, h + 0.45, 0.8));
    rig.add(mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), dark, 0, h + 0.35, 1.1));
    rig.add(mesh(new THREE.BoxGeometry(0.1, 0.1, 0.6).translate(0, 0, -0.3), dark, 0, h + 0.4, -0.65));
    if (look.ears) { rig.add(mesh(new THREE.BoxGeometry(0.08, 0.45, 0.12), m, -0.12, h + 0.85, 0.75), mesh(new THREE.BoxGeometry(0.08, 0.45, 0.12), m, 0.12, h + 0.85, 0.75)); }
    if (look.hump) rig.add(mesh(new THREE.SphereGeometry(0.35, 7, 5), m, 0, h + 0.6, -0.1));
    for (const [x, z] of [[-0.25, 0.45], [0.25, 0.45], [-0.25, -0.45], [0.25, -0.45]]) {
      const leg = mesh(new THREE.BoxGeometry(0.18, h, 0.18).translate(0, -h / 2, 0), dark, x, h, z);
      legs.push(leg); rig.add(leg);
    }
  } else if (look.k === 'snake') {
    for (let i = 0; i < 7; i++) {
      const seg = mesh(new THREE.SphereGeometry(0.28 - i * 0.025, 8, 6), i ? m : dark, 0, 0.28, 0.9 - i * 0.38);
      seg.userData.i = i; legs.push(seg); rig.add(seg);
    }
    rig.add(mesh(new THREE.ConeGeometry(0.18, 0.3, 6).rotateX(Math.PI / 2), dark, 0, 0.3, 1.25));
  } else if (look.k === 'scorp') {
    rig.add(mesh(new THREE.SphereGeometry(0.45, 8, 6).scale(1, 0.5, 1.4), m, 0, 0.35, 0));
    for (let i = 0; i < 4; i++) rig.add(mesh(new THREE.SphereGeometry(0.16, 6, 5), m, 0, 0.5 + i * 0.28, -0.6 - Math.sin(i * 0.6) * 0.3));
    rig.add(mesh(new THREE.ConeGeometry(0.1, 0.35, 5).rotateX(2.3), dark, 0, 1.6, -0.35));
    for (const s of [-1, 1]) {
      rig.add(mesh(new THREE.BoxGeometry(0.22, 0.14, 0.45), dark, s * 0.45, 0.35, 0.75));
      for (let i = 0; i < 3; i++) { const leg = mesh(new THREE.BoxGeometry(0.5, 0.06, 0.06), dark, s * 0.55, 0.22, 0.25 - i * 0.3); leg.rotation.z = s * -0.4; legs.push(leg); rig.add(leg); }
    }
  } else if (look.k === 'golem') {
    rig.add(mesh(new THREE.BoxGeometry(1.1, 1.1, 0.8), m, 0, 1.4, 0));
    rig.add(mesh(new THREE.BoxGeometry(0.55, 0.5, 0.5), dark, 0, 2.2, 0.05));
    rig.add(mesh(new THREE.BoxGeometry(0.4, 0.06, 0.05), mat(0xffd36b, { emissive: 0xffa000, emissiveIntensity: 1.5 }), 0, 2.25, 0.31, false));
    for (const s of [-1, 1]) {
      const arm = mesh(new THREE.BoxGeometry(0.35, 1.0, 0.4).translate(0, -0.45, 0), m, s * 0.75, 1.9, 0); legs.push(arm); rig.add(arm);
      const leg = mesh(new THREE.BoxGeometry(0.4, 0.85, 0.45).translate(0, -0.42, 0), dark, s * 0.3, 0.85, 0); legs.push(leg); rig.add(leg);
    }
  } else if (look.k === 'dragon') {
    rig.add(mesh(new THREE.BoxGeometry(1.0, 0.8, 2.0), m, 0, 1.2, 0));
    rig.add(mesh(new THREE.BoxGeometry(0.55, 0.5, 0.9), m, 0, 1.75, 1.3));
    rig.add(mesh(new THREE.BoxGeometry(0.4, 0.3, 0.5), dark, 0, 1.6, 1.85));
    for (const s of [-1, 1]) rig.add(mesh(new THREE.ConeGeometry(0.08, 0.45, 5), mat(0xf4ead8), s * 0.18, 2.15, 1.15));
    rig.add(mesh(new THREE.BoxGeometry(0.3, 0.3, 1.6).translate(0, 0, -0.8), m, 0, 1.1, -1.0));
    for (const s of [-1, 1]) {
      const wing = mesh(new THREE.BoxGeometry(1.8, 0.05, 1.1).translate(s * 0.9, 0, 0), mat(new THREE.Color(look.c).offsetHSL(0, 0, -0.15).getHex(), { side: THREE.DoubleSide }), s * 0.45, 1.6, 0);
      wing.userData.wing = s; legs.push(wing); rig.add(wing);
      for (const z of [0.6, -0.6]) { const leg = mesh(new THREE.BoxGeometry(0.28, 0.8, 0.28).translate(0, -0.4, 0), dark, s * 0.4, 0.8, z); legs.push(leg); rig.add(leg); }
    }
    rig.add(mesh(new THREE.BoxGeometry(0.5, 0.06, 0.05), mat(look.glow, { emissive: look.glow, emissiveIntensity: 2 }), 0, 1.85, 1.76, false));
  } else {
    const f = makeFigure({ body: look.c, accent: new THREE.Color(look.c).multiplyScalar(0.55).getHex(), hat: look.hat ?? null, glow: look.glow, mage: look.mage, weapon: look.mage ? 'staff' : 'sword' });
    rig.add(f); g.userData.figure = f;
  }
  g.scale.setScalar(look.s);
  g.userData.legs = legs; g.userData.rig = rig; g.userData.kind = look.k;
  return g;
}

function animateMonster(g, t, moving) {
  const { legs, kind, rig, figure } = g.userData;
  if (figure) return animateFigure(figure, t, moving, g.userData.atk || 0);
  const ph = t * (moving ? 10 : 2);
  legs.forEach((l, i) => {
    if (kind === 'snake') l.position.x = Math.sin(ph * 0.6 - l.userData.i * 0.9) * 0.25;
    else if (l.userData.wing) l.rotation.z = Math.sin(t * 3) * 0.35 * l.userData.wing;
    else if (kind === 'scorp') l.rotation.x = moving ? Math.sin(ph + i) * 0.4 : 0;
    else l.rotation.x = moving ? Math.sin(ph + (i % 2) * Math.PI) * 0.6 : 0;
  });
  rig.position.y = Math.sin(t * 2.2) * 0.03;
}

// ---------- Đạo cụ phong cảnh ----------
function building(x, z, w, d, h, wall, roof, type = 'pyramid', rot = 0) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(w, h, d), mat(wall), 0, h / 2, 0));
  if (type === 'pyramid') { const r = mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.8, h * 0.55, 4), mat(roof), 0, h + h * 0.27, 0); r.rotation.y = Math.PI / 4; g.add(r); }
  else if (type === 'pagoda') {
    for (let i = 0; i < 2; i++) { const r = mesh(new THREE.ConeGeometry(Math.max(w, d) * (0.85 - i * 0.2), 0.7, 4), mat(roof), 0, h + 0.35 + i * 0.9, 0); r.rotation.y = Math.PI / 4; g.add(r); if (!i) g.add(mesh(new THREE.BoxGeometry(w * 0.6, 0.6, d * 0.6), mat(wall), 0, h + 0.9, 0)); }
  } else if (type === 'dome') g.add(mesh(new THREE.SphereGeometry(Math.min(w, d) * 0.48, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(roof), 0, h, 0));
  else g.add(mesh(new THREE.BoxGeometry(w + 0.3, 0.25, d + 0.3), mat(roof), 0, h + 0.12, 0));
  g.add(mesh(new THREE.BoxGeometry(0.7, 1.2, 0.05), mat(0x3a2418), 0, 0.6, d / 2 + 0.03, false));
  g.position.set(x, heightAt(x, z), z); g.rotation.y = rot;
  return g;
}
function tree(x, z, c = 0x4f7d3a) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.2, 5), mat(0x6b4423), 0, 0.6, 0));
  g.add(mesh(new THREE.ConeGeometry(0.9, 1.8, 7), mat(c), 0, 1.9, 0));
  g.add(mesh(new THREE.ConeGeometry(0.7, 1.4, 7), mat(c), 0, 2.6, 0));
  g.position.set(x, heightAt(x, z), z); return g;
}
function pine(x, z) { const t = tree(x, z, 0x2f5a44); t.add(mesh(new THREE.ConeGeometry(0.45, 0.6, 7), mat(0xffffff), 0, 3.1, 0)); return t; }
function palm(x, z) {
  const g = new THREE.Group();
  const trunk = mesh(new THREE.CylinderGeometry(0.1, 0.16, 3, 6), mat(0x8a6a3f), 0, 1.5, 0); trunk.rotation.z = 0.12; g.add(trunk);
  for (let i = 0; i < 6; i++) { const leaf = mesh(new THREE.BoxGeometry(1.6, 0.04, 0.35).translate(0.8, 0, 0), mat(0x3f8f45), 0.18, 3, 0); leaf.rotation.set(0, i * Math.PI / 3, -0.4); g.add(leaf); }
  g.position.set(x, heightAt(x, z), z); return g;
}
function rock(x, z, s = 1, c = 0x8c8478) {
  const r = mesh(new THREE.DodecahedronGeometry(s, 0), mat(c), x, heightAt(x, z) + s * 0.4, z);
  r.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3)); r.scale.y = rnd(0.6, 1.1); return r;
}
function tent(x, z, c) {
  const g = new THREE.Group();
  const t = mesh(new THREE.ConeGeometry(1.3, 1.8, 6), mat(c), 0, 0.9, 0); g.add(t);
  g.position.set(x, heightAt(x, z), z); return g;
}
function stall(x, z, c, rot = 0) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1.8, 0.8, 0.9), mat(0x7a5434), 0, 0.4, 0));
  for (const s of [-0.8, 0.8]) g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 4), mat(0x5a3a22), s, 1.1, 0.4));
  g.add(mesh(new THREE.BoxGeometry(2.1, 0.08, 1.4), mat(c), 0, 2.0, 0.1));
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.BoxGeometry(0.3, 0.25, 0.3), mat([0xd9a441, 0x3f8a7d, 0xb3262e, 0xf4ead8][i]), -0.6 + i * 0.4, 0.92, 0));
  g.position.set(x, heightAt(x, z), z); g.rotation.y = rot; return g;
}
function lantern(x, z) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 4), mat(0x3a2418), 0, 1.1, 0));
  g.add(mesh(new THREE.SphereGeometry(0.22, 8, 6), mat(0xe5484d, { emissive: 0xff5a3a, emissiveIntensity: 0.8 }), 0, 2.2, 0, false));
  g.position.set(x, heightAt(x, z), z); return g;
}
function water(x, z, r, c = 0x3f8fb0) {
  const w = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshStandardMaterial({ color: c, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.85 }));
  w.rotation.x = -Math.PI / 2; w.position.set(x, 0.06, z); w.receiveShadow = true; w.userData.water = true; return w;
}
function boat(x, z) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1.6, 0.6, 4.2), mat(0x6b4423), 0, 0.3, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 4, 5), mat(0x3a2418), 0, 2.4, 0));
  g.add(mesh(new THREE.BoxGeometry(0.05, 2.4, 2), mat(0xf4ead8, { side: THREE.DoubleSide }), 0.05, 2.8, 0));
  g.position.set(x, 0.05, z); g.userData.bob = true; return g;
}
function camelStatue(x, z) { const m = makeMonster({ k: 'quad', c: 0xc79c62, s: 1.2, hump: 1 }); m.position.set(x, heightAt(x, z), z); m.rotation.y = rnd(0, 6); return m; }

function buildTown(id) {
  const T = THEMES[id] || THEMES.donglac;
  theme = T;
  const g = new THREE.Group();
  const rand = seeded([...id].reduce((s, c) => s + c.charCodeAt(0) * 31, 7));
  const R = (a, b) => a + rand() * (b - a);

  // Mặt đất có màu loang theo độ cao.
  const geo = new THREE.PlaneGeometry(110, 110, 90, 90).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = [];
  const c1 = new THREE.Color(T.g1), c2 = new THREE.Color(T.g2), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = heightAt(x, z);
    pos.setY(i, y);
    tmp.copy(c1).lerp(c2, Math.min(1, Math.max(0, 0.5 + y * 0.25 + Math.sin(x * 0.7 + z * 0.5) * 0.12)));
    cols.push(tmp.r, tmp.g, tmp.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  ground.receiveShadow = true; ground.userData.ground = true;
  g.add(ground);

  // Quảng trường lát đá ở giữa.
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(9, 8), mat(T.kind === 'snow' ? 0xbfc7cf : 0xc9b48e));
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.03; plaza.receiveShadow = true; plaza.userData.ground = true;
  g.add(plaza);
  const well = new THREE.Group();
  well.add(mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.8, 10), mat(0x9a8a74), 0, 0.4, 0));
  well.add(water(0, 0, 0.9, 0x3f8fb0)); well.children[1].position.y = 0.82;
  g.add(well);

  // Dãy nhà phía Bắc quảng trường.
  const roofType = { city: 'pagoda', fort: 'flat', oasis: 'dome', canyon: 'flat', snow: 'pyramid', port: 'dome' }[T.kind];
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1.12 + i * 0.13);
    const r = R(12.5, 15);
    g.add(building(Math.cos(a) * r, Math.sin(a) * r, R(2.6, 3.6), R(2.6, 3.4), R(2.2, 3.4), T.wall, T.roof, roofType, -a + Math.PI / 2));
  }
  // Sạp chợ và đèn lồng quanh quảng trường.
  for (let i = 0; i < 4; i++) { const a = Math.PI * (0.15 + i * 0.22); g.add(stall(Math.cos(a) * 7.2, Math.sin(a) * 7.2, [0xb3262e, 0xc8901e, 0x1f6f6b, 0x6b3fa0][i], -a - Math.PI / 2)); }
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.3; g.add(lantern(Math.cos(a) * 9.4, Math.sin(a) * 9.4)); }

  // Phong cảnh riêng từng vùng.
  const place = (fn, n, rmin, rmax) => { for (let i = 0; i < n; i++) { const a = R(0, Math.PI * 2), r = R(rmin, rmax); g.add(fn(Math.cos(a) * r, Math.sin(a) * r)); } };
  if (T.kind === 'city') { place((x, z) => tree(x, z), 38, 17, 50); place((x, z) => rock(x, z, R(0.4, 1)), 10, 16, 45); }
  if (T.kind === 'fort') {
    for (let i = -3; i <= 3; i++) g.add(building(i * 4.2, -20, 4.2, 2, 4.5, T.wall, T.roof, 'flat'));
    g.add(building(0, -20, 4, 2.6, 6.5, T.wall, 0xb3262e, 'pagoda'));
    place((x, z) => rock(x, z, R(0.5, 1.4), 0xb08a5a), 24, 16, 50); place((x, z) => tent(x, z, 0xe8d6b0), 5, 18, 30);
  }
  if (T.kind === 'oasis') { g.add(water(16, 12, 6)); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.add(palm(16 + Math.cos(a) * 7, 12 + Math.sin(a) * 7)); } place((x, z) => palm(x, z), 10, 18, 40); place((x, z) => tent(x, z, [0xb3262e, 0xf4ead8, 0x1f6f6b][Math.floor(rand() * 3)]), 6, 16, 26); }
  if (T.kind === 'canyon') { place((x, z) => rock(x, z, R(1, 3.2), [0x9b3f2a, 0xb5583c, 0x7a2f1f][Math.floor(rand() * 3)]), 45, 17, 52); }
  if (T.kind === 'snow') { place((x, z) => pine(x, z), 45, 17, 52); place((x, z) => rock(x, z, R(0.5, 1.4), 0xdfe6ec), 12, 16, 45); }
  if (T.kind === 'port') {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(110, 40), new THREE.MeshStandardMaterial({ color: 0x2f7fa0, roughness: 0.2, metalness: 0.2, transparent: true, opacity: 0.9 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.25, 42); sea.userData.water = true; g.add(sea);
    for (let i = 0; i < 3; i++) g.add(boat(-14 + i * 12, 30 + (i % 2) * 4));
    g.add(mesh(new THREE.BoxGeometry(4, 0.4, 12), mat(0x7a5434), 0, 0.2, 22));
    place((x, z) => (z < 18 ? palm(x, z) : rock(x, z, 0.5)), 20, 17, 40);
  }
  if (T.kind !== 'city' && T.kind !== 'snow') place((x, z) => camelStatue(x, z), 3, 10, 18);
  return g;
}

// ---------- Trạng thái thế giới ----------
let player = null;
const me = { x: 0, z: 3, ry: Math.PI, moving: false, atk: 0, dead: 0 };
let moveTarget = null, attackTarget = null, fighting = false, lastHuntAt = 0;
let monsters = [];
const others = new Map();
const floats = [];
let yaw = 0.0, pitch = 0.62, dist = 15;
const keys = {};
let ring = null;

function clearLabels() { labelsEl.replaceChildren(); }
function makeLabel(text, cls) { const d = document.createElement('div'); d.className = 'wl ' + (cls || ''); d.textContent = text; labelsEl.append(d); return d; }

function spawnPoint(typeIdx) {
  const base = [0.15, 2.2, 4.1][typeIdx] + rnd(-0.45, 0.45);
  const r = rnd(18, 33) + typeIdx * 2;
  const p = { x: Math.cos(base) * r, z: Math.sin(base) * r };
  if (theme?.kind === 'port' && p.z > 15) p.z = 15 - rnd(0, 4);
  return p;
}

function buildMonsters() {
  monsters.forEach((m) => { m.label.remove(); });
  monsters = [];
  const ti = S.town.index;
  S.town.monsters.forEach((info, mi) => {
    const look = LOOKS[ti * 3 + mi] || LOOKS[0];
    const n = info.boss ? 1 : 4;
    for (let k = 0; k < n; k++) {
      const obj = makeMonster(look);
      const p = spawnPoint(mi);
      if (info.boss) { p.x = -30; p.z = -8; }
      obj.position.set(p.x, heightAt(p.x, p.z), p.z);
      obj.rotation.y = rnd(0, 6);
      townGroup.add(obj);
      const m = { obj, info, typeId: info.id, home: p, goal: { ...p }, alive: true, respawn: 0, fade: 0, label: makeLabel('', ''), height: (look.k === 'golem' ? 2.6 : look.k === 'dragon' ? 2.4 : look.k === 'human' ? 2.2 : 1.4) * look.s };
      obj.traverse((o) => { o.userData.monster = m; });
      monsters.push(m);
    }
  });
  refreshMonsterLabels();
}
function refreshMonsterLabels() {
  if (!S) return;
  for (const m of monsters) {
    const diff = m.info.lv - S.me.level;
    m.label.className = 'wl ' + (diff >= 3 ? 'hard' : diff <= -3 ? 'easy' : 'even');
    m.label.textContent = `${m.info.name} · Cấp ${m.info.lv}`;
  }
}

function buildPlayer() {
  if (player) player.removeFromParent();
  const [body, accent] = CLASS_COLORS[S.me.cls] || CLASS_COLORS.kiem;
  player = makeFigure({ body, accent, hat: S.me.cls === 'dao' ? 0x6b3fa0 : 0xc8901e, weapon: S.me.cls === 'cung' ? 'bow' : S.me.cls === 'dao' ? 'staff' : 'sword', mage: S.me.cls === 'dao' });
  scene.add(player);
  player.userData.label?.remove();
  player.userData.label = makeLabel('', 'me');
  updatePlayerLabel();
}
function updatePlayerLabel() {
  if (!player || !S) return;
  const pct = Math.max(0, Math.min(100, (100 * S.me.hp) / S.me.stats.maxHp));
  const l = player.userData.label;
  l.textContent = `${S.me.name} · Cấp ${S.me.level}`;
  const bar = document.createElement('span'); bar.className = 'hpb'; bar.style.width = pct + '%'; l.append(bar);
}

function enterTown(id) {
  townId = id;
  if (townGroup) { scene.remove(townGroup); townGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
  clearLabels();
  others.clear();
  townGroup = buildTown(id);
  scene.add(townGroup);
  scene.background = new THREE.Color(theme.sky);
  scene.fog = new THREE.Fog(theme.fog, 35, 95);
  sun.color.set(theme.sunC);
  hemi.groundColor.set(theme.g2);
  me.x = rnd(-3.5, 3.5); me.z = rnd(2.2, 4); me.ry = Math.PI; moveTarget = attackTarget = null; fighting = false;
  yaw = theme.kind === 'port' ? Math.PI : 0; pitch = 0.62;
  buildPlayer();
  buildMonsters();
  loadOthers();
}

async function loadOthers() {
  try {
    const r = await window.tlApi('/api/world');
    for (const p of r.players) upsertOther(p);
  } catch {}
  sendPos(true);
}

function upsertOther(p) {
  if (!S || p.town !== S.me.town || !townGroup) return;
  let o = others.get(p.pid);
  if (!o) {
    const [body, accent] = CLASS_COLORS[p.cls] || CLASS_COLORS.kiem;
    const fig = makeFigure({ body, accent, hat: p.cls === 'dao' ? 0x6b3fa0 : 0x8a6a3f, weapon: p.cls === 'cung' ? 'bow' : p.cls === 'dao' ? 'staff' : 'sword', mage: p.cls === 'dao' });
    fig.position.set(p.x, heightAt(p.x, p.z), p.z);
    townGroup.add(fig);
    o = { fig, label: makeLabel('', 'other'), tx: p.x, tz: p.z, ry: p.ry, name: p.name, bubble: null, bubbleUntil: 0 };
    others.set(p.pid, o);
  }
  o.tx = p.x; o.tz = p.z; o.ry = p.ry; o.name = p.name; o.seen = performance.now();
  o.label.textContent = `${p.name} · Cấp ${p.level}`;
}

let lastSent = { x: 999, z: 999, t: 0 };
function sendPos(force = false) {
  const now = performance.now();
  if (!S || S.me.travel || !window.tlApi) return;
  if (!force && (now - lastSent.t < 250 || Math.hypot(me.x - lastSent.x, me.z - lastSent.z) < 0.3)) return;
  lastSent = { x: me.x, z: me.z, t: now };
  window.tlApi('/api/move', { x: +me.x.toFixed(2), z: +me.z.toFixed(2), ry: +me.ry.toFixed(2) }).catch(() => {});
}

// ---------- Chữ bay (sát thương, phần thưởng) ----------
function floatText(text, cls, pos, delay = 0) {
  setTimeout(() => {
    const d = document.createElement('div'); d.className = 'float ' + cls; d.textContent = text; labelsEl.append(d);
    floats.push({ d, p: pos.clone().add(new THREE.Vector3(rnd(-0.4, 0.4), 0, rnd(-0.4, 0.4))), t: 0 });
  }, delay);
}

// ---------- Đánh quái ----------
function nearestAliveOfType(typeId) {
  let best = null, bd = Infinity;
  for (const m of monsters) {
    if (!m.alive || m.typeId !== typeId) continue;
    const d = Math.hypot(m.obj.position.x - me.x, m.obj.position.z - me.z);
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}
W.attackType = (typeId) => { const m = nearestAliveOfType(typeId); if (m) { attackTarget = m; moveTarget = null; } };

async function doFight(m) {
  fighting = true;
  lastHuntAt = performance.now();
  me.ry = Math.atan2(m.obj.position.x - me.x, m.obj.position.z - me.z);
  m.obj.rotation.y = Math.atan2(me.x - m.obj.position.x, me.z - m.obj.position.z);
  window.tlSelect?.(m.typeId);
  const x = await window.tlHunt(m.typeId);
  if (!x) { fighting = false; return; }
  const top = (o, h) => o.position.clone().add(new THREE.Vector3(0, h, 0));
  let t = 0;
  for (const line of x.lines) {
    const dealt = line.match(/gây (\d+)/), took = line.match(/trả (\d+)/);
    if (dealt) { const crit = line.includes('Chí mạng'); setTimeout(() => { me.atk = 1; m.obj.userData.hit = 1; }, t); floatText((crit ? '💥' : '') + dealt[1], crit ? 'crit' : 'dmg', top(m.obj, m.height), t); }
    if (took) { setTimeout(() => { m.obj.userData.atk = 1; }, t + 150); floatText('-' + took[1], 'hurt', top(player, 2.3), t + 150); }
    t += 260;
  }
  setTimeout(() => {
    if (x.win) {
      m.alive = false; m.fade = 1; m.respawn = performance.now() + (m.info.boss ? 20000 : 6000);
      floatText(`+${x.xp} KN`, 'xp', top(player, 2.6));
      floatText(`+${x.gold} vàng`, 'gold', top(player, 2.6), 250);
      if (x.drop) floatText('🎁 ' + x.drop, 'gold', top(player, 2.6), 500);
      if (x.levelUp) floatText(`🎉 Cấp ${x.levelUp}!`, 'crit', top(player, 3), 700);
      attackTarget = null;
    } else {
      me.dead = 1; attackTarget = null;
      setTimeout(() => { me.dead = 0; me.x = rnd(-3.5, 3.5); me.z = rnd(2.2, 4); sendPos(true); }, 1800);
    }
    fighting = false;
  }, t + 200);
}

// ---------- Điều khiển ----------
const ray = new THREE.Raycaster();
const ptr = new THREE.Vector2();
const touches = new Map();
let drag = null, pinch = null;
const el = renderer.domElement;
el.tabIndex = 0;

el.addEventListener('pointerdown', (e) => {
  el.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist }; drag = null; }
  else drag = { x: e.clientX, y: e.clientY, yaw, pitch, moved: false };
  hideHint();
});
el.addEventListener('pointermove', (e) => {
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && touches.size === 2) { const [a, b] = [...touches.values()]; dist = clampDist(pinch.dist * pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y))); return; }
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 8) drag.moved = true;
  if (drag.moved) { yaw = drag.yaw - dx * 0.008; pitch = Math.max(0.3, Math.min(1.35, drag.pitch + dy * 0.005)); }
});
el.addEventListener('pointerup', (e) => {
  touches.delete(e.pointerId);
  if (touches.size < 2) pinch = null;
  if (drag && !drag.moved) tapAt(e.clientX, e.clientY);
  drag = null;
});
el.addEventListener('pointercancel', (e) => { touches.delete(e.pointerId); drag = null; pinch = null; });
el.addEventListener('wheel', (e) => { e.preventDefault(); dist = clampDist(dist * (1 + Math.sign(e.deltaY) * 0.1)); }, { passive: false });
const clampDist = (d) => Math.max(6, Math.min(32, d));

function tapAt(cx, cy) {
  if (!S || S.me.travel || me.dead) return;
  const r = el.getBoundingClientRect();
  ptr.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hits = ray.intersectObjects(townGroup.children, true);
  for (const h of hits) {
    const m = h.object.userData.monster;
    if (m && m.alive) { attackTarget = m; moveTarget = null; window.tlSelect?.(m.typeId); return; }
    if (h.object.userData.ground) break;
  }
  const g = hits.find((h) => h.object.userData.ground);
  if (g) { moveTarget = { x: g.point.x, z: g.point.z }; attackTarget = null; showRing(g.point.x, g.point.z); }
}
function showRing(x, z) {
  if (!ring) { ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 20), new THREE.MeshBasicMaterial({ color: 0xffd572, transparent: true, depthWrite: false })); ring.rotation.x = -Math.PI / 2; scene.add(ring); }
  ring.position.set(x, heightAt(x, z) + 0.08, z); ring.material.opacity = 1; ring.visible = true;
}

addEventListener('keydown', (e) => { if (e.target.closest?.('input,textarea,select')) return; keys[e.key.toLowerCase()] = true; if (W.active && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault(); });
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
let hintHidden = false;
function hideHint() { if (hintHidden) return; hintHidden = true; const h = document.getElementById('worldHint'); if (h) h.style.opacity = '0'; }

document.getElementById('worldFull').addEventListener('click', () => { card.classList.toggle('full'); resize(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && card.classList.contains('full')) { card.classList.remove('full'); resize(); } });

// ---------- Kết nối với phần còn lại của game ----------
W.update = (state) => {
  if (!state) return;
  S = state;
  card.hidden = false;
  document.getElementById('worldTravel').hidden = !S.me.travel;
  if (S.me.travel) return;
  if (S.me.town !== townId) enterTown(S.me.town);
  else { refreshMonsterLabels(); updatePlayerLabel(); }
};
W.onNet = (m) => {
  if (m.type === 'pos') upsertOther(m.p);
  else if (m.type === 'leave') { const o = others.get(m.pid); if (o) { o.fig.removeFromParent(); o.label.remove(); o.bubble?.remove(); others.delete(m.pid); } }
};
W.onChat = (m) => {
  let target = null;
  if (S && m.from === S.me.name) target = { obj: player, holder: player.userData };
  else for (const o of others.values()) if (o.name === m.from) target = { obj: o.fig, holder: o };
  if (!target) return;
  target.holder.bubble?.remove();
  const b = document.createElement('div'); b.className = 'bubble'; b.textContent = m.text; labelsEl.append(b);
  target.holder.bubble = b; target.holder.bubbleUntil = performance.now() + 5000;
};

// ---------- Vòng lặp ----------
function resize() {
  const w = box.clientWidth, h = box.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(box);

const v3 = new THREE.Vector3();
function place2D(elm, worldPos, lift = 0) {
  v3.copy(worldPos); v3.y += lift; v3.project(camera);
  if (v3.z > 1 || Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1) { elm.style.display = 'none'; return; }
  elm.style.display = '';
  const x = (v3.x * 0.5 + 0.5) * box.clientWidth, y = (-v3.y * 0.5 + 0.5) * box.clientHeight;
  elm.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
}

function tick() {
  requestAnimationFrame(tick);
  const visible = !!box.offsetParent && document.visibilityState === 'visible' && S && !S.me.travel && townGroup;
  W.active = !!visible;
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!visible) return;
  const t = clock.elapsedTime;
  const now = performance.now();

  // Người chơi di chuyển: phím, chạm đất, hoặc chạy tới quái.
  let vx = 0, vz = 0;
  const f = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0);
  const sd = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
  if ((f || sd) && !me.dead) {
    moveTarget = null; attackTarget = null;
    vx = -Math.sin(yaw) * f + Math.cos(yaw) * sd;
    vz = -Math.cos(yaw) * f - Math.sin(yaw) * sd;
  } else if (!me.dead && !fighting) {
    if (!attackTarget && window.tlAutoHunt?.() && window.tlSelected?.()) attackTarget = nearestAliveOfType(window.tlSelected());
    const goal = attackTarget ? attackTarget.obj.position : moveTarget;
    if (goal) {
      const dx = goal.x - me.x, dz = goal.z - me.z, d = Math.hypot(dx, dz);
      const reach = attackTarget ? 1.6 + attackTarget.obj.scale.x * 0.6 : 0.2;
      if (d > reach) { vx = dx / d; vz = dz / d; }
      else if (attackTarget) { if (attackTarget.alive && now - lastHuntAt > 1200) doFight(attackTarget); }
      else moveTarget = null;
    }
  }
  const len = Math.hypot(vx, vz);
  me.moving = len > 0.01;
  if (me.moving) {
    const sp = 7.5 * dt;
    me.x = Math.max(-44, Math.min(44, me.x + (vx / len) * sp));
    me.z = Math.max(-44, Math.min(theme.kind === 'port' ? 24 : 44, me.z + (vz / len) * sp));
    const want = Math.atan2(vx, vz);
    let dr = want - me.ry; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    me.ry += dr * Math.min(1, dt * 12);
    sendPos();
  }
  me.atk = Math.max(0, me.atk - dt * 4);
  player.position.set(me.x, heightAt(me.x, me.z), me.z);
  player.rotation.y = me.ry;
  player.rotation.z = me.dead ? Math.min(1.5, player.rotation.z + dt * 4) : 0;
  animateFigure(player, t, me.moving, me.atk);

  // Quái đi lang thang quanh chỗ sinh ra, bị đánh thì đứng lại.
  for (const m of monsters) {
    const o = m.obj;
    if (!m.alive) {
      m.fade = Math.max(0, m.fade - dt * 1.2);
      o.rotation.z = (1 - m.fade) * 1.4;
      o.position.y -= dt * 0.4;
      o.visible = m.fade > 0;
      m.label.style.display = 'none';
      if (now > m.respawn) { const p = m.info.boss ? { x: -30, z: -8 } : spawnPoint(+m.typeId.split('-')[1]); m.home = p; m.goal = { ...p }; o.position.set(p.x, heightAt(p.x, p.z), p.z); o.rotation.z = 0; o.visible = true; m.alive = true; }
      continue;
    }
    let moving = false;
    if (attackTarget !== m) {
      const dx = m.goal.x - o.position.x, dz = m.goal.z - o.position.z, d = Math.hypot(dx, dz);
      if (d < 0.3 || Math.random() < 0.002) { m.goal = { x: m.home.x + rnd(-5, 5), z: Math.min(theme.kind === 'port' ? 16 : 99, m.home.z + rnd(-5, 5)) }; }
      else if (Math.random() < 0.985) { const sp = 1.2 * dt; o.position.x += dx / d * sp; o.position.z += dz / d * sp; o.rotation.y = Math.atan2(dx, dz); moving = true; }
    }
    o.position.y = heightAt(o.position.x, o.position.z);
    const hit = o.userData.hit || 0;
    if (hit) { o.userData.hit = Math.max(0, hit - dt * 5); o.position.y += hit * 0.15; }
    if (o.userData.atk) o.userData.atk = Math.max(0, o.userData.atk - dt * 4);
    animateMonster(o, t + o.id, moving);
    place2D(m.label, o.position, m.height + 0.4);
  }

  // Người chơi khác: trượt mượt tới vị trí mới nhận được.
  for (const [pid, o] of others) {
    const p = o.fig.position;
    const dx = o.tx - p.x, dz = o.tz - p.z, d = Math.hypot(dx, dz);
    const mv = d > 0.05;
    if (mv) { const k = Math.min(1, dt * 8); p.x += dx * k; p.z += dz * k; o.fig.rotation.y = Math.atan2(dx, dz); }
    p.y = heightAt(p.x, p.z);
    animateFigure(o.fig, t + pid.length, mv && d > 0.2, 0);
    place2D(o.label, p, 2.4);
    if (o.bubble) { if (now > o.bubbleUntil) { o.bubble.remove(); o.bubble = null; } else place2D(o.bubble, p, 2.95); }
  }
  const pu = player.userData;
  place2D(pu.label, player.position, 2.4);
  if (pu.bubble) { if (now > pu.bubbleUntil) { pu.bubble.remove(); pu.bubble = null; } else place2D(pu.bubble, player.position, 2.95); }

  // Chữ bay lên rồi mờ dần.
  for (let i = floats.length - 1; i >= 0; i--) {
    const fl = floats[i]; fl.t += dt;
    fl.p.y += dt * 1.4;
    place2D(fl.d, fl.p);
    fl.d.style.opacity = String(Math.max(0, 1 - fl.t / 1.3));
    if (fl.t > 1.3) { fl.d.remove(); floats.splice(i, 1); }
  }

  if (ring?.visible) { ring.material.opacity -= dt * 1.2; ring.scale.setScalar(1 + (1 - ring.material.opacity) * 0.6); if (ring.material.opacity <= 0) ring.visible = false; }
  townGroup.children.forEach((c) => { if (c.userData.bob) { c.position.y = 0.05 + Math.sin(t * 1.3 + c.position.x) * 0.08; c.rotation.z = Math.sin(t + c.position.x) * 0.04; } });

  // Máy quay bám theo nhân vật; mặt trời đi theo để bóng luôn sắc nét quanh người chơi.
  const target = new THREE.Vector3(me.x, player.position.y + 1.2, me.z);
  const cp = new THREE.Vector3(me.x + Math.sin(yaw) * Math.cos(pitch) * dist, player.position.y + Math.sin(pitch) * dist, me.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  cp.y = Math.max(cp.y, heightAt(cp.x, cp.z) + 1.5);
  camera.position.lerp(cp, Math.min(1, dt * 6));
  camera.lookAt(target);
  sun.position.set(me.x + 18, 30, me.z + 12);
  sun.target.position.set(me.x, 0, me.z);

  renderer.render(scene, camera);
}
resize();
tick();

// Trang có thể đã có trạng thái trước khi mô-đun này tải xong.
if (window.tlState?.()) W.update(window.tlState());
