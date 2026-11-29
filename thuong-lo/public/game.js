// Luật chơi và dữ liệu thế giới "Thương Lộ Phương Đông".
// Dùng chung cho máy chủ (Node.js) và bản chơi một người chạy trong trình duyệt.
(function (root) {
'use strict';

const CLASSES = {
  kiem: { name: 'Kiếm khách', desc: 'Máu trâu, đánh đều tay', hp: 1.15, atk: 1.0, def: 1.05, crit: 0.08, steal: 0, regen: 1 },
  cung: { name: 'Cung thủ', desc: 'Chí mạng cao, máu mỏng', hp: 0.95, atk: 1.1, def: 0.95, crit: 0.2, steal: 0, regen: 1 },
  dao:  { name: 'Đạo sĩ', desc: 'Hút máu khi đánh, hồi máu nhanh', hp: 1.0, atk: 1.0, def: 1.1, crit: 0.08, steal: 0.12, regen: 2 },
};

const GOODS = {
  muoi:     { name: 'Muối mỏ', base: 15 },
  tra:      { name: 'Trà búp', base: 28 },
  lua:      { name: 'Lụa tơ tằm', base: 45 },
  ruou:     { name: 'Rượu nho', base: 55 },
  gom:      { name: 'Gốm men lam', base: 65 },
  huong:    { name: 'Hương liệu', base: 85 },
  tham:     { name: 'Thảm len', base: 95 },
  thuytinh: { name: 'Thủy tinh màu', base: 115 },
  ngoc:     { name: 'Ngọc bích', base: 150 },
  daquy:    { name: 'Hồng ngọc', base: 230 },
};

// Thành phố xếp theo dọc tuyến đường từ Đông sang Tây; khoảng cách = chênh lệch chỉ số.
const TOWNS = [
  { id: 'donglac',  name: 'Đông Lạc Kinh',   minLv: 1,  desc: 'Kinh đô phía Đông, nơi khởi đầu mọi đoàn buôn.',
    sells: ['lua', 'tra', 'gom'], wants: ['thuytinh', 'daquy', 'ruou'],
    monsters: [['Thỏ rừng hung dữ', 1], ['Sói hoang', 2], ['Thổ phỉ non', 4]] },
  { id: 'ngocmon',  name: 'Ải Ngọc Môn',      minLv: 6,  desc: 'Cửa ải cuối cùng trước sa mạc.',
    sells: ['muoi', 'ngoc', 'tra'], wants: ['gom', 'lua'],
    monsters: [['Rắn cát', 6], ['Bọ cạp đỏ', 8], ['Mã tặc', 10]] },
  { id: 'luctuyen', name: 'Ốc Đảo Lục Tuyền', minLv: 12, desc: 'Ốc đảo xanh giữa biển cát, chợ đêm tấp nập.',
    sells: ['ruou', 'huong'], wants: ['muoi', 'lua', 'tra'],
    monsters: [['Linh cẩu sa mạc', 12], ['Lạc đà điên', 14], ['Phù thủy cát', 17]] },
  { id: 'hongthach',name: 'Hồng Thạch Thành', minLv: 20, desc: 'Thành đá đỏ khoét vào vách núi.',
    sells: ['daquy', 'tham'], wants: ['huong', 'ngoc', 'gom'],
    monsters: [['Người đá', 20], ['Thằn lằn lửa', 23], ['Kỵ binh bóng đêm', 26]] },
  { id: 'bachngoc', name: 'Chợ Bạch Ngọc',    minLv: 28, desc: 'Chợ lớn trên cao nguyên tuyết.',
    sells: ['tham', 'huong', 'muoi'], wants: ['ngoc', 'lua', 'ruou'],
    monsters: [['Hổ tuyết', 28], ['Yêu tinh núi', 32], ['Đại đầu lĩnh cướp', 36]] },
  { id: 'hoanghon', name: 'Cảng Hoàng Hôn',   minLv: 38, desc: 'Cảng biển cực Tây, điểm cuối thương lộ.',
    sells: ['thuytinh', 'ruou'], wants: ['lua', 'tra', 'gom', 'daquy'],
    monsters: [['Thủy quái', 40], ['Hải tặc', 44], ['Rồng cát cổ đại (Boss)', 50]] },
];

const WEAPONS = [
  { name: 'Gậy gỗ', lv: 1, atk: 0, price: 0 },
  { name: 'Đoản kiếm', lv: 3, atk: 6, price: 120 },
  { name: 'Loan đao', lv: 8, atk: 14, price: 600 },
  { name: 'Trường thương', lv: 14, atk: 26, price: 2000 },
  { name: 'Bảo kiếm Thanh Phong', lv: 20, atk: 42, price: 6000 },
  { name: 'Hắc Long đao', lv: 28, atk: 65, price: 15000 },
  { name: 'Thần binh Tịch Dương', lv: 36, atk: 95, price: 40000 },
  { name: 'Kim Ô kiếm', lv: 45, atk: 140, price: 100000 },
];
const ARMORS = [
  { name: 'Áo vải', lv: 1, def: 0, hp: 0, price: 0 },
  { name: 'Áo da', lv: 3, def: 4, hp: 30, price: 100 },
  { name: 'Giáp xích', lv: 8, def: 9, hp: 80, price: 500 },
  { name: 'Giáp vảy', lv: 14, def: 16, hp: 160, price: 1800 },
  { name: 'Giáp thép', lv: 20, def: 26, hp: 280, price: 5500 },
  { name: 'Giáp Hồng Thạch', lv: 28, def: 40, hp: 450, price: 14000 },
  { name: 'Giáp Bạch Ngọc', lv: 36, def: 58, hp: 700, price: 38000 },
  { name: 'Chiến bào Hoàng Hôn', lv: 45, def: 85, hp: 1100, price: 95000 },
];
const CARAVANS = [
  { name: 'Gùi vai', cap: 10, price: 0 },
  { name: 'Lừa thồ', cap: 20, price: 300 },
  { name: 'Lạc đà', cap: 35, price: 1500 },
  { name: 'Đoàn lạc đà', cap: 55, price: 5000 },
  { name: 'Đoàn xe ngựa', cap: 80, price: 15000 },
  { name: 'Đại thương đoàn', cap: 120, price: 40000 },
];
const GUARDS = [
  { name: 'Đi một mình', costPerLeg: 0, cut: 0, power: 0 },
  { name: 'Thuê tiêu sư', costPerLeg: 25, cut: 0.5, power: 0.3 },
  { name: 'Thuê tiêu cục', costPerLeg: 80, cut: 0.85, power: 0.8 },
];
const POTIONS = {
  nho: { name: 'Bình máu nhỏ', heal: 0.3, price: 25 },
  lon: { name: 'Đại hoàn đan', heal: 1, price: 180 },
};

const MAX_LEVEL = 60;
const HUNT_COOLDOWN_MS = 1100;

const DEFAULT_SETTINGS = {
  xpRate: 1, goldRate: 1, dropRate: 1, tradeXpRate: 1,
  travelSecondsPerLeg: 8, banditRate: 1,
  eventName: '', eventUntil: 0, eventXp: 1,
  maintenance: false, registrationOpen: true,
  motd: 'Chào mừng tới Thương Lộ Phương Đông! Đánh quái để lên cấp, buôn hàng giữa các thành để làm giàu.',
};

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const xpToNext = (lv) => Math.floor(50 * Math.pow(lv, 1.95));
const townIndex = (id) => TOWNS.findIndex((t) => t.id === id);

function monster(townIdx, mIdx) {
  const [name, lv] = TOWNS[townIdx].monsters[mIdx];
  const boss = name.includes('Boss');
  const m = boss ? 3 : 1;
  return {
    id: `${townIdx}-${mIdx}`, name, lv, boss,
    hp: Math.round((25 + lv * 20 + lv * lv * 1.6) * m),
    atk: Math.round((5 + lv * 4 + lv * lv * 0.05) * (boss ? 1.3 : 1)),
    def: Math.round(lv * 1.7),
    xp: Math.round((12 + lv * lv * 1.3 + lv * 6) * (boss ? 6 : 1)),
    gold: Math.round((4 + lv * 2.5) * (boss ? 8 : 1)),
  };
}

function newCharacter(name, cls) {
  return {
    name, cls, level: 1, xp: 0, gold: 200, hp: 1, statPoints: 0, str: 0, vit: 0,
    weapon: 0, armor: 0, caravan: 0, potions: { nho: 3, lon: 0 },
    town: 'donglac', cargo: {}, cargoCost: {}, travel: null,
    kills: 0, deaths: 0, tradeProfit: 0, bossKills: 0,
    lastRegen: Date.now(), lastHunt: 0, log: [],
  };
}

function stats(c) {
  const k = CLASSES[c.cls] || CLASSES.kiem;
  const w = WEAPONS[c.weapon], a = ARMORS[c.armor];
  return {
    maxHp: Math.round((100 + c.level * 22 + c.vit * 12 + a.hp) * k.hp),
    atk: Math.round((8 + c.level * 3 + c.str * 2.5 + w.atk) * k.atk),
    def: Math.round((2 + c.level * 1.1 + c.vit * 0.8 + a.def) * k.def),
    crit: k.crit, steal: k.steal, regen: k.regen,
    capacity: CARAVANS[c.caravan].cap + c.level,
  };
}

function cargoCount(c) { return Object.values(c.cargo).reduce((s, n) => s + n, 0); }

function addLog(c, text, kind = 'info') {
  c.log.unshift({ t: Date.now(), text, kind });
  if (c.log.length > 40) c.log.length = 40;
}

function regen(c) {
  const now = Date.now();
  const s = stats(c);
  const secs = (now - (c.lastRegen || now)) / 1000;
  c.lastRegen = now;
  if (c.hp > s.maxHp) c.hp = s.maxHp;
  if (secs > 0 && c.hp < s.maxHp) c.hp = Math.min(s.maxHp, c.hp + s.maxHp * 0.006 * s.regen * secs);
}

function xpMul(settings) {
  const ev = settings.eventUntil > Date.now() ? settings.eventXp : 1;
  return settings.xpRate * ev;
}

// Cộng kinh nghiệm, trả về danh sách cấp vừa đạt được.
function gainXp(c, amount) {
  const ups = [];
  if (c.level >= MAX_LEVEL) return ups;
  c.xp += Math.max(0, Math.round(amount));
  while (c.level < MAX_LEVEL && c.xp >= xpToNext(c.level)) {
    c.xp -= xpToNext(c.level);
    c.level += 1;
    c.statPoints += 3;
    ups.push(c.level);
  }
  if (c.level >= MAX_LEVEL) c.xp = 0;
  if (ups.length) {
    c.hp = stats(c).maxHp;
    addLog(c, `🎉 Lên cấp ${c.level}! Nhận thêm ${ups.length * 3} điểm tiềm năng.`, 'good');
  }
  return ups;
}

// Đánh tự động theo lượt. Trả về kết quả và vài dòng diễn biến.
function fight(c, foe, bonusPower = 0) {
  const s = stats(c);
  const atk = s.atk * (1 + bonusPower);
  let fhp = foe.hp;
  const lines = [];
  let rounds = 0;
  while (fhp > 0 && c.hp > 0 && rounds < 40) {
    rounds++;
    const crit = Math.random() < s.crit;
    let dmg = Math.max(1, atk - foe.def * 0.5) * rand(0.85, 1.15) * (crit ? 1.8 : 1);
    dmg = Math.round(dmg);
    fhp -= dmg;
    if (s.steal) c.hp = Math.min(s.maxHp, c.hp + dmg * s.steal);
    if (rounds <= 3 || crit) lines.push(`${crit ? '💥 Chí mạng! ' : ''}Bạn gây ${dmg} sát thương.`);
    if (fhp <= 0) break;
    const taken = Math.round(Math.max(1, foe.atk - s.def * 0.6) * rand(0.85, 1.15));
    c.hp -= taken;
    if (rounds <= 3) lines.push(`${foe.name} đánh trả ${taken}.`);
  }
  const win = fhp <= 0 && c.hp > 0;
  if (c.hp < 0) c.hp = 0;
  return { win, rounds, lines: lines.slice(0, 6) };
}

function die(c) {
  const s = stats(c);
  c.deaths++;
  const xpLoss = Math.floor(c.xp * 0.1);
  const goldLoss = Math.floor(c.gold * 0.03);
  c.xp -= xpLoss; c.gold -= goldLoss;
  c.hp = Math.round(s.maxHp * 0.3);
  addLog(c, `☠️ Bạn bị hạ gục. Mất ${xpLoss} kinh nghiệm và ${goldLoss} vàng, tỉnh lại ở quán trọ.`, 'bad');
  return { xpLoss, goldLoss };
}

const api = {
  CLASSES, GOODS, TOWNS, WEAPONS, ARMORS, CARAVANS, GUARDS, POTIONS, MAX_LEVEL, HUNT_COOLDOWN_MS,
  DEFAULT_SETTINGS, rand, clamp, xpToNext, townIndex, monster, newCharacter, stats, cargoCount,
  addLog, regen, xpMul, gainXp, fight, die,
};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.TLGame = api;
})(typeof self !== 'undefined' ? self : this);
