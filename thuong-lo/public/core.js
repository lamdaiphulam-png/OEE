// Luật vận hành game (chợ, đi đường, đánh quái, mua bán) dùng chung cho máy chủ và bản chơi một người trong trình duyệt.
(function (root) {
'use strict';

function createCore({ G, db, save, chatPost, fail, online = () => 1, onTravel = () => {} }) {
const int = (v, min = 0, max = 1e12) => {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n) || n < min || n > max) fail('Số không hợp lệ');
  return n;
};
const notTraveling = (c) => { if (c.travel) fail('Đoàn buôn đang trên đường, chưa làm được việc này'); };

// ---------- Chợ ----------
function ensureMarket() {
  for (const t of G.TOWNS) {
    db.market[t.id] ??= {};
    for (const g of Object.keys(G.GOODS)) db.market[t.id][g] ??= 1;
  }
}

function nearestSellerDist(good, ti) {
  let best = 9;
  G.TOWNS.forEach((t, i) => { if (t.sells.includes(good)) best = Math.min(best, Math.abs(i - ti)); });
  return best;
}
function prices(townId) {
  const ti = G.townIndex(townId), t = G.TOWNS[ti];
  if (t.special) return []; // bí cảnh không có chợ
  return Object.entries(G.GOODS).map(([id, g]) => {
    const m = db.market[townId][id];
    const d = nearestSellerDist(id, ti);
    const sellsHere = t.sells.includes(id), wanted = t.wants.includes(id);
    const sellMul = sellsHere ? 0.5 : wanted ? 1.2 + 0.12 * d : 0.85 + 0.05 * d;
    return {
      id, name: g.name, wanted, sellsHere,
      buy: sellsHere ? Math.max(1, Math.round(g.base * 0.6 * m)) : null,
      sell: Math.max(1, Math.round(g.base * sellMul * m)),
    };
  });
}
// Giá trôi dần về mức gốc và dao động ngẫu nhiên (gọi mỗi phút).
function driftMarket() {
  for (const t of G.TOWNS) for (const g of Object.keys(G.GOODS)) {
    const m = db.market[t.id][g];
    db.market[t.id][g] = G.clamp(m + (1 - m) * 0.08 + G.rand(-0.04, 0.04), 0.55, 1.6);
  }
}

// ---------- Trạng thái nhân vật ----------
function resolveTravel(c) {
  if (!c.travel || c.travel.arriveAt > Date.now()) return;
  const tr = c.travel;
  c.travel = null;
  c.town = tr.to;
  const to = G.TOWNS[G.townIndex(tr.to)], from = G.TOWNS[G.townIndex(tr.from)];
  const dist = G.legs(G.townIndex(tr.to), G.townIndex(tr.from));
  const guard = G.GUARDS[tr.guard] || G.GUARDS[0];
  const hasCargo = G.cargoCount(c) > 0;
  const safe = G.isSpecial(G.townIndex(tr.to)) || G.isSpecial(G.townIndex(tr.from)); // đường vào bí cảnh không có cướp
  const chance = hasCargo && !safe ? Math.min(0.7, (0.08 + 0.04 * dist) * (1 - guard.cut) * db.settings.banditRate) : 0;
  if (Math.random() < chance) {
    const lv = Math.max(to.minLv, from.minLv) + 3;
    const foe = { name: 'Toán cướp đường', lv, hp: Math.round(40 + lv * 24 + lv * lv * 1.6), atk: Math.round(5 + lv * 4 + lv * lv * 0.05), def: Math.round(lv * 1.5) };
    G.regen(c);
    if (c.hp < 1) c.hp = 1;
    const r = G.fight(c, foe, guard.power);
    if (r.win) {
      const xp = Math.round((20 + lv * lv) * G.xpMul(db.settings));
      const gold = Math.round((10 + lv * 5) * G.goldMul(db.settings));
      c.gold += gold;
      G.addLog(c, `⚔️ Bị cướp chặn đường gần ${to.name} nhưng bạn đã đánh lui! +${xp} KN, +${gold} vàng.`, 'good');
      G.gainXp(c, xp);
    } else {
      const lost = [];
      for (const [g, n] of Object.entries(c.cargo)) {
        const k = Math.ceil(n * 0.4);
        if (!k) continue;
        c.cargoCost[g] = (c.cargoCost[g] || 0) * ((n - k) / n);
        c.cargo[g] = n - k;
        if (!c.cargo[g]) { delete c.cargo[g]; delete c.cargoCost[g]; }
        lost.push(`${k} ${G.GOODS[g].name}`);
      }
      c.hp = 1;
      G.addLog(c, `🏴 Toán cướp cướp mất ${lost.join(', ')} trên đường tới ${to.name}.`, 'bad');
    }
  } else {
    G.addLog(c, `🐫 Đoàn buôn đã tới ${to.name} an toàn.`, 'good');
  }
}

// Quái Tinh anh / Thủ lĩnh của thành đang đứng: con nào hết thời gian chờ thì sinh lại chỗ khác.
function ensureElites(c) {
  const ti = G.townIndex(c.town);
  c.elites ??= {};
  let list = c.elites[c.town];
  const now = Date.now();
  if (!list || list.length !== Object.values(G.ELITE_COUNT).reduce((a, b) => a + b, 0)) list = c.elites[c.town] = G.rollElites(ti);
  list.forEach((e, i) => { if (e.deadUntil && e.deadUntil <= now) list[i] = { ...G.rollElites(ti).find((x) => x.rank === e.rank), id: e.id }; });
  return list;
}

function ensureBoss(c) {
  const ti = G.townIndex(c.town);
  const mi = G.TOWNS[ti].monsters.findIndex(([n]) => n.includes('Boss'));
  if (mi < 0) return null;
  const id = `${ti}-${mi}`;
  c.bosses ??= {};
  delete c.bossCd;
  let b = c.bosses[id];
  if (!b || (b.deadUntil && b.deadUntil <= Date.now())) {
    b = c.bosses[id] = G.rollBoss(ti);
    const T = G.BOSS_TIERS[b.tier];
    if (b.tier >= 2) G.addLog(c, `⚠️ Boss [${T.name}] ${G.TOWNS[ti].monsters[mi][0].replace(' (Boss)', '')} vừa xuất hiện quanh ${G.TOWNS[ti].name}!`, 'good');
  }
  return b;
}

function touch(user) {
  const c = user.char;
  G.ensureGear(c);
  G.ensureSkills(c);
  c.lootRules ??= G.defaultLootRules();
  resolveTravel(c);
  if (!c.travel) { ensureBoss(c); ensureElites(c); }
  G.regen(c);
  user.lastSeen = Date.now();
}

function shopView(c) {
  // Lò rèn bán đồ Thường quanh cấp của người chơi; đồ mua vào túi.
  const near = (list) => list.map((it, i) => ({ ...it, i, canBuy: c.level >= it.lv })).slice(1).filter((it) => it.lv <= c.level + 8).slice(-4);
  return {
    weapons: near(G.WEAPONS).map((it) => ({ ...it, name: G.classItemName('weapon', c.cls, it.lv + 2) })),
    armors: near(G.ARMORS).map((it) => ({ ...it, name: G.classItemName('armor', c.cls, it.lv + 2) })),
    caravans: G.CARAVANS.map((it, i) => ({ ...it, i })).filter((it) => it.i >= c.caravan && it.i <= c.caravan + 2),
    potions: Object.entries(G.POTIONS).map(([id, p]) => ({ id, ...p })),
    innCost: c.level * 4,
  };
}

function publicSettings() {
  const s = db.settings;
  const events = G.activeEvents(s).map((e) => ({ type: e.type, name: e.name, icon: e.icon, mult: e.mult, until: e.until, auto: !!e.auto }));
  const upcoming = G.upcomingEvents(s).map((e) => ({ type: e.type, name: e.name, icon: e.icon, mult: e.mult, start: e.start, until: e.until }));
  return { motd: s.motd, xpRate: s.xpRate, goldRate: s.goldRate, travelSecondsPerLeg: s.travelSecondsPerLeg, events, upcoming, autoEvents: s.autoEvents !== false };
}

function stateFor(user) {
  touch(user);
  const c = user.char;
  const ti = G.townIndex(c.town), t = G.TOWNS[ti];
  const s = G.stats(c);
  return {
    me: {
      username: user.username, role: user.role, ...c, hp: Math.floor(c.hp), stats: s,
      xpNext: G.xpToNext(c.level), cargoCount: G.cargoCount(c), className: G.CLASSES[c.cls]?.name,
      weaponName: c.equip.weapon?.name || 'Tay không', armorName: c.equip.armor?.name || 'Áo vải', caravanName: G.CARAVANS[c.caravan].name,
      huntReadyIn: Math.max(0, c.lastHunt + G.HUNT_COOLDOWN_MS - Date.now()),
    },
    town: {
      ...t, index: ti,
      monsters: t.monsters.map((_, i) => G.monster(ti, i)),
      market: prices(c.town),
    },
    towns: G.TOWNS.map((x, i) => ({ id: x.id, name: x.name, minLv: x.minLv, index: i, desc: x.desc, special: !!x.special, fee: x.fee || 0 })),
    guards: G.GUARDS, shop: shopView(c), settings: publicSettings(),
    online: online(), now: Date.now(), maxLevel: G.MAX_LEVEL,
    announcements: db.announcements.slice(0, 3),
  };
}

// ---------- Lệnh của người chơi ----------
const actions = {};

// ----- Hành trang: mặc, tháo, bán, rương -----
const findIn = (list, id) => { const i = list.findIndex((x) => x.id === id); if (i < 0) fail('Không tìm thấy món đồ'); return i; };
actions.equip = (user, body) => {
  const c = user.char; touch(user);
  const i = findIn(c.bag, String(body.id));
  const it = c.bag[i];
  if (c.level < it.lv) fail(`Cần cấp ${it.lv} để dùng món này`);
  if (it.cls && it.cls !== c.cls) fail(`Chỉ ${G.CLASSES[it.cls].name} mới dùng được món này`);
  const old = c.equip[it.slot];
  c.bag.splice(i, 1);
  if (old) c.bag.splice(i, 0, old);
  c.equip[it.slot] = it;
  c.hp = Math.min(c.hp, G.stats(c).maxHp);
  save();
  return { state: stateFor(user) };
};
actions.unequip = (user, body) => {
  const c = user.char; touch(user);
  const slot = String(body.slot);
  if (!(slot in c.equip) || !c.equip[slot]) fail('Ô này đang trống');
  if (c.bag.length >= G.BAG_SIZE) fail('Túi đồ đã đầy');
  c.bag.push(c.equip[slot]); c.equip[slot] = null;
  c.hp = Math.min(c.hp, G.stats(c).maxHp);
  save();
  return { state: stateFor(user) };
};
actions.sellitem = (user, body) => {
  const c = user.char; touch(user);
  let sold = [];
  if (body.maxRarity !== undefined) {
    const r = int(body.maxRarity, 0, 4);
    sold = c.bag.filter((x) => x.rarity <= r && !x.locked);
    c.bag = c.bag.filter((x) => !(x.rarity <= r && !x.locked));
  } else {
    const i = findIn(c.bag, String(body.id));
    sold = c.bag.splice(i, 1);
  }
  if (!sold.length) fail('Không có món nào để bán');
  const gold = sold.reduce((a, x) => a + x.price, 0);
  c.gold += gold;
  G.addLog(c, `💰 Bán ${sold.length} món đồ được ${gold} vàng.`, 'good');
  save();
  return { state: stateFor(user), gold, count: sold.length };
};
actions.lockitem = (user, body) => {
  const c = user.char; touch(user);
  const list = [...c.bag, ...c.chest, ...Object.values(c.equip).filter(Boolean)];
  const it = list.find((x) => x.id === String(body.id)); if (!it) fail('Không tìm thấy món đồ');
  it.locked = !it.locked;
  save();
  return { state: stateFor(user) };
};
// ----- Kỹ năng -----
actions.skill = (user, body) => {
  const c = user.char; touch(user); notTraveling(c);
  const sk = G.skillById(c.cls, String(body.id));
  if (!sk) fail('Kỹ năng không thuộc nghề của bạn');
  const lv = c.skills[sk.id] || 0;
  if (!lv) fail(`Cần cấp ${sk.unlock} để mở ${sk.name}`);
  const now = Date.now();
  if ((c.skillCd[sk.id] || 0) > now) fail(`${sk.name} đang hồi, còn ${Math.ceil((c.skillCd[sk.id] - now) / 1000)} giây`);
  const p = sk.power(lv);
  c.skillCd[sk.id] = now + sk.cd * 1000;
  if (sk.kind === 'atk') c.fx.armed = [...G.armedList(c, now).filter((a) => a.id !== sk.id), { id: sk.id, until: now + 30_000 }];
  else if (sk.heal) { const mx = G.stats(c).maxHp; c.hp = Math.min(mx, c.hp + mx * p); }
  else if (sk.id === 'thietbich') c.fx.shield = { hp: Math.round(G.stats(c).maxHp * p), until: now + sk.dur * 1000 };
  else {
    c.fx.buffs[sk.id] = now + sk.dur * 1000;
    if (sk.id === 'linhkhi') { const mx = G.stats(c).maxHp; c.hp = Math.min(mx, c.hp + mx * p); }
  }
  save();
  return { state: stateFor(user), cast: { id: sk.id, kind: sk.kind, name: sk.name } };
};
actions.skillup = (user, body) => {
  const c = user.char; touch(user);
  const sk = G.skillById(c.cls, String(body.id));
  if (!sk) fail('Kỹ năng không thuộc nghề của bạn');
  if (!c.skills[sk.id]) fail(`Cần cấp ${sk.unlock} để mở ${sk.name}`);
  if (c.skills[sk.id] >= G.SKILL_MAX) fail('Kỹ năng đã đạt cấp tối đa');
  if (!(c.skillPoints > 0)) fail('Không còn điểm kỹ năng (mỗi lần lên cấp được 1 điểm)');
  c.skillPoints--; c.skills[sk.id]++;
  save();
  return { state: stateFor(user) };
};

// ----- Tự động xử lý đồ, dọn dẹp kho -----
// Áp dụng luật cho các món trong túi; trả số món đã bán / tách.
function applyRules(c) {
  c.mats ??= { tinh: 0 }; c.gems ??= {};
  let gold = 0, tinh = 0, sold = 0, split = 0;
  const plan = G.planLoot(c, c.bag);
  c.bag = c.bag.filter((it) => {
    const dec = plan.get(it.id).act;
    if (dec === 'keep') return true;
    for (const k of it.gems || []) c.gems[k] = (c.gems[k] || 0) + 1;
    if (dec === 'sell') { gold += it.price; sold++; } else { tinh += G.dismantleGain(it); split++; }
    return false;
  });
  c.gold += gold; c.mats.tinh = (c.mats.tinh || 0) + tinh;
  if (sold || split) G.addLog(c, `🧹 Dọn túi: bán ${sold} món (+${gold} vàng), tách ${split} món (+${tinh} Tinh thạch).`, 'good');
  return { count: sold + split, sold, split, gold, tinh };
}
actions.lootrules = (user, body) => {
  const c = user.char; touch(user);
  const R = c.lootRules || G.defaultLootRules();
  if (Array.isArray(body.byRarity)) {
    if (body.byRarity.length !== 7 || body.byRarity.some((x) => !G.LOOT_ACTIONS.includes(x))) fail('Luật không hợp lệ');
    R.byRarity = body.byRarity.slice();
  }
  if (body.keepRelic !== undefined) R.keepRelic = !!body.keepRelic;
  if (body.keepBetter !== undefined) R.keepBetter = !!body.keepBetter;
  c.lootRules = R;
  save();
  return { state: stateFor(user) };
};
actions.tidy = (user, body) => {
  const c = user.char; touch(user);
  let res = { count: 0, sold: 0, split: 0, gold: 0, tinh: 0 };
  if (body.apply) res = applyRules(c);
  G.sortItems(c.bag); G.sortItems(c.chest);
  save();
  return { state: stateFor(user), ...res };
};

// ----- Giả kim thuật -----
const anyItem = (c, id) => {
  for (const [where, list] of [['bag', c.bag], ['chest', c.chest]]) { const i = list.findIndex((x) => x.id === id); if (i >= 0) return { it: list[i], where, list, i }; }
  for (const [slot, it] of Object.entries(c.equip)) if (it && it.id === id) return { it, where: 'equip', slot };
  fail('Không tìm thấy món đồ');
};
const alch = (c) => { c.gems ??= {}; c.mats ??= { tinh: 0 }; };
const returnGems = (c, it) => { for (const k of it.gems || []) c.gems[k] = (c.gems[k] || 0) + 1; };
const pay = (c, gold) => { if (c.gold < gold) fail(`Cần ${gold} vàng`); c.gold -= gold; };

// Tăng sao: tốn vàng và Tinh thạch; thất bại từ +5 tụt 1 sao trừ khi dùng bùa bảo hộ.
actions.star = (user, body) => {
  const c = user.char; touch(user); alch(c);
  const { it } = anyItem(c, String(body.id));
  const st = it.star || 0;
  if (st >= G.STAR_MAX) fail(`Đã đạt +${G.STAR_MAX} sao tối đa`);
  const cost = G.starCost(it), ward = !!body.ward;
  const tinh = cost.tinh * (ward ? G.STAR_WARD_MUL : 1);
  if ((c.mats.tinh || 0) < tinh) fail(`Cần ${tinh} Tinh thạch (phân giải đồ để có)`);
  pay(c, cost.gold); c.mats.tinh -= tinh;
  const ok = Math.random() < G.STAR_RATE[st];
  let dropped = false;
  if (ok) {
    it.star = st + 1;
    G.addLog(c, `⭐ Tăng sao thành công: ${it.name} +${it.star}.`, 'good');
    if (it.star >= 7) chatPost('Hệ thống', `⭐ ${c.name} tăng sao ${it.name} lên +${it.star}!`, 'system');
  } else if (st >= G.STAR_SAFE && !ward) {
    it.star = st - 1; dropped = true;
    G.addLog(c, `💔 Tăng sao thất bại, ${it.name} tụt xuống +${it.star}.`, 'bad');
  } else {
    G.addLog(c, `💔 Tăng sao thất bại, ${it.name} giữ nguyên +${st}${ward && st >= G.STAR_SAFE ? ' (bùa bảo hộ)' : ''}.`, 'bad');
  }
  it.price = Math.round((it.basePrice ??= it.price) * (1 + 0.25 * (it.star || 0)));
  c.hp = Math.min(c.hp, G.stats(c).maxHp);
  save();
  return { state: stateFor(user), ok, star: it.star || 0, dropped };
};

// Tẩy đồ: luyện lại toàn bộ chỉ số ngẫu nhiên, giữ tên, bậc, đá khảm.
actions.reforge = (user, body) => {
  const c = user.char; touch(user); alch(c);
  const { it } = anyItem(c, String(body.id));
  const cost = G.reforgeCost(it);
  if ((c.mats.tinh || 0) < cost.tinh) fail(`Cần ${cost.tinh} Tinh thạch (phân giải đồ để có)`);
  pay(c, cost.gold); c.mats.tinh -= cost.tinh;
  const before = { atk: it.atk, def: it.def, hp: it.hp, crit: it.crit };
  const fresh = G.makeItem(it.slot, it.lv + 2, it.rarity, null, it.cls || null);
  Object.assign(it, { atk: fresh.atk, def: fresh.def, hp: fresh.hp, crit: fresh.crit });
  c.hp = Math.min(c.hp, G.stats(c).maxHp);
  G.addLog(c, `⚗️ Tẩy luyện ${it.name}.`);
  save();
  return { state: stateFor(user), before, after: { atk: it.atk, def: it.def, hp: it.hp, crit: it.crit } };
};

// Phân giải: rã đồ trong túi thành Tinh thạch (đá khảm được trả lại).
actions.dismantle = (user, body) => {
  const c = user.char; touch(user); alch(c);
  let list;
  if (body.maxRarity !== undefined) { const r = int(body.maxRarity, 0, 6); list = c.bag.filter((x) => x.rarity <= r && !x.locked); }
  else { const ids = (Array.isArray(body.ids) ? body.ids : [body.id]).map(String); list = c.bag.filter((x) => ids.includes(x.id)); if (list.some((x) => x.locked)) fail('Có món đã khóa'); }
  if (!list.length) fail('Không có món nào để phân giải');
  const gain = list.reduce((a, x) => a + G.dismantleGain(x), 0);
  for (const x of list) returnGems(c, x);
  c.bag = c.bag.filter((x) => !list.includes(x));
  c.mats.tinh = (c.mats.tinh || 0) + gain;
  G.addLog(c, `⚗️ Phân giải ${list.length} món, nhận ${gain} Tinh thạch.`, 'good');
  save();
  return { state: stateFor(user), gain, count: list.length };
};

// Ghép đồ: 3 món cùng bậc trong túi thành 1 món bậc cao hơn; thất bại mất 1 món ngẫu nhiên.
actions.fuse = (user, body) => {
  const c = user.char; touch(user); alch(c);
  const ids = [...new Set((body.ids || []).map(String))];
  if (ids.length !== 3) fail('Chọn đúng 3 món trong túi');
  const items = ids.map((id) => { const x = c.bag.find((y) => y.id === id); if (!x) fail('Món đồ phải nằm trong túi'); return x; });
  const r = items[0].rarity;
  if (items.some((x) => x.rarity !== r)) fail('3 món phải cùng bậc');
  if (items.some((x) => x.locked)) fail('Có món đã khóa');
  if (r >= 6) fail('Thần thoại là bậc cao nhất');
  pay(c, G.fuseCost(r));
  const ok = Math.random() < G.FUSE_RATE[r];
  if (ok) {
    for (const x of items) returnGems(c, x);
    c.bag = c.bag.filter((x) => !items.includes(x));
    const lv = Math.round(items.reduce((a, x) => a + x.lv, 0) / 3);
    const slot = items[Math.floor(Math.random() * 3)].slot;
    const res = G.makeItem(slot, lv + 2, r + 1, null, c.cls);
    c.bag.push(res);
    G.addLog(c, `⚗️ Ghép đồ thành công: [${G.RARITIES[r + 1].name}] ${res.name}!`, 'good');
    if (r + 1 >= 4) chatPost('Hệ thống', `⚗️ ${c.name} ghép thành công [${G.RARITIES[r + 1].name}] ${res.name}!`, 'system');
    save();
    return { state: stateFor(user), ok: true, item: res };
  }
  const lost = items[Math.floor(Math.random() * 3)];
  returnGems(c, lost);
  c.bag = c.bag.filter((x) => x !== lost);
  G.addLog(c, `⚗️ Ghép đồ thất bại, mất ${lost.name}.`, 'bad');
  save();
  return { state: stateFor(user), ok: false, lost };
};

// Ghép đá: 3 viên cùng loại, cùng cấp thành 1 viên cấp cao hơn.
actions.gemfuse = (user, body) => {
  const c = user.char; touch(user); alch(c);
  const type = String(body.type), lv = int(body.lv, 1, G.GEM_MAX - 1);
  if (!G.GEM_TYPES[type]) fail('Loại đá không hợp lệ');
  const k = G.gemKey(type, lv), times = int(body.times ?? 1, 1, 999);
  const n = Math.min(times, Math.floor((c.gems[k] || 0) / 3));
  if (!n) fail('Cần 3 viên cùng loại, cùng cấp');
  pay(c, G.gemFuseCost(lv) * n);
  c.gems[k] -= 3 * n; c.gems[G.gemKey(type, lv + 1)] = (c.gems[G.gemKey(type, lv + 1)] || 0) + n;
  G.addLog(c, `💠 Ghép ${n} viên ${G.GEM_TYPES[type].name} cấp ${lv + 1}.`, 'good');
  save();
  return { state: stateFor(user), made: n };
};

// Khảm đá vào lỗ trống của trang bị; gỡ đá tốn vàng, đá trả về kho.
actions.socket = (user, body) => {
  const c = user.char; touch(user); alch(c);
  const { it } = anyItem(c, String(body.id));
  const k = String(body.gem), g = G.parseGem(k);
  if (!G.GEM_TYPES[g.type] || !(g.lv >= 1)) fail('Đá không hợp lệ');
  if (!(c.gems[k] > 0)) fail('Không còn viên đá này');
  it.gems ??= [];
  if (it.gems.length >= G.SOCKETS[it.rarity]) fail(G.SOCKETS[it.rarity] ? 'Món đồ đã hết lỗ khảm' : 'Đồ từ bậc Hiếm (xanh dương) trở lên mới có lỗ khảm');
  c.gems[k]--; it.gems.push(k);
  G.addLog(c, `💠 Khảm ${G.GEM_TYPES[g.type].name} cấp ${g.lv} vào ${it.name}.`);
  save();
  return { state: stateFor(user) };
};
actions.unsocket = (user, body) => {
  const c = user.char; touch(user); alch(c);
  const { it } = anyItem(c, String(body.id));
  const idx = int(body.idx, 0, 5);
  const k = (it.gems || [])[idx]; if (!k) fail('Lỗ này đang trống');
  pay(c, G.unsocketCost(G.parseGem(k).lv));
  it.gems.splice(idx, 1); c.gems[k] = (c.gems[k] || 0) + 1;
  c.hp = Math.min(c.hp, G.stats(c).maxHp);
  save();
  return { state: stateFor(user) };
};

actions.chest = (user, body) => {
  const c = user.char; touch(user); notTraveling(c);
  if (body.op === 'put') {
    if (c.chest.length >= G.CHEST_SIZE) fail('Rương kho đã đầy');
    const i = findIn(c.bag, String(body.id)); c.chest.push(c.bag.splice(i, 1)[0]);
  } else if (body.op === 'take') {
    if (c.bag.length >= G.BAG_SIZE) fail('Túi đồ đã đầy');
    const i = findIn(c.chest, String(body.id)); c.bag.push(c.chest.splice(i, 1)[0]);
  } else fail('Lệnh không hợp lệ');
  save();
  return { state: stateFor(user) };
};

actions.hunt = (user, body, key) => {
  const u = user, c = u.char;
  touch(u); notTraveling(c);
  const now = Date.now();
  if (now - c.lastHunt < G.HUNT_COOLDOWN_MS) fail('Đang hồi sức, chờ chút');
  const ti = G.townIndex(c.town);
  const [tIdx, mIdx] = String(body.monster || '').split('-').map(Number);
  if (tIdx !== ti || !G.TOWNS[ti].monsters[mIdx]) fail('Quái này không ở đây');
  const s = G.stats(c);
  if (body.autoPotion && c.hp < s.maxHp * 0.35) {
    const p = c.potions.nho > 0 ? 'nho' : c.potions.lon > 0 ? 'lon' : null;
    if (p) { c.potions[p]--; c.hp = Math.min(s.maxHp, c.hp + s.maxHp * G.POTIONS[p].heal); }
  }
  if (c.hp < s.maxHp * 0.05) fail('Máu quá thấp! Uống bình máu hoặc nghỉ ở quán trọ');
  const isBoss = G.TOWNS[ti].monsters[mIdx][0].includes('Boss');
  const bs = isBoss ? ensureBoss(c) : null;
  if (bs && bs.deadUntil > now) fail(`${G.TOWNS[ti].monsters[mIdx][0].replace(' (Boss)', '')} chưa hồi sinh, còn ${Math.ceil((bs.deadUntil - now) / 1000)} giây`);
  let el = null;
  if (body.elite && !isBoss) {
    el = ensureElites(c).find((e) => e.id === String(body.elite));
    if (!el || el.mi !== mIdx) fail('Không tìm thấy quái này');
    if (el.deadUntil > now) fail('Quái này chưa hồi sinh');
  }
  const foe = el ? G.rankMonster(G.monster(ti, mIdx), el.rank) : G.monster(ti, mIdx, bs ? bs.tier : 0);
  c.lastHunt = now;
  if (bs && bs.hp != null && bs.lastHit && now - bs.lastHit > 10_000) bs.hp = Math.min(bs.maxHp, Math.round(bs.hp + bs.maxHp * 0.01 * ((now - bs.lastHit - 10_000) / 1000)));
  const r = bs ? G.bossBout(c, foe, bs) : G.fight(c, foe);
  if (bs) bs.lastHit = now;
  const out = { win: r.win, lines: r.lines, foe: foe.name, range: r.range, skill: r.skill, skills: r.skills };
  if (bs) { out.bossHp = bs.hp; out.bossMax = bs.maxHp; out.bossTier = bs.tier; }
  if (r.win) {
    const lvGap = c.level - foe.lv;
    const penalty = lvGap > 5 ? Math.max(0.1, 1 - (lvGap - 5) * 0.15) : 1;
    const xp = Math.round(foe.xp * G.xpMul(db.settings) * penalty * G.rand(0.9, 1.1));
    const gold = Math.round(foe.gold * G.goldMul(db.settings) * G.rand(0.7, 1.3));
    c.gold += gold; c.kills++;
    out.xp = xp; out.gold = gold;
    if (Math.random() < 0.1 * db.settings.dropRate) { c.potions.nho++; out.drop = G.POTIONS.nho.name; }
    if (foe.boss && Math.random() < 0.25 * db.settings.dropRate) { c.potions.lon++; out.drop = G.POTIONS.lon.name; }
    out.items = [];
    const sp = G.isSpecial(ti);
    const dm = G.dropMul(db.settings) * (sp ? G.SPECIAL_DROP : 1);
    c.gems ??= {}; c.mats ??= { tinh: 0 };
    out.gems = G.rollGems(foe, dm);
    for (const k of out.gems) c.gems[k] = (c.gems[k] || 0) + 1;
    for (const raw of G.rollDrops(foe, db.settings.dropRate * dm, c.cls, sp ? G.SPECIAL_BOOST : dm > 1 ? 0.6 : 0)) {
      const item = sp ? G.makeRelic(raw) : raw;
      const rn = G.RARITIES[item.rarity].name;
      const dec = G.lootDecision(c, item);
      if (dec !== 'keep') {
        if (dec === 'sell') { c.gold += item.price; out.autoGold = (out.autoGold || 0) + item.price; }
        else { const gn = G.dismantleGain(item); c.mats.tinh = (c.mats.tinh || 0) + gn; out.autoTinh = (out.autoTinh || 0) + gn; }
        out.items.push({ ...item, auto: dec });
        continue;
      }
      if (c.bag.length >= G.BAG_SIZE) { const r = applyRules(c); out.tidied = (out.tidied || 0) + r.count; }
      if (c.bag.length < G.BAG_SIZE) {
        c.bag.push(item); out.items.push(item);
        G.addLog(c, `🎁 Nhặt được [${rn}] ${item.name}.`, item.rarity >= 2 ? 'good' : 'info');
        if (item.rarity >= 3) chatPost('Hệ thống', `✨ ${c.name} nhặt được [${rn}] ${item.name} từ ${foe.name}!`, 'system');
      } else {
        c.gold += item.price; out.items.push({ ...item, autoSold: true });
        G.addLog(c, `🎒 Túi đầy: bán luôn [${rn}] ${item.name} được ${item.price} vàng.`, 'bad');
      }
    }
    out.item = out.items[0];
    if (bs) { bs.deadUntil = now + G.BOSS_RESPAWN_MS; out.bossTier = bs.tier; }
    if (el) { el.deadUntil = now + G.ELITE_RANKS[el.rank].respawn; out.rank = el.rank; }
    const ups = G.gainXp(c, xp);
    out.levelUp = ups.length ? c.level : 0;
    if (foe.boss) { c.bossKills++; chatPost('Hệ thống', `🐉 ${c.name} đã hạ gục Boss [${foe.tierName}] ${foe.name.replace(' (Boss)', '')}!`, 'system'); }
    if (ups.some((l) => l % 10 === 0)) chatPost('Hệ thống', `🌟 ${c.name} đã đạt cấp ${c.level}!`, 'system');
  } else if (!bs || r.dead) {
    out.death = G.die(c);
  } else {
    out.partial = true; // boss chưa gục: đánh tiếp đợt sau
  }
  save();
  return { result: out, state: stateFor(u) };
};

actions.potion = (user, body, key) => {
  const c = user.char; touch(user);
  const p = G.POTIONS[body.type]; if (!p) fail('Không có loại bình này');
  if (!(c.potions[body.type] > 0)) fail(`Hết ${p.name}`);
  const s = G.stats(c);
  if (c.hp >= s.maxHp) fail('Máu đang đầy');
  c.potions[body.type]--;
  c.hp = Math.min(s.maxHp, c.hp + s.maxHp * p.heal);
  save();
  return { state: stateFor(user) };
};

actions.inn = (user, body, key) => {
  const c = user.char; touch(user); notTraveling(c);
  const cost = c.level * 4;
  if (c.gold < cost) fail('Không đủ vàng thuê phòng');
  c.gold -= cost; c.hp = G.stats(c).maxHp;
  G.addLog(c, `🛏️ Nghỉ ở quán trọ (${cost} vàng). Máu đầy.`);
  save();
  return { state: stateFor(user) };
};

actions.stat = (user, body, key) => {
  const c = user.char; touch(user);
  if (!['str', 'vit'].includes(body.stat)) fail('Chỉ số không hợp lệ');
  const n = int(body.n ?? 1, 1, 1000);
  if (c.statPoints < n) fail('Không đủ điểm tiềm năng');
  c.statPoints -= n; c[body.stat] += n;
  save();
  return { state: stateFor(user) };
};

actions.shop = (user, body, key) => {
  const c = user.char; touch(user); notTraveling(c);
  const kind = body.kind;
  if (kind === 'potion') {
    const p = G.POTIONS[body.id]; if (!p) fail('Không có hàng này');
    const qty = int(body.qty ?? 1, 1, 999);
    if (c.gold < p.price * qty) fail('Không đủ vàng');
    c.gold -= p.price * qty; c.potions[body.id] = (c.potions[body.id] || 0) + qty;
    G.addLog(c, `Mua ${qty} ${p.name}.`);
  } else if (kind === 'weapon' || kind === 'armor') {
    const list = kind === 'weapon' ? G.WEAPONS : G.ARMORS;
    const i = int(body.i, 1, list.length - 1);
    const it = list[i];
    if (c.level < it.lv) fail(`Cần cấp ${it.lv}`);
    if (c.gold < it.price) fail('Không đủ vàng');
    if (c.bag.length >= G.BAG_SIZE) fail('Túi đồ đã đầy');
    c.gold -= it.price;
    const item = G.makeItem(kind, it.lv + 2, 0, kind === 'weapon' ? { atk: it.atk } : { def: it.def, hp: it.hp }, c.cls);
    c.bag.push(item);
    G.addLog(c, `🛒 Mua ${item.name} (${it.price} vàng), đã cho vào túi. Mở Hành trang để mặc.`, 'good');
  } else {
    if (kind !== 'caravan') fail('Không có hàng này');
    const i = int(body.i, 0, G.CARAVANS.length - 1);
    const it = G.CARAVANS[i];
    if (i <= c.caravan) fail('Bạn đã có phương tiện tốt hơn hoặc bằng');
    const refund = Math.floor(G.CARAVANS[c.caravan].price * 0.3);
    const cost = it.price - refund;
    if (c.gold < cost) fail('Không đủ vàng');
    c.gold -= cost; c.caravan = i;
    G.addLog(c, `🛒 Mua ${it.name} (${cost} vàng, đã trừ ${refund} vàng bán lại cái cũ).`, 'good');
  }
  save();
  return { state: stateFor(user) };
};

actions.market = (user, body, key) => {
  const c = user.char; touch(user); notTraveling(c);
  const g = body.good; if (!G.GOODS[g]) fail('Không có mặt hàng này');
  const qty = int(body.qty, 1, 10000);
  if (G.TOWNS[G.townIndex(c.town)].special) fail('Bí cảnh không có chợ');
  const p = prices(c.town).find((x) => x.id === g);
  const m = db.market[c.town];
  if (body.side === 'buy') {
    if (!p.buy) fail('Thành này không bán mặt hàng đó');
    const s = G.stats(c);
    if (G.cargoCount(c) + qty > s.capacity) fail(`Đoàn buôn chỉ chở được ${s.capacity} kiện`);
    const cost = p.buy * qty;
    if (c.gold < cost) fail('Không đủ vàng');
    c.gold -= cost;
    c.cargo[g] = (c.cargo[g] || 0) + qty;
    c.cargoCost[g] = (c.cargoCost[g] || 0) + cost;
    m[g] = Math.min(1.6, m[g] + 0.004 * qty);
    G.addLog(c, `📦 Mua ${qty} ${p.name} giá ${p.buy}/kiện.`);
  } else if (body.side === 'sell') {
    const have = c.cargo[g] || 0;
    if (have < qty) fail('Không đủ hàng để bán');
    const avg = (c.cargoCost[g] || 0) / have;
    const revenue = p.sell * qty;
    const profit = Math.round(revenue - avg * qty);
    c.gold += revenue;
    c.cargo[g] = have - qty;
    c.cargoCost[g] = (c.cargoCost[g] || 0) - avg * qty;
    if (!c.cargo[g]) { delete c.cargo[g]; delete c.cargoCost[g]; }
    m[g] = Math.max(0.55, m[g] - 0.004 * qty);
    let xp = 0;
    if (profit > 0) {
      c.tradeProfit += profit;
      xp = Math.round(profit * 0.8 * db.settings.tradeXpRate * G.xpMul(db.settings));
      G.gainXp(c, xp);
    }
    G.addLog(c, `💰 Bán ${qty} ${p.name} được ${revenue} vàng (${profit >= 0 ? 'lãi' : 'lỗ'} ${Math.abs(profit)}${xp ? `, +${xp} KN` : ''}).`, profit >= 0 ? 'good' : 'bad');
  } else fail('Lệnh không hợp lệ');
  save();
  return { state: stateFor(user) };
};

actions.travel = (user, body, key) => {
  const c = user.char; touch(user); notTraveling(c);
  const to = G.townIndex(body.to), from = G.townIndex(c.town);
  if (to < 0) fail('Không có thành này');
  if (to === from) fail('Bạn đang ở đây rồi');
  const t = G.TOWNS[to];
  if (c.level < t.minLv) fail(`Cần cấp ${t.minLv} để tới ${t.name}`);
  const guardIdx = int(body.guard ?? 0, 0, G.GUARDS.length - 1);
  const dist = G.legs(to, from);
  const cost = G.travelCost(from, to, G.GUARDS[guardIdx]);
  if (c.gold < cost) fail(`Cần ${cost} vàng cho lộ phí`);
  c.gold -= cost;
  const now = Date.now();
  onTravel(key);
  c.travel = { from: c.town, to: t.id, departAt: now, arriveAt: now + dist * db.settings.travelSecondsPerLeg * 1000, guard: guardIdx };
  G.addLog(c, t.special ? `✨ Mở cửa ${t.name} (phí vào ${t.fee} vàng).` : `🐪 Khởi hành tới ${t.name} (${dist} chặng, lộ phí ${cost} vàng, ${G.GUARDS[guardIdx].name.toLowerCase()}).`);
  save();
  return { state: stateFor(user) };
};

ensureMarket();
return { ensureMarket, prices, driftMarket, touch, stateFor, actions, int };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { createCore };
else root.TLCore = { createCore };
})(typeof self !== 'undefined' ? self : this);
