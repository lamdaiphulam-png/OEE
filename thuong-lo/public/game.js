// Luật chơi và dữ liệu thế giới "Thương Lộ Phương Đông".
// Dùng chung cho máy chủ (Node.js) và bản chơi một người chạy trong trình duyệt.
(function (root) {
'use strict';

const CLASSES = {
  // range: số lượt được đánh trước từ xa khi quái chưa áp sát; pierce: phần giáp quái bị xuyên qua.
  kiem: { name: 'Kiếm khách', desc: 'Cận chiến, máu trâu, giáp dày', hp: 1.3, atk: 1.0, def: 1.25, crit: 0.08, critMul: 1.8, steal: 0.03, regen: 1.2, range: 0, pierce: 0 },
  cung: { name: 'Cung thủ', desc: 'Bắn xa, sát thương cao, chí mạng lớn', hp: 0.88, atk: 1.32, def: 0.9, crit: 0.22, critMul: 2.1, steal: 0, regen: 1, range: 2, pierce: 0 },
  dao:  { name: 'Pháp sư', desc: 'Phép từ xa, xuyên giáp, hút máu', hp: 0.85, atk: 1.38, def: 0.88, crit: 0.1, critMul: 1.9, steal: 0.06, regen: 1.5, range: 1, pierce: 0.5 },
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
    monsters: [['Thỏ rừng hung dữ', 1], ['Sói hoang', 2], ['Thổ phỉ non', 4], ['Hổ Vương Rừng Trúc (Boss)', 7]] },
  { id: 'ngocmon',  name: 'Ải Ngọc Môn',      minLv: 6,  desc: 'Cửa ải cuối cùng trước sa mạc.',
    sells: ['muoi', 'ngoc', 'tra'], wants: ['gom', 'lua'],
    monsters: [['Rắn cát', 6], ['Bọ cạp đỏ', 8], ['Mã tặc', 10], ['Sa Mạc Lang Chúa (Boss)', 13]] },
  { id: 'luctuyen', name: 'Ốc Đảo Lục Tuyền', minLv: 12, desc: 'Ốc đảo xanh giữa biển cát, chợ đêm tấp nập.',
    sells: ['ruou', 'huong'], wants: ['muoi', 'lua', 'tra'],
    monsters: [['Linh cẩu sa mạc', 12], ['Lạc đà điên', 14], ['Phù thủy cát', 17], ['Bọ Hung Hoàng Kim (Boss)', 20]] },
  { id: 'hongthach',name: 'Hồng Thạch Thành', minLv: 20, desc: 'Thành đá đỏ khoét vào vách núi.',
    sells: ['daquy', 'tham'], wants: ['huong', 'ngoc', 'gom'],
    monsters: [['Người đá', 20], ['Thằn lằn lửa', 23], ['Kỵ binh bóng đêm', 26], ['Hỏa Thạch Cự Nhân (Boss)', 29]] },
  { id: 'bachngoc', name: 'Chợ Bạch Ngọc',    minLv: 28, desc: 'Chợ lớn trên cao nguyên tuyết.',
    sells: ['tham', 'huong', 'muoi'], wants: ['ngoc', 'lua', 'ruou'],
    monsters: [['Hổ tuyết', 28], ['Yêu tinh núi', 32], ['Đại đầu lĩnh cướp', 36], ['Băng Tuyết Yêu Hậu (Boss)', 39]] },
  { id: 'hoanghon', name: 'Cảng Hoàng Hôn',   minLv: 38, desc: 'Cảng biển cực Tây, điểm cuối thương lộ.',
    sells: ['thuytinh', 'ruou'], wants: ['lua', 'tra', 'gom', 'daquy'],
    monsters: [['Thủy quái', 40], ['Hải tặc', 44], ['Thuyền ma', 47], ['Rồng cát cổ đại (Boss)', 52]] },
  // ---- Thương lộ mở rộng (cấp 52–100) ----
  { id: 'thienthanh', name: 'Hải Đảo Thiên Thanh', minLv: 52, desc: 'Quần đảo ngọc bích giữa biển xanh, nơi thương thuyền phương xa ghé lại.',
    sells: ['ngoc', 'thuytinh'], wants: ['tham', 'daquy', 'huong'],
    monsters: [['Cua đá khổng lồ', 54], ['Người cá', 58], ['Hải xà', 62], ['Hải Long Vương (Boss)', 66]] },
  { id: 'vanson', name: 'Vân Sơn Tiên Cảnh', minLv: 68, desc: 'Núi tiên lơ lửng trên biển mây, đá trôi và tiên hạc bay lượn.',
    sells: ['tra', 'huong'], wants: ['ngoc', 'daquy', 'lua'],
    monsters: [['Tiên hạc', 70], ['Thạch tinh', 74], ['Vân yêu', 78], ['Cửu Thiên Huyền Phượng (Boss)', 82]] },
  { id: 'hoadiem', name: 'Hỏa Diệm Sơn', minLv: 84, desc: 'Núi lửa rực cháy cuối trời Tây, dòng nham thạch chảy suốt ngày đêm.',
    sells: ['daquy', 'muoi'], wants: ['tra', 'ruou', 'thuytinh'],
    monsters: [['Hỏa linh', 86], ['Dung nham thú', 90], ['Ma tướng lửa', 94], ['Hỏa Ma Vương (Boss)', 100]] },
  // ---- Bí cảnh: map đặc thù ra Di vật (không có chợ, không gặp cướp, tốn phí vào) ----
  { id: 'kimlong', name: 'Bí Cảnh Kim Long', minLv: 25, special: true, fee: 800, desc: 'Đền vàng cổ phong ấn kho báu Kim Long. Rơi đồ x2,5, đồ Di vật mạnh hơn 15%.',
    sells: [], wants: [],
    monsters: [['Kim giáp vệ binh', 30], ['Kim xà', 33], ['Tượng thần thức tỉnh', 36], ['Kim Long Thủ Hộ (Boss)', 40]] },
  { id: 'thanmo', name: 'Thần Mộ Thiên Đế', minLv: 60, special: true, fee: 3000, desc: 'Lăng mộ huyền bí của Thiên Đế, linh hồn canh giữ bảo vật. Rơi đồ x2,5, đồ Di vật mạnh hơn 15%.',
    sells: [], wants: [],
    monsters: [['Hồn binh', 65], ['Tử linh pháp sư', 70], ['Ma tượng đá', 75], ['Thiên Đế Ma Ảnh (Boss)', 80]] },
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
  { name: 'Hải Long kiếm', lv: 55, atk: 200, price: 200000 },
  { name: 'Vân Tiêu kiếm', lv: 65, atk: 280, price: 400000 },
  { name: 'Phượng Hoàng kiếm', lv: 75, atk: 380, price: 800000 },
  { name: 'Hỏa Thần kiếm', lv: 85, atk: 500, price: 1500000 },
  { name: 'Thiên Đế kiếm', lv: 95, atk: 650, price: 3000000 },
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
  { name: 'Giáp Hải Long', lv: 55, def: 120, hp: 1600, price: 190000 },
  { name: 'Giáp Vân Tiêu', lv: 65, def: 165, hp: 2200, price: 380000 },
  { name: 'Giáp Phượng Hoàng', lv: 75, def: 220, hp: 3000, price: 760000 },
  { name: 'Giáp Hỏa Thần', lv: 85, def: 290, hp: 4000, price: 1450000 },
  { name: 'Giáp Thiên Đế', lv: 95, def: 380, hp: 5300, price: 2900000 },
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

// ---------- Trang bị ----------
const RARITIES = [
  { id: 0, name: 'Thường', color: '#e8e2d6', text: '#7a6e60', mul: 1.0, bonus: 0, weight: 59.6 },
  { id: 1, name: 'Tốt', color: '#5fd36a', text: '#2b8a36', mul: 1.25, bonus: 0, weight: 26 },
  { id: 2, name: 'Hiếm', color: '#4da3ff', text: '#1f6fc8', mul: 1.55, bonus: 1, weight: 10 },
  { id: 3, name: 'Sử thi', color: '#b46cff', text: '#8a3fd6', mul: 1.95, bonus: 2, weight: 3.4 },
  { id: 4, name: 'Hoàng kim', color: '#ffb020', text: '#b86a00', mul: 2.5, bonus: 3, weight: 1.0 },
  { id: 5, name: 'Huyền thoại', color: '#ff4a4a', text: '#c81e1e', mul: 3.2, bonus: 4, weight: 0.15 },
  { id: 6, name: 'Thần thoại', color: '#ff4fd8', text: '#b0149a', mul: 4.2, bonus: 5, weight: 0.03 },
];
const SLOTS = {
  weapon: { name: 'Vũ khí', icon: '⚔️' },
  armor: { name: 'Áo giáp', icon: '🥋' },
  helm: { name: 'Mũ', icon: '⛑️' },
  boots: { name: 'Giày', icon: '🥾' },
  ring: { name: 'Nhẫn', icon: '💍' },
  amulet: { name: 'Dây chuyền', icon: '📿' },
};
const SLOT_IDS = Object.keys(SLOTS);
// Tên gốc theo dải cấp (mỗi 10 cấp một tên).
const ITEM_NAMES = {
  weapon: ['Đoản kiếm', 'Loan đao', 'Trường thương', 'Bảo kiếm', 'Hắc Long đao', 'Thần binh', 'Hải Long đao', 'Vân Tiêu đao', 'Phượng Hoàng đao', 'Thiên Đế đao'],
  armor: ['Áo da', 'Giáp xích', 'Giáp vảy', 'Giáp thép', 'Giáp Hồng Thạch', 'Chiến bào', 'Giáp Hải Long', 'Giáp Vân Tiêu', 'Giáp Phượng Hoàng', 'Giáp Thiên Đế'],
  helm: ['Khăn vấn', 'Mũ da', 'Mũ sắt', 'Mũ trụ', 'Kim khôi', 'Long khôi', 'Hải khôi', 'Vân khôi', 'Phượng khôi', 'Đế khôi'],
  boots: ['Giày cỏ', 'Ủng da', 'Ủng lữ hành', 'Chiến hài', 'Phong hài', 'Vân hài', 'Hải hài', 'Tiên hài', 'Phượng hài', 'Đế hài'],
  ring: ['Nhẫn đồng', 'Nhẫn bạc', 'Nhẫn ngọc', 'Nhẫn vàng', 'Nhẫn hồng ngọc', 'Nhẫn tinh tú', 'Nhẫn hải tâm', 'Nhẫn vân tiên', 'Nhẫn phượng huyết', 'Nhẫn thiên đế'],
  amulet: ['Bùa gỗ', 'Dây đồng', 'Bội ngọc', 'Hộ phù', 'Ngọc bội rồng', 'Thần châu', 'Hải châu', 'Vân châu', 'Phượng châu', 'Đế châu'],
};
const CLASS_ITEM_NAMES = {
  weapon: {
    kiem: ['Đoản kiếm', 'Loan đao', 'Trường kiếm', 'Bảo kiếm', 'Hắc Long đao', 'Thần binh', 'Hải Long kiếm', 'Vân Tiêu kiếm', 'Phượng Hoàng kiếm', 'Thiên Đế kiếm'],
    cung: ['Cung gỗ', 'Cung sừng', 'Trường cung', 'Cung Phong Vân', 'Hắc Long cung', 'Thần cung', 'Hải Long cung', 'Vân Tiêu cung', 'Phượng Hoàng cung', 'Thiên Đế cung'],
    dao: ['Gậy gỗ', 'Trượng đồng', 'Ngọc trượng', 'Pháp trượng', 'Hắc Long trượng', 'Thần trượng', 'Hải Long trượng', 'Vân Tiêu trượng', 'Phượng Hoàng trượng', 'Thiên Đế trượng'],
  },
  armor: {
    kiem: ['Áo da', 'Giáp xích', 'Giáp vảy', 'Giáp thép', 'Giáp Hồng Thạch', 'Chiến giáp'],
    cung: ['Áo vải thô', 'Áo da thuộc', 'Áo thợ săn', 'Giáp ưng', 'Giáp Phong Hành', 'Chiến y'],
    dao: ['Áo vải', 'Đạo bào', 'Pháp bào', 'Huyền bào', 'Tinh tú bào', 'Thiên y'],
  },
  helm: {
    kiem: ['Khăn vấn', 'Mũ da', 'Mũ sắt', 'Mũ trụ', 'Kim khôi', 'Long khôi'],
    cung: ['Khăn trùm', 'Mũ trùm da', 'Mũ thợ săn', 'Mũ ưng', 'Mũ Phong Hành', 'Mũ Thần Tiễn'],
    dao: ['Mũ vải', 'Mũ đạo', 'Mũ pháp', 'Mũ tinh tú', 'Mũ Huyền Thiên', 'Mũ Thiên Cơ'],
  },
};
const CLASS_SLOTS = ['weapon', 'armor', 'helm']; // các ô chỉ đúng nghề mới mặc được
function classItemName(slot, cls, lv) {
  const names = (cls && CLASS_ITEM_NAMES[slot]?.[cls]) || ITEM_NAMES[slot];
  return names[Math.min(names.length - 1, Math.floor((Math.max(1, lv) - 1) / 10))];
}
const RARITY_SUFFIX = ['', 'tinh xảo', 'của Gió Cát', 'Long Văn', 'Thiên Mệnh', 'Huyết Long', 'Bất Diệt'];
const BAG_SIZE = 24, CHEST_SIZE = 60;

let itemSeq = 0;
const itemId = () => Date.now().toString(36) + (itemSeq++).toString(36) + Math.random().toString(36).slice(2, 6);

// Mỗi lần hồi sinh, boss mang một cấp bậc ngẫu nhiên: càng hiếm càng mạnh, rơi càng nhiều đồ xịn.
// weights: tỉ lệ độ hiếm từng món (Thường, Tốt, Hiếm, Sử thi, Hoàng kim, Huyền thoại, Thần thoại).
const BOSS_TIERS = [
  { id: 0, name: 'Tinh anh', chance: 60, hp: 20, atk: 1.05, def: 1.3, reward: 14, items: 2, scale: 1.0, color: '#ff5a4a', weights: [0, 0, 45, 35, 17, 3, 0] },
  { id: 1, name: 'Khổng lồ', chance: 27, hp: 32, atk: 1.2, def: 1.5, reward: 24, items: 3, scale: 1.4, color: '#ff9a2e', weights: [0, 0, 25, 38, 28, 8, 1] },
  { id: 2, name: 'Hoàng kim', chance: 10, hp: 48, atk: 1.35, def: 1.7, reward: 38, items: 3, scale: 1.2, color: '#ffd24a', weights: [0, 0, 0, 35, 40, 20, 5] },
  { id: 3, name: 'Thần thú', chance: 3, hp: 70, atk: 1.55, def: 2.0, reward: 60, items: 4, scale: 1.6, color: '#ff4fd8', weights: [0, 0, 0, 15, 40, 32, 13] },
];
function rollBossTier() {
  let x = Math.random() * BOSS_TIERS.reduce((a, t) => a + t.chance, 0);
  for (const t of BOSS_TIERS) { x -= t.chance; if (x <= 0) return t.id; }
  return 0;
}
// Boss mới: cấp bậc và vị trí ngẫu nhiên ngoài khu phố (ở cảng thì tránh xuống biển).
function rollBoss(townIdx) {
  const a = Math.random() * Math.PI * 2, r = 18 + Math.random() * 18;
  let x = Math.cos(a) * r, z = Math.sin(a) * r;
  if ((TOWNS[townIdx]?.id === 'hoanghon' || TOWNS[townIdx]?.id === 'thienthanh') && z > 13) z = 13 - Math.random() * 8;
  const tier = TOWNS[townIdx]?.special ? Math.max(1, rollBossTier()) : rollBossTier();
  return { tier, x: +x.toFixed(1), z: +z.toFixed(1), deadUntil: 0 };
}
function rollRarity(boost = 0, weights = null) {
  const ws = weights || RARITIES.map((r, i) => r.weight * (i ? 1 + boost * i : Math.max(0.2, 1 - boost)));
  let x = Math.random() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ws.length; i++) { x -= ws[i]; if (x <= 0) return i; }
  return 0;
}

// Tạo một món đồ. Chỉ số tăng theo cấp và độ hiếm; đồ hiếm trở lên có thêm dòng thưởng ngẫu nhiên.
function makeItem(slot, lv, rarity, base = null, cls = null) {
  lv = Math.max(1, Math.min(MAX_LEVEL, Math.round(lv)));
  const R = RARITIES[rarity], m = R.mul;
  const st = { atk: 0, def: 0, hp: 0, crit: 0 };
  if (base) Object.assign(st, base);
  else if (slot === 'weapon') st.atk = Math.round((2 + lv * 1.8) * m);
  else if (slot === 'armor') { st.def = Math.round((2 + lv * 1.0) * m); st.hp = Math.round((10 + lv * 10) * m); }
  else if (slot === 'helm') { st.def = Math.round((1 + lv * 0.5) * m); st.hp = Math.round((6 + lv * 5) * m); }
  else if (slot === 'boots') { st.def = Math.round((1 + lv * 0.45) * m); st.crit = +(0.004 * (rarity + 1)).toFixed(3); }
  else if (slot === 'ring') { st.atk = Math.round((1 + lv * 0.9) * m); st.crit = +(0.008 * (rarity + 1)).toFixed(3); }
  else if (slot === 'amulet') { st.hp = Math.round((10 + lv * 7) * m); st.def = Math.round((lv * 0.3) * m); }
  for (let i = 0; i < R.bonus; i++) {
    const k = ['atk', 'def', 'hp', 'crit'][Math.floor(Math.random() * 4)];
    if (k === 'atk') st.atk += Math.round(1 + lv * 0.5);
    else if (k === 'def') st.def += Math.round(1 + lv * 0.35);
    else if (k === 'hp') st.hp += Math.round(8 + lv * 4);
    else st.crit = +(st.crit + 0.01).toFixed(3);
  }
  if (!CLASS_SLOTS.includes(slot)) cls = null;
  const names = (cls && CLASS_ITEM_NAMES[slot]?.[cls]) || ITEM_NAMES[slot];
  const baseName = base?.name || names[Math.min(names.length - 1, Math.floor((lv - 1) / 10))];
  const name = RARITY_SUFFIX[rarity] ? `${baseName} ${RARITY_SUFFIX[rarity]}` : baseName;
  const it = { id: itemId(), slot, name, lv: Math.max(1, lv - 2), rarity, ...st, price: Math.round((8 + lv * 5) * (1 + rarity * 1.3)) };
  if (cls) it.cls = cls;
  return it;
}

// Quái thường rơi 1 món (16%); boss luôn rơi 2 món từ xanh dương trở lên, 25% mỗi món là đồ cam.
// Đồ theo nghề (vũ khí, áo giáp, mũ) rơi đúng nghề của người đánh.
function rollDrops(foe, dropRate = 1, cls = null, rarityBoost = 0) {
  const out = [];
  const RK = foe.rank ? ELITE_RANKS[foe.rank] : null;
  const n = foe.boss ? BOSS_TIERS[foe.tier || 0].items : foe.rank === 'leader' ? 1 + (Math.random() < 0.4 ? 1 : 0) : 1;
  for (let i = 0; i < n; i++) {
    if (!foe.boss && Math.random() >= (RK ? RK.drop : 0.16) * dropRate) continue;
    const slot = SLOT_IDS[Math.floor(Math.random() * SLOT_IDS.length)];
    const W = foe.boss ? BOSS_TIERS[foe.tier || 0].weights : null;
    let rarity = foe.boss ? rollRarity(0, W) : rollRarity(rarityBoost + (RK ? RK.boost : 0));
    if (foe.rank === 'leader') rarity = Math.max(2, rarity);
    if (foe.boss && rarityBoost > 0) rarity = Math.max(rarity, rollRarity(0, W));
    out.push(makeItem(slot, foe.lv + Math.floor(Math.random() * 3) - 1 + (foe.boss ? 2 : 0), rarity, null, cls));
  }
  return out;
}
const rollDrop = (foe, dropRate = 1, cls = null) => rollDrops(foe, dropRate, cls)[0] || null;

// Thưởng bộ: mặc nhiều món cùng bậc (từ Hiếm trở lên). 3 món: nửa thưởng; đủ 6 món: thưởng đầy đủ.
// Thưởng cộng % vào tấn công, phòng thủ, máu; bộ Huyền thoại, Thần thoại đủ 6 món còn cộng chí mạng.
const SET_BONUS = {
  2: { name: 'Bộ Hiếm', pct: 0.05, crit: 0 },
  3: { name: 'Bộ Sử thi', pct: 0.08, crit: 0 },
  4: { name: 'Bộ Hoàng kim', pct: 0.12, crit: 0 },
  5: { name: 'Bộ Huyền thoại', pct: 0.17, crit: 0.03 },
  6: { name: 'Bộ Thần thoại', pct: 0.24, crit: 0.06 },
};
const SET_FULL = 6, SET_HALF = 3;
function setBonus(c) {
  const items = Object.values(c.equip || {}).filter((it) => it && (!it.cls || it.cls === c.cls) && (it.lv || 1) <= c.level);
  for (let r = 6; r >= 2; r--) {
    const n = items.filter((it) => it.rarity >= r).length;
    if (n >= SET_HALF) {
      const B = SET_BONUS[r], full = n >= SET_FULL;
      return { rarity: r, name: B.name, pieces: Math.min(n, SET_FULL), full, pct: full ? B.pct : B.pct / 2, crit: full ? B.crit : 0, fullPct: B.pct, fullCrit: B.crit };
    }
  }
  return null;
}

// ---------- Quái Tinh anh và Thủ lĩnh ----------
const ELITE_RANKS = {
  elite: { name: 'Tinh anh', hp: 3, atk: 1.3, def: 1.2, reward: 3, drop: 0.45, boost: 0.5, scale: 1.3, respawn: 30_000, color: '#5fb8ff' },
  leader: { name: 'Thủ lĩnh', hp: 6, atk: 1.5, def: 1.35, reward: 6, drop: 1, boost: 1.0, scale: 1.6, respawn: 45_000, color: '#ff9a2e' },
};
const ELITE_COUNT = { elite: 3, leader: 2 };
function rankMonster(foe, rank) {
  const R = ELITE_RANKS[rank]; if (!R) return foe;
  return { ...foe, rank, rankName: R.name, hp: Math.round(foe.hp * R.hp), atk: Math.round(foe.atk * R.atk), def: Math.round(foe.def * R.def),
    xp: Math.round(foe.xp * R.reward), gold: Math.round(foe.gold * R.reward) };
}
// Sinh quái Tinh anh / Thủ lĩnh cho một thành: loại quái, vị trí ngẫu nhiên (tránh biển).
function rollElite(townIdx, rank, id) {
  const n = TOWNS[townIdx].monsters.filter(([nm]) => !nm.includes('Boss')).length;
  const a = Math.random() * Math.PI * 2, r = 19 + Math.random() * 16;
  let x = Math.cos(a) * r, z = Math.sin(a) * r;
  if (['hoanghon', 'thienthanh'].includes(TOWNS[townIdx].id) && z > 13) { z = 13 - Math.random() * 8; x = Math.sign(x || 1) * Math.max(Math.abs(x), 19 + Math.random() * 10); }
  return { id, rank, mi: Math.floor(Math.random() * n), x: +x.toFixed(1), z: +z.toFixed(1), deadUntil: 0 };
}
function rollElites(townIdx) {
  const out = [];
  for (const [rank, n] of Object.entries(ELITE_COUNT)) for (let i = 0; i < n; i++) out.push(rollElite(townIdx, rank, `${rank}${i}`));
  return out;
}

// ---------- Tự động xử lý đồ: luật theo màu (giữ / bán / tách) ----------
const LOOT_ACTIONS = ['keep', 'sell', 'split'];
const defaultLootRules = () => ({ byRarity: [0, 1, 2, 3, 4, 5, 6].map(() => 'keep'), keepRelic: true, keepBetter: true });
// Điểm sức mạnh để so đồ cùng ô (đã tính sao).
const itemPower = (it) => { const x = itemStats(it); return x.atk * 3 + x.def * 2.5 + x.hp * 0.25 + x.crit * 1500; };
// Món mạnh nhất (dùng được) cho mỗi ô trong danh sách, chỉ khi mạnh hơn đồ đang mặc.
function bestUpgrades(c, list) {
  const best = {};
  for (const it of list) {
    if (it.cls && it.cls !== c.cls) continue;
    const cur = c.equip?.[it.slot];
    if (cur && itemPower(it) <= itemPower(cur)) continue;
    if (!best[it.slot] || itemPower(it) > itemPower(best[it.slot])) best[it.slot] = it;
  }
  return new Set(Object.values(best).map((x) => x.id));
}
// Quyết định cho cả danh sách: Map id → { act: 'keep'|'sell'|'split', why }.
// Ngoại lệ "giữ đồ mạnh hơn" chỉ giữ đúng 1 món mạnh nhất cho mỗi ô.
function planLoot(c, list) {
  const R = c.lootRules || defaultLootRules();
  const up = R.keepBetter ? bestUpgrades(c, list) : new Set();
  const out = new Map();
  for (const it of list) {
    const act = R.byRarity?.[it.rarity] || 'keep';
    if (act === 'keep') out.set(it.id, { act: 'keep', why: 'rule' });
    else if (it.locked) out.set(it.id, { act: 'keep', why: 'locked' });
    else if (R.keepRelic && it.relic) out.set(it.id, { act: 'keep', why: 'relic' });
    else if (up.has(it.id)) out.set(it.id, { act: 'keep', why: 'better' });
    else out.set(it.id, { act, why: 'rule' });
  }
  return out;
}
// Quyết định cho một món vừa rơi ra, so với đồ đang có trong túi.
function lootDecision(c, it) {
  return planLoot(c, [...(c.bag || []).filter((x) => x.slot === it.slot), it]).get(it.id).act;
}
// Thứ tự sắp xếp kho: bậc cao trước, rồi theo ô trang bị, rồi cấp.
function sortItems(list) {
  return list.sort((a, b) => (b.rarity - a.rarity) || (SLOT_IDS.indexOf(a.slot) - SLOT_IDS.indexOf(b.slot)) || ((b.star || 0) - (a.star || 0)) || (b.lv - a.lv));
}

// ---------- Tăng sao trang bị (+1 đến +10) ----------
// Mỗi sao +8% chỉ số gốc của món đồ. Thất bại từ +5 trở lên tụt 1 sao (trừ khi dùng bùa bảo hộ).
const STAR_MAX = 10, STAR_PCT = 0.08, STAR_SAFE = 5;
const STAR_RATE = [1, 0.95, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2]; // tỉ lệ lên sao thứ (hiện tại + 1)
const starMul = (it) => 1 + STAR_PCT * (it?.star || 0);
// Chỉ số thực của món đồ (đã tính sao), dùng cho hiển thị và cộng chỉ số.
const itemStats = (it) => {
  const m = starMul(it);
  return { atk: Math.round((it.atk || 0) * m), def: Math.round((it.def || 0) * m), hp: Math.round((it.hp || 0) * m), crit: +((it.crit || 0) * m).toFixed(4) };
};
const starCost = (it) => {
  const st = it.star || 0;
  return { gold: Math.round(40 * (it.rarity + 1) * (st + 1) * (st + 1) * (1 + (it.lv || 1) / 20)), tinh: (st + 1) * (1 + Math.floor(it.rarity / 2)) };
};
const STAR_WARD_MUL = 3; // bùa bảo hộ: gấp 3 lần Tinh thạch

function gearTotals(c) {
  const t = { atk: 0, def: 0, hp: 0, crit: 0 };
  for (const it of Object.values(c.equip || {})) if (it) {
    const x = itemStats(it);
    t.atk += x.atk; t.def += x.def; t.hp += x.hp; t.crit += x.crit;
    for (const k of it.gems || []) { const g = parseGem(k); if (GEM_TYPES[g.type]) t[GEM_TYPES[g.type].stat] += gemValue(g.type, g.lv); }
  }
  return t;
}

// Nhân vật cũ (trước khi có trang bị): đổi vũ khí, giáp mua ở cửa hàng thành đồ đang mặc.
function ensureGear(c) {
  if (c.equip) return;
  c.equip = Object.fromEntries(SLOT_IDS.map((k) => [k, null]));
  c.bag = []; c.chest = [];
  if (c.weapon > 0) { const w = WEAPONS[c.weapon]; c.equip.weapon = makeItem('weapon', w.lv + 2, 0, { name: w.name, atk: w.atk }); }
  if (c.armor > 0) { const a = ARMORS[c.armor]; c.equip.armor = makeItem('armor', a.lv + 2, 0, { name: a.name, def: a.def, hp: a.hp }); }
  c.weapon = 0; c.armor = 0;
}

// Biểu tượng quái theo thành: 3 quái thường + boss.
const MON_ICONS = [
  ['🐇', '🐺', '🥷', '🐯'], ['🐍', '🦂', '🏇', '🐺'], ['🐕', '🐪', '🧙', '🪲'],
  ['🗿', '🦎', '🌑', '🌋'], ['🐅', '👹', '🪓', '❄️'], ['🐙', '🏴‍☠️', '👻', '🐉'],
  ['🦀', '🧜', '🐍', '🌊'], ['🦢', '🪨', '🌫️', '🦚'], ['🔥', '🌋', '👺', '😈'],
  ['🗿', '🐍', '🛕', '🐲'], ['👻', '💀', '🗿', '👁️'],
];
const BOSS_RESPAWN_MS = 60_000;

// ---------- Kỹ năng: mỗi nghề 1 tấn công, 1 phòng thủ, 1 buff ----------
// power(lv): sức mạnh theo cấp kỹ năng (1–10). cd: hồi chiêu (giây). dur: thời gian hiệu lực (giây).
const SKILL_MAX = 10;
const pctTxt = (x) => `${Math.round(x * 100)}%`;
const SKILLS = {
  kiem: [
    { id: 'liethoa', kind: 'atk', name: 'Liệt Hỏa Trảm', icon: '🔥', unlock: 3, cd: 8, power: (lv) => 2.5 + 0.3 * (lv - 1), desc: (p) => `Đòn chém lửa mở màn gây ${pctTxt(p)} sát thương` },
    { id: 'thietbich', kind: 'def', name: 'Thiết Bích', icon: '🛡️', unlock: 8, cd: 30, dur: 15, power: (lv) => 0.2 + 0.04 * (lv - 1), desc: (p) => `Khiên hấp thụ sát thương bằng ${pctTxt(p)} máu tối đa trong 15 giây` },
    { id: 'chieny', kind: 'buff', name: 'Chiến Ý', icon: '⚡', unlock: 15, cd: 90, dur: 60, power: (lv) => 0.15 + 0.02 * (lv - 1), desc: (p) => `Tăng ${pctTxt(p)} tấn công trong 60 giây` },
    { id: 'toanphong', kind: 'atk', name: 'Toàn Phong Trảm', icon: '🌀', unlock: 22, cd: 14, hits: 4, power: (lv) => 1.1 + 0.12 * (lv - 1), desc: (p) => `Xoay kiếm chém 4 nhát, mỗi nhát ${pctTxt(p)} sát thương` },
    { id: 'hoixuan', kind: 'def', heal: true, name: 'Hồi Xuân Quyết', icon: '💚', unlock: 30, cd: 40, power: (lv) => 0.25 + 0.03 * (lv - 1), desc: (p) => `Hồi ngay ${pctTxt(p)} máu tối đa` },
    { id: 'bavuong', kind: 'buff', name: 'Bá Vương Giáp', icon: '🦁', unlock: 40, cd: 120, dur: 60, power: (lv) => 0.25 + 0.03 * (lv - 1), desc: (p) => `Tăng ${pctTxt(p)} phòng thủ trong 60 giây` },
  ],
  cung: [
    { id: 'lienchau', kind: 'atk', name: 'Liên Châu Tiễn', icon: '🏹', unlock: 3, cd: 8, hits: 3, power: (lv) => 0.9 + 0.1 * (lv - 1), desc: (p) => `Bắn liền 3 mũi tên, mỗi mũi ${pctTxt(p)} sát thương` },
    { id: 'aoanh', kind: 'def', name: 'Ảo Ảnh Bộ', icon: '💨', unlock: 8, cd: 30, dur: 15, power: (lv) => 0.3 + 0.03 * (lv - 1), desc: (p) => `Né ${pctTxt(p)} đòn đánh trong 15 giây` },
    { id: 'ungnhan', kind: 'buff', name: 'Ưng Nhãn', icon: '🦅', unlock: 15, cd: 90, dur: 60, power: (lv) => 0.15 + 0.015 * (lv - 1), desc: (p) => `Tăng ${pctTxt(p)} tỉ lệ chí mạng trong 60 giây` },
    { id: 'baovu', kind: 'atk', name: 'Bạo Vũ Tiễn', icon: '🌧️', unlock: 22, cd: 15, hits: 6, power: (lv) => 0.7 + 0.08 * (lv - 1), desc: (p) => `Mưa tên 6 mũi, mỗi mũi ${pctTxt(p)} sát thương` },
    { id: 'hoiphong', kind: 'def', heal: true, name: 'Thảo Dược Hồi Phong', icon: '🍃', unlock: 30, cd: 40, power: (lv) => 0.25 + 0.03 * (lv - 1), desc: (p) => `Hồi ngay ${pctTxt(p)} máu tối đa` },
    { id: 'cuongphong', kind: 'buff', name: 'Cuồng Phong Tiễn Ý', icon: '🎯', unlock: 40, cd: 120, dur: 60, power: (lv) => 0.4 + 0.05 * (lv - 1), desc: (p) => `Đòn chí mạng gây thêm ${pctTxt(p)} sát thương trong 60 giây` },
  ],
  dao: [
    { id: 'thienloi', kind: 'atk', name: 'Thiên Lôi', icon: '🌩️', unlock: 3, cd: 10, pierceAll: true, power: (lv) => 3 + 0.35 * (lv - 1), desc: (p) => `Gọi sét gây ${pctTxt(p)} sát thương, bỏ qua toàn bộ giáp` },
    { id: 'banggiap', kind: 'def', name: 'Băng Giáp', icon: '❄️', unlock: 8, cd: 30, dur: 15, power: (lv) => 0.35 + 0.03 * (lv - 1), desc: (p) => `Giảm ${pctTxt(p)} sát thương nhận vào trong 15 giây` },
    { id: 'linhkhi', kind: 'buff', name: 'Linh Khí Hộ Thể', icon: '🌿', unlock: 15, cd: 90, dur: 60, power: (lv) => 0.2 + 0.02 * (lv - 1), desc: (p) => `Tăng ${pctTxt(p)} máu tối đa trong 60 giây và hồi ngay ${pctTxt(p)} máu` },
    { id: 'hoalong', kind: 'atk', name: 'Hỏa Long Thiên Giáng', icon: '☄️', unlock: 22, cd: 16, pierceAll: true, hits: 2, power: (lv) => 2.2 + 0.25 * (lv - 1), desc: (p) => `Thiên thạch rơi 2 lần, mỗi lần ${pctTxt(p)} sát thương, bỏ qua giáp` },
    { id: 'hoiphuc', kind: 'def', heal: true, name: 'Hồi Phục Thuật', icon: '✨', unlock: 30, cd: 35, power: (lv) => 0.3 + 0.03 * (lv - 1), desc: (p) => `Hồi ngay ${pctTxt(p)} máu tối đa` },
    { id: 'huyenluc', kind: 'buff', name: 'Huyền Lực Bộc Phát', icon: '🔮', unlock: 40, cd: 120, dur: 60, power: (lv) => 0.2 + 0.025 * (lv - 1), desc: (p) => `Tăng ${pctTxt(p)} tấn công phép trong 60 giây` },
  ],
};
const KIND_NAME = { atk: 'Tấn công', def: 'Phòng thủ', buff: 'Buff' };
const skillsOf = (cls) => SKILLS[cls] || SKILLS.kiem;
const skillById = (cls, id) => skillsOf(cls).find((s) => s.id === id);
// Nhân vật cũ: cấp điểm kỹ năng bù (1 điểm mỗi cấp), tự học kỹ năng đã đủ cấp mở khóa.
function ensureSkills(c) {
  c.skills ??= {}; c.skillCd ??= {}; c.fx ??= {};
  c.fx.buffs ??= {};
  if (c.skillPoints == null) c.skillPoints = Math.max(0, c.level - 1);
  for (const sk of skillsOf(c.cls)) if (c.level >= sk.unlock && !c.skills[sk.id]) c.skills[sk.id] = 1;
}
// Hiệu ứng đang có lên chỉ số (buff, né, giảm sát thương).
function skillMods(c, now = Date.now()) {
  const m = { atk: 0, crit: 0, hp: 0, dodge: 0, red: 0, def: 0, critMul: 0 };
  const b = c.fx?.buffs || {};
  for (const sk of skillsOf(c.cls)) {
    if (!(b[sk.id] > now)) continue;
    const p = sk.power(c.skills?.[sk.id] || 1);
    if (sk.id === 'chieny' || sk.id === 'huyenluc') m.atk += p;
    else if (sk.id === 'bavuong') m.def += p;
    else if (sk.id === 'cuongphong') m.critMul += p;
    else if (sk.id === 'ungnhan') m.crit += p;
    else if (sk.id === 'linhkhi') m.hp += p;
    else if (sk.id === 'aoanh') m.dodge += p;
    else if (sk.id === 'banggiap') m.red += p;
  }
  return m;
}
// Nhận một đòn: né, giảm sát thương, khiên hấp thụ.
function takeHit(c, s, raw, now = Date.now()) {
  if (s.dodge && Math.random() < s.dodge) return { taken: 0, dodged: true, absorbed: 0 };
  let dmg = Math.round(raw * (1 - (s.red || 0)));
  let absorbed = 0;
  const sh = c.fx?.shield;
  if (sh && sh.hp > 0 && sh.until > now) { absorbed = Math.min(sh.hp, dmg); sh.hp -= absorbed; dmg -= absorbed; }
  c.hp -= dmg;
  return { taken: dmg, dodged: false, absorbed };
}
// Kỹ năng tấn công đã sẵn sàng: tung ở đầu trận / đợt đánh.
const armedList = (c, now = Date.now()) => { const a = c.fx?.armed; return (Array.isArray(a) ? a : a ? [a] : []).filter((x) => x.until > now); };
function useArmed(c, s, foe, now = Date.now()) {
  const list = armedList(c, now);
  if (!list.length) return null;
  c.fx.armed = null;
  const hits = [], names = [], ids = [];
  let icon = '';
  for (const a of list) {
    const sk = skillById(c.cls, a.id); if (!sk) continue;
    const p = sk.power(c.skills?.[sk.id] || 1);
    for (let i = 0; i < (sk.hits || 1); i++) {
      const crit = Math.random() < s.crit;
      const base = s.atk * p - (sk.pierceAll ? 0 : foe.def * 0.5 * (1 - s.pierce));
      hits.push({ d: Math.round(Math.max(1, base) * rand(0.9, 1.1) * (crit ? s.critMul : 1)), name: sk.name, icon: sk.icon });
    }
    names.push(sk.name); ids.push(sk.id); icon ||= sk.icon;
  }
  if (!hits.length) return null;
  return { id: ids[0], ids, name: names.join(' + '), icon, hits: hits.map((h) => h.d), detail: hits };
}

const MAX_LEVEL = 100;
// Bí cảnh: rơi đồ nhiều hơn, dễ ra đồ hiếm, đồ rơi ra là Di vật (+15% chỉ số).
const SPECIAL_DROP = 2.5, SPECIAL_BOOST = 1.2, RELIC_BONUS = 0.15;
const isSpecial = (ti) => !!TOWNS[ti]?.special;
// Số chặng đi đường: vào/ra bí cảnh luôn 1 chặng.
const legs = (a, b) => (isSpecial(a) || isSpecial(b) ? 1 : Math.abs(a - b));
const travelCost = (a, b, guard) => {
  const d = legs(a, b);
  return d * 10 + (guard?.costPerLeg || 0) * d + (isSpecial(b) ? TOWNS[b].fee : 0);
};
// Đánh dấu đồ rơi ở bí cảnh thành Di vật.
function makeRelic(it) {
  it.relic = true;
  it.name = 'Di vật ' + it.name;
  for (const k of ['atk', 'def', 'hp']) if (it[k]) it[k] = Math.round(it[k] * (1 + RELIC_BONUS));
  if (it.crit) it.crit = +(it.crit * (1 + RELIC_BONUS)).toFixed(4);
  it.price = Math.round(it.price * 1.5);
  return it;
}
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

function monster(townIdx, mIdx, tier = 0) {
  const [name, lv] = TOWNS[townIdx].monsters[mIdx];
  const boss = name.includes('Boss');
  const T = boss ? BOSS_TIERS[tier] || BOSS_TIERS[0] : null;
  return {
    id: `${townIdx}-${mIdx}`, name, lv, boss, tier: boss ? T.id : undefined, tierName: boss ? T.name : undefined,
    hp: Math.round((25 + lv * 20 + lv * lv * 1.6) * (boss ? T.hp : 1)),
    atk: Math.round((5 + lv * 4 + lv * lv * 0.05) * (boss ? T.atk : 1)),
    def: Math.round(lv * 1.7 * (boss ? T.def : 1)),
    xp: Math.round((12 + lv * lv * 1.3 + lv * 6) * (boss ? T.reward : 1)),
    gold: Math.round((4 + lv * 2.5) * (boss ? T.reward * 1.3 : 1)),
  };
}

function newCharacter(name, cls) {
  return {
    name, cls, level: 1, xp: 0, gold: 200, hp: 1, statPoints: 0, str: 0, vit: 0,
    weapon: 0, armor: 0, caravan: 0, potions: { nho: 3, lon: 0 },
    equip: { weapon: null, armor: null, helm: null, boots: null, ring: null, amulet: null }, bag: [], chest: [],
    town: 'donglac', cargo: {}, cargoCost: {}, travel: null,
    kills: 0, deaths: 0, tradeProfit: 0, bossKills: 0,
    lastRegen: Date.now(), lastHunt: 0, log: [],
  };
}

function stats(c) {
  const k = CLASSES[c.cls] || CLASSES.kiem;
  const w = WEAPONS[c.weapon] || WEAPONS[0], a = ARMORS[c.armor] || ARMORS[0];
  const gx = gearTotals(c);
  const sb = setBonus(c), sm = 1 + (sb ? sb.pct : 0);
  const fx = skillMods(c);
  return {
    maxHp: Math.round((100 + c.level * 22 + c.vit * 12 + a.hp + gx.hp) * k.hp * sm * (1 + fx.hp)),
    atk: Math.round((8 + c.level * 3 + c.str * 2.5 + w.atk + gx.atk) * k.atk * sm * (1 + fx.atk)),
    def: Math.round((2 + c.level * 1.1 + c.vit * 0.8 + a.def + gx.def) * k.def * sm * (1 + fx.def)),
    crit: Math.min(0.85, k.crit + gx.crit + (sb ? sb.crit : 0) + fx.crit), critMul: (k.critMul || 1.8) + fx.critMul, steal: k.steal, regen: k.regen,
    dodge: Math.min(0.75, fx.dodge), red: Math.min(0.8, fx.red),
    set: sb,
    range: k.range || 0, pierce: k.pierce || 0,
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

// ---------- Sự kiện hoạt động ----------
const EVENT_TYPES = {
  xp: { name: 'Nhân đôi kinh nghiệm', icon: '✨', desc: 'Kinh nghiệm x2 khi đánh quái và buôn bán', mult: 2 },
  drop: { name: 'Săn báu vật', icon: '💎', desc: 'Rơi đồ và đá x2, dễ ra đồ hiếm hơn; boss rơi đồ tốt hơn', mult: 2 },
  gold: { name: 'Mưa vàng', icon: '💰', desc: 'Vàng nhặt được khi đánh quái x2', mult: 2 },
};
// Lịch tự động mỗi ngày theo giờ Việt Nam (UTC+7).
const EVENT_SCHEDULE = [
  { type: 'gold', from: 8, to: 10 }, { type: 'xp', from: 11, to: 13 }, { type: 'drop', from: 13, to: 15 },
  { type: 'gold', from: 17, to: 19 }, { type: 'xp', from: 19, to: 21 }, { type: 'drop', from: 21, to: 23 },
];
const VN_OFFSET = 7 * 3600_000, DAY = 86_400_000;
function scheduledEvents(now = Date.now(), days = 2) {
  const day0 = Math.floor((now + VN_OFFSET) / DAY) * DAY - VN_OFFSET;
  const out = [];
  for (let d = 0; d < days; d++) for (const e of EVENT_SCHEDULE) {
    const T = EVENT_TYPES[e.type];
    out.push({ type: e.type, name: T.name, icon: T.icon, mult: T.mult, start: day0 + d * DAY + e.from * 3600_000, until: day0 + d * DAY + e.to * 3600_000, auto: true });
  }
  return out;
}
function activeEvents(settings, now = Date.now()) {
  const list = [];
  if (settings.autoEvents !== false) list.push(...scheduledEvents(now, 1).filter((e) => e.start <= now && now < e.until));
  for (const e of settings.events || []) if (e.until > now) list.push({ icon: EVENT_TYPES[e.type]?.icon, ...e });
  if (settings.eventUntil > now) list.push({ type: 'xp', icon: '✨', name: settings.eventName || EVENT_TYPES.xp.name, mult: settings.eventXp, until: settings.eventUntil });
  return list;
}
function upcomingEvents(settings, now = Date.now(), n = 4) {
  if (settings.autoEvents === false) return [];
  return scheduledEvents(now, 2).filter((e) => e.start > now).slice(0, n);
}
function eventMul(settings, type) {
  return activeEvents(settings).filter((e) => e.type === type).reduce((m, e) => Math.max(m, e.mult || 1), 1);
}
function xpMul(settings) { return settings.xpRate * eventMul(settings, 'xp'); }
function goldMul(settings) { return settings.goldRate * eventMul(settings, 'gold'); }
function dropMul(settings) { return eventMul(settings, 'drop'); }

// ---------- Giả kim: đá khảm, tinh thạch ----------
const GEM_TYPES = {
  hong: { name: 'Hồng ngọc', stat: 'atk', label: 'tấn công', color: '#ff4a5a' },
  lam: { name: 'Lam ngọc', stat: 'def', label: 'phòng thủ', color: '#4da3ff' },
  luc: { name: 'Lục ngọc', stat: 'hp', label: 'máu', color: '#3fcf6a' },
  hoang: { name: 'Hoàng ngọc', stat: 'crit', label: 'chí mạng', color: '#ffc72a' },
};
const GEM_IDS = Object.keys(GEM_TYPES), GEM_MAX = 6;
const SOCKETS = [0, 0, 1, 2, 3, 3, 3]; // số lỗ khảm theo bậc đồ
function gemValue(type, lv) {
  const g = Math.pow(1.9, lv - 1);
  return { atk: Math.round(6 * g), def: Math.round(4 * g), hp: Math.round(40 * g), crit: +(0.004 * Math.pow(1.6, lv - 1)).toFixed(4) }[GEM_TYPES[type].stat];
}
const gemKey = (type, lv) => `${type}:${lv}`;
const parseGem = (k) => { const [type, lv] = String(k).split(':'); return { type, lv: +lv }; };
// Đá rơi: quái thường 6%, boss 2–5 viên (cấp cao hơn theo bậc boss).
function rollGems(foe, mul = 1) {
  const out = [];
  const pick = () => GEM_IDS[Math.floor(Math.random() * GEM_IDS.length)];
  if (foe.boss) {
    const n = 2 + (foe.tier || 0);
    for (let i = 0; i < n * (mul > 1 ? 2 : 1); i++) out.push(gemKey(pick(), 1 + Math.floor(Math.random() * (1 + Math.ceil((foe.tier || 0) / 2)))));
  } else if (foe.rank === 'leader') { for (let i = 0; i < 1 + Math.floor(Math.random() * 2); i++) out.push(gemKey(pick(), 1 + Math.floor(Math.random() * 2))); }
  else if (Math.random() < (foe.rank === 'elite' ? 0.25 : 0.06) * mul) out.push(gemKey(pick(), 1));
  return out;
}
const FUSE_RATE = [1, 0.9, 0.8, 0.65, 0.5, 0.35]; // tỉ lệ ghép 3 món bậc r thành bậc r+1
const fuseCost = (r) => 100 * (r + 1) * (r + 1);
const reforgeCost = (it) => ({ gold: Math.round(30 * (it.rarity + 1) * (1 + it.lv / 10)), tinh: it.rarity + 1 });
const dismantleGain = (it) => (it.rarity + 1) * (1 + Math.floor((it.lv || 1) / 15));
const gemFuseCost = (lv) => 50 * lv * lv;
const unsocketCost = (lv) => 30 * lv;

// Cộng kinh nghiệm, trả về danh sách cấp vừa đạt được.
function gainXp(c, amount) {
  const ups = [];
  if (c.level >= MAX_LEVEL) return ups;
  c.xp += Math.max(0, Math.round(amount));
  while (c.level < MAX_LEVEL && c.xp >= xpToNext(c.level)) {
    c.xp -= xpToNext(c.level);
    c.level += 1;
    c.statPoints += 3;
    if (c.skillPoints != null) c.skillPoints += 1;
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
// Đánh boss theo từng đợt (tối đa 6 hiệp). Máu boss lưu trong bs.hp, đánh nhiều đợt mới hạ được.
// Boss có tuyệt chiêu mỗi 4 hiệp (x2,2) và nổi giận khi dưới 30% máu (+30% sức đánh).
const BOSS_BOUT_ROUNDS = 6;
function bossBout(c, foe, bs, rounds = BOSS_BOUT_ROUNDS) {
  const s = stats(c);
  if (bs.hp == null) { bs.maxHp = foe.hp; bs.hp = foe.hp; bs.turn = 0; }
  const lines = [];
  const opening = bs.hp >= bs.maxHp; // đánh trước từ xa chỉ được ở lần mở màn
  const ranged = c.cls === 'cung' ? '🏹 Bắn từ xa, ' : c.cls === 'dao' ? '🔮 Phép từ xa, ' : '';
  const used = useArmed(c, s, foe);
  if (used) for (const h of used.detail) { bs.hp = Math.max(0, bs.hp - h.d); lines.push(`${h.icon} ${h.name} gây ${h.d} sát thương.`); }
  let r = 0;
  while (r < rounds && bs.hp > 0 && c.hp > 0) {
    r++;
    const crit = Math.random() < s.crit;
    const dmg = Math.round(Math.max(1, s.atk - foe.def * 0.5 * (1 - s.pierce)) * rand(0.85, 1.15) * (crit ? s.critMul : 1));
    bs.hp = Math.max(0, bs.hp - dmg);
    if (s.steal) c.hp = Math.min(s.maxHp, c.hp + dmg * s.steal);
    const far = r <= (opening ? s.range : Math.min(1, s.range)); // đánh xa: mỗi đợt giãn khoảng cách được 1 hiệp
    if (lines.length < 8 && (r <= 3 || crit)) lines.push(`${crit ? '💥 Chí mạng! ' : ''}${far ? ranged : 'Bạn '}gây ${dmg} sát thương.`);
    if (bs.hp <= 0 || far) continue;
    bs.turn = (bs.turn || 0) + 1;
    const skill = bs.turn % 4 === 0, enraged = bs.hp < bs.maxHp * 0.3;
    const hit = takeHit(c, s, Math.max(1, foe.atk * (enraged ? 1.3 : 1) * (skill ? 2.2 : 1) - s.def * 0.6) * rand(0.85, 1.15));
    const taken = hit.taken;
    if (hit.dodged) { if (lines.length < 8) lines.push(`💨 Né được đòn của ${foe.name.replace(' (Boss)', '')}.`); }
    else if (skill && lines.length < 8) lines.push(`💢 ${foe.name.replace(' (Boss)', '')} tung tuyệt chiêu${enraged ? ' (nổi giận)' : ''}, đánh trả ${taken}${hit.absorbed ? ` (khiên đỡ ${hit.absorbed})` : ''}.`);
    else if (lines.length < 8 && r <= 3) lines.push(`${foe.name.replace(' (Boss)', '')}${enraged ? ' nổi giận' : ''} đánh trả ${taken}${hit.absorbed ? ` (khiên đỡ ${hit.absorbed})` : ''}.`);
  }
  if (c.hp < 0) c.hp = 0;
  return { win: bs.hp <= 0 && c.hp > 0, dead: c.hp <= 0, rounds: r, lines: lines.slice(0, 8 + (used ? used.hits.length : 0)), range: opening ? s.range : Math.min(1, s.range), skill: used ? used.id : null, skills: used ? used.ids : [] };
}

// Ước tính tỉ lệ hạ được boss (có uống bình máu giữa các đợt như chế độ tự săn), dùng để hiện trên nút boss.
function estimateBoss(c0, foe, bs0, sims = 24) {
  let wins = 0;
  for (let k = 0; k < sims; k++) {
    const c = JSON.parse(JSON.stringify(c0)), bs = { ...bs0 };
    const pots = { ...(c.potions || {}) };
    let won = false;
    for (let b = 0; b < 400; b++) {
      const mx = stats(c).maxHp;
      if (c.hp < mx * 0.35) { const p = pots.nho > 0 ? 'nho' : pots.lon > 0 ? 'lon' : null; if (p) { pots[p]--; c.hp = Math.min(mx, c.hp + mx * POTIONS[p].heal); } }
      const r = bossBout(c, foe, bs);
      if (r.win) { won = true; break; }
      if (r.dead) break;
    }
    if (won) wins++;
  }
  return wins / sims;
}

function fight(c, foe, bonusPower = 0) {
  const s = stats(c);
  const atk = s.atk * (1 + bonusPower);
  let fhp = foe.hp;
  const lines = [];
  let rounds = 0;
  const ranged = c.cls === 'cung' ? '🏹 Bắn từ xa, ' : c.cls === 'dao' ? '🔮 Phép từ xa, ' : '';
  const maxRounds = foe.boss ? 150 : 40; // boss nhiều máu: cho đánh đủ lâu thay vì xử thua khi hết lượt
  const used = useArmed(c, s, foe);
  if (used) for (const h of used.detail) { fhp -= h.d; lines.push(`${h.icon} ${h.name} gây ${h.d} sát thương.`); }
  while (fhp > 0 && c.hp > 0 && rounds < maxRounds) {
    rounds++;
    const crit = Math.random() < s.crit;
    let dmg = Math.max(1, atk - foe.def * 0.5 * (1 - s.pierce)) * rand(0.85, 1.15) * (crit ? s.critMul : 1);
    dmg = Math.round(dmg);
    fhp -= dmg;
    if (s.steal) c.hp = Math.min(s.maxHp, c.hp + dmg * s.steal);
    const far = rounds <= s.range; // quái chưa áp sát: không đánh trả được
    if (rounds <= 3 || crit) lines.push(`${crit ? '💥 Chí mạng! ' : ''}${far ? ranged : 'Bạn '}gây ${dmg} sát thương.`);
    if (fhp <= 0 || far) continue;
    const hit = takeHit(c, s, Math.max(1, foe.atk - s.def * 0.6) * rand(0.85, 1.15));
    if (rounds <= 3) lines.push(hit.dodged ? `💨 Né được đòn của ${foe.name}.` : `${foe.name} đánh trả ${hit.taken}${hit.absorbed ? ` (khiên đỡ ${hit.absorbed})` : ''}.`);
  }
  const win = fhp <= 0 && c.hp > 0;
  if (c.hp < 0) c.hp = 0;
  return { win, rounds, lines: lines.slice(0, used ? 6 + used.hits.length : 6), range: s.range, skill: used ? used.id : null, skills: used ? used.ids : [] };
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
  SET_BONUS, SET_FULL, SET_HALF, setBonus,
  LOOT_ACTIONS, defaultLootRules, itemPower, lootDecision, planLoot, sortItems,
  ELITE_RANKS, ELITE_COUNT, rankMonster, rollElites,
  SPECIAL_DROP, SPECIAL_BOOST, RELIC_BONUS, isSpecial, legs, travelCost, makeRelic,
  STAR_MAX, STAR_PCT, STAR_SAFE, STAR_RATE, STAR_WARD_MUL, starMul, itemStats, starCost,
  SKILLS, SKILL_MAX, KIND_NAME, skillsOf, skillById, ensureSkills, skillMods, armedList,
  EVENT_TYPES, EVENT_SCHEDULE, scheduledEvents, activeEvents, upcomingEvents, eventMul, goldMul, dropMul,
  GEM_TYPES, GEM_IDS, GEM_MAX, SOCKETS, gemValue, gemKey, parseGem, rollGems, FUSE_RATE, fuseCost, reforgeCost, dismantleGain, gemFuseCost, unsocketCost,
  RARITIES, SLOTS, SLOT_IDS, BAG_SIZE, CHEST_SIZE, makeItem, rollDrop, rollDrops, rollRarity, ensureGear, gearTotals,
  CLASS_SLOTS, MON_ICONS, BOSS_RESPAWN_MS, classItemName, BOSS_TIERS, rollBoss, bossBout, estimateBoss, BOSS_BOUT_ROUNDS,
  CLASSES, GOODS, TOWNS, WEAPONS, ARMORS, CARAVANS, GUARDS, POTIONS, MAX_LEVEL, HUNT_COOLDOWN_MS,
  DEFAULT_SETTINGS, rand, clamp, xpToNext, townIndex, monster, newCharacter, stats, cargoCount,
  addLog, regen, xpMul, gainXp, fight, die,
};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.TLGame = api;
})(typeof self !== 'undefined' ? self : this);
