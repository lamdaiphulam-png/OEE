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
  const dist = Math.abs(G.townIndex(tr.to) - G.townIndex(tr.from));
  const guard = G.GUARDS[tr.guard] || G.GUARDS[0];
  const hasCargo = G.cargoCount(c) > 0;
  const chance = hasCargo ? Math.min(0.7, (0.08 + 0.04 * dist) * (1 - guard.cut) * db.settings.banditRate) : 0;
  if (Math.random() < chance) {
    const lv = Math.max(to.minLv, from.minLv) + 3;
    const foe = { name: 'Toán cướp đường', lv, hp: Math.round(40 + lv * 24 + lv * lv * 1.6), atk: Math.round(5 + lv * 4 + lv * lv * 0.05), def: Math.round(lv * 1.5) };
    G.regen(c);
    if (c.hp < 1) c.hp = 1;
    const r = G.fight(c, foe, guard.power);
    if (r.win) {
      const xp = Math.round((20 + lv * lv) * G.xpMul(db.settings));
      const gold = Math.round((10 + lv * 5) * db.settings.goldRate);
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

function touch(user) {
  const c = user.char;
  resolveTravel(c);
  G.regen(c);
  user.lastSeen = Date.now();
}

function shopView(c) {
  const next = (list, cur) => list.map((it, i) => ({ ...it, i, owned: i === cur, canBuy: i > cur && c.level >= it.lv }))
    .filter((it) => it.i >= cur && it.i <= cur + 3);
  return {
    weapons: next(G.WEAPONS, c.weapon), armors: next(G.ARMORS, c.armor),
    caravans: G.CARAVANS.map((it, i) => ({ ...it, i })).filter((it) => it.i >= c.caravan && it.i <= c.caravan + 2),
    potions: Object.entries(G.POTIONS).map(([id, p]) => ({ id, ...p })),
    innCost: c.level * 4,
  };
}

function publicSettings() {
  const s = db.settings;
  const event = s.eventUntil > Date.now() ? { name: s.eventName, until: s.eventUntil, xp: s.eventXp } : null;
  return { motd: s.motd, xpRate: s.xpRate, goldRate: s.goldRate, travelSecondsPerLeg: s.travelSecondsPerLeg, event };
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
      weaponName: G.WEAPONS[c.weapon].name, armorName: G.ARMORS[c.armor].name, caravanName: G.CARAVANS[c.caravan].name,
      huntReadyIn: Math.max(0, c.lastHunt + G.HUNT_COOLDOWN_MS - Date.now()),
    },
    town: {
      ...t, index: ti,
      monsters: t.monsters.map((_, i) => G.monster(ti, i)),
      market: prices(c.town),
    },
    towns: G.TOWNS.map((x, i) => ({ id: x.id, name: x.name, minLv: x.minLv, index: i, desc: x.desc })),
    guards: G.GUARDS, shop: shopView(c), settings: publicSettings(),
    online: online(), now: Date.now(), maxLevel: G.MAX_LEVEL,
    announcements: db.announcements.slice(0, 3),
  };
}

// ---------- Lệnh của người chơi ----------
const actions = {};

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
  c.lastHunt = now;
  const foe = G.monster(ti, mIdx);
  const r = G.fight(c, foe);
  const out = { win: r.win, lines: r.lines, foe: foe.name };
  if (r.win) {
    const lvGap = c.level - foe.lv;
    const penalty = lvGap > 5 ? Math.max(0.1, 1 - (lvGap - 5) * 0.15) : 1;
    const xp = Math.round(foe.xp * G.xpMul(db.settings) * penalty * G.rand(0.9, 1.1));
    const gold = Math.round(foe.gold * db.settings.goldRate * G.rand(0.7, 1.3));
    c.gold += gold; c.kills++;
    out.xp = xp; out.gold = gold;
    if (Math.random() < 0.1 * db.settings.dropRate) { c.potions.nho++; out.drop = G.POTIONS.nho.name; }
    if (foe.boss && Math.random() < 0.25 * db.settings.dropRate) { c.potions.lon++; out.drop = G.POTIONS.lon.name; }
    const ups = G.gainXp(c, xp);
    out.levelUp = ups.length ? c.level : 0;
    if (foe.boss) { c.bossKills++; chatPost('Hệ thống', `🐉 ${c.name} đã hạ gục ${foe.name}!`, 'system'); }
    if (ups.some((l) => l % 10 === 0)) chatPost('Hệ thống', `🌟 ${c.name} đã đạt cấp ${c.level}!`, 'system');
  } else {
    out.death = G.die(c);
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
  } else {
    const map = { weapon: [G.WEAPONS, 'weapon'], armor: [G.ARMORS, 'armor'], caravan: [G.CARAVANS, 'caravan'] }[kind];
    if (!map) fail('Không có hàng này');
    const [list, field] = map;
    const i = int(body.i, 0, list.length - 1);
    const it = list[i];
    if (i <= c[field]) fail('Bạn đã có món tốt hơn hoặc bằng');
    if (it.lv && c.level < it.lv) fail(`Cần cấp ${it.lv}`);
    const refund = Math.floor(list[c[field]].price * 0.3);
    const cost = it.price - refund;
    if (c.gold < cost) fail('Không đủ vàng');
    c.gold -= cost; c[field] = i;
    G.addLog(c, `🛒 Mua ${it.name} (${cost} vàng, đã trừ ${refund} vàng bán lại đồ cũ).`, 'good');
  }
  save();
  return { state: stateFor(user) };
};

actions.market = (user, body, key) => {
  const c = user.char; touch(user); notTraveling(c);
  const g = body.good; if (!G.GOODS[g]) fail('Không có mặt hàng này');
  const qty = int(body.qty, 1, 10000);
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
  const dist = Math.abs(to - from);
  const cost = dist * 10 + G.GUARDS[guardIdx].costPerLeg * dist;
  if (c.gold < cost) fail(`Cần ${cost} vàng cho lộ phí`);
  c.gold -= cost;
  const now = Date.now();
  onTravel(key);
  c.travel = { from: c.town, to: t.id, departAt: now, arriveAt: now + dist * db.settings.travelSecondsPerLeg * 1000, guard: guardIdx };
  G.addLog(c, `🐪 Khởi hành tới ${t.name} (${dist} chặng, lộ phí ${cost} vàng, ${G.GUARDS[guardIdx].name.toLowerCase()}).`);
  save();
  return { state: stateFor(user) };
};

ensureMarket();
return { ensureMarket, prices, driftMarket, touch, stateFor, actions, int };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { createCore };
else root.TLCore = { createCore };
})(typeof self !== 'undefined' ? self : this);
