'use strict';
// Bản chơi một người: chạy luật chơi ngay trong trình duyệt, lưu dữ liệu vào bộ nhớ của máy (localStorage).
// Dùng khi không có máy chủ (ví dụ trên GitHub Pages). Chỉ bật khi config.js đặt window.TL_OFFLINE = true.
(function () {
  if (!window.TL_OFFLINE) return;
  const G = window.TLGame;
  const KEY = 'tl_offline_db';

  class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
  const fail = (msg, status = 400) => { throw new ApiError(status, msg); };

  let db;
  try { db = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { db = {}; }
  db.users ??= {}; db.sessions ??= {}; db.chat ??= []; db.market ??= {}; db.announcements ??= [];
  db.settings = { ...G.DEFAULT_SETTINGS, ...(db.settings || {}),
    motd: 'Bản chơi một người: dữ liệu lưu trên máy này. Bản online có chat và bảng xếp hạng chung.' };
  db.lastDrift ??= Date.now();

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {}
  }
  function chatPost(from, text, kind = 'chat') {
    const msg = { t: Date.now(), from, text: String(text).slice(0, 200), kind };
    db.chat.push(msg);
    if (db.chat.length > 80) db.chat.splice(0, db.chat.length - 80);
    save();
    setTimeout(() => window.dispatchEvent(new CustomEvent('tl:chat', { detail: msg })), 0);
  }

  const core = window.TLCore.createCore({ G, db, save, chatPost, fail, online: () => 1 });

  async function hash(pw, salt) {
    const data = new TextEncoder().encode(salt + ':' + pw);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  const rid = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  function newSession(key) { const t = rid(); db.sessions[t] = key; save(); return t; }

  function auth(token) {
    const key = token && db.sessions[token];
    const user = key && db.users[key];
    if (!user) fail('Phiên đăng nhập đã hết, vui lòng đăng nhập lại', 401);
    return { user, key, token };
  }

  // Giá chợ trôi theo thời gian thật kể cả khi đóng trang.
  function catchUpMarket() {
    let n = 0;
    while (Date.now() - db.lastDrift > 60_000 && n < 120) { core.driftMarket(); db.lastDrift += 60_000; n++; }
    if (Date.now() - db.lastDrift > 60_000) db.lastDrift = Date.now();
  }

  window.tlOfflineApi = async function (path, body, token) {
    catchUpMarket();
    const route = (body ? 'POST ' : 'GET ') + path.split('?')[0];
    switch (route) {
      case 'POST /api/register': {
        const username = String(body.username || '').trim();
        const password = String(body.password || '');
        const name = String(body.name || username).trim().slice(0, 18);
        if (!/^[a-zA-Z0-9_]{3,16}$/.test(username)) fail('Tên đăng nhập 3–16 ký tự, chỉ chữ không dấu, số, gạch dưới');
        if (password.length < 6) fail('Mật khẩu tối thiểu 6 ký tự');
        if (!G.CLASSES[body.cls]) fail('Chọn hệ phái');
        const key = username.toLowerCase();
        if (db.users[key]) fail('Tên đăng nhập đã có trên máy này');
        const char = G.newCharacter(name, body.cls);
        char.hp = G.stats(char).maxHp;
        G.addLog(char, 'Bạn đặt chân tới Đông Lạc Kinh với 200 vàng và 3 bình máu. Chúc thượng lộ bình an!', 'good');
        const salt = rid();
        db.users[key] = { username, salt, pass: await hash(password, salt), role: 'player', created: Date.now(), lastSeen: Date.now(), char };
        chatPost('Hệ thống', `Chào mừng tân thương nhân ${name} gia nhập thương lộ!`, 'system');
        return { token: newSession(key) };
      }
      case 'POST /api/login': {
        const key = String(body.username || '').trim().toLowerCase();
        const u = db.users[key];
        if (!u || u.pass !== await hash(String(body.password || ''), u.salt)) fail('Sai tên đăng nhập hoặc mật khẩu (tài khoản chỉ có trên máy đã tạo)', 401);
        return { token: newSession(key), role: 'player' };
      }
      case 'POST /api/logout': { delete db.sessions[token]; save(); return { ok: true }; }
      case 'GET /api/state': return core.stateFor(auth(token).user);
      case 'GET /api/chat': return { messages: db.chat.slice(-50) };
      case 'POST /api/chat': {
        const a = auth(token);
        const text = String(body.text || '').trim(); if (!text) fail('Tin nhắn trống');
        chatPost(a.user.char.name, text);
        return { ok: true };
      }
      case 'GET /api/leaderboard': {
        const list = Object.values(db.users);
        const pick = (u) => ({ name: u.char.name, cls: G.CLASSES[u.char.cls]?.name, level: u.char.level, gold: u.char.gold, profit: u.char.tradeProfit, kills: u.char.kills });
        return {
          level: [...list].sort((x, y) => y.char.level - x.char.level || y.char.xp - x.char.xp).slice(0, 15).map(pick),
          rich: [...list].sort((x, y) => y.char.gold - x.char.gold).slice(0, 15).map(pick),
          trader: [...list].sort((x, y) => y.char.tradeProfit - x.char.tradeProfit).slice(0, 15).map(pick),
        };
      }
      case 'POST /api/delete-account': {
        const a = auth(token);
        if (a.user.pass !== await hash(String(body.password || ''), a.user.salt)) fail('Sai mật khẩu');
        for (const [t, k] of Object.entries(db.sessions)) if (k === a.key) delete db.sessions[t];
        delete db.users[a.key];
        save();
        return { ok: true };
      }
      case 'POST /api/move': return { ok: true };
      case 'GET /api/world': return { players: [] };
      default: {
        const name = path.replace('/api/', '');
        const fn = body && core.actions[name];
        if (!fn) fail('Bản chơi một người không có chức năng này', 404);
        const a = auth(token);
        return fn(a.user, body, a.key);
      }
    }
  };
})();
