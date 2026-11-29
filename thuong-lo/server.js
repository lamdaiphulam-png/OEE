// Server game "Thương Lộ Phương Đông": API JSON, đẩy sự kiện realtime (SSE), lưu dữ liệu vào file JSON. Không cần cài thư viện.
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const G = require('./game');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

// ---------- Lưu trữ ----------
fs.mkdirSync(DATA_DIR, { recursive: true });
let db;
try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { db = {}; }
db.users ??= {}; db.sessions ??= {}; db.chat ??= []; db.logs ??= []; db.market ??= {};
db.settings = { ...G.DEFAULT_SETTINGS, ...(db.settings || {}) };
db.announcements ??= [];

let saveTimer = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DB_FILE);
  }, 1500);
}
function saveNow() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  fs.writeFileSync(DB_FILE, JSON.stringify(db));
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { saveNow(); process.exit(0); });

function adminLog(who, text) {
  db.logs.unshift({ t: Date.now(), who, text });
  if (db.logs.length > 500) db.logs.length = 500;
  save();
}

// ---------- Mật khẩu & phiên đăng nhập ----------
function hashPass(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(pw, salt, 64).toString('hex') };
}
function checkPass(pw, rec) {
  const h = crypto.scryptSync(pw, rec.salt, 64);
  return crypto.timingSafeEqual(h, Buffer.from(rec.hash, 'hex'));
}
function newSession(username) {
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions[token] = username.toLowerCase();
  save();
  return token;
}
function endSessions(key) {
  for (const [t, u] of Object.entries(db.sessions)) if (u === key) delete db.sessions[t];
  save();
}

// Tài khoản admin: tạo sẵn khi chạy lần đầu.
(function ensureAdmin() {
  const name = process.env.ADMIN_USER || 'admin';
  const key = name.toLowerCase();
  if (db.users[key]) {
    if (process.env.ADMIN_PASSWORD) db.users[key].pass = hashPass(process.env.ADMIN_PASSWORD);
    db.users[key].role = 'admin';
    return;
  }
  let pw = process.env.ADMIN_PASSWORD;
  if (!pw) {
    pw = crypto.randomBytes(6).toString('base64url');
    fs.writeFileSync(path.join(DATA_DIR, 'admin-password.txt'), `Tài khoản: ${name}\nMật khẩu: ${pw}\n`);
    console.log(`\n*** Đã tạo tài khoản admin "${name}" với mật khẩu: ${pw}  (lưu ở data/admin-password.txt)\n`);
  }
  db.users[key] = { username: name, pass: hashPass(pw), role: 'admin', banned: false, created: Date.now(), lastSeen: 0,
    char: G.newCharacter('Quản Trị', 'kiem') };
  db.users[key].char.hp = G.stats(db.users[key].char).maxHp;
  saveNow();
})();

// ---------- Chợ ----------
function ensureMarket() {
  for (const t of G.TOWNS) {
    db.market[t.id] ??= {};
    for (const g of Object.keys(G.GOODS)) db.market[t.id][g] ??= 1;
  }
}
ensureMarket();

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
// Giá trôi dần về mức gốc và dao động ngẫu nhiên mỗi phút.
setInterval(() => {
  for (const t of G.TOWNS) for (const g of Object.keys(G.GOODS)) {
    const m = db.market[t.id][g];
    db.market[t.id][g] = G.clamp(m + (1 - m) * 0.08 + G.rand(-0.04, 0.04), 0.55, 1.6);
  }
  save();
}, 60_000);

// ---------- Realtime (SSE) ----------
const streams = new Set();
function push(filter, payload) {
  const line = `data: ${JSON.stringify(payload)}\n\n`;
  for (const s of streams) if (!filter || filter(s)) s.res.write(line);
}
function onlineNames() { return [...new Set([...streams].map((s) => s.key))]; }
function pushOnline() { push(null, { type: 'online', n: onlineNames().length }); }

// Vị trí nhân vật trong thế giới 3D, chỉ giữ trong bộ nhớ. Người chơi khác chỉ thấy mã ẩn danh, không thấy tên đăng nhập.
const POS_SECRET = crypto.randomBytes(16).toString('hex');
const positions = new Map();
const pidOf = (key) => crypto.createHash('sha256').update(POS_SECRET + key).digest('hex').slice(0, 12);
const townOf = (key) => db.users[key]?.char.town;
function leaveWorld(key) {
  const p = positions.get(key);
  if (!p) return;
  positions.delete(key);
  push((s) => s.key !== key && townOf(s.key) === p.town, { type: 'leave', pid: p.pid });
}
setInterval(() => push(null, { type: 'ping' }), 25_000);

function chatPost(from, text, kind = 'chat') {
  const msg = { t: Date.now(), from, text: String(text).slice(0, 200), kind };
  db.chat.push(msg);
  if (db.chat.length > 80) db.chat.splice(0, db.chat.length - 80);
  save();
  push(null, { type: 'chat', msg });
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
    online: onlineNames().length, now: Date.now(), maxLevel: G.MAX_LEVEL,
    announcements: db.announcements.slice(0, 3),
  };
}

// ---------- HTTP tiện ích ----------
class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const fail = (msg, code = 400) => { throw new HttpError(code, msg); };

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (ch) => { size += ch.length; if (size > 64 * 1024) { reject(new HttpError(413, 'Dữ liệu quá lớn')); req.destroy(); } else chunks.push(ch); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new HttpError(400, 'JSON không hợp lệ')); }
    });
    req.on('error', reject);
  });
}
function send(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function authUser(req, url) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : url.searchParams.get('token');
  const key = token && db.sessions[token];
  const user = key && db.users[key];
  if (!user) fail('Phiên đăng nhập đã hết, vui lòng đăng nhập lại', 401);
  if (user.banned) fail(`Tài khoản bị khóa: ${user.banReason || 'vi phạm luật'}`, 403);
  if (db.settings.maintenance && user.role !== 'admin') fail('Máy chủ đang bảo trì, quay lại sau nhé!', 503);
  return { user, token, key };
}

const loginHits = new Map();
function rateLimit(ip) {
  const now = Date.now();
  const arr = (loginHits.get(ip) || []).filter((t) => now - t < 60_000);
  arr.push(now); loginHits.set(ip, arr);
  if (arr.length > 15) fail('Thử quá nhiều lần, đợi 1 phút', 429);
}

const int = (v, min = 0, max = 1e12) => {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n) || n < min || n > max) fail('Số không hợp lệ');
  return n;
};
const notTraveling = (c) => { if (c.travel) fail('Đoàn buôn đang trên đường, chưa làm được việc này'); };

// ---------- API người chơi ----------
const routes = {};
const route = (method, p, fn) => { routes[`${method} ${p}`] = fn; };

route('POST', '/api/register', async (req, body) => {
  rateLimit(req.socket.remoteAddress);
  if (!db.settings.registrationOpen) fail('Máy chủ tạm đóng đăng ký');
  const username = String(body.username || '').trim();
  const password = String(body.password || '');
  const name = String(body.name || username).trim().slice(0, 18);
  if (!/^[a-zA-Z0-9_]{3,16}$/.test(username)) fail('Tên đăng nhập 3–16 ký tự, chỉ chữ không dấu, số, gạch dưới');
  if (password.length < 6) fail('Mật khẩu tối thiểu 6 ký tự');
  if (!name) fail('Hãy đặt tên nhân vật');
  if (!G.CLASSES[body.cls]) fail('Chọn hệ phái');
  const key = username.toLowerCase();
  if (db.users[key]) fail('Tên đăng nhập đã có người dùng');
  if (Object.values(db.users).some((u) => u.char.name.toLowerCase() === name.toLowerCase())) fail('Tên nhân vật đã tồn tại');
  const char = G.newCharacter(name, body.cls);
  char.hp = G.stats(char).maxHp;
  G.addLog(char, 'Bạn đặt chân tới Đông Lạc Kinh với 200 vàng và 3 bình máu. Chúc thượng lộ bình an!', 'good');
  db.users[key] = { username, pass: hashPass(password), role: 'player', banned: false, created: Date.now(), lastSeen: Date.now(), char };
  save();
  chatPost('Hệ thống', `Chào mừng tân thương nhân ${name} gia nhập thương lộ!`, 'system');
  return { token: newSession(username) };
});

route('POST', '/api/login', async (req, body) => {
  rateLimit(req.socket.remoteAddress);
  const key = String(body.username || '').trim().toLowerCase();
  const user = db.users[key];
  if (!user || !checkPass(String(body.password || ''), user.pass)) fail('Sai tên đăng nhập hoặc mật khẩu', 401);
  if (user.banned) fail(`Tài khoản bị khóa: ${user.banReason || 'vi phạm luật'}`, 403);
  if (db.settings.maintenance && user.role !== 'admin') fail('Máy chủ đang bảo trì, quay lại sau nhé!', 503);
  return { token: newSession(user.username), role: user.role };
});

route('POST', '/api/logout', async (req, body, a) => { delete db.sessions[a.token]; save(); return { ok: true }; });

// Người chơi tự xóa tài khoản và toàn bộ dữ liệu nhân vật (yêu cầu của Google Play).
route('POST', '/api/delete-account', async (req, body, a) => {
  rateLimit(req.socket.remoteAddress);
  if (!checkPass(String(body.password || ''), a.user.pass)) fail('Sai mật khẩu');
  if (a.user.role === 'admin') fail('Tài khoản admin không tự xóa được');
  const name = a.user.username, charName = a.user.char.name;
  endSessions(a.key);
  delete db.users[a.key];
  db.chat = db.chat.filter((m) => m.from !== charName);
  adminLog('Hệ thống', `${name} tự xóa tài khoản`);
  save();
  return { ok: true };
});

route('GET', '/api/state', async (req, body, a) => stateFor(a.user));

route('POST', '/api/hunt', async (req, body, a) => {
  const u = a.user, c = u.char;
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
});

route('POST', '/api/potion', async (req, body, a) => {
  const c = a.user.char; touch(a.user);
  const p = G.POTIONS[body.type]; if (!p) fail('Không có loại bình này');
  if (!(c.potions[body.type] > 0)) fail(`Hết ${p.name}`);
  const s = G.stats(c);
  if (c.hp >= s.maxHp) fail('Máu đang đầy');
  c.potions[body.type]--;
  c.hp = Math.min(s.maxHp, c.hp + s.maxHp * p.heal);
  save();
  return { state: stateFor(a.user) };
});

route('POST', '/api/inn', async (req, body, a) => {
  const c = a.user.char; touch(a.user); notTraveling(c);
  const cost = c.level * 4;
  if (c.gold < cost) fail('Không đủ vàng thuê phòng');
  c.gold -= cost; c.hp = G.stats(c).maxHp;
  G.addLog(c, `🛏️ Nghỉ ở quán trọ (${cost} vàng). Máu đầy.`);
  save();
  return { state: stateFor(a.user) };
});

route('POST', '/api/stat', async (req, body, a) => {
  const c = a.user.char; touch(a.user);
  if (!['str', 'vit'].includes(body.stat)) fail('Chỉ số không hợp lệ');
  const n = int(body.n ?? 1, 1, 1000);
  if (c.statPoints < n) fail('Không đủ điểm tiềm năng');
  c.statPoints -= n; c[body.stat] += n;
  save();
  return { state: stateFor(a.user) };
});

route('POST', '/api/shop', async (req, body, a) => {
  const c = a.user.char; touch(a.user); notTraveling(c);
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
  return { state: stateFor(a.user) };
});

route('POST', '/api/market', async (req, body, a) => {
  const c = a.user.char; touch(a.user); notTraveling(c);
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
  return { state: stateFor(a.user) };
});

route('POST', '/api/travel', async (req, body, a) => {
  const c = a.user.char; touch(a.user); notTraveling(c);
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
  leaveWorld(a.key);
  c.travel = { from: c.town, to: t.id, departAt: now, arriveAt: now + dist * db.settings.travelSecondsPerLeg * 1000, guard: guardIdx };
  G.addLog(c, `🐪 Khởi hành tới ${t.name} (${dist} chặng, lộ phí ${cost} vàng, ${G.GUARDS[guardIdx].name.toLowerCase()}).`);
  save();
  return { state: stateFor(a.user) };
});

route('POST', '/api/move', async (req, body, a) => {
  const c = a.user.char;
  if (c.travel) { leaveWorld(a.key); return { ok: false }; }
  const now = Date.now();
  const prev = positions.get(a.key);
  if (prev && prev.town === c.town && now - prev.t < 120) return { ok: true };
  const num = (v) => G.clamp(Number(v) || 0, -45, 45);
  const p = { pid: pidOf(a.key), name: c.name, cls: c.cls, level: c.level, town: c.town,
    x: num(body.x), z: num(body.z), ry: Number(body.ry) || 0, t: now };
  if (prev && prev.town !== c.town) leaveWorld(a.key);
  positions.set(a.key, p);
  push((s) => s.key !== a.key && townOf(s.key) === c.town, { type: 'pos', p });
  return { ok: true };
});

route('GET', '/api/world', async (req, body, a) => {
  const town = a.user.char.town, now = Date.now();
  const players = [...positions.entries()]
    .filter(([k, p]) => k !== a.key && p.town === town && now - p.t < 180_000)
    .map(([, p]) => p);
  return { players };
});

route('GET', '/api/health', async () => ({ ok: true, players: Object.keys(db.users).length, online: onlineNames().length }));

route('GET', '/api/leaderboard', async () => {
  const list = Object.values(db.users).filter((u) => u.role !== 'admin' && !u.banned);
  const pick = (u) => ({ name: u.char.name, cls: G.CLASSES[u.char.cls]?.name, level: u.char.level, gold: u.char.gold,
    profit: u.char.tradeProfit, kills: u.char.kills });
  return {
    level: [...list].sort((x, y) => y.char.level - x.char.level || y.char.xp - x.char.xp).slice(0, 15).map(pick),
    rich: [...list].sort((x, y) => y.char.gold - x.char.gold).slice(0, 15).map(pick),
    trader: [...list].sort((x, y) => y.char.tradeProfit - x.char.tradeProfit).slice(0, 15).map(pick),
  };
});

const lastChat = new Map();
route('GET', '/api/chat', async () => ({ messages: db.chat.slice(-50) }));
route('POST', '/api/chat', async (req, body, a) => {
  const text = String(body.text || '').trim();
  if (!text) fail('Tin nhắn trống');
  if (a.user.muted) fail('Bạn đang bị cấm chat');
  if (Date.now() - (lastChat.get(a.key) || 0) < 1500) fail('Gõ chậm thôi nhé');
  lastChat.set(a.key, Date.now());
  chatPost(a.user.char.name, text, a.user.role === 'admin' ? 'admin' : 'chat');
  return { ok: true };
});

// ---------- API admin ----------
function needAdmin(a) { if (a.user.role !== 'admin') fail('Chỉ admin mới làm được', 403); }
function playerView(u) {
  const c = u.char;
  return { username: u.username, role: u.role, banned: u.banned, banReason: u.banReason || '', muted: !!u.muted,
    created: u.created, lastSeen: u.lastSeen, online: onlineNames().includes(u.username.toLowerCase()),
    name: c.name, cls: c.cls, className: G.CLASSES[c.cls]?.name, level: c.level, xp: c.xp, gold: c.gold,
    town: c.town, kills: c.kills, deaths: c.deaths, tradeProfit: c.tradeProfit, weapon: c.weapon, armor: c.armor,
    caravan: c.caravan, potions: c.potions, cargo: c.cargo, travel: c.travel };
}

route('GET', '/api/admin/overview', async (req, body, a) => {
  needAdmin(a);
  const users = Object.values(db.users);
  const day = Date.now() - 86_400_000;
  return {
    players: users.length, online: onlineNames().length, onlineNames: onlineNames(),
    activeToday: users.filter((u) => u.lastSeen > day).length,
    newToday: users.filter((u) => u.created > day).length,
    banned: users.filter((u) => u.banned).length,
    totalGold: users.reduce((s, u) => s + u.char.gold, 0),
    avgLevel: users.length ? +(users.reduce((s, u) => s + u.char.level, 0) / users.length).toFixed(1) : 0,
    byTown: G.TOWNS.map((t) => ({ name: t.name, n: users.filter((u) => u.char.town === t.id).length })),
    settings: db.settings, towns: G.TOWNS.map((t) => ({ id: t.id, name: t.name })),
    goods: G.GOODS, market: db.market,
  };
});

route('GET', '/api/admin/players', async (req, body, a, url) => {
  needAdmin(a);
  const q = (url.searchParams.get('q') || '').toLowerCase();
  const list = Object.values(db.users)
    .filter((u) => !q || u.username.toLowerCase().includes(q) || u.char.name.toLowerCase().includes(q))
    .sort((x, y) => y.lastSeen - x.lastSeen).slice(0, 200).map(playerView);
  return { players: list };
});

route('POST', '/api/admin/player', async (req, body, a) => {
  needAdmin(a);
  const key = String(body.username || '').toLowerCase();
  const u = db.users[key]; if (!u) fail('Không tìm thấy người chơi', 404);
  const c = u.char;
  const who = a.user.username;
  const notify = () => push((s) => s.key === key, { type: 'refresh', text: 'Admin vừa cập nhật nhân vật của bạn.' });
  let msg;
  switch (body.action) {
    case 'gold': { const n = int(body.value, -1e9, 1e9); c.gold = Math.max(0, c.gold + n); msg = `${n >= 0 ? 'tặng' : 'trừ'} ${Math.abs(n)} vàng`; break; }
    case 'xp': { const n = int(body.value, 0, 1e9); G.gainXp(c, n); msg = `tặng ${n} kinh nghiệm`; break; }
    case 'level': {
      const n = int(body.value, 1, G.MAX_LEVEL);
      c.statPoints = Math.max(0, c.statPoints + (n - c.level) * 3); c.level = n; c.xp = 0; c.hp = G.stats(c).maxHp;
      msg = `đặt cấp ${n}`; break;
    }
    case 'potions': { const n = int(body.value, 0, 9999); c.potions.nho += n; c.potions.lon += Math.floor(n / 5); msg = `tặng ${n} bình máu nhỏ, ${Math.floor(n / 5)} đại hoàn đan`; break; }
    case 'heal': c.hp = G.stats(c).maxHp; msg = 'hồi đầy máu'; break;
    case 'teleport': {
      if (G.townIndex(body.value) < 0) fail('Thành không hợp lệ');
      c.travel = null; c.town = body.value; msg = `dịch chuyển tới ${G.TOWNS[G.townIndex(body.value)].name}`; break;
    }
    case 'ban':
      if (u.role === 'admin') fail('Không thể khóa admin');
      u.banned = true; u.banReason = String(body.value || 'Vi phạm luật chơi').slice(0, 120); endSessions(key);
      push((s) => s.key === key, { type: 'kick', reason: `Tài khoản bị khóa: ${u.banReason}` });
      msg = `khóa tài khoản (${u.banReason})`; break;
    case 'unban': u.banned = false; u.banReason = ''; msg = 'mở khóa tài khoản'; break;
    case 'mute': u.muted = true; msg = 'cấm chat'; break;
    case 'unmute': u.muted = false; msg = 'bỏ cấm chat'; break;
    case 'kick':
      endSessions(key); push((s) => s.key === key, { type: 'kick', reason: 'Bạn đã bị admin mời ra khỏi máy chủ.' });
      msg = 'đá khỏi máy chủ'; break;
    case 'reset': {
      const fresh = G.newCharacter(c.name, c.cls); fresh.hp = G.stats(fresh).maxHp; u.char = fresh;
      msg = 'làm lại nhân vật từ đầu'; break;
    }
    case 'password': {
      const pw = String(body.value || ''); if (pw.length < 6) fail('Mật khẩu tối thiểu 6 ký tự');
      u.pass = hashPass(pw); endSessions(key); msg = 'đặt lại mật khẩu'; break;
    }
    case 'role': {
      if (!['admin', 'player'].includes(body.value)) fail('Vai trò không hợp lệ');
      if (key === a.key) fail('Không tự đổi vai trò của chính mình');
      u.role = body.value; msg = `đổi vai trò thành ${body.value}`; break;
    }
    case 'delete':
      if (u.role === 'admin') fail('Không thể xóa admin');
      endSessions(key); push((s) => s.key === key, { type: 'kick', reason: 'Tài khoản đã bị xóa.' });
      delete db.users[key]; msg = 'xóa tài khoản'; break;
    default: fail('Lệnh không hợp lệ');
  }
  if (db.users[key] && !['ban', 'kick', 'delete'].includes(body.action)) {
    G.addLog(u.char, `🛡️ Admin đã ${msg}.`, 'info');
    notify();
  }
  adminLog(who, `${u.username}: ${msg}`);
  save();
  return { ok: true, message: `Đã ${msg} cho ${u.username}`, player: db.users[key] ? playerView(db.users[key]) : null };
});

route('POST', '/api/admin/settings', async (req, body, a) => {
  needAdmin(a);
  const s = db.settings;
  const num = (k, min, max) => { if (body[k] !== undefined) { const v = Number(body[k]); if (!(v >= min && v <= max)) fail(`${k} phải trong khoảng ${min}–${max}`); s[k] = v; } };
  num('xpRate', 0.1, 50); num('goldRate', 0.1, 50); num('dropRate', 0, 20); num('tradeXpRate', 0, 20);
  num('travelSecondsPerLeg', 1, 600); num('banditRate', 0, 5);
  if (body.maintenance !== undefined) s.maintenance = !!body.maintenance;
  if (body.registrationOpen !== undefined) s.registrationOpen = !!body.registrationOpen;
  if (body.motd !== undefined) s.motd = String(body.motd).slice(0, 300);
  if (s.maintenance) push((st) => db.users[st.key]?.role !== 'admin', { type: 'kick', reason: 'Máy chủ bắt đầu bảo trì.' });
  adminLog(a.user.username, `cập nhật cài đặt: ${JSON.stringify(body)}`);
  save();
  push(null, { type: 'refresh' });
  return { ok: true, settings: s };
});

route('POST', '/api/admin/event', async (req, body, a) => {
  needAdmin(a);
  const s = db.settings;
  if (body.stop) { s.eventUntil = 0; adminLog(a.user.username, 'dừng sự kiện'); }
  else {
    const minutes = int(body.minutes, 1, 60 * 24 * 14);
    const mult = Number(body.xp); if (!(mult >= 1 && mult <= 20)) fail('Hệ số KN 1–20');
    s.eventName = String(body.name || `Sự kiện x${mult} kinh nghiệm`).slice(0, 60);
    s.eventXp = mult; s.eventUntil = Date.now() + minutes * 60_000;
    chatPost('Hệ thống', `🎊 ${s.eventName}: kinh nghiệm x${mult} trong ${minutes} phút!`, 'system');
    adminLog(a.user.username, `mở sự kiện "${s.eventName}" x${mult} trong ${minutes} phút`);
  }
  save();
  push(null, { type: 'refresh' });
  return { ok: true, settings: s };
});

route('POST', '/api/admin/broadcast', async (req, body, a) => {
  needAdmin(a);
  const text = String(body.text || '').trim().slice(0, 300); if (!text) fail('Nội dung trống');
  db.announcements.unshift({ t: Date.now(), text });
  db.announcements.length = Math.min(db.announcements.length, 10);
  chatPost('📢 Thông báo', text, 'announce');
  push(null, { type: 'announce', text });
  adminLog(a.user.username, `thông báo: ${text}`);
  return { ok: true };
});

route('POST', '/api/admin/gift-all', async (req, body, a) => {
  needAdmin(a);
  const gold = int(body.gold ?? 0, 0, 1e7), potions = int(body.potions ?? 0, 0, 999);
  const reason = String(body.reason || 'Quà từ admin').slice(0, 80);
  for (const u of Object.values(db.users)) {
    u.char.gold += gold; u.char.potions.nho += potions;
    G.addLog(u.char, `🎁 ${reason}: +${gold} vàng, +${potions} bình máu nhỏ.`, 'good');
  }
  chatPost('Hệ thống', `🎁 ${reason}: toàn server nhận ${gold} vàng và ${potions} bình máu!`, 'system');
  push(null, { type: 'refresh' });
  adminLog(a.user.username, `tặng toàn server ${gold} vàng, ${potions} bình (${reason})`);
  save();
  return { ok: true };
});

route('POST', '/api/admin/market-reset', async (req, body, a) => {
  needAdmin(a);
  for (const t of G.TOWNS) for (const g of Object.keys(G.GOODS)) db.market[t.id][g] = 1;
  adminLog(a.user.username, 'đặt lại giá chợ'); save();
  return { ok: true };
});

route('POST', '/api/admin/chat-clear', async (req, body, a) => {
  needAdmin(a);
  db.chat = []; adminLog(a.user.username, 'xóa kênh chat'); save();
  push(null, { type: 'chat-clear' });
  return { ok: true };
});

route('GET', '/api/admin/logs', async (req, body, a) => { needAdmin(a); return { logs: db.logs.slice(0, 200) }; });

// ---------- Máy chủ ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };

function serveStatic(url, res) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  if (p === '/admin') p = '/admin.html';
  if (p === '/privacy' || p === '/xoa-tai-khoan') p = '/privacy.html';
  const file = path.normalize(path.join(PUBLIC_DIR, p));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Không tìm thấy'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': p.startsWith('/vendor/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
    res.end(data);
  });
}

const PUBLIC_ROUTES = new Set(['GET /api/health', 'POST /api/register', 'POST /api/login', 'GET /api/leaderboard', 'GET /api/chat']);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/stream') {
      const a = authUser(req, url);
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 3000\n\n');
      const s = { res, key: a.key };
      streams.add(s); pushOnline();
      req.on('close', () => {
        streams.delete(s); pushOnline();
        if (![...streams].some((x) => x.key === a.key)) leaveWorld(a.key);
      });
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      const fn = routes[`${req.method} ${url.pathname}`];
      if (!fn) fail('Không có API này', 404);
      const body = req.method === 'POST' ? await readBody(req) : {};
      const key = `${req.method} ${url.pathname}`;
      const a = PUBLIC_ROUTES.has(key) ? null : authUser(req, url);
      return send(res, 200, await fn(req, body, a, url));
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') fail('Không hỗ trợ', 405);
    serveStatic(url, res);
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    if (!res.headersSent) send(res, e.code || 500, { error: e instanceof HttpError ? e.message : 'Lỗi máy chủ' });
  }
});

server.listen(PORT, () => console.log(`Thương Lộ Phương Đông đang chạy: http://localhost:${PORT}  (trang admin: /admin)`));
