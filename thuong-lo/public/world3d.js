// Thế giới 3D của Thương Lộ: mỗi thành là một khung cảnh low-poly dựng bằng code (không dùng mô hình tải ngoài).
// Nhân vật đi lại, chạy tới đánh quái (kết quả trận do máy chủ quyết định), thấy người chơi khác cùng thành theo thời gian thực.
import * as THREE from './vendor/three.module.min.js'; // three.js r160 (MIT)
import * as FX from './world3d-fx.js';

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
const QUALITY = FX.detectQuality();
const OFF = new URLSearchParams(location.search).get('fxoff') || ''; // để đo hiệu năng: ?fxoff=env,scatter,shadow,...
const HIGH = QUALITY === 'high';
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, HIGH ? 2 : 1.25));
renderer.shadowMap.enabled = !OFF.includes('shadow');
renderer.shadowMap.type = HIGH ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
box.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 700);
const hemi = new THREE.HemisphereLight(0xffffff, 0x80604a, 0.55);
const sun = new THREE.DirectionalLight(0xffffff, 2.8);
sun.castShadow = true;
sun.shadow.mapSize.set(HIGH ? 2048 : 1024, HIGH ? 2048 : 1024);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 140 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
let sunDir = new THREE.Vector3(0.5, 0.8, 0.3);
let skyMesh = null, envTex = null, clouds = null, ambient = null;
const sparks = new FX.Particles(HIGH ? 700 : 350, true);   // tia lửa, ánh sáng
const dust = new FX.Particles(HIGH ? 500 : 250, false);    // bụi, khói
scene.add(sparks.points, dust.points);
const fxComposer = HIGH ? FX.makeComposer(renderer, scene, camera) : null;
let targetRing = null;
scene.add(hemi, sun, sun.target);

const clock = new THREE.Clock();
let townGroup = null, townId = null, theme = null;
let S = null;

// ---------- Chủ đề từng thành ----------
const THEMES = {
  donglac:   { g1: 0x7fc24a, g2: 0x5a9a30, sky: 0xbcd8f0, fog: 0xd4e6f2, sunC: 0xfff3d6, kind: 'city',   wall: 0xf3e3c3, roof: 0xb3262e, hills: 1.6 },
  ngocmon:   { g1: 0xd8b676, g2: 0xc49a58, sky: 0xf2dcae, fog: 0xead2a0, sunC: 0xfff0cf, kind: 'fort',   wall: 0xc8a26a, roof: 0x7a5434, hills: 2.2 },
  luctuyen:  { g1: 0xe6c483, g2: 0xd2a861, sky: 0xf8dca5, fog: 0xf1d49c, sunC: 0xffe9bd, kind: 'oasis',  wall: 0xead2a6, roof: 0x3f8a7d, hills: 2.6 },
  hongthach: { g1: 0xb8613f, g2: 0x8e4029, sky: 0xeaa87e, fog: 0xe2a27a, sunC: 0xffd6ae, kind: 'canyon', wall: 0xb25a3d, roof: 0x6b2a1d, hills: 3.4 },
  bachngoc:  { g1: 0xeef3f7, g2: 0xcbd7e2, sky: 0xc9dcec, fog: 0xdbe7f1, sunC: 0xffffff, kind: 'snow',   wall: 0xe6dccb, roof: 0x2f4f7a, hills: 3.0 },
  hoanghon:  { g1: 0xdcc08a, g2: 0xbf9d63, sky: 0xf2a26e, fog: 0xeea377, sunC: 0xffc38a, kind: 'port',   wall: 0xefe1c5, roof: 0x1f6f6b, hills: 1.8 },
  thienthanh:{ g1: 0xf2e2b0, g2: 0x7fc85a, sky: 0xbff0ff, fog: 0xcff4ff, sunC: 0xffffff, kind: 'island', wall: 0xfdf6e8, roof: 0x1f8fa0, hills: 1.4 },
  vanson:    { g1: 0xb8e0a0, g2: 0x8fc08a, sky: 0xffe6f4, fog: 0xfff0f8, sunC: 0xfff0e0, kind: 'cloud',  wall: 0xfff8f0, roof: 0xc0507a, hills: 2.6 },
  hoadiem:   { g1: 0x3a2622, g2: 0x1e1210, sky: 0xff5a2a, fog: 0x5a2018, sunC: 0xff7a30, kind: 'volcano', wall: 0x4a3a34, roof: 0x8a1a10, hills: 3.6 },
  kimlong:   { g1: 0xe8c878, g2: 0xc89a40, sky: 0xffd890, fog: 0xffe8b0, sunC: 0xffe2a0, kind: 'relic',  wall: 0xf2d890, roof: 0xc8901e, hills: 1.2 },
  thanmo:    { g1: 0x4a3a5a, g2: 0x2a2038, sky: 0x6a3aa0, fog: 0x3a2050, sunC: 0xb08aff, kind: 'tomb',   wall: 0x5a5068, roof: 0x3a1a5a, hills: 1.8 },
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
  { k: 'human', c: 0x2a3a4a, s: 1.25, hat: 0x0d1a22, glow: 0x5fffd0 }, // Thuyền ma
  { k: 'scorp', c: 0xd9582a, s: 1.3 },                      // Cua đá khổng lồ
  { k: 'human', c: 0x2f8fa0, s: 1.1, glow: 0x7fffe0 },     // Người cá
  { k: 'snake', c: 0x1f6f9a, s: 2.0, glow: 0x7fe0ff },     // Hải xà
  { k: 'quad', c: 0xf4f4f4, s: 1.0, glow: 0xff6a8a },      // Tiên hạc
  { k: 'golem', c: 0xb8b0c8, s: 1.5, glow: 0xff9ae0 },     // Thạch tinh
  { k: 'human', c: 0xe8d8ff, s: 1.2, hat: 0xc0a0ff, glow: 0xffffff, mage: 1 }, // Vân yêu
  { k: 'golem', c: 0xd9461a, s: 1.1, glow: 0xffb02a },     // Hỏa linh
  { k: 'quad', c: 0x3a1a10, s: 1.5, glow: 0xff6a00, low: 1 }, // Dung nham thú
  { k: 'human', c: 0x5a1010, s: 1.5, hat: 0x1a0a0a, glow: 0xff3a1a }, // Ma tướng lửa
  { k: 'human', c: 0xc8a040, s: 1.3, hat: 0x8a6a1a, glow: 0xffe060 }, // Kim giáp vệ binh
  { k: 'snake', c: 0xe8b830, s: 1.4, glow: 0xffd24a },     // Kim xà
  { k: 'golem', c: 0xd8b86a, s: 1.7, glow: 0xfff0a0 },     // Tượng thần thức tỉnh
  { k: 'human', c: 0x6a7a8a, s: 1.15, hat: 0x2a3a4a, glow: 0x9fd0ff }, // Hồn binh
  { k: 'human', c: 0x3a1a5a, s: 1.2, hat: 0x1a0a2a, glow: 0xc07aff, mage: 1 }, // Tử linh pháp sư
  { k: 'golem', c: 0x4a4458, s: 1.8, glow: 0xb08aff },     // Ma tượng đá
];
// Boss mỗi thành: to, mắt phát sáng, có hào quang dưới chân.
const BOSS_LOOKS = [
  { k: 'quad', c: 0xe08a2e, s: 1.9, glow: 0xffd24a },               // Hổ Vương Rừng Trúc
  { k: 'quad', c: 0x8a7d6a, s: 2.0, glow: 0xff4a2a },               // Sa Mạc Lang Chúa
  { k: 'scorp', c: 0xd9a520, s: 2.1, glow: 0xffe060 },              // Bọ Hung Hoàng Kim
  { k: 'golem', c: 0x7a2f1f, s: 2.3, glow: 0xff6a00 },              // Hỏa Thạch Cự Nhân
  { k: 'human', c: 0xbfe3ff, s: 1.9, hat: 0x8fc7ff, glow: 0x7fdcff, mage: 1 }, // Băng Tuyết Yêu Hậu
  { k: 'dragon', c: 0xc8901e, s: 2.6, glow: 0xff5a1a },             // Rồng cát cổ đại
  { k: 'dragon', c: 0x1f7fbf, s: 2.6, glow: 0x7fffff },             // Hải Long Vương
  { k: 'dragon', c: 0xff6aa0, s: 2.5, glow: 0xfff0a0 },             // Cửu Thiên Huyền Phượng
  { k: 'golem', c: 0x2a1010, s: 2.6, glow: 0xff3a00 },              // Hỏa Ma Vương
  { k: 'dragon', c: 0xffc83a, s: 2.4, glow: 0xffffff },             // Kim Long Thủ Hộ
  { k: 'human', c: 0x2a1a4a, s: 2.2, hat: 0xc8901e, glow: 0xd08aff }, // Thiên Đế Ma Ảnh
];
const BOSS_SPOT = { x: -26, z: -14 };
const lookFor = (ti, mi) => (mi >= 3 ? BOSS_LOOKS[ti] : LOOKS[ti * 3 + mi]) || LOOKS[0];
const CLASS_COLORS = { kiem: [0x2f5d9a, 0xc0c6cf], cung: [0x2f7d3e, 0x8a5a2b], dao: [0xf2efe6, 0x6b3fa0] };

// ---------- Tiện ích dựng hình ----------
const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.04, flatShading: true, envMapIntensity: 0.55, ...opts }));
  return matCache.get(key);
}
function mesh(geo, m, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = shadow; o.receiveShadow = true;
  return o;
}
const rnd = (a, b) => a + Math.random() * (b - a);
const soft = (color, opts = {}) => mat(color, { flatShading: false, roughness: 0.7, ...opts });
function seeded(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

// Độ cao mặt đất: phẳng quanh quảng trường, gợn đồi ra phía ngoài.
function heightAt(x, z) {
  if (!theme) return 0;
  const d = Math.hypot(x, z);
  const t = Math.min(1, Math.max(0, (d - 17) / 12));
  const f = t * t * (3 - 2 * t);
  const n = Math.sin(x * 0.16) * Math.cos(z * 0.13) * 1.1 + Math.sin(x * 0.05 + z * 0.07) * 1.4 + Math.cos(z * 0.21 - x * 0.04) * 0.5;
  const h = n * theme.hills * 0.55 * f + (d > 40 ? Math.min((d - 40) * 0.9, 12) + Math.sin(x * 0.11 + z * 0.09) * 2 * Math.min(1, (d - 40) / 10) : 0);
  if (theme.kind !== 'port' && theme.kind !== 'island') return h;
  const k = Math.min(1, Math.max(0, (z - 14) / 6)); // bờ biển phía Nam thoải dần xuống nước
  return h * (1 - k) - k * 1.2;
}

// Chi tiết nhỏ (mắt, thắt lưng, hàng hoá…) không đổ bóng: bóng của chúng không thấy được mà tốn công vẽ.
function noSmallShadows(root, limit = 0.22) {
  root.traverse((o) => {
    if (!o.isMesh || !o.castShadow) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    if (o.geometry.boundingSphere.radius < limit) o.castShadow = false;
  });
}

// ---------- Nhân vật hình người ----------
function makeFigure({ body, accent, skin = 0xe8c39e, hat = null, scale = 1, weapon = 'sword', glow = null, mage = false, cape = null, trim = 0xc8901e, hair = 0x2a1a12 }) {
  const g = new THREE.Group();
  const rig = new THREE.Group(); g.add(rig);
  const dark = new THREE.Color(body).multiplyScalar(0.62).getHex();
  // Chân có ủng.
  const legGeo = new THREE.CapsuleGeometry(0.11, 0.42, 4, 8).translate(0, -0.32, 0);
  const bootGeo = new THREE.BoxGeometry(0.2, 0.16, 0.3).translate(0, -0.66, 0.04);
  const legL = mesh(legGeo, soft(accent), -0.14, 0.72, 0), legR = mesh(legGeo, soft(accent), 0.14, 0.72, 0);
  legL.add(mesh(bootGeo, soft(0x3a2418))); legR.add(mesh(bootGeo, soft(0x3a2418)));
  // Thân áo dài kiểu giao lĩnh, thắt lưng, vạt áo.
  const torso = mesh(new THREE.CylinderGeometry(0.27, 0.33, 0.78, 12), soft(body), 0, 1.12, 0);
  const skirt = mesh(new THREE.CylinderGeometry(0.33, 0.46, 0.46, 12, 1, true), soft(dark, { side: THREE.DoubleSide }), 0, 0.68, 0);
  const belt = mesh(new THREE.TorusGeometry(0.31, 0.045, 6, 16).rotateX(Math.PI / 2), soft(trim, { metalness: 0.5, roughness: 0.4 }), 0, 0.86, 0);
  const collar = mesh(new THREE.BoxGeometry(0.06, 0.5, 0.02).rotateZ(0.5), soft(trim), 0.02, 1.25, 0.29, false);
  // Vai, tay, bàn tay.
  const shoulderGeo = new THREE.SphereGeometry(0.15, 10, 8);
  const shL = mesh(shoulderGeo, soft(dark), -0.33, 1.44, 0), shR = mesh(shoulderGeo, soft(dark), 0.33, 1.44, 0);
  const armGeo = new THREE.CapsuleGeometry(0.075, 0.42, 4, 8).translate(0, -0.29, 0);
  const handGeo = new THREE.SphereGeometry(0.075, 8, 6).translate(0, -0.6, 0);
  const armL = mesh(armGeo, soft(body), -0.38, 1.45, 0), armR = mesh(armGeo, soft(body), 0.38, 1.45, 0);
  armL.add(mesh(handGeo, soft(skin))); armR.add(mesh(handGeo, soft(skin)));
  // Đầu: mặt, mắt, tóc.
  const head = new THREE.Group(); head.position.set(0, 1.75, 0);
  head.add(mesh(new THREE.SphereGeometry(0.24, 16, 12), soft(skin)));
  head.add(mesh(new THREE.SphereGeometry(0.255, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.35), soft(hair), 0, 0.02, -0.02));
  const eyeGeo = new THREE.SphereGeometry(0.032, 8, 6);
  const eyeMat = glow ? mat(glow, { emissive: glow, emissiveIntensity: 4 }) : soft(0x1a1210);
  head.add(mesh(eyeGeo, eyeMat, -0.08, 0.02, 0.21, false), mesh(eyeGeo, eyeMat, 0.08, 0.02, 0.21, false));
  rig.add(legL, legR, skirt, torso, belt, collar, shL, shR, armL, armR, head);
  if (hat !== null) {
    if (mage) {
      head.add(mesh(new THREE.ConeGeometry(0.3, 0.75, 12), soft(hat), 0, 0.42, 0));
      head.add(mesh(new THREE.TorusGeometry(0.29, 0.035, 6, 16).rotateX(Math.PI / 2), soft(trim), 0, 0.08, 0));
    } else {
      // Nón lá.
      head.add(mesh(new THREE.ConeGeometry(0.58, 0.32, 18, 1, true), soft(hat, { side: THREE.DoubleSide }), 0, 0.26, 0));
    }
  }
  let w;
  if (weapon === 'bow') {
    w = new THREE.Group();
    w.add(mesh(new THREE.TorusGeometry(0.5, 0.03, 5, 16, Math.PI).rotateZ(-Math.PI / 2), soft(0x6b4423)));
    w.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.0, 3), soft(0xf4ead8), 0, 0, 0, false));
    w.position.set(0, -0.6, 0.08); w.rotation.y = Math.PI / 2;
  } else if (weapon === 'staff') {
    w = new THREE.Group();
    w.add(mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.6, 6), soft(0x7a5434)));
    w.add(mesh(new THREE.IcosahedronGeometry(0.11, 1), mat(0x9b7bff, { emissive: 0x8a5cff, emissiveIntensity: 3 }), 0, 0.85, 0, false));
    const halo = FX.glowSprite(0xa07cff, 0.9, 0.7); halo.position.y = 0.85; w.add(halo);
    w.position.set(0, -0.6, 0.1);
  } else {
    w = new THREE.Group();
    w.add(mesh(new THREE.BoxGeometry(0.06, 0.95, 0.02).translate(0, -0.55, 0), mat(0xe8edf2, { metalness: 0.85, roughness: 0.22, flatShading: false })));
    w.add(mesh(new THREE.BoxGeometry(0.24, 0.05, 0.08), soft(trim, { metalness: 0.6, roughness: 0.35 }), 0, -0.05, 0));
    w.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 6), soft(0x3a2418), 0, 0.07, 0));
    w.position.set(0, -0.62, 0.1);
  }
  armR.add(w);
  g.userData.weapon = w;
  let capeMesh = null;
  if (cape) {
    capeMesh = mesh(new THREE.BoxGeometry(0.62, 1.0, 0.03).translate(0, -0.5, 0), soft(cape, { side: THREE.DoubleSide }), 0, 1.5, -0.27);
    rig.add(capeMesh);
  }
  g.scale.setScalar(scale);
  noSmallShadows(g);
  g.userData.parts = { legL, legR, armL, armR, rig, head, cape: capeMesh, torso };
  return g;
}

function animateFigure(g, t, moving, attacking) {
  const p = g.userData.parts; if (!p) return;
  const sw = moving ? Math.sin(t * 11) * 0.7 : 0;
  p.legL.rotation.x = sw; p.legR.rotation.x = -sw;
  p.armL.rotation.x = -sw * 0.8;
  p.armL.rotation.z = moving ? 0 : 0.08;
  p.armR.rotation.x = attacking > 0 ? -2.4 + (1 - attacking) * 2.8 : sw * 0.8;
  p.rig.position.y = moving ? Math.abs(Math.sin(t * 11)) * 0.07 : Math.sin(t * 2) * 0.012;
  p.torso.scale.x = p.torso.scale.z = 1 + (moving ? 0 : Math.sin(t * 2) * 0.015);
  p.head.rotation.y = moving ? 0 : Math.sin(t * 0.7) * 0.25;
  if (p.cape) p.cape.rotation.x = moving ? 0.45 + Math.sin(t * 9) * 0.08 : 0.08 + Math.sin(t * 1.6) * 0.04;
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
    const eyeM = look.glow ? mat(look.glow, { emissive: look.glow, emissiveIntensity: 4 }) : mat(0x140c08, { flatShading: false, roughness: 0.3 });
    for (const sx of [-0.13, 0.13]) rig.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), eyeM, sx, h + 0.55, 1.05, false));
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
    for (const sx of [-0.1, 0.1]) rig.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), mat(0xffd34a, { emissive: 0xffb000, emissiveIntensity: 2 }), sx, 0.42, 0.95, false));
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
    const f = makeFigure({ body: look.c, accent: new THREE.Color(look.c).multiplyScalar(0.55).getHex(), hat: look.hat ?? null, glow: look.glow, mage: look.mage, weapon: look.mage ? 'staff' : 'sword', trim: 0x8a6a3a, skin: 0xc9a07a, cape: look.s >= 1.2 ? new THREE.Color(look.c).multiplyScalar(0.5).getHex() : null });
    rig.add(f); g.userData.figure = f;
  }
  g.scale.setScalar(look.s);
  noSmallShadows(g);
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
  g.add(mesh(new THREE.BoxGeometry(0.8, 1.3, 0.06), mat(0x5a3a22), 0, 0.65, d / 2 + 0.02, false));
  g.add(mesh(new THREE.BoxGeometry(0.62, 1.15, 0.07), mat(0x2a1a10), 0, 0.6, d / 2 + 0.03, false));
  const win = mat(0x3a2a1c, { emissive: 0xffb45a, emissiveIntensity: 0.35 });
  for (const sx of [-w * 0.3, w * 0.3]) if (h > 2.4) {
    g.add(mesh(new THREE.BoxGeometry(0.5, 0.55, 0.06), win, sx, h * 0.68, d / 2 + 0.02, false));
    g.add(mesh(new THREE.BoxGeometry(0.62, 0.08, 0.12), mat(0x5a3a22), sx, h * 0.68 - 0.32, d / 2 + 0.05, false));
  }
  g.add(mesh(new THREE.BoxGeometry(w + 0.12, 0.25, d + 0.12), mat(new THREE.Color(wall).multiplyScalar(0.7).getHex()), 0, 0.12, 0));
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
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 10), mat(0xe5484d, { emissive: 0xff5a2a, emissiveIntensity: 2.2, flatShading: false }), 0, 2.2, 0, false));
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.08, 10), mat(0x3a2418), 0, 2.41, 0, false));
  g.add(mesh(new THREE.CylinderGeometry(0.22, 0.12, 0.08, 10), mat(0x3a2418), 0, 1.99, 0, false));
  const halo = FX.glowSprite(0xff8a4a, 1.6, 0.55); halo.position.y = 2.2; halo.userData.flicker = Math.random() * 6; g.add(halo);
  g.position.set(x, heightAt(x, z), z); return g;
}
function water(x, z, r, c = 0x3f8fb0) {
  const w = new THREE.Mesh(new THREE.CircleGeometry(r, 40), FX.waterMaterial(c, Math.max(1, r / 3)));
  w.rotation.x = -Math.PI / 2; w.position.set(x, 0.06, z); w.receiveShadow = true; w.userData.water = true; return w;
}
function boat(x, z) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1.6, 0.6, 4.2), mat(0x6b4423), 0, 0.3, 0));
  g.add(mesh(new THREE.ConeGeometry(0.8, 1.2, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4).scale(1, 0.55, 1), mat(0x6b4423), 0, 0.33, 2.6));
  g.add(mesh(new THREE.BoxGeometry(1.7, 0.1, 4.3), mat(0xc8901e), 0, 0.62, 0));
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
  const geo = new THREE.PlaneGeometry(180, 180, HIGH ? 140 : 72, HIGH ? 140 : 72).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = [];
  const c1 = new THREE.Color(T.g1), c2 = new THREE.Color(T.g2), tmp = new THREE.Color();
  const road = new THREE.Color(T.kind === 'snow' ? 0xa9b4bf : T.kind === 'city' ? 0xb59a6a : new THREE.Color(T.g2).multiplyScalar(0.82).getHex());
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = heightAt(x, z);
    pos.setY(i, y);
    const n = Math.sin(x * 0.7 + z * 0.5) * 0.12 + Math.sin(x * 0.23 - z * 0.31) * 0.18 + (Math.random() - 0.5) * 0.08;
    tmp.copy(c1).lerp(c2, Math.min(1, Math.max(0, 0.5 + y * 0.22 + n)));
    // Đường đất từ quảng trường ra ba bãi săn.
    const d = Math.hypot(x, z);
    if (d > 8) {
      for (const a of [0.15, 2.2, 4.1]) {
        const px = Math.cos(a), pz = Math.sin(a), along = x * px + z * pz;
        const off = Math.abs(-x * pz + z * px) + Math.sin(along * 0.3) * 0.8;
        if (along > 0 && off < 1.6) tmp.lerp(road, Math.min(1, (1.6 - off) / 0.8) * 0.75);
      }
    }
    if (T.kind === 'snow' && y > 1.2) tmp.lerp(new THREE.Color(0xffffff), 0.6);
    cols.push(tmp.r, tmp.g, tmp.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const lush = ['city', 'island', 'relic'].includes(T.kind);
  const gtex = FX.groundDetailTexture(lush, rand); gtex.repeat.set(lush ? 70 : 50, lush ? 70 : 50);
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: gtex, roughness: 0.95, envMapIntensity: 0.4 }));
  ground.receiveShadow = true; ground.userData.ground = true;
  g.add(ground);

  // Quảng trường lát đá ở giữa.
  const plazaBase = { city: 0xa89272, fort: 0xb39470, oasis: 0xc2a57a, canyon: 0x9a6a50, snow: 0xa8b2bc, port: 0xb09878, island: 0xe8dcc0, cloud: 0xf0e8f0, volcano: 0x4a3a34, relic: 0xe0c070, tomb: 0x4a4458 }[T.kind];
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ map: FX.plazaTexture(plazaBase, new THREE.Color(plazaBase).multiplyScalar(0.62).getHex(), rand), roughness: 0.9, envMapIntensity: 0.4 }));
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.03; plaza.receiveShadow = true; plaza.userData.ground = true;
  g.add(plaza);
  const rim = new THREE.Mesh(new THREE.RingGeometry(8.7, 9.25, 8, 1), mat(T.kind === 'snow' ? 0x8e99a4 : 0x8a7454));
  rim.rotation.x = -Math.PI / 2; rim.position.y = 0.05; rim.receiveShadow = true; g.add(rim);

  const well = new THREE.Group();
  well.add(mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.8, 10), mat(0x9a8a74), 0, 0.4, 0));
  well.add(water(0, 0, 0.9, 0x3f8fb0)); well.children[1].position.y = 0.82;
  g.add(well);

  // Dãy nhà phía Bắc quảng trường.
  const roofType = { city: 'pagoda', fort: 'flat', oasis: 'dome', canyon: 'flat', snow: 'pyramid', port: 'dome', island: 'pyramid', cloud: 'pagoda', volcano: 'flat', relic: 'pagoda', tomb: 'pyramid' }[T.kind];
  for (let i = 0; i < 7; i++) {
    if (i === 3) continue; // chỗ trống trước cổng thành
    const a = Math.PI * (1.12 + i * 0.13);
    const r = R(12.5, 15);
    g.add(building(Math.cos(a) * r, Math.sin(a) * r, R(2.6, 3.6), R(2.6, 3.4), R(2.2, 3.4), T.wall, T.roof, roofType, -a + Math.PI / 2));
  }
  // Sân lát đá rộng quanh quảng trường.
  const stoneBase = { city: 0x9a948a, fort: 0xb09a7a, oasis: 0xc2a57a, canyon: 0x9a6a50, snow: 0xa4adb6, port: 0xa89a84, island: 0xe8dcc0, cloud: 0xe8e0ec, volcano: 0x3a302c, relic: 0xd8b860, tomb: 0x48405a }[T.kind];
  const ftex = FX.flagstoneTexture(stoneBase, new THREE.Color(stoneBase).multiplyScalar(0.55).getHex(), rand);
  ftex.repeat.set(9, 9);
  const yard = new THREE.Mesh(new THREE.CircleGeometry(17, 64), new THREE.MeshStandardMaterial({ map: ftex, roughness: 0.92, envMapIntensity: 0.35 }));
  yard.rotation.x = -Math.PI / 2; yard.position.y = 0.02; yard.receiveShadow = true; yard.userData.ground = true;
  g.add(yard);
  // Tường thành phía Bắc: đoạn tường có lỗ châu mai, tháp canh, cổng chính.
  const wallCol = new THREE.Color(stoneBase).multiplyScalar(0.92).getHex(), wallDark = new THREE.Color(stoneBase).multiplyScalar(0.7).getHex();
  const WR = 21, A0 = Math.PI * 1.36, A1 = Math.PI * 1.96;
  const segs = 22;
  for (let i = 0; i < segs; i++) {
    const a = A0 + (A1 - A0) * (i + 0.5) / segs, len = (A1 - A0) * WR / segs + 0.15;
    const x = Math.cos(a) * WR, z = Math.sin(a) * WR;
    if (Math.abs(a - Math.PI * 1.5) < 0.09) continue; // cổng
    const seg = new THREE.Group();
    seg.add(mesh(new THREE.BoxGeometry(len, 5.2, 1.6), mat(wallCol), 0, 2.6, 0));
    seg.add(mesh(new THREE.BoxGeometry(len, 0.35, 1.9), mat(wallDark), 0, 5.2, 0));
    for (let k = 0; k < 3; k++) seg.add(mesh(new THREE.BoxGeometry(len / 6, 0.8, 0.5), mat(wallCol), -len / 2 + len / 6 * (k * 2 + 0.5), 5.75, 0.65));
    seg.position.set(x, heightAt(x, z), z); seg.rotation.y = -a + Math.PI / 2;
    g.add(seg);
  }
  const tower = (a, big = false) => {
    const x = Math.cos(a) * WR, z = Math.sin(a) * WR, s = big ? 1.4 : 1;
    const tw = new THREE.Group();
    tw.add(mesh(new THREE.BoxGeometry(3.4 * s, 8 * s, 3.4 * s), mat(wallCol), 0, 4 * s, 0));
    tw.add(mesh(new THREE.BoxGeometry(3.9 * s, 0.4, 3.9 * s), mat(wallDark), 0, 8 * s, 0));
    tw.add(mesh(new THREE.BoxGeometry(2.4 * s, 1.8 * s, 2.4 * s), mat(T.wall), 0, 8 * s + 0.9 * s, 0));
    const roof = mesh(new THREE.ConeGeometry(2.6 * s, 1.6 * s, 4), mat(T.roof), 0, 8 * s + 2.6 * s, 0); roof.rotation.y = Math.PI / 4; tw.add(roof);
    tw.add(mesh(new THREE.BoxGeometry(0.7, 1.1, 0.1), mat(0x1a1210, { emissive: 0xffa040, emissiveIntensity: 0.4 }), 0, 6 * s, 1.72 * s, false));
    // cờ trên tháp
    const pole = mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 5), mat(0x3a2418), 0, 8 * s + 4.4 * s, 0); tw.add(pole);
    const flag = mesh(new THREE.BoxGeometry(1.3, 0.8, 0.03).translate(0.65, 0, 0), mat(T.roof === 0xb3262e ? 0xb3262e : 0xb3262e, { side: THREE.DoubleSide }), 0, 8 * s + 5 * s, 0);
    flag.userData.flag = Math.random() * 6; tw.add(flag);
    tw.position.set(x, heightAt(x, z), z); tw.rotation.y = -a + Math.PI / 2;
    g.add(tw);
  };
  for (const a of [A0, A0 + (A1 - A0) * 0.25, A1 - (A1 - A0) * 0.25, A1]) tower(a);
  // cổng chính: 2 tháp lớn hai bên lối vào
  tower(Math.PI * 1.5 - 0.12, true); tower(Math.PI * 1.5 + 0.12, true);
  // Tượng đá hộ vệ trước cổng.
  for (const sx of [-3.4, 3.4]) {
    const st = makeFigure({ body: stoneBase, accent: wallDark, skin: stoneBase, hat: null, weapon: 'sword', trim: wallDark, hair: wallDark });
    st.traverse((o) => { if (o.isMesh) { o.material = mat(new THREE.Color(stoneBase).multiplyScalar(0.95).getHex()); o.castShadow = true; } });
    st.scale.setScalar(2.2);
    const ped = new THREE.Group();
    ped.add(mesh(new THREE.BoxGeometry(2.2, 1.2, 2.2), mat(wallDark), 0, 0.6, 0));
    st.position.y = 1.2; st.userData.parts.armR.rotation.x = -0.4;
    ped.add(st);
    ped.position.set(sx, 0, -12.5);
    g.add(ped);
  }
  // Cột cờ quanh quảng trường.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * (1.18 + i * 0.21), x = Math.cos(a) * 10.4, z = Math.sin(a) * 10.4;
    const pole = new THREE.Group();
    pole.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, 5, 6), mat(0x3a2418), 0, 2.5, 0));
    const flag = mesh(new THREE.BoxGeometry(0.9, 2.2, 0.03).translate(0.45, -1.1, 0), mat(T.roof, { side: THREE.DoubleSide }), 0.05, 4.9, 0);
    flag.userData.flag = Math.random() * 6; pole.add(flag);
    pole.position.set(x, 0, z); g.add(pole);
  }
  g.add(FX.makeMountains(new THREE.Color(theme.g2).lerp(new THREE.Color(FX.SKIES[T.kind].hor), 0.35).getHex(), rand));

  // Sạp chợ và đèn lồng quanh quảng trường.
  const isSp = !!window.TLGame.TOWNS.find((x) => x.id === id)?.special;
  if (!isSp) for (let i = 0; i < 4; i++) { const a = Math.PI * (0.15 + i * 0.22); g.add(stall(Math.cos(a) * 7.2, Math.sin(a) * 7.2, [0xb3262e, 0xc8901e, 0x1f6f6b, 0x6b3fa0][i], -a - Math.PI / 2)); }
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
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(600, 300), FX.waterMaterial(0x245f86, 40));
    sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.25, 168); sea.userData.water = true; g.add(sea);
    for (let i = 0; i < 3; i++) g.add(boat(-14 + i * 12, 30 + (i % 2) * 4));
    g.add(mesh(new THREE.BoxGeometry(4, 0.4, 12), mat(0x7a5434), 0, 0.2, 22));
    place((x, z) => (z < 18 ? palm(x, z) : rock(x, z, 0.5)), 20, 17, 40);
  }
  if (T.kind === 'island') {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(600, 300), FX.waterMaterial(0x1fa0c8, 40));
    sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.25, 168); sea.userData.water = true; g.add(sea);
    for (let i = 0; i < 2; i++) g.add(boat(-10 + i * 16, 32));
    place((x, z) => (z < 14 ? palm(x, z) : rock(x, z, 0.6, 0xe8dcc0)), 34, 17, 42);
    for (let i = 0; i < 5; i++) { const lx = -36 + i * 18, lz = 60 + (i % 2) * 20; const isl = mesh(new THREE.ConeGeometry(6 + i, 5, 7), mat(0x5fae4a), lx, 1.5, lz); g.add(isl); g.add(palm(lx, lz)); }
  }
  if (T.kind === 'cloud') {
    // biển mây dưới chân núi và đá trôi lơ lửng
    const cloudM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true, emissive: 0xffeef8, emissiveIntensity: 0.35 });
    for (let i = 0; i < 40; i++) { const a = rand() * Math.PI * 2, r = 46 + rand() * 40; const c = new THREE.Mesh(new THREE.IcosahedronGeometry(5 + rand() * 7, 0), cloudM); c.position.set(Math.cos(a) * r, -2 + rand() * 4, Math.sin(a) * r); c.scale.y = 0.45; g.add(c); }
    for (let i = 0; i < 10; i++) {
      const a = rand() * Math.PI * 2, r = 22 + rand() * 24, fl = new THREE.Group();
      fl.add(mesh(new THREE.ConeGeometry(2 + rand() * 2.5, 4, 6).rotateX(Math.PI), mat(0x9a8aa0), 0, 0, 0));
      fl.add(mesh(new THREE.CylinderGeometry(2 + rand() * 2.5, 2.2, 0.6, 6), mat(0x8fc08a), 0, 2.1, 0));
      if (rand() < 0.6) fl.add(pine(0, 0).translateY(2.4));
      fl.position.set(Math.cos(a) * r, 8 + rand() * 10, Math.sin(a) * r); fl.userData.float = rand() * 6; g.add(fl);
    }
    place((x, z) => tree(x, z, [0xffb0d8, 0xff8ac0, 0xfff0f8][Math.floor(rand() * 3)]), 26, 17, 40);
  }
  if (T.kind === 'volcano') {
    place((x, z) => rock(x, z, R(1, 3.4), [0x2a1a18, 0x3a2622, 0x1a1010][Math.floor(rand() * 3)]), 44, 17, 52);
    const lavaM = new THREE.MeshStandardMaterial({ color: 0xff5a10, emissive: 0xff3a00, emissiveIntensity: 2.2, roughness: 0.6 });
    for (let i = 0; i < 7; i++) { const a = rand() * Math.PI * 2, r = 20 + rand() * 22; const lv = new THREE.Mesh(new THREE.CircleGeometry(2 + rand() * 3, 18), lavaM); lv.rotation.x = -Math.PI / 2; lv.position.set(Math.cos(a) * r, heightAt(Math.cos(a) * r, Math.sin(a) * r) + 0.08, Math.sin(a) * r); g.add(lv); const gl = FX.glowSprite(0xff5a10, 7, 0.5); gl.position.copy(lv.position).add(new THREE.Vector3(0, 1, 0)); g.add(gl); }
    const cone = mesh(new THREE.ConeGeometry(40, 55, 9, 1, true), mat(0x2a1612), -20, 20, -110); g.add(cone);
    const crater = FX.glowSprite(0xff5a10, 40, 0.8); crater.position.set(-20, 48, -110); g.add(crater);
    g.userData.volcano = new THREE.Vector3(-20, 48, -110);
  }
  if (T.kind === 'relic') {
    // cột vàng và tượng rồng quanh sân đền
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2 + 0.3, x = Math.cos(a) * 15.5, z = Math.sin(a) * 15.5;
      if (Math.sin(a) > 0.45) continue; // chừa phía Nam cho máy quay
      const col = new THREE.Group();
      col.add(mesh(new THREE.CylinderGeometry(0.55, 0.65, 6, 12), mat(0xe8c050, { metalness: 0.7, roughness: 0.3 }), 0, 3, 0));
      col.add(mesh(new THREE.BoxGeometry(1.6, 0.4, 1.6), mat(0xb8862a, { metalness: 0.6, roughness: 0.4 }), 0, 6.2, 0));
      col.add(mesh(new THREE.BoxGeometry(1.6, 0.4, 1.6), mat(0xb8862a), 0, 0.2, 0));
      const orb = mesh(new THREE.IcosahedronGeometry(0.35, 1), mat(0xfff0a0, { emissive: 0xffd24a, emissiveIntensity: 2.5 }), 0, 6.8, 0, false); col.add(orb);
      const gl = FX.glowSprite(0xffd24a, 2.2, 0.7); gl.position.y = 6.8; gl.userData.flicker = rand() * 6; col.add(gl);
      col.position.set(x, 0, z); g.add(col);
    }
    place((x, z) => rock(x, z, R(0.6, 1.6), 0xd8b860), 22, 18, 50);
    for (let i = 0; i < 4; i++) { const a = Math.PI * (1.15 + i * 0.23); const d = makeMonster({ k: 'dragon', c: 0xd8b040, s: 1.1 }); d.position.set(Math.cos(a) * 11.5, 0, Math.sin(a) * 11.5); d.rotation.y = -a - Math.PI / 2; d.traverse((o) => { if (o.isMesh) o.material = mat(0xe0b84a, { metalness: 0.8, roughness: 0.25 }); }); g.add(d); }
  }
  if (T.kind === 'tomb') {
    const crys = mat(0xb08aff, { emissive: 0x8a4aff, emissiveIntensity: 2, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const a = rand() * Math.PI * 2, r = 16 + rand() * 30, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.sin(a) > 0.5 && r < 26) continue;
      if (rand() < 0.5) { const ob = mesh(new THREE.BoxGeometry(1.2, 4 + rand() * 4, 1.2), mat(0x3a3448), x, heightAt(x, z) + 3, z); ob.rotation.y = rand() * 3; g.add(ob); }
      else { const cr = mesh(new THREE.OctahedronGeometry(0.8 + rand() * 1.2, 0), crys, x, heightAt(x, z) + 1.2, z, false); cr.scale.y = 2; g.add(cr); const gl = FX.glowSprite(0x9a5aff, 4, 0.6); gl.position.set(x, heightAt(x, z) + 1.6, z); gl.userData.flicker = rand() * 6; g.add(gl); }
    }
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, x = Math.cos(a) * 11.5, z = Math.sin(a) * 11.5; if (Math.sin(a) > 0.45) continue; const fire = FX.glowSprite(0x7aff9a, 1.6, 0.65); fire.position.set(x, 2.2, z); fire.userData.flicker = rand() * 6; const brazier = new THREE.Group(); brazier.add(mesh(new THREE.CylinderGeometry(0.15, 0.25, 1.8, 6), mat(0x2a2030), 0, 0.9, 0)); brazier.add(mesh(new THREE.CylinderGeometry(0.5, 0.3, 0.4, 8), mat(0x2a2030), 0, 1.9, 0)); brazier.position.set(x, 0, z); g.add(brazier, fire); }
  }
  if (!['city', 'snow', 'cloud', 'volcano', 'relic', 'tomb'].includes(T.kind)) place((x, z) => camelStatue(x, z), 3, 10, 18);
  if (!OFF.includes('scatter')) g.add(FX.scatterGround(T.kind, heightAt, rand, HIGH ? 1 : 0.45));
  if (!OFF.includes('grass')) { const tg = FX.tallGrass(T.kind, heightAt, rand, HIGH ? 1 : 0.5); if (tg) g.add(tg); }
  noSmallShadows(g, 0.3);
  g.userData.flags = []; g.traverse((o) => { if (o.userData.flag !== undefined) g.userData.flags.push(o); });
  clouds = FX.makeClouds(T.kind, rand);
  if (!OFF.includes('clouds')) g.add(clouds);
  return g;
}

// ---------- Trạng thái thế giới ----------
let player = null;
const me = { x: 0, z: 3, ry: Math.PI, moving: false, atk: 0, dead: 0 };
let moveTarget = null, attackTarget = null, fighting = false, lastHuntAt = 0;
let monsters = [];
const others = new Map();
const floats = [];
let yaw = 0.0, pitch = 0.78, dist = 15;
const keys = {};
let ring = null;

function clearLabels() { labelsEl.replaceChildren(); }
function makeLabel(text, cls) { const d = document.createElement('div'); d.className = 'wl ' + (cls || ''); d.textContent = text; labelsEl.append(d); return d; }

function spawnPoint(typeIdx) {
  const base = [0.15, 2.2, 4.1][typeIdx] + rnd(-0.45, 0.45);
  const r = rnd(18, 33) + typeIdx * 2;
  const p = { x: Math.cos(base) * r, z: Math.sin(base) * r };
  if ((theme?.kind === 'port' || theme?.kind === 'island') && p.z > 15) p.z = 15 - rnd(0, 4);
  return p;
}

function buildMonsters() {
  monsters.forEach((m) => { m.label.remove(); });
  monsters = [];
  const ti = S.town.index;
  S.town.monsters.forEach((info, mi) => {
    const look = lookFor(ti, mi);
    if (info.boss) { monsters.push(makeBossMon(info, look)); return; }
    const n = 4;
    for (let k = 0; k < n; k++) {
      const obj = makeMonster(look);
      const p = spawnPoint(mi);
      if (info.boss) { p.x = BOSS_SPOT.x; p.z = BOSS_SPOT.z; }
      obj.position.set(p.x, heightAt(p.x, p.z), p.z);
      obj.rotation.y = rnd(0, 6);
      townGroup.add(obj);
      const m = { obj, info, typeId: info.id, home: p, goal: { ...p }, alive: true, respawn: 0, fade: 0, label: makeLabel('', ''), height: (look.k === 'golem' ? 2.6 : look.k === 'dragon' ? 2.4 : look.k === 'human' ? 2.2 : 1.4) * look.s };
      obj.traverse((o) => { o.userData.monster = m; });
      monsters.push(m);
    }
  });
  for (const e of eliteList()) if (S.town.monsters[e.mi]) monsters.push(makeEliteMon(e));
  refreshMonsterLabels();
}
// Quái Tinh anh / Thủ lĩnh: to hơn, vòng sáng màu, vị trí do máy chủ chọn.
const eliteList = () => S?.me?.elites?.[S.me.town] || [];
const eliteKey = (e) => `${e.rank}|${e.mi}|${e.x}|${e.z}`;
function makeEliteMon(e) {
  const ti = S.town.index, info = S.town.monsters[e.mi], look = lookFor(ti, e.mi);
  const R = window.TLGame.ELITE_RANKS[e.rank];
  const obj = makeMonster({ ...look, s: look.s * R.scale, glow: look.glow || (e.rank === 'leader' ? 0xffa040 : 0x7fd0ff) });
  const col = new THREE.Color(R.color), s = obj.scale.x;
  const aura = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.6, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  aura.rotation.x = -Math.PI / 2; aura.position.y = 0.06 / s; aura.scale.setScalar(1.1 / s);
  obj.add(aura);
  if (e.rank === 'leader') { const halo = FX.glowSprite(col.getHex(), 3, 0.3); halo.position.y = 1; obj.add(halo); }
  obj.position.set(e.x, heightAt(e.x, e.z), e.z); obj.rotation.y = rnd(0, 6);
  townGroup.add(obj);
  const p = { x: e.x, z: e.z };
  const m = { obj, info, typeId: info.id, eliteId: e.id, rank: e.rank, home: p, goal: { ...p }, alive: true, respawn: 0, fade: 0, label: makeLabel('', ''), look, key: eliteKey(e), aura, auraCol: col, tier: 0,
    height: (look.k === 'golem' ? 2.6 : look.k === 'dragon' ? 2.4 : look.k === 'human' ? 2.2 : 1.4) * obj.scale.x };
  obj.traverse((o) => { o.userData.monster = m; });
  const left = (e.deadUntil || 0) - (S.now || Date.now());
  if (left > 0) { m.alive = false; m.fade = 0; obj.visible = false; m.respawn = performance.now() + left; }
  return m;
}
function syncElites() {
  const list = eliteList();
  monsters.forEach((m, i) => {
    if (!m.eliteId) return;
    const e = list.find((x) => x.id === m.eliteId);
    if (!e || eliteKey(e) === m.key || (e.deadUntil || 0) > (S.now || Date.now())) return;
    if (attackTarget === m) attackTarget = null;
    m.obj.removeFromParent(); m.label.remove();
    monsters[i] = makeEliteMon(e);
    const p = monsters[i].obj.position;
    sparks.emit(30, { x: p.x, y: p.y + 1, z: p.z, color: monsters[i].auraCol.getHex(), speed: 4, up: 1, life: 1, size: 0.22, gravity: 2, spread: 1.2 });
  });
}

// Boss: hình theo cấp bậc (Khổng lồ to hơn, Hoàng kim mạ vàng, Thần thú hào quang hồng), đứng ở vị trí máy chủ chọn ngẫu nhiên.
const bossState = (id) => S?.me?.bosses?.[id] || null;
const bossKey = (b) => (b ? `${b.tier}|${b.x}|${b.z}` : '');
function makeBossObj(look, tier) {
  const T = window.TLGame.BOSS_TIERS[tier] || window.TLGame.BOSS_TIERS[0];
  const obj = makeMonster({ ...look, s: look.s * T.scale });
  const col = new THREE.Color(T.color);
  if (tier >= 2) {
    obj.traverse((o) => {
      if (!o.isMesh || !o.material?.isMeshStandardMaterial || o.material.emissiveIntensity > 1) return;
      o.material = o.material.clone();
      if (tier === 2) { o.material.color.lerp(new THREE.Color(0xffc83a), 0.65); o.material.metalness = 0.75; o.material.roughness = 0.3; }
      else { o.material.color.lerp(new THREE.Color(0xff8ae6), 0.3); }
      o.material.emissive = col.clone(); o.material.emissiveIntensity = tier === 2 ? 0.18 : 0.3;
    });
  }
  const s = obj.scale.x;
  const aura = new THREE.Mesh(new THREE.RingGeometry(1.2, 2.1, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  aura.rotation.x = -Math.PI / 2; aura.position.y = 0.06 / s; aura.scale.setScalar(1.3 / s * (1 + tier * 0.25));
  obj.add(aura);
  if (tier >= 1) { const halo = FX.glowSprite(col.getHex(), 3 + tier, 0.35); halo.position.y = 1.2; obj.add(halo); }
  return { obj, aura, col };
}
function makeBossMon(info, look) {
  const st = bossState(info.id) || { tier: 0, x: -26, z: -14, deadUntil: 0 };
  const { obj, aura, col } = makeBossObj(look, st.tier);
  const p = { x: st.x, z: st.z };
  obj.position.set(p.x, heightAt(p.x, p.z), p.z); obj.rotation.y = rnd(0, 6);
  townGroup.add(obj);
  const m = { obj, info, typeId: info.id, home: p, goal: { ...p }, alive: true, respawn: 0, fade: 0, label: makeLabel('', ''), look, tier: st.tier, key: bossKey(st), aura, auraCol: col,
    height: (look.k === 'golem' ? 2.6 : look.k === 'dragon' ? 2.4 : look.k === 'human' ? 2.2 : 1.4) * obj.scale.x };
  obj.traverse((o) => { o.userData.monster = m; });
  const left = (st.deadUntil || 0) - (S.now || Date.now());
  if (left > 0) { m.alive = false; m.fade = 0; obj.visible = false; m.respawn = performance.now() + left; }
  return m;
}
// Máy chủ gửi boss mới (cấp bậc, vị trí khác): dựng lại con boss.
function syncBosses() {
  monsters.forEach((m, i) => {
    if (!m.info.boss) return;
    const st = bossState(m.typeId);
    if (!st || bossKey(st) === m.key || (st.deadUntil || 0) > (S.now || Date.now())) return;
    if (attackTarget === m) attackTarget = null;
    m.obj.removeFromParent(); m.label.remove();
    monsters[i] = makeBossMon(m.info, m.look);
    const T = window.TLGame.BOSS_TIERS[st.tier];
    const p = monsters[i].obj.position;
    sparks.emit(40 + st.tier * 30, { x: p.x, y: p.y + 1, z: p.z, color: monsters[i].auraCol.getHex(), speed: 5, up: 1, life: 1.2, size: 0.25, gravity: 2, spread: 1.5 });
    if (st.tier >= 2) floatText(`⚠️ Boss ${T.name} xuất hiện!`, 'loot', new THREE.Vector3(p.x, p.y + monsters[i].height + 1.2, p.z), 0, T.color);
  });
  refreshMonsterLabels();
}

// Ước tính tỉ lệ thắng boss bằng chính luật đánh của game (chạy thử 40 trận trên bản sao nhân vật).
const winCache = new Map();
function winChance(info, tier) {
  const me0 = S.me;
  const st = bossState(info.id) || {};
  const key = [info.id, tier, me0.level, Math.round(me0.hp / 20), me0.str, me0.vit, me0.potions?.nho, me0.potions?.lon, Math.round((st.hp ?? -1) / 50),
    Object.values(me0.equip || {}).map((x) => x?.id).join()].join('|');
  if (winCache.has(key)) return winCache.get(key);
  const G = window.TLGame;
  const bs = st.hp != null ? { hp: st.hp, maxHp: st.maxHp, turn: st.turn || 0 } : {};
  const r = G.estimateBoss(me0, G.monster(S.town.index, +info.id.split('-')[1], tier), bs, 16);
  if (winCache.size > 50) winCache.clear();
  winCache.set(key, r);
  return r;
}
W.winChance = winChance;

function refreshMonsterLabels() {
  if (!S) return;
  for (const m of monsters) {
    const diff = m.info.lv - S.me.level;
    m.label.className = 'wl ' + (m.info.boss ? 'boss' : diff >= 3 ? 'hard' : diff <= -3 ? 'easy' : 'even');
    if (m.info.boss) {
      const T = window.TLGame.BOSS_TIERS[m.tier || 0];
      m.label.textContent = `👑 [${T.name}] ${m.info.name.replace(' (Boss)', '')} · Cấp ${m.info.lv}`;
      m.label.style.borderColor = T.color; m.label.style.color = T.color;
      const st = bossState(m.typeId);
      const frac = st && st.hp != null && st.maxHp ? st.hp / st.maxHp : 1;
      const bar = document.createElement('span'); bar.className = 'bhp';
      const fill = document.createElement('i'); fill.style.width = (frac * 100).toFixed(1) + '%'; bar.append(fill);
      const num = document.createElement('small'); num.className = 'bhpn'; num.textContent = st && st.hp != null ? `${Math.round(st.hp).toLocaleString('vi-VN')} / ${st.maxHp.toLocaleString('vi-VN')}` : 'Máu đầy';
      m.label.append(bar, num);
      m.label.classList.toggle('enraged', frac < 0.3);
    } else if (m.rank) {
      const R = window.TLGame.ELITE_RANKS[m.rank];
      m.label.textContent = `${m.rank === 'leader' ? '⚜️' : '◆'} [${R.name}] ${m.info.name} · Cấp ${m.info.lv}`;
      m.label.style.color = R.color; m.label.style.borderColor = R.color;
      m.label.classList.add('rank');
    } else m.label.textContent = `${m.info.name} · Cấp ${m.info.lv}`;
  }
}

function buildPlayer() {
  if (player) { player.removeFromParent(); player.userData.label?.remove(); player.userData.bubble?.remove(); }
  const [body, accent] = CLASS_COLORS[S.me.cls] || CLASS_COLORS.kiem;
  const eq = S.me.equip || {};
  const armorR = eq.armor ? window.TLGame.RARITIES[eq.armor.rarity] : null;
  player = makeFigure({ body, accent, hat: S.me.cls === 'dao' ? 0x6b3fa0 : 0xd9b46a, weapon: S.me.cls === 'cung' ? 'bow' : S.me.cls === 'dao' ? 'staff' : 'sword', mage: S.me.cls === 'dao',
    cape: armorR && eq.armor.rarity >= 2 ? new THREE.Color(armorR.color).multiplyScalar(0.75).getHex() : ({ kiem: 0xb3262e, cung: 0x2a5a32, dao: 0x3b2a6a }[S.me.cls] || 0xb3262e) });
  tintWeapon(player, eq.weapon);
  playerSig = gearSig();
  scene.add(player);
  player.userData.label?.remove();
  player.userData.label = makeLabel('', 'me');
  updatePlayerLabel();
}
let playerSig = '';
const gearSig = () => { const e = S?.me?.equip || {}; return [e.weapon?.id, e.weapon?.rarity, e.armor?.id, e.armor?.rarity].join('|'); };
// Vũ khí đồ xanh dương trở lên phát sáng màu độ hiếm; đồ tím, cam có quầng sáng ở đầu vũ khí.
function tintWeapon(fig, item) {
  const w = fig.userData.weapon; if (!w || !item || item.rarity < 1) return;
  const col = new THREE.Color(window.TLGame.RARITIES[item.rarity].color);
  w.traverse((o) => {
    if (!o.isMesh || !o.material?.isMeshStandardMaterial) return;
    o.material = o.material.clone();
    o.material.emissive = col.clone();
    o.material.emissiveIntensity = [0, 0.25, 0.6, 1.1, 1.8, 2.3, 2.8][item.rarity] ?? 2.8;
  });
  if (item.rarity >= 3) {
    const halo = FX.glowSprite(col.getHex(), item.rarity >= 4 ? 1.4 : 0.9, 0.75);
    halo.position.y = S.me.cls === 'dao' ? 0.85 : S.me.cls === 'cung' ? 0 : -0.9;
    w.add(halo);
  }
  fig.userData.legend = item.rarity >= 4 ? col.getHex() : 0;
}
let auraFx = null;
function updateAuras(t) {
  if (!S || !player) return;
  const now = Date.now() - (Date.now() - (S.now || Date.now())), fx = S.me.fx || {};
  const sk = (id) => window.TLGame.skillById(S.me.cls, id);
  const shield = (fx.shield && fx.shield.until > now && fx.shield.hp > 0) || ['aoanh', 'banggiap'].some((id) => fx.buffs?.[id] > now);
  const buff = ['chieny', 'ungnhan', 'linhkhi', 'bavuong', 'cuongphong', 'huyenluc'].some((id) => fx.buffs?.[id] > now);
  if (!auraFx) {
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.25, 24, 16), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 40), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    scene.add(bubble, ring); auraFx = { bubble, ring };
  }
  const { bubble, ring } = auraFx;
  bubble.visible = !!shield; ring.visible = !!buff;
  if (shield) {
    bubble.position.set(me.x, player.position.y + 1.1, me.z);
    const col = fx.buffs?.banggiap > now ? 0x9fe8ff : fx.buffs?.aoanh > now ? 0xffffff : 0xffd27a;
    bubble.material.color.setHex(col);
    bubble.material.opacity = 0.12 + Math.sin(t * 4) * 0.05;
    bubble.scale.setScalar(1 + Math.sin(t * 3) * 0.03);
  }
  if (buff) {
    ring.position.set(me.x, player.position.y + 0.06, me.z);
    ring.rotation.z = t * 1.5;
    ring.material.color.setHex(fx.buffs?.linhkhi > now ? 0x7fffa0 : fx.buffs?.ungnhan > now ? 0x9fd0ff : 0xffb02a);
    if (Math.random() < 0.3) sparks.emit(1, { x: me.x, y: player.position.y + 0.2, z: me.z, color: ring.material.color.getHex(), speed: 0.3, vy: 1.6, life: 1, size: 0.13, gravity: 0, spread: 1.4 });
  }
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
  FX.clearWater(); sparks.clear(); dust.clear();
  clearLabels();
  others.clear();
  townGroup = buildTown(id);
  scene.add(townGroup);
  const sky = FX.SKIES[theme.kind];
  if (skyMesh) { scene.remove(skyMesh); skyMesh.geometry.dispose(); skyMesh.material.dispose(); }
  skyMesh = FX.makeSky(sky); if (!OFF.includes('sky')) scene.add(skyMesh);
  if (envTex) envTex.dispose();
  envTex = FX.skyEnvironment(renderer, sky);
  // Máy yếu: bỏ phản chiếu bầu trời (tốn nhất), bù bằng ánh sáng môi trường.
  scene.environment = HIGH && !OFF.includes('env') ? envTex : null;
  scene.background = new THREE.Color(sky.hor);
  scene.fog = new THREE.FogExp2(sky.hor, { port: 0.0075, island: 0.006, cloud: 0.009, volcano: 0.014, tomb: 0.016 }[theme.kind] ?? 0.011);
  sunDir = FX.sunDirection(sky);
  sun.color.set(sky.sun);
  sun.intensity = theme.kind === 'port' ? 2.6 : 2.8;
  hemi.intensity = (theme.kind === 'port' ? 0.9 : 0.55) + (HIGH ? 0 : 0.6);
  hemi.color.set(sky.top); hemi.groundColor.set(theme.g2);
  renderer.toneMappingExposure = sky.exposure;
  if (ambient) scene.remove(ambient.p.points);
  ambient = new FX.Ambient(theme.kind, HIGH ? 260 : 120);
  ambient.p.uniforms.scale.value = sparks.uniforms.scale.value;
  if (!OFF.includes('ambient')) scene.add(ambient.p.points);
  me.x = rnd(-3.5, 3.5); me.z = rnd(2.2, 4); me.ry = Math.PI; moveTarget = attackTarget = null; fighting = false;
  yaw = theme.kind === 'port' || theme.kind === 'island' ? Math.PI : 0; pitch = 0.78; dist = 15;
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
    const fig = makeFigure({ body, accent, hat: p.cls === 'dao' ? 0x6b3fa0 : 0xcfa860, weapon: p.cls === 'cung' ? 'bow' : p.cls === 'dao' ? 'staff' : 'sword', mage: p.cls === 'dao',
      cape: { kiem: 0x7a2a5a, cung: 0x2a5a52, dao: 0x2b3a6a }[p.cls] });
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
function floatText(text, cls, pos, delay = 0, color = null) {
  setTimeout(() => {
    const d = document.createElement('div'); d.className = 'float ' + cls; d.textContent = text; labelsEl.append(d);
    if (color) d.style.color = color;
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
W.debugView = (y, p, d) => { yaw = y; pitch = p; dist = d; };
W.debugGo = (x, z) => { me.x = x; me.z = z; moveTarget = attackTarget = null; };
// Tự săn: nếu bật "Tìm boss" và boss đang sống, ước tính thắng từ 70% thì đánh boss; còn lại đánh quái gần nhất
// (bỏ qua quái mạnh hơn mình quá 5 cấp).
let bossHunt = false;
try { bossHunt = localStorage.getItem('tl_bossHunt') === '1'; } catch {}
function pickAutoTarget() {
  if (bossHunt) {
    const b = monsters.find((m) => m.info.boss && m.alive);
    if (b && winChance(b.info, b.tier || 0) >= 0.7) return b;
  }
  let best = null, bd = Infinity;
  for (const m of monsters) {
    if (!m.alive || m.info.boss || m.info.lv > S.me.level + 5) continue;
    const d = Math.hypot(m.obj.position.x - me.x, m.obj.position.z - me.z);
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}
W.attackType = (typeId) => { const m = nearestAliveOfType(typeId); if (m) { attackTarget = m; moveTarget = null; } };

// ---------- Đánh từ xa: mũi tên (Cung thủ), cầu phép (Pháp sư) ----------
const RANGE = { cung: 8, dao: 7 };
const shots = [];
function makeArrow() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.95, 5).rotateX(Math.PI / 2), mat(0x8a5a2b), 0, 0, 0, false));
  g.add(mesh(new THREE.ConeGeometry(0.05, 0.16, 6).rotateX(Math.PI / 2), mat(0xd9dde3, { metalness: 0.7, roughness: 0.3 }), 0, 0, 0.53, false));
  for (const r of [0, Math.PI / 2]) { const f = mesh(new THREE.BoxGeometry(0.12, 0.005, 0.18), mat(0xf4ead8), 0, 0, -0.42, false); f.rotation.z = r; g.add(f); }
  g.add(FX.glowSprite(0xfff0c8, 0.35, 0.5));
  return g;
}
function makeOrb(crit) {
  const g = new THREE.Group();
  const c = crit ? 0xd9b0ff : 0x9b6bff;
  g.add(mesh(new THREE.IcosahedronGeometry(crit ? 0.22 : 0.16, 1), mat(c, { emissive: c, emissiveIntensity: 3.5 }), 0, 0, 0, false));
  g.add(FX.glowSprite(0xa07cff, crit ? 1.6 : 1.1, 0.9));
  return g;
}
function shoot(m, crit, onHit) {
  const kind = S.me.cls;
  const obj = kind === 'cung' ? makeArrow() : makeOrb(crit);
  const from = new THREE.Vector3(me.x + Math.sin(me.ry) * 0.5, player.position.y + 1.45, me.z + Math.cos(me.ry) * 0.5);
  obj.position.copy(from);
  scene.add(obj);
  const dist = from.distanceTo(m.obj.position);
  shots.push({ obj, from, m, kind, crit, t: 0, dur: Math.max(0.12, dist / (kind === 'cung' ? 38 : 22)), arc: kind === 'cung' ? Math.min(1.2, dist * 0.07) : 0.25, onHit });
  return Math.max(0.12, dist / (kind === 'cung' ? 38 : 22)) * 1000;
}
const _to = new THREE.Vector3(), _prev = new THREE.Vector3();
function updateShots(dt, t) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const sh = shots[i]; sh.t += dt;
    const u = Math.min(1, sh.t / sh.dur);
    _to.copy(sh.m.obj.position); _to.y += sh.m.height * 0.55;
    _prev.copy(sh.obj.position);
    sh.obj.position.lerpVectors(sh.from, _to, u);
    sh.obj.position.y += Math.sin(Math.PI * u) * sh.arc;
    if (sh.kind === 'cung') { if (u < 1) sh.obj.lookAt(_prev.lerp(sh.obj.position, 2)); }
    else {
      sh.obj.rotation.x += dt * 9; sh.obj.rotation.y += dt * 7;
      if (Math.random() < 0.9) sparks.emit(2, { x: sh.obj.position.x, y: sh.obj.position.y, z: sh.obj.position.z, color: 0xa07cff, speed: 0.4, life: 0.35, size: 0.18, gravity: 0, spread: 0.1 });
    }
    if (u >= 1) { scene.remove(sh.obj); sh.obj.traverse((o) => o.geometry?.dispose()); shots.splice(i, 1); sh.onHit(); }
  }
}

// Auto: kỹ năng tấn công khi sẵn sàng; buff khi hết hiệu lực; phòng thủ khi đánh boss hoặc máu dưới 60%.
async function autoSkills(m) {
  const G = window.TLGame;
  for (const sk of G.skillsOf(S.me.cls)) {
    if (!(S.me.skills?.[sk.id]) || window.tlSkillLeft(sk.id) > 0 || window.tlSkillActive(sk)) continue;
    if (sk.heal && S.me.hp > S.me.stats.maxHp * 0.6) continue; // hồi máu: chỉ khi máu dưới 60%
    if (sk.kind === 'def' && !sk.heal && !(m.info.boss || S.me.hp < S.me.stats.maxHp * 0.6)) continue;
    await window.tlCast?.(sk.id, true);
  }
}
// Hiệu ứng khi dùng kỹ năng.
W.onCast = (cast) => {
  if (!cast || !player) return;
  const p = player.position;
  const col = { atk: 0xff7a2a, def: 0x7fc8ff, buff: 0xffd24a }[cast.kind] || 0xffffff;
  sparks.emit(40, { x: p.x, y: p.y + 0.3, z: p.z, color: col, speed: 3, up: 0.2, vy: 3, life: 0.9, size: 0.2, gravity: 0, spread: 1.2, drag: 1 });
  sparks.emit(40, { x: p.x, y: p.y + 0.15, z: p.z, color: col, speed: 6, up: 0.02, life: 0.5, size: 0.14, gravity: 0, drag: 3, flat: true, spread: 0.2 });
  floatText(cast.name, 'skill', p.clone().add(new THREE.Vector3(0, 2.7, 0)), 0, '#' + new THREE.Color(col).getHexString());
};
// Kỹ năng tấn công trúng quái: lửa, mưa tên hoặc sét.
function skillHitFx(id, m) {
  const p = m.obj.position, y = p.y + m.height * 0.5;
  if (id === 'hoalong') {
    for (let k = 0; k < 2; k++) setTimeout(() => {
      const rock = mesh(new THREE.IcosahedronGeometry(0.6, 0), mat(0xff6a1a, { emissive: 0xff4a00, emissiveIntensity: 2.5 }), p.x + 3, y + 12, p.z - 2, false);
      scene.add(rock);
      const t0 = performance.now();
      const fall = () => {
        const u = Math.min(1, (performance.now() - t0) / 380);
        rock.position.set(p.x + 3 * (1 - u), y + 12 * (1 - u), p.z - 2 * (1 - u));
        sparks.emit(3, { x: rock.position.x, y: rock.position.y, z: rock.position.z, color: 0xffa040, speed: 0.6, life: 0.4, size: 0.3, gravity: 0, spread: 0.3 });
        if (u < 1) requestAnimationFrame(fall);
        else { scene.remove(rock); rock.geometry.dispose(); sparks.emit(90, { x: p.x, y: p.y + 0.4, z: p.z, color: 0xff6a1a, speed: 9, up: 0.8, life: 0.8, size: 0.28, gravity: 3, spread: 0.6 }); shake = 0.4; }
      };
      fall();
    }, k * 300);
  } else if (id === 'baovu') {
    for (let i = 0; i < 6; i++) setTimeout(() => sparks.emit(18, { x: p.x + (Math.random() - 0.5) * 1.4, y: y + 0.6, z: p.z + (Math.random() - 0.5) * 1.4, color: 0xdff0ff, speed: 4, vy: -6, life: 0.4, size: 0.14, gravity: 8, spread: 0.3 }), i * 70);
  } else if (id === 'toanphong') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.08, 6, 40), new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = Math.PI / 2; ring.position.set(me.x, player.position.y + 1, me.z); scene.add(ring);
    const t0 = performance.now();
    const spin = () => { const u = (performance.now() - t0) / 500; ring.scale.setScalar(1 + u); ring.material.opacity = 0.9 * (1 - u); if (u < 1) requestAnimationFrame(spin); else { scene.remove(ring); ring.geometry.dispose(); } };
    spin();
    sparks.emit(60, { x: p.x, y, z: p.z, color: 0xcfe6ff, speed: 6, up: 0.3, life: 0.5, size: 0.16, gravity: 2, spread: 0.6 });
  } else if (id === 'thienloi') {
    const pts = [];
    let x = p.x, z = p.z;
    for (let i = 0; i <= 8; i++) { pts.push(new THREE.Vector3(x + (Math.random() - 0.5) * 0.8, y + (8 - i) * 1.4, z + (Math.random() - 0.5) * 0.8)); }
    const bolt = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 1 }));
    scene.add(bolt); setTimeout(() => { scene.remove(bolt); bolt.geometry.dispose(); }, 220);
    sparks.emit(70, { x: p.x, y, z: p.z, color: 0xbfe0ff, speed: 8, life: 0.6, size: 0.22, gravity: 4, spread: 0.6 });
    shake = 0.35;
  } else if (id === 'lienchau') {
    for (let i = 0; i < 3; i++) setTimeout(() => sparks.emit(24, { x: p.x, y: y + (i - 1) * 0.3, z: p.z, color: 0xfff0c8, speed: 5, life: 0.45, size: 0.15, gravity: 5, spread: 0.4 }), i * 110);
  } else {
    sparks.emit(80, { x: p.x, y, z: p.z, color: 0xff6a1a, speed: 7, up: 1.2, life: 0.8, size: 0.26, gravity: -1, spread: 0.8 });
    dust.emit(14, { x: p.x, y: p.y + 0.3, z: p.z, color: 0x5a2a1a, speed: 2, life: 1, size: 0.6, gravity: -0.5, spread: 0.6, opacity: 0.5 });
    shake = 0.3;
  }
}

async function doFight(m) {
  fighting = true;
  lastHuntAt = performance.now();
  me.ry = Math.atan2(m.obj.position.x - me.x, m.obj.position.z - me.z);
  m.obj.rotation.y = Math.atan2(me.x - m.obj.position.x, me.z - m.obj.position.z);
  window.tlSelect?.(m.typeId);
  if (window.tlAutoHunt?.()) await autoSkills(m);
  const x = await window.tlHunt(m.typeId, m.eliteId || null);
  if (!x) { fighting = false; return; }
  const top = (o, h) => o.position.clone().add(new THREE.Vector3(0, h, 0));
  const ranged = !!RANGE[S.me.cls];
  (x.skills?.length ? x.skills : x.skill ? [x.skill] : []).forEach((id, i) => setTimeout(() => skillHitFx(id, m), (ranged ? 250 : 60) + i * 380));
  if (ranged) m.chargeAt = performance.now() + (x.range || 0) * 260 + 120;
  let t = 0;
  for (const line of x.lines) {
    const dealt = line.match(/gây (\d+)/), took = line.match(/trả (\d+)/);
    if (dealt) {
      const crit = line.includes('Chí mạng');
      const impact = () => {
        m.obj.userData.hit = 1;
        const p = m.obj.position;
        sparks.emit(crit ? 34 : 16, { x: p.x, y: p.y + m.height * 0.55, z: p.z, color: crit ? 0xffd34a : 0xfff0c8, speed: crit ? 7 : 4.5, life: 0.45, size: crit ? 0.22 : 0.14, gravity: 6, spread: 0.4 });
        if (S.me.cls === 'dao') sparks.emit(12, { x: p.x, y: p.y + m.height * 0.55, z: p.z, color: 0xa07cff, speed: 2.5, life: 0.7, size: 0.25, gravity: -1 });
        if (S.me.cls === 'cung') sparks.emit(8, { x: p.x, y: p.y + m.height * 0.55, z: p.z, color: 0xc89a5a, speed: 2, life: 0.4, size: 0.1, gravity: 5 });
        if (crit) shake = 0.25;
        floatText((crit ? '💥' : '') + dealt[1], crit ? 'crit' : 'dmg', top(m.obj, m.height), 0);
      };
      setTimeout(() => {
        me.atk = 1;
        me.ry = Math.atan2(m.obj.position.x - me.x, m.obj.position.z - me.z);
        if (ranged) shoot(m, crit, impact); else impact();
      }, t);
    }
    if (took) {
      const ult = line.includes('tuyệt chiêu');
      setTimeout(() => {
        m.obj.userData.atk = 1;
        sparks.emit(ult ? 46 : 10, { x: me.x, y: player.position.y + 1.3, z: me.z, color: ult ? 0xff2a1a : 0xff5a4a, speed: ult ? 7 : 3, life: ult ? 0.7 : 0.4, size: ult ? 0.24 : 0.13, gravity: 6, spread: ult ? 1 : 0.3 });
        if (ult) { shake = 0.45; dust.emit(18, { x: me.x, y: player.position.y + 0.1, z: me.z, color: 0x5a3a2a, speed: 4, up: 0.2, life: 0.8, size: 0.6, gravity: -0.2, flat: true, spread: 0.5, opacity: 0.6 }); }
      }, t + 150);
      floatText((ult ? '💢 -' : '-') + took[1], ult ? 'ult' : 'hurt', top(player, 2.3), t + 150);
    }
    t += 260;
  }
  setTimeout(() => {
    if (x.win) {
      m.alive = false; m.fade = 1; m.respawn = performance.now() + (m.info.boss ? window.TLGame.BOSS_RESPAWN_MS : m.rank ? window.TLGame.ELITE_RANKS[m.rank].respawn : 6000);
      const mp = m.obj.position;
      dust.emit(26, { x: mp.x, y: mp.y + 0.4, z: mp.z, color: 0xd9cbb0, speed: 2.2, life: 1.1, size: 0.55, gravity: -0.4, drag: 2.5, spread: 1, opacity: 0.6 });
      sparks.emit(18, { x: mp.x, y: mp.y + 0.6, z: mp.z, color: 0xffd572, speed: 1.6, life: 1.2, size: 0.16, gravity: -1.5, spread: 0.8 });
      floatText(`+${x.xp} KN`, 'xp', top(player, 2.6));
      floatText(`+${x.gold} vàng`, 'gold', top(player, 2.6), 250);
      if (x.drop) floatText('🎁 ' + x.drop, 'gold', top(player, 2.6), 500);
      (x.items || (x.item ? [x.item] : [])).forEach((it, i) => setTimeout(() => lootFx(mp.clone().add(new THREE.Vector3(i * 1.4 - 0.7 * ((x.items || []).length - 1), 0, 0.4 * i)), it), i * 420));
      if (m.info.boss) { shake = 0.4; sparks.emit(120, { x: mp.x, y: mp.y + 1, z: mp.z, color: 0xffc94a, speed: 9, up: 0.6, life: 1.4, size: 0.24, gravity: 3, spread: 1.5 }); }
      if (x.levelUp) { floatText(`🎉 Cấp ${x.levelUp}!`, 'crit', top(player, 3), 700); levelUpFx(); }
      attackTarget = null; m.chargeAt = 0;
    } else if (x.partial) {
      m.chargeAt = 0; // boss chưa gục: giữ mục tiêu, đợt sau đánh tiếp
    } else {
      me.dead = 1; attackTarget = null; m.chargeAt = 0;
      dust.emit(20, { x: me.x, y: player.position.y + 0.3, z: me.z, color: 0x8a7a6a, speed: 1.8, life: 1, size: 0.5, gravity: -0.3, spread: 0.8, opacity: 0.6 });
      setTimeout(() => { me.dead = 0; me.x = rnd(-3.5, 3.5); me.z = rnd(2.2, 4); sendPos(true); }, 1800);
    }
    fighting = false;
  }, t + (ranged ? 420 : 200));
}

let shake = 0;
// Cột sáng theo màu độ hiếm ở chỗ quái rơi đồ.
const beams = [];
function lootFx(pos, item) {
  const R = window.TLGame.RARITIES[item.rarity];
  const col = new THREE.Color(R.color);
  const h = 3 + item.rarity * 1.5;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1 + item.rarity * 0.04, 0.4, h, 16, 1, true).translate(0, h / 2, 0),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const y = heightAt(pos.x, pos.z);
  beam.position.set(pos.x, y, pos.z);
  const halo = FX.glowSprite(col, 1.6 + item.rarity * 0.5, 0.9); halo.position.set(pos.x, y + 0.4, pos.z);
  const gem = mesh(new THREE.OctahedronGeometry(0.22, 0), mat(col.getHex(), { emissive: col.getHex(), emissiveIntensity: 2.5 }), pos.x, y + 0.6, pos.z, false);
  scene.add(beam, halo, gem);
  beams.push({ beam, halo, gem, t: 0, life: 2.6 + item.rarity * 0.5, y });
  sparks.emit(20 + item.rarity * 15, { x: pos.x, y: y + 0.5, z: pos.z, color: col.getHex(), speed: 2 + item.rarity, up: 1.2, life: 1.1, size: 0.18, gravity: 1.5, spread: 0.5 });
  floatText(`${window.TLGame.SLOTS[item.slot].icon} ${item.name}${item.auto === 'sell' ? ' → bán' : item.auto === 'split' ? ' → tách' : ''}`, 'loot', new THREE.Vector3(pos.x, y + 1.6, pos.z), 300, R.color);
  if (item.rarity >= 3) shake = 0.2;
}
function updateBeams(dt, t) {
  for (let i = beams.length - 1; i >= 0; i--) {
    const b = beams[i]; b.t += dt;
    const k = 1 - b.t / b.life;
    b.beam.material.opacity = 0.55 * Math.min(1, b.t * 4) * Math.max(0, k);
    b.beam.scale.x = b.beam.scale.z = 1 + Math.sin(t * 6) * 0.08;
    b.halo.material.opacity = 0.9 * Math.max(0, k);
    b.gem.rotation.y += dt * 3; b.gem.position.y = b.y + 0.6 + Math.sin(t * 4) * 0.12 + b.t * 0.3;
    if (b.t >= b.life) { scene.remove(b.beam, b.halo, b.gem); b.beam.geometry.dispose(); b.beam.material.dispose(); b.halo.material.dispose(); b.gem.geometry.dispose(); beams.splice(i, 1); }
  }
}

// ---------- Thanh công cụ trên màn hình game: chọn quái, tự săn, bình máu, hành trang ----------
const monIcon = (ti, i) => window.TLGame.MON_ICONS[ti]?.[i] || '👾';
const bar = document.createElement('div');
bar.className = 'world-bar';
box.append(bar);
// Dựng nút một lần cho mỗi thành, sau đó chỉ cập nhật chữ và màu: thay nút giữa lúc người chơi đang bấm sẽ làm mất cú bấm.
let barTown = null;
const barEls = { chips: [], auto: null, pots: {}, bag: null };
function mkBtn(cls, title, on) {
  const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.title = title; b.setAttribute('aria-label', title); b.onclick = on; return b;
}
let barMin = false;
try { barMin = localStorage.getItem('tl_barMin') === '1'; } catch {}
function buildBar() {
  barTown = S.me.town;
  barEls.toggle = mkBtn('wbtn tog', 'Ẩn / hiện thanh công cụ', () => {
    barMin = !barMin;
    try { localStorage.setItem('tl_barMin', barMin ? '1' : '0'); } catch {}
    renderBar();
  });
  const row1 = document.createElement('div'); row1.className = 'wb-mons';
  barEls.chips = S.town.monsters.map((m, i) => {
    const b = mkBtn('wchip', `${m.name} · Cấp ${m.lv} · ${m.xp} KN`, () => { window.tlSelect?.(m.id); W.attackType(m.id); renderBar(); });
    const ic = document.createElement('span'); ic.className = 'wc-ic'; ic.textContent = monIcon(S.town.index, i);
    const tx = document.createElement('span'); tx.className = 'wc-tx';
    const nm = document.createElement('b'); nm.textContent = m.name.replace(' (Boss)', '');
    const lv = document.createElement('small'); lv.textContent = `Cấp ${m.lv}${m.boss ? ' · Boss' : ''}`;
    tx.append(nm, lv); b.append(ic, tx); b.dataset.id = m.id; b.dataset.lv = m.lv;
    if (m.boss) { b.dataset.boss = '1'; b._lv = lv; b._lvText = lv.textContent; }
    row1.append(b);
    return b;
  });
  const auto = document.getElementById('autoHunt');
  barEls.auto = mkBtn('wbtn auto', 'Tự săn: tự đánh con quái gần nhất', () => {
    if (!auto) return;
    auto.checked = !auto.checked; renderBar();
  });
  barEls.boss = mkBtn('wbtn bosshunt', 'Tự săn ưu tiên đánh boss khi boss xuất hiện và ước tính thắng từ 70%', () => {
    bossHunt = !bossHunt;
    try { localStorage.setItem('tl_bossHunt', bossHunt ? '1' : '0'); } catch {}
    if (bossHunt && auto && !auto.checked) auto.checked = true;
    renderBar();
  });
  barEls.pots.nho = mkBtn('wbtn pot', 'Uống bình máu nhỏ', () => window.tlPotion?.('nho'));
  barEls.pots.lon = mkBtn('wbtn pot', 'Uống đại hoàn đan', () => window.tlPotion?.('lon'));
  barEls.bag = mkBtn('wbtn bag', 'Mở hành trang (phím I)', () => window.tlOpenInv?.());
  const row2 = document.createElement('div'); row2.className = 'wb-acts';
  barEls.skills = window.TLGame.skillsOf(S.me.cls).map((sk) => {
    const b = mkBtn('wbtn skl sk-' + sk.kind, `${sk.name} (${(sk.heal ? 'Hồi máu' : window.TLGame.KIND_NAME[sk.kind])})`, () => window.tlCast?.(sk.id));
    b.dataset.sk = sk.id; b.innerHTML = '';
    const ic = document.createElement('span'); ic.textContent = sk.icon;
    const cd = document.createElement('small'); b._cd = cd;
    b.append(ic, cd);
    return b;
  });
  row2.append(barEls.auto, barEls.boss, ...barEls.skills, barEls.pots.nho, barEls.pots.lon, barEls.bag);
  const row = document.createElement('div'); row.className = 'wb-row';
  row.append(barEls.toggle, row1, row2);
  bar.replaceChildren(row);
}
function renderBar() {
  if (!S) return;
  if (barTown !== S.me.town) buildBar();
  const sel = window.tlSelected?.();
  for (const b of barEls.chips) {
    const diff = +b.dataset.lv - S.me.level;
    const cls = diff >= 3 ? 'hard' : diff <= -3 ? 'easy' : 'even';
    const on = sel === b.dataset.id;
    b.className = 'wchip ' + cls + (on ? ' on' : '') + (b.dataset.boss ? ' boss' : '');
    if (b.dataset.boss) {
      const st = bossState(b.dataset.id);
      const left = Math.ceil(((st?.deadUntil || 0) - Date.now()) / 1000);
      const T = window.TLGame.BOSS_TIERS[st?.tier || 0];
      const info = S.town.monsters.find((x) => x.id === b.dataset.id);
      const wc = left > 0 || !info ? null : winChance(info, st?.tier || 0);
      b._lv.textContent = left > 0 ? `⏳${left}s` : `${T.name} ${Math.round(wc * 100)}%`;
      b.title = left > 0 ? `${info?.name} · hồi sinh sau ${left} giây` : `${info?.name} · ${T.name} · Cấp ${b.dataset.lv} · ước tính thắng ${Math.round(wc * 100)}%`;
      b.style.borderColor = left > 0 ? '' : T.color;
      b.classList.toggle('cd', left > 0);
    }
    b.setAttribute('aria-pressed', String(on));
  }
  const autoOn = !!document.getElementById('autoHunt')?.checked;
  barEls.auto.textContent = autoOn ? '⏸ Auto' : '▶ Auto';
  bar.classList.toggle('min', barMin);
  barEls.toggle.textContent = barMin ? '☰' : '✕';
  barEls.toggle.setAttribute('aria-expanded', String(!barMin));
  barEls.auto.classList.toggle('on', autoOn);
  barEls.auto.setAttribute('aria-pressed', String(autoOn));
  barEls.boss.textContent = bossHunt ? '👑 Boss ✓' : '👑 Boss';
  barEls.boss.classList.toggle('on', bossHunt);
  barEls.boss.setAttribute('aria-pressed', String(bossHunt));
  for (const b of barEls.skills || []) {
    const sk = window.TLGame.skillById(S.me.cls, b.dataset.sk);
    const lv = S.me.skills?.[sk.id] || 0, left = lv ? window.tlSkillLeft(sk.id) : 0, on = lv ? window.tlSkillActive(sk) : '';
    b.disabled = !lv;
    b._cd.textContent = !lv ? `🔒${sk.unlock}` : left > 0 ? `${left}s` : '';
    b.classList.toggle('cooling', left > 0);
    b.classList.toggle('active', !!on);
    b.title = `${sk.name} · ${(sk.heal ? 'Hồi máu' : window.TLGame.KIND_NAME[sk.kind])}${lv ? ` · cấp ${lv}` : ` · mở ở cấp ${sk.unlock}`}${on ? ` · ${on}` : ''}`;
  }
  barEls.pots.nho.textContent = `🧪 ${S.me.potions.nho || 0}`; barEls.pots.nho.disabled = !(S.me.potions.nho > 0);
  barEls.pots.lon.textContent = `💊 ${S.me.potions.lon || 0}`; barEls.pots.lon.disabled = !(S.me.potions.lon > 0);
  const n = S.me.bag?.length || 0;
  barEls.bag.textContent = `🎒 ${n}/${window.TLGame.BAG_SIZE}`;
  barEls.bag.classList.toggle('full', n >= window.TLGame.BAG_SIZE);
}
document.getElementById('autoHunt')?.addEventListener('change', renderBar);
setInterval(() => { if (S && barEls.chips.length) renderBar(); }, 1000);
function levelUpFx() {
  const y = player.position.y;
  for (let i = 0; i < 4; i++) setTimeout(() => sparks.emit(40, { x: me.x, y: y + 0.2, z: me.z, color: i % 2 ? 0xffe27a : 0xfff6d0, speed: 1.2, up: 0.3, vy: 5, life: 1.3, size: 0.2, gravity: -1, spread: 1.1, drag: 0.6 }), i * 160);
  sparks.emit(60, { x: me.x, y: y + 0.15, z: me.z, color: 0xffc94a, speed: 7, up: 0.05, life: 0.7, size: 0.16, gravity: 0, drag: 2.5, flat: true, spread: 0.3 });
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

document.getElementById('worldFull').addEventListener('click', () => { if (isFull()) exitFull(); else enterFull(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && card.classList.contains('full') && document.getElementById('invModal')?.hidden !== false) exitFull(); });

// ---------- Kết nối với phần còn lại của game ----------
W.update = (state) => {
  if (!state) return;
  S = state;
  card.hidden = false;
  document.documentElement.classList.add('has3d');
  renderBar();
  document.getElementById('worldTravel').hidden = !S.me.travel;
  if (S.me.travel) return;
  if (S.me.town !== townId) enterTown(S.me.town);
  else {
    syncBosses(); syncElites(); refreshMonsterLabels(); updatePlayerLabel();
    if (gearSig() !== playerSig) { const pos = player.position.clone(); buildPlayer(); player.position.copy(pos); }
  }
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

// ---------- Giao diện toàn màn hình kiểu game di động ----------
// Góc trái: chân dung, máu, kinh nghiệm, bản đồ nhỏ. Góc phải: menu, bảng sự kiện/boss/mục tiêu.
// Dưới trái: cần điều khiển. Dưới phải: nút đánh, kỹ năng, bình máu. Giữa dưới: chat. Đáy: thanh kinh nghiệm.
const joy = { x: 0, y: 0, active: false };
const hud = (() => {
  const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.append(e); return e; };
  const root = el('div', 'gh', box);
  // chân dung
  const me = el('div', 'gh-me', root);
  const ava = el('div', 'gh-ava', me); const lvB = el('span', 'gh-lv', ava);
  const info = el('div', 'gh-info', me);
  const nm = el('div', 'gh-name', info);
  const hp = el('div', 'gh-bar hp', info); const hpI = el('i', '', hp); const hpT = el('span', '', hp);
  const xp = el('div', 'gh-bar xp', info); const xpI = el('i', '', xp); const xpT = el('span', '', xp);
  const town = el('div', 'gh-town', info);
  const fxRow = el('div', 'gh-fx', info);
  // bản đồ nhỏ
  const mapBox = el('div', 'gh-mapbox', root); const mmT = el('div', 'gh-mapt', mapBox);
  const mm = el('canvas', 'gh-map', mapBox); mm.width = mm.height = 150;
  // menu góc phải
  const menu = el('div', 'gh-menu', root);
  const go = (tab) => { exitFull(); setTimeout(() => document.querySelector(`[data-tab="${tab}"]`)?.click(), 30); };
  const mBtn = (icon, label, fn) => { const b = el('button', 'gh-mb', menu); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); el('span', '', b, icon); el('small', '', b, label); b.onclick = fn; return b; };
  mBtn('🎒', 'Hành trang', () => window.tlOpenInv?.());
  mBtn('⚗️', 'Giả kim', () => go('alchemy'));
  mBtn('🎉', 'Sự kiện', () => go('events'));
  mBtn('🧭', 'Nhân vật', () => go('char'));
  mBtn('🐪', 'Hành trình', () => go('travel'));
  mBtn('📦', 'Chợ', () => go('market'));
  mBtn('🗗', 'Thu nhỏ', () => exitFull());
  // bảng theo dõi
  const track = el('div', 'gh-track', root);
  // chat
  const chat = el('div', 'gh-chat', root);
  // cần điều khiển
  const joyEl = el('div', 'gh-joy', root); const knob = el('div', 'gh-knob', joyEl);
  // cụm nút đánh và kỹ năng
  const act = el('div', 'gh-act', root);
  const atk = el('button', 'gh-atk', act); atk.type = 'button'; atk.setAttribute('aria-label', 'Đánh con quái gần nhất'); el('span', '', atk, '⚔️');
  atk.onclick = () => attackNearest();
  const sk = [0, 1, 2, 3, 4, 5].map((i) => { const b = el('button', 'gh-sk gh-sk' + i, act); b.type = 'button'; const ic = el('span', 'ic', b); const cd = el('small', '', b); b._ic = ic; b._cd = cd; return b; });
  const pot1 = el('button', 'gh-pot gh-p1', act); pot1.type = 'button'; pot1.onclick = () => window.tlPotion?.('nho');
  const pot2 = el('button', 'gh-pot gh-p2', act); pot2.type = 'button'; pot2.onclick = () => window.tlPotion?.('lon');
  const autoB = el('button', 'gh-round gh-auto', act); autoB.type = 'button';
  autoB.onclick = () => { const a = document.getElementById('autoHunt'); if (a) { a.checked = !a.checked; renderBar(); } };
  const bossB = el('button', 'gh-round gh-boss', act); bossB.type = 'button'; bossB.onclick = () => barEls.boss?.click();
  const expBar = el('div', 'gh-exp', root); const expI = el('i', '', expBar); const expT = el('span', '', expBar);
  // cần điều khiển: kéo để đi theo hướng máy quay
  let jid = null;
  const jmove = (e) => {
    const r = joyEl.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
    let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    joy.x = dx / R; joy.y = dy / R;
  };
  joyEl.addEventListener('pointerdown', (e) => { jid = e.pointerId; joyEl.setPointerCapture(jid); joy.active = true; jmove(e); hideHint(); e.preventDefault(); });
  joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === jid) jmove(e); });
  const jend = (e) => { if (e.pointerId !== jid) return; jid = null; joy.active = false; joy.x = joy.y = 0; knob.style.transform = ''; };
  joyEl.addEventListener('pointerup', jend); joyEl.addEventListener('pointercancel', jend);
  return { root, ava, lvB, nm, hpI, hpT, xpI, xpT, town, fxRow, mm, mmT, track, chat, sk, pot1, pot2, autoB, bossB, expI, expT };
})();

const chatLines = [];
W.onChatLine = (m) => {
  chatLines.push(m); if (chatLines.length > 4) chatLines.shift();
  hud.chat.replaceChildren(...chatLines.map((x) => {
    const d = document.createElement('div'); d.className = 'gh-cl k-' + (x.kind || 'chat');
    const tag = document.createElement('b'); tag.textContent = x.kind === 'chat' || x.kind === 'admin' ? 'Thế giới' : x.kind === 'announce' ? 'Thông báo' : 'Hệ thống';
    const who = document.createElement('em'); who.textContent = x.kind === 'chat' || x.kind === 'admin' ? `${x.from}: ` : '';
    d.append(tag, who, document.createTextNode(x.text));
    return d;
  }));
};

function attackNearest() {
  let best = null, bd = Infinity;
  for (const m of monsters) {
    if (!m.alive) continue;
    const d = Math.hypot(m.obj.position.x - me.x, m.obj.position.z - me.z);
    if (d < bd) { bd = d; best = m; }
  }
  if (best) { attackTarget = best; moveTarget = null; window.tlSelect?.(best.typeId); }
}

function isFull() { return card.classList.contains('full'); }
function enterFull() {
  card.classList.add('full'); resize();
  try { card.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } catch {}
}
function exitFull() {
  card.classList.remove('full'); resize();
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch {}
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && isFull()) { card.classList.remove('full'); resize(); } });

let hudT = 0, mapT = 0;
function updateHud(dt) {
  if (!isFull() || !S) return;
  hudT += dt; mapT += dt;
  if (hudT > 0.15) {
    hudT = 0;
    const M = S.me, st = M.stats, G = window.TLGame;
    hud.ava.textContent = ({ kiem: '🗡️', cung: '🏹', dao: '☯️' })[M.cls] || '🗡️'; hud.ava.append(hud.lvB);
    hud.lvB.textContent = M.level;
    hud.nm.textContent = `${M.name} · ${M.className}`;
    hud.hpI.style.width = (100 * M.hp / st.maxHp).toFixed(1) + '%'; hud.hpT.textContent = `${Math.floor(M.hp).toLocaleString('vi-VN')} / ${st.maxHp.toLocaleString('vi-VN')}`;
    const xpp = M.level >= S.maxLevel ? 100 : 100 * M.xp / M.xpNext;
    hud.xpI.style.width = xpp.toFixed(1) + '%'; hud.xpT.textContent = `KN ${xpp.toFixed(1)}%`;
    hud.expI.style.width = xpp.toFixed(1) + '%'; hud.expT.textContent = `KN ${xpp.toFixed(1)}% · ${Math.floor(M.gold).toLocaleString('vi-VN')} vàng`;
    hud.town.textContent = `📍 ${S.town.name}`;
    hud.mmT.textContent = `${S.town.name}  ${Math.round(me.x)},${Math.round(me.z)}`;
    // hiệu ứng kỹ năng đang có
    const fxs = G.skillsOf(M.cls).map((s) => [s, window.tlSkillActive?.(s)]).filter(([, on]) => on);
    hud.fxRow.textContent = fxs.map(([s, on]) => `${s.icon} ${on}`).join('  ');
    // kỹ năng tròn với vòng hồi chiêu
    G.skillsOf(M.cls).forEach((s, i) => {
      const b = hud.sk[i], lv = M.skills?.[s.id] || 0, left = lv ? window.tlSkillLeft(s.id) : 0, on = lv ? window.tlSkillActive(s) : '';
      b._ic.textContent = s.icon;
      b._cd.textContent = !lv ? `🔒${s.unlock}` : left > 0 ? left : '';
      b.disabled = !lv;
      b.style.setProperty('--p', left > 0 ? (left / s.cd) : 0);
      b.classList.toggle('on', !!on); b.classList.toggle('k-' + s.kind, true);
      b.title = `${s.name} (${(s.heal ? 'Hồi máu' : G.KIND_NAME[s.kind])})`;
      b.onclick = () => window.tlCast?.(s.id);
    });
    hud.pot1.textContent = `🧪${M.potions.nho || 0}`; hud.pot1.disabled = !(M.potions.nho > 0);
    hud.pot2.textContent = `💊${M.potions.lon || 0}`; hud.pot2.disabled = !(M.potions.lon > 0);
    const autoOn = !!document.getElementById('autoHunt')?.checked;
    hud.autoB.textContent = autoOn ? '⏸\nAuto' : '▶\nAuto'; hud.autoB.classList.toggle('on', autoOn);
    hud.bossB.textContent = '👑\nBoss'; hud.bossB.classList.toggle('on', bossHunt);
    // bảng theo dõi: sự kiện, boss, mục tiêu
    const rows = [];
    for (const e of S.settings.events || []) rows.push(['ev', `[Sự kiện] ${e.icon || ''} ${e.name} x${e.mult}`, `Còn ${Math.max(1, Math.round((e.until - Date.now()) / 60000))} phút`]);
    const bm = monsters.find((m) => m.info.boss);
    if (bm) {
      const bst = bossState(bm.typeId), T = G.BOSS_TIERS[bm.tier || 0];
      const left = Math.ceil(((bst?.deadUntil || 0) - Date.now()) / 1000);
      rows.push(['boss', `[Boss] ${bm.info.name.replace(' (Boss)', '')} · ${T.name}`, left > 0 ? `Hồi sinh sau ${left}s` : bst?.hp != null ? `Máu ${Math.round(100 * bst.hp / bst.maxHp)}% · thắng ${Math.round(winChance(bm.info, bm.tier || 0) * 100)}%` : `Đang xuất hiện · thắng ${Math.round(winChance(bm.info, bm.tier || 0) * 100)}%`]);
    }
    if (attackTarget && attackTarget.alive) rows.push(['tg', `[Mục tiêu] ${attackTarget.info.name}`, `Cấp ${attackTarget.info.lv}`]);
    else rows.push(['tg', autoOn ? '[Auto] Đang tìm quái gần nhất' : '[Gợi ý] Bấm ⚔️ để đánh quái gần nhất', '']);
    hud.track.replaceChildren(...rows.map(([k, a, b]) => {
      const d = document.createElement('div'); d.className = 'gh-tr ' + k;
      const t1 = document.createElement('b'); t1.textContent = a; const t2 = document.createElement('span'); t2.textContent = b;
      d.append(t1, t2); return d;
    }));
  }
  if (mapT > 0.2) { mapT = 0; drawMiniMap(); }
}
function drawMiniMap() {
  const c = hud.mm.getContext('2d'), W2 = c.canvas.width, R = W2 / 2, sc = R / 42;
  c.clearRect(0, 0, W2, W2);
  c.save(); c.beginPath(); c.rect(0, 0, W2, W2); c.clip();
  const gc = new THREE.Color(theme?.g1 || 0x7fc24a);
  c.fillStyle = `rgba(${gc.r * 255 | 0},${gc.g * 255 | 0},${gc.b * 255 | 0},.92)`; c.fillRect(0, 0, W2, W2);
  const P = (x, z) => [R + (x - me.x) * sc * 1.6, R + (z - me.z) * sc * 1.6];
  // sân, tường
  let [cx, cz] = P(0, 0);
  c.fillStyle = 'rgba(190,170,130,.35)'; c.beginPath(); c.arc(cx, cz, 17 * sc * 1.6, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(230,210,170,.7)'; c.lineWidth = 3; c.beginPath(); c.arc(cx, cz, 21 * sc * 1.6, Math.PI * 1.36, Math.PI * 1.96); c.stroke();
  for (const m of monsters) {
    if (!m.alive) continue;
    const [x, y] = P(m.obj.position.x, m.obj.position.z);
    c.fillStyle = m.info.boss ? '#ffd24a' : m === attackTarget ? '#ffffff' : '#ff5a4a';
    c.beginPath(); c.arc(x, y, m.info.boss ? 5 : 2.6, 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = '#6fd3ff';
  for (const o of others.values()) { const [x, y] = P(o.fig.position.x, o.fig.position.z); c.beginPath(); c.arc(x, y, 3, 0, Math.PI * 2); c.fill(); }
  // người chơi: mũi tên theo hướng nhìn
  c.translate(R, R); c.rotate(-me.ry + Math.PI);
  c.fillStyle = '#ffe27a'; c.beginPath(); c.moveTo(0, -8); c.lineTo(6, 6); c.lineTo(0, 3); c.lineTo(-6, 6); c.closePath(); c.fill();
  c.restore();
}

// ---------- Vòng lặp ----------
function resize() {
  const w = box.clientWidth, h = box.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (fxComposer) { fxComposer.composer.setPixelRatio(renderer.getPixelRatio()); fxComposer.composer.setSize(w, h); }
  const scale = (h * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  for (const P of [sparks, dust]) P.uniforms.scale.value = scale;
  if (ambient) ambient.p.uniforms.scale.value = scale;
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
  const dt = Math.min(clock.getDelta(), 0.1); // máy chậm vẫn đi đúng tốc độ
  if (!visible) return;
  const t = clock.elapsedTime;
  const now = performance.now();

  // Người chơi di chuyển: phím, chạm đất, hoặc chạy tới quái.
  let vx = 0, vz = 0;
  const jOn = joy.active && Math.hypot(joy.x, joy.y) > 0.18;
  const f = jOn ? -joy.y : (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0);
  const sd = jOn ? joy.x : (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
  if ((f || sd) && !me.dead) {
    moveTarget = null; attackTarget = null;
    vx = -Math.sin(yaw) * f + Math.cos(yaw) * sd;
    vz = -Math.cos(yaw) * f - Math.sin(yaw) * sd;
  } else if (!me.dead && !fighting) {
    if (!attackTarget && window.tlAutoHunt?.()) attackTarget = pickAutoTarget();
    const goal = attackTarget ? attackTarget.obj.position : moveTarget;
    if (goal) {
      const dx = goal.x - me.x, dz = goal.z - me.z, d = Math.hypot(dx, dz);
      const reach = attackTarget ? (RANGE[S.me.cls] || 1.6 + attackTarget.obj.scale.x * 0.6) : 0.2;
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
    me.z = Math.max(-44, Math.min(theme.kind === 'port' || theme.kind === 'island' ? 24 : 44, me.z + (vz / len) * sp));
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
  updateAuras(t);
  if (player.userData.legend && Math.random() < dt * 10) sparks.emit(1, { x: me.x, y: player.position.y + 0.4 + Math.random() * 1.6, z: me.z, color: player.userData.legend, speed: 0.5, vy: 0.6, life: 1.1, size: 0.12, gravity: -0.3, spread: 1.1 });

  // Quái đi lang thang quanh chỗ sinh ra, bị đánh thì đứng lại.
  for (const m of monsters) {
    const o = m.obj;
    if (!m.alive) {
      m.fade = Math.max(0, m.fade - dt * 1.2);
      o.rotation.z = (1 - m.fade) * 1.4;
      o.position.y -= dt * 0.4;
      o.visible = m.fade > 0;
      m.label.style.display = 'none';
      if (m.info.boss || m.rank) { if (now > m.respawn && now - (W.lastBossAsk || 0) > 2500) { W.lastBossAsk = now; window.tlRefresh?.(); } continue; }
      if (now > m.respawn) { const p = spawnPoint(+m.typeId.split('-')[1]); m.home = p; m.goal = { ...p }; o.position.set(p.x, heightAt(p.x, p.z), p.z); o.rotation.z = 0; o.visible = true; m.alive = true; m.chargeAt = 0; }
      continue;
    }
    let moving = false;
    if (m.chargeAt && now > m.chargeAt) {
      const dx = me.x - o.position.x, dz = me.z - o.position.z, d = Math.hypot(dx, dz);
      o.rotation.y = Math.atan2(dx, dz);
      if (d > 1.5 + o.scale.x * 0.6) { const sp = Math.min(d, 9 * dt); o.position.x += dx / d * sp; o.position.z += dz / d * sp; moving = true; }
    } else if (attackTarget !== m) {
      const dx = m.goal.x - o.position.x, dz = m.goal.z - o.position.z, d = Math.hypot(dx, dz);
      if (d < 0.3 || Math.random() < 0.002) { m.goal = { x: m.home.x + rnd(-5, 5), z: Math.min(theme.kind === 'port' || theme.kind === 'island' ? 16 : 99, m.home.z + rnd(-5, 5)) }; }
      else if (Math.random() < 0.985) { const sp = 1.2 * dt; o.position.x += dx / d * sp; o.position.z += dz / d * sp; o.rotation.y = Math.atan2(dx, dz); moving = true; }
    }
    o.position.y = heightAt(o.position.x, o.position.z);
    const hit = o.userData.hit || 0;
    if (hit) { o.userData.hit = Math.max(0, hit - dt * 5); o.position.y += hit * 0.15; }
    if (o.userData.atk) o.userData.atk = Math.max(0, o.userData.atk - dt * 4);
    animateMonster(o, t + o.id, moving);
    if (m.aura) {
      m.aura.rotation.z = t * 0.8; m.aura.material.opacity = 0.35 + Math.sin(t * 3) * 0.12;
      if (m.tier >= 2 && Math.random() < dt * (m.tier === 3 ? 14 : 7)) sparks.emit(1, { x: o.position.x, y: o.position.y + Math.random() * m.height, z: o.position.z, color: m.auraCol.getHex(), speed: 0.6, vy: 0.8, life: 1.2, size: 0.2, gravity: -0.4, spread: 2 * o.scale.x });
    }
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

  // Bụi dưới chân khi chạy trên cát/tuyết.
  if (me.moving && theme.kind !== 'city' && Math.random() < dt * 14) {
    dust.emit(1, { x: me.x, y: player.position.y + 0.08, z: me.z, color: theme.kind === 'snow' ? 0xffffff : theme.g1, speed: 0.6, life: 0.7, size: 0.35, gravity: -0.2, spread: 0.3, opacity: 0.55 });
  }
  // Vòng sáng dưới con quái đang nhắm.
  if (!targetRing) {
    targetRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 32), new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    targetRing.rotation.x = -Math.PI / 2; scene.add(targetRing);
  }
  targetRing.visible = !!(attackTarget && attackTarget.alive);
  if (targetRing.visible) {
    const tp = attackTarget.obj.position;
    targetRing.position.set(tp.x, heightAt(tp.x, tp.z) + 0.07, tp.z);
    targetRing.scale.setScalar(attackTarget.obj.scale.x * (1 + Math.sin(t * 6) * 0.06));
    targetRing.rotation.z = t;
  }
  updateShots(dt, t);
  updateHud(dt);
  sparks.update(dt); dust.update(dt); updateBeams(dt, t);
  if (ambient) ambient.update(dt, t, me.x, me.z);
  FX.animateWater(dt); FX.animateGrass(t);
  if (clouds) FX.animateClouds(clouds, dt);
  for (const c of townGroup.children) for (const k of c.children) if (k.userData.flicker !== undefined) k.material.opacity = 0.45 + Math.sin(t * 9 + k.userData.flicker) * 0.06 + Math.sin(t * 23 + k.userData.flicker) * 0.04;

  if (ring?.visible) { ring.material.opacity -= dt * 1.2; ring.scale.setScalar(1 + (1 - ring.material.opacity) * 0.6); if (ring.material.opacity <= 0) ring.visible = false; }
  for (const c of townGroup.children) if (c.userData.float !== undefined) { c.position.y += Math.sin(t * 0.6 + c.userData.float) * dt * 0.6; c.rotation.y += dt * 0.05; }
  if (townGroup.userData.volcano && Math.random() < dt * 12) { const v = townGroup.userData.volcano; sparks.emit(3, { x: v.x + rnd(-6, 6), y: v.y, z: v.z, color: 0xff7a2a, speed: 3, vy: 9, life: 3, size: 1.2, gravity: 3, spread: 4 }); }
  for (const c of townGroup.userData.flags || []) { c.rotation.y = Math.sin(t * 2.2 + c.userData.flag) * 0.35; c.rotation.z = Math.sin(t * 3.1 + c.userData.flag) * 0.06; }
  townGroup.children.forEach((c) => { if (c.userData.bob) { c.position.y = 0.05 + Math.sin(t * 1.3 + c.position.x) * 0.08; c.rotation.z = Math.sin(t + c.position.x) * 0.04; } });

  // Máy quay bám theo nhân vật; mặt trời đi theo để bóng luôn sắc nét quanh người chơi.
  const target = new THREE.Vector3(me.x, player.position.y + 1.2, me.z);
  const cp = new THREE.Vector3(me.x + Math.sin(yaw) * Math.cos(pitch) * dist, player.position.y + Math.sin(pitch) * dist, me.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  cp.y = Math.max(cp.y, heightAt(cp.x, cp.z) + 1.5);
  camera.position.lerp(cp, Math.min(1, dt * 6));
  camera.lookAt(target);
  if (shake > 0) { shake = Math.max(0, shake - dt); camera.position.x += (Math.random() - 0.5) * shake * 0.5; camera.position.y += (Math.random() - 0.5) * shake * 0.5; }
  if (skyMesh) skyMesh.position.copy(camera.position);
  sun.position.set(me.x + sunDir.x * 50, sunDir.y * 50 + 2, me.z + sunDir.z * 50);
  sun.target.position.set(me.x, 0, me.z);

  if (fxComposer) fxComposer.composer.render(); else renderer.render(scene, camera);
}
resize();
tick();

// Trang có thể đã có trạng thái trước khi mô-đun này tải xong.
if (window.tlState?.()) W.update(window.tlState());
