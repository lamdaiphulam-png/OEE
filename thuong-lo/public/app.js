'use strict';
// Giao diện người chơi. Mọi luật chơi chạy ở server; trang này chỉ gửi lệnh và vẽ lại trạng thái.

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmt = (n) => Math.floor(n).toLocaleString('vi-VN');
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}

let token = null;
try { token = localStorage.getItem('tl_token'); } catch {}
let S = null;              // trạng thái mới nhất từ server
let selMonster = null;
let guardSel = 0;
let rankTab = 'level';
let busy = false;
let es = null;

const CLASS_ICON = { kiem: '🗡️', cung: '🏹', dao: '☯️' };
const MON_ICON = ['🐇', '🐺', '🥷', '🐍', '🦂', '🏇', '🐕', '🐪', '🧙', '🗿', '🦎', '🌑', '🐅', '👹', '🪓', '🐙', '🏴‍☠️', '🐉'];
const GOOD_ICON = { muoi: '🧂', tra: '🍵', lua: '🧵', ruou: '🍷', gom: '🏺', huong: '🌿', tham: '🧶', thuytinh: '🔮', ngoc: '💚', daquy: '💎' };

function toast(msg, bad = false) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : '');
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = 'toast'; }, 2600);
}

const OFFLINE = !!window.TL_OFFLINE;
async function api(path, body) {
  if (OFFLINE) {
    try { return JSON.parse(JSON.stringify(await window.tlOfflineApi(path, body, token))); }
    catch (e) {
      if (e.status === 401 && path !== '/api/login' && path !== '/api/register') logout(e.message);
      throw new Error(e.message || 'Có lỗi xảy ra');
    }
  }
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({ error: 'Mất kết nối máy chủ' }));
  if (res.status === 401 || res.status === 403 || res.status === 503) {
    if (path !== '/api/login' && path !== '/api/register') logout(data.error);
  }
  if (!res.ok) throw new Error(data.error || 'Có lỗi xảy ra');
  return data;
}

// ---------- Đăng nhập ----------
let authMode = 'login';
let pickedClass = 'kiem';
const CLASSES = [
  ['kiem', 'Kiếm khách', 'Máu trâu, đánh đều tay'],
  ['cung', 'Cung thủ', 'Chí mạng cao, máu mỏng'],
  ['dao', 'Đạo sĩ', 'Hút máu, hồi máu nhanh'],
];
function renderClassPick() {
  const box = $('#classPick'); box.replaceChildren();
  for (const [id, name, desc] of CLASSES) {
    box.append(h('button', { type: 'button', class: 'cls' + (id === pickedClass ? ' on' : ''), 'aria-pressed': String(id === pickedClass),
      onclick: () => { pickedClass = id; renderClassPick(); } },
      h('span', { class: 'ic' }, CLASS_ICON[id]), h('b', {}, name), h('small', {}, desc)));
  }
}
$$('[data-auth]').forEach((b) => b.addEventListener('click', () => {
  authMode = b.dataset.auth;
  $$('[data-auth]').forEach((x) => x.classList.toggle('on', x === b));
  $$('.reg-only').forEach((el) => { el.hidden = authMode !== 'register'; });
  $('#authSubmit').textContent = authMode === 'register' ? 'Tạo nhân vật & vào game' : 'Vào game';
  $('#authForm [name=password]').autocomplete = authMode === 'register' ? 'new-password' : 'current-password';
  $('#authErr').textContent = '';
}));
$('#authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const body = { username: f.get('username'), password: f.get('password') };
  if (authMode === 'register') Object.assign(body, { name: f.get('name') || f.get('username'), cls: pickedClass });
  $('#authErr').textContent = '';
  try {
    const r = await api(authMode === 'register' ? '/api/register' : '/api/login', body);
    token = r.token;
    try { localStorage.setItem('tl_token', token); } catch {}
    startGame();
  } catch (err) { $('#authErr').textContent = err.message; }
});

function logout(reason) {
  if (token) {
    if (OFFLINE) window.tlOfflineApi('/api/logout', {}, token).catch(() => {});
    else fetch('/api/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } }).catch(() => {});
  }
  token = null; S = null;
  try { localStorage.removeItem('tl_token'); } catch {}
  if (es) { es.close(); es = null; }
  $('#autoHunt').checked = false;
  $('#game').hidden = true; $('#auth').hidden = false;
  if (reason) $('#authErr').textContent = reason;
}
$('#logoutBtn').addEventListener('click', () => logout());
$('#deleteForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!confirm('Xóa vĩnh viễn tài khoản và nhân vật? Không thể khôi phục.')) return;
  try {
    await api('/api/delete-account', { password: new FormData(e.target).get('password') });
    token = null;
    logout('Tài khoản của bạn đã được xóa.');
  } catch (err) { toast(err.message, true); }
});

// ---------- Vào game ----------
async function startGame() {
  try {
    S = await api('/api/state');
  } catch (e) { if (token) logout(e.message); return; }
  $('#auth').hidden = true; $('#game').hidden = false;
  render();
  loadChat();
  connectStream();
}

function connectStream() {
  if (OFFLINE) return;
  if (es) es.close();
  es = new EventSource('/api/stream?token=' + encodeURIComponent(token));
  es.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.type === 'chat') addChat(m.msg);
    else if (m.type === 'chat-clear') $('#chatList').replaceChildren();
    else if (m.type === 'online') { const o = $('#hOnline'); if (o) o.textContent = m.n; }
    else if (m.type === 'announce') { showAnnounce(m.text); }
    else if (m.type === 'refresh') { refresh(); if (m.text) toast(m.text); }
    else if (m.type === 'kick') { logout(m.reason); }
    else if (m.type === 'pos' || m.type === 'leave') window.World3D?.onNet(m);
  };
}

async function refresh() {
  try { S = await api('/api/state'); render(); } catch {}
}

async function act(path, body, okMsg) {
  if (busy) return null;
  busy = true;
  try {
    const r = await api(path, body);
    if (r.state) { S = r.state; render(); }
    if (okMsg) toast(okMsg);
    return r;
  } catch (e) { toast(e.message, true); return null; }
  finally { busy = false; }
}

// ---------- Vẽ giao diện ----------
function render() {
  if (!S) return;
  const me = S.me, st = me.stats;
  $('#avatar').textContent = CLASS_ICON[me.cls] || '🗡️';
  $('#hName').textContent = me.name;
  $('#hClass').textContent = me.className;
  $('#hLevel').textContent = me.level;
  $('#hTown').textContent = me.travel ? 'Đang trên đường' : S.town.name;
  $('#hGold').textContent = fmt(me.gold);
  const onlineEl = $('#hOnline'); if (onlineEl) onlineEl.textContent = S.online;
  $('#hpFill').style.width = (100 * me.hp / st.maxHp) + '%';
  $('#hpText').textContent = `${fmt(me.hp)} / ${fmt(st.maxHp)}`;
  const xpPct = me.level >= S.maxLevel ? 100 : 100 * me.xp / me.xpNext;
  $('#xpFill').style.width = xpPct + '%';
  $('#xpText').textContent = me.level >= S.maxLevel ? 'Cấp tối đa' : `${fmt(me.xp)} / ${fmt(me.xpNext)} (${xpPct.toFixed(1)}%)`;
  $('#adminLink').hidden = me.role !== 'admin';

  const ev = S.settings.event;
  $('#eventRibbon').hidden = !ev;
  if (ev) $('#eventRibbon').textContent = `🎊 ${ev.name} — kinh nghiệm x${ev.xp}, còn ${Math.max(1, Math.round((ev.until - Date.now()) / 60000))} phút`;

  renderTravelBanner();
  renderHunt(); renderMarket(); renderTravel(); renderShop(); renderChar(); renderLog();
  window.World3D?.update(S);
}

function showAnnounce(text) {
  const r = $('#announceRibbon');
  r.textContent = '📢 ' + text; r.hidden = false;
  clearTimeout(showAnnounce.t); showAnnounce.t = setTimeout(() => { r.hidden = true; }, 20000);
}

let travelTimer = null;
function renderTravelBanner() {
  const tr = S.me.travel;
  $('#travelCard').hidden = !tr;
  clearInterval(travelTimer);
  if (!tr) return;
  const to = S.towns.find((t) => t.id === tr.to), from = S.towns.find((t) => t.id === tr.from);
  $('#travelTitle').textContent = `${from.name} → ${to.name}`;
  const skew = Date.now() - S.now;
  const tick = () => {
    const now = Date.now() - skew;
    const p = Math.min(1, (now - tr.departAt) / (tr.arriveAt - tr.departAt));
    $('#travelFill').style.width = p * 100 + '%';
    $('#travelCamel').style.left = p * 100 + '%';
    const left = Math.max(0, Math.ceil((tr.arriveAt - now) / 1000));
    $('#travelEta').textContent = left ? `Còn ${left} giây tới nơi…` : 'Đang vào thành…';
    if (p >= 1) { clearInterval(travelTimer); setTimeout(refresh, 400); }
  };
  tick(); travelTimer = setInterval(tick, 250);
}

function renderHunt() {
  const me = S.me, t = S.town;
  $('#townName').textContent = t.name;
  $('#townDesc').textContent = t.desc;
  $('#innBtn').textContent = `🛏️ Quán trọ (${fmt(S.shop.innCost)} vàng)`;
  $('#potNho').textContent = me.potions.nho || 0;
  $('#potLon').textContent = me.potions.lon || 0;
  const box = $('#monsters'); box.replaceChildren();
  t.monsters.forEach((m, i) => {
    const diff = m.lv - me.level;
    const cls = diff >= 3 ? 'hard' : diff <= -3 ? 'easy' : 'even';
    const label = diff >= 3 ? 'Nguy hiểm' : diff <= -3 ? 'Dễ' : 'Vừa sức';
    const sel = selMonster === m.id;
    box.append(h('div', { class: 'mon' + (sel ? ' sel' : ''), onclick: () => { selMonster = m.id; renderHunt(); } },
      h('span', { class: 'ic', 'aria-hidden': 'true' }, MON_ICON[t.index * 3 + i] || '👾'),
      h('h4', {}, m.name),
      h('span', { class: 'lvl ' + cls }, `Cấp ${m.lv} · ${label}`),
      h('span', { class: 'meta num' }, `❤ ${fmt(m.hp)} · ⚔ ${m.atk} · 🛡 ${m.def} · ✨ ${fmt(m.xp)} KN`),
      h('button', { class: 'btn primary sm', disabled: !!me.travel, onclick: (e) => { e.stopPropagation(); selMonster = m.id; if (window.World3D?.active) { window.World3D.attackType(m.id); renderHunt(); } else hunt(); } }, 'Đánh')));
  });
}

async function hunt(monId = selMonster) {
  if (!monId || !S) return null;
  const r = await act('/api/hunt', { monster: monId, autoPotion: $('#autoPotion').checked });
  const b = $('#battle');
  if (!r) { if (!window.World3D?.active) $('#autoHunt').checked = false; return null; }
  const x = r.result;
  b.hidden = false;
  b.className = 'card battle ' + (x.win ? 'win' : 'lose');
  b.replaceChildren(
    h('h3', {}, x.win ? `Hạ gục ${x.foe}!` : `Thua ${x.foe}…`),
    x.win ? h('div', { class: 'reward num' }, h('span', { class: 'x' }, `+${fmt(x.xp)} KN`), h('span', { class: 'g' }, `+${fmt(x.gold)} vàng`),
      x.drop ? h('span', {}, `🎁 ${x.drop}`) : null, x.levelUp ? h('span', {}, `🎉 Lên cấp ${x.levelUp}!`) : null)
      : h('p', {}, 'Bạn được đưa về quán trọ. Hãy nâng trang bị hoặc chọn quái dễ hơn.'),
    h('ul', {}, x.lines.map((l) => h('li', {}, l))));
  if (x.levelUp) toast(`🎉 Chúc mừng! Bạn đã lên cấp ${x.levelUp}`);
  if (!x.win) $('#autoHunt').checked = false;
  return x;
}
window.tlHunt = hunt;
window.tlApi = api;
window.tlState = () => S;
window.tlSelected = () => selMonster;
window.tlSelect = (id) => { selMonster = id; if (S) renderHunt(); };
window.tlAutoHunt = () => $('#autoHunt').checked;

// Tự động săn: đánh lại sau mỗi lần hồi sức.
setInterval(() => {
  if (!S || !$('#autoHunt').checked || busy || S.me.travel || window.World3D?.active) return;
  if (!selMonster) { toast('Chọn một con quái trước đã', true); $('#autoHunt').checked = false; return; }
  hunt();
}, 1250);

$('#innBtn').addEventListener('click', () => act('/api/inn', {}, 'Đã nghỉ ngơi, máu đầy!'));
$$('[data-potion]').forEach((b) => b.addEventListener('click', () => act('/api/potion', { type: b.dataset.potion })));

function renderMarket() {
  const me = S.me;
  $('#marketTown').textContent = S.town.name;
  $('#capText').textContent = `${me.cargoCount} / ${me.stats.capacity}`;
  const body = $('#marketBody'); body.replaceChildren();
  for (const g of S.town.market) {
    const have = me.cargo[g.id] || 0;
    const avg = have ? Math.round(me.cargoCost[g.id] / have) : 0;
    const qty = h('input', { type: 'number', min: 1, value: 1, inputmode: 'numeric', 'aria-label': 'Số lượng ' + g.name });
    const q = () => Math.max(1, Math.floor(+qty.value || 1));
    const free = me.stats.capacity - me.cargoCount;
    const maxBuy = g.buy ? Math.max(0, Math.min(free, Math.floor(me.gold / g.buy))) : 0;
    body.append(h('tr', {},
      h('td', {}, `${GOOD_ICON[g.id] || ''} ${g.name}`, g.sellsHere ? h('span', { class: 'pill make' }, 'Đặc sản') : null, g.wanted ? h('span', { class: 'pill want' }, 'Đang cần') : null),
      h('td', { class: 'r num' }, g.buy ? fmt(g.buy) : '—'),
      h('td', { class: 'r num' }, fmt(g.sell), have && avg ? h('div', { class: 'small ' + (g.sell >= avg ? 'muted' : ''), style: `color:var(${g.sell >= avg ? '--ok' : '--bad'})` }, `vốn ${fmt(avg)}`) : null),
      h('td', { class: 'r num' }, have || '—'),
      h('td', {}, h('div', { class: 'acts' }, g.buy || have ? qty : null,
        g.buy ? h('button', { class: 'btn sm', disabled: !!me.travel, onclick: () => act('/api/market', { side: 'buy', good: g.id, qty: q() }) }, 'Mua') : null,
        g.buy && maxBuy ? h('button', { class: 'btn sm', disabled: !!me.travel, title: 'Mua hết chỗ trống', onclick: () => act('/api/market', { side: 'buy', good: g.id, qty: maxBuy }) }, `Tối đa ${maxBuy}`) : null,
        have ? h('button', { class: 'btn gold sm', disabled: !!me.travel, onclick: () => act('/api/market', { side: 'sell', good: g.id, qty: Math.min(have, q()) }) }, 'Bán') : null,
        have > 1 ? h('button', { class: 'btn gold sm', disabled: !!me.travel, onclick: () => act('/api/market', { side: 'sell', good: g.id, qty: have }) }, 'Bán hết') : null))));
  }
}

function renderMap() {
  const ns = 'http://www.w3.org/2000/svg';
  const W = 720, H = 170;
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Bản đồ các thành trên thương lộ');
  const pts = S.towns.map((t, i) => [W - 60 - i * ((W - 120) / (S.towns.length - 1)), 70 + (i % 2 ? 40 : -10)]);
  const mk = (tag, a) => { const e = document.createElementNS(ns, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ');
  svg.append(mk('path', { d, fill: 'none', stroke: 'var(--line)', 'stroke-width': 10, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  svg.append(mk('path', { d, fill: 'none', stroke: 'var(--gold)', 'stroke-width': 2.5, 'stroke-dasharray': '8 7' }));
  const here = S.town.index;
  S.towns.forEach((t, i) => {
    const [x, y] = pts[i];
    const locked = S.me.level < t.minLv;
    const g = mk('g', {});
    g.append(mk('circle', { cx: x, cy: y, r: i === here ? 15 : 11, fill: i === here ? 'var(--accent)' : locked ? 'var(--sunk)' : 'var(--surface)', stroke: locked ? 'var(--line)' : 'var(--gold)', 'stroke-width': 3 }));
    const label = mk('text', { x, y: y + (i % 2 ? 36 : -24), 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: locked ? 'var(--muted)' : 'var(--fg)' });
    label.textContent = t.name;
    const lv = mk('text', { x, y: y + (i % 2 ? 51 : -40) + (i % 2 ? 0 : 0), 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--muted)' });
    lv.textContent = locked ? `🔒 Cấp ${t.minLv}` : `Cấp ${t.minLv}+`;
    g.append(label, lv);
    svg.append(g);
  });
  const sun = mk('text', { x: 10, y: 20, 'font-size': 12, fill: 'var(--muted)' }); sun.textContent = '← Tây';
  const east = mk('text', { x: W - 10, y: H - 4, 'font-size': 12, fill: 'var(--muted)', 'text-anchor': 'end' }); east.textContent = 'Đông →';
  svg.append(sun, east);
  $('#map').replaceChildren(svg);
}

function renderTravel() {
  renderMap();
  const gbox = $('#guards'); gbox.replaceChildren();
  S.guards.forEach((g, i) => gbox.append(h('button', { class: 'guard' + (guardSel === i ? ' on' : ''), 'aria-pressed': String(guardSel === i), onclick: () => { guardSel = i; renderTravel(); } },
    h('b', {}, g.name), h('small', {}, i ? `+${g.costPerLeg} vàng/chặng · giảm ${Math.round(g.cut * 100)}% bị cướp` : 'Miễn phí · dễ bị cướp'))));
  const list = $('#townList'); list.replaceChildren();
  S.towns.forEach((t, i) => {
    const dist = Math.abs(i - S.town.index);
    const here = i === S.town.index, locked = S.me.level < t.minLv;
    const cost = dist * 10 + S.guards[guardSel].costPerLeg * dist;
    const secs = dist * S.settings.travelSecondsPerLeg;
    list.append(h('div', { class: 'town-row' + (here ? ' here' : '') + (locked ? ' locked' : '') },
      h('div', {}, h('b', {}, t.name), h('div', { class: 'small muted' }, here ? 'Bạn đang ở đây' : `${dist} chặng · ${secs} giây · lộ phí ${fmt(cost)} vàng`)),
      here ? null : h('button', { class: 'btn ' + (locked ? '' : 'primary') + ' sm', disabled: locked || !!S.me.travel,
        onclick: () => act('/api/travel', { to: t.id, guard: guardSel }) }, locked ? `Cần cấp ${t.minLv}` : 'Khởi hành')));
  });
}

function renderShop() {
  const me = S.me, sh = S.shop;
  const item = (it, kind, desc) => h('div', { class: 'item' + (it.owned ? ' owned' : '') },
    h('div', {}, h('b', {}, it.name), h('small', {}, desc)),
    it.owned ? h('span', { class: 'small muted' }, 'Đang dùng')
      : h('button', { class: 'btn sm' + (it.canBuy !== false ? ' primary' : ''), disabled: it.canBuy === false || !!me.travel,
        onclick: () => act('/api/shop', { kind, i: it.i }, `Đã mua ${it.name}`) }, it.canBuy === false ? `Cấp ${it.lv}` : `${fmt(it.price)} vàng`));
  $('#shopWeapons').replaceChildren(...sh.weapons.map((w) => item(w, 'weapon', `+${w.atk} tấn công · cần cấp ${w.lv}`)));
  $('#shopArmors').replaceChildren(...sh.armors.map((a) => item(a, 'armor', `+${a.def} phòng thủ, +${a.hp} máu · cần cấp ${a.lv}`)));
  $('#shopCaravans').replaceChildren(...sh.caravans.map((c) => item({ ...c, owned: c.i === me.caravan }, 'caravan', `Chở ${c.cap} kiện (+1 kiện mỗi cấp)`)));
  $('#shopPotions').replaceChildren(...sh.potions.map((p) => h('div', { class: 'item' },
    h('div', {}, h('b', {}, p.name), h('small', {}, `Hồi ${Math.round(p.heal * 100)}% máu · đang có ${me.potions[p.id] || 0}`)),
    h('div', { class: 'alloc-btns' },
      h('button', { class: 'btn sm', disabled: !!me.travel, onclick: () => act('/api/shop', { kind: 'potion', id: p.id, qty: 1 }) }, `${fmt(p.price)}`),
      h('button', { class: 'btn sm', disabled: !!me.travel, onclick: () => act('/api/shop', { kind: 'potion', id: p.id, qty: 10 }) }, `x10 · ${fmt(p.price * 10)}`)))));
}

function renderChar() {
  const me = S.me, st = me.stats;
  $('#cName').textContent = `${CLASS_ICON[me.cls]} ${me.name} — ${me.className}`;
  const rows = [
    ['Cấp', me.level], ['Máu tối đa', fmt(st.maxHp)], ['Tấn công', fmt(st.atk)], ['Phòng thủ', fmt(st.def)],
    ['Chí mạng', Math.round(st.crit * 100) + '%'], ['Hút máu', Math.round(st.steal * 100) + '%'],
    ['Vũ khí', me.weaponName], ['Giáp', me.armorName], ['Phương tiện', `${me.caravanName} (${st.capacity} kiện)`],
    ['Quái đã hạ', fmt(me.kills)], ['Boss đã hạ', fmt(me.bossKills)], ['Số lần ngã', fmt(me.deaths)], ['Tổng lãi buôn', fmt(me.tradeProfit) + ' vàng'],
  ];
  $('#cStats').replaceChildren(...rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', { class: 'num' }, String(v))]));
  $('#cPoints').textContent = me.statPoints;
  $('#cStr').textContent = me.str; $('#cVit').textContent = me.vit;
  $$('[data-stat]').forEach((b) => { b.disabled = me.statPoints < +b.dataset.n; });
}
$$('[data-stat]').forEach((b) => b.addEventListener('click', () => act('/api/stat', { stat: b.dataset.stat, n: +b.dataset.n })));

function renderLog() {
  const box = $('#log'); box.replaceChildren();
  for (const l of S.me.log.slice(0, 25)) {
    box.append(h('li', {}, h('time', {}, new Date(l.t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })), h('span', { class: l.kind }, l.text)));
  }
}

async function loadRank() {
  try {
    const r = await api('/api/leaderboard');
    const col = { level: 'Kinh nghiệm', rich: 'Vàng', trader: 'Lãi buôn' }[rankTab];
    $('#rankCol').textContent = rankTab === 'level' ? 'Quái hạ' : col;
    $('#rankBody').replaceChildren(...r[rankTab].map((p, i) => h('tr', {},
      h('td', {}, i + 1), h('td', {}, p.name), h('td', { class: 'small muted' }, p.cls), h('td', { class: 'r num' }, p.level),
      h('td', { class: 'r num' }, fmt(rankTab === 'level' ? p.kills : rankTab === 'rich' ? p.gold : p.profit)))));
    if (!r[rankTab].length) $('#rankBody').append(h('tr', {}, h('td', { colspan: 5, class: 'muted' }, 'Chưa có ai trên bảng.')));
  } catch (e) { toast(e.message, true); }
}
$$('[data-rank]').forEach((b) => b.addEventListener('click', () => {
  rankTab = b.dataset.rank; $$('[data-rank]').forEach((x) => x.classList.toggle('on', x === b)); loadRank();
}));

// ---------- Tabs ----------
$$('#tabs button').forEach((b) => b.addEventListener('click', () => {
  const tab = b.dataset.tab;
  $$('#tabs button').forEach((x) => x.classList.toggle('on', x === b));
  $$('.main-col > .panel').forEach((p) => { p.hidden = p.dataset.panel !== tab; });
  $('.side').classList.toggle('show', tab === 'chat');
  $('.log-card').hidden = tab === 'chat';
  if (tab === 'rank') loadRank();
  if (tab === 'chat') scrollChat();
}));

// ---------- Chat ----------
function addChat(m) {
  const list = $('#chatList');
  const time = new Date(m.t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const li = m.kind === 'chat' || m.kind === 'admin'
    ? h('li', { class: m.kind }, h('span', { class: 'small muted' }, time + ' '), h('b', {}, m.from + (m.kind === 'admin' ? ' [GM]' : '') + ': '), m.text)
    : h('li', { class: m.kind }, m.kind === 'announce' ? '📢 ' + m.text : m.text);
  if (m.kind === 'chat' || m.kind === 'admin') window.World3D?.onChat(m);
  const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  list.append(li);
  while (list.children.length > 100) list.firstChild.remove();
  if (atBottom) scrollChat();
}
function scrollChat() { const l = $('#chatList'); l.scrollTop = l.scrollHeight; }
async function loadChat() {
  try { const r = await api('/api/chat'); $('#chatList').replaceChildren(); r.messages.forEach(addChat); scrollChat(); } catch {}
  if (S?.announcements?.[0] && Date.now() - S.announcements[0].t < 3600_000) showAnnounce(S.announcements[0].text);
}
$('#chatForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const inp = $('#chatInput');
  const text = inp.value.trim(); if (!text) return;
  try { await api('/api/chat', { text }); inp.value = ''; } catch (err) { toast(err.message, true); }
});

// Cập nhật máu hồi dần mỗi 5 giây khi đang mở trang.
setInterval(() => {
  const typing = document.activeElement?.closest?.('#marketBody');
  if (S && !busy && !typing && !$('#autoHunt').checked && document.visibilityState === 'visible') refresh();
}, 5000);

renderClassPick();
if (token) startGame(); else $('#auth').hidden = false;

// Bản chơi một người: tin hệ thống và chat được tạo ngay trên máy.
if (OFFLINE) {
  window.addEventListener('tl:chat', (e) => addChat(e.detail));
  document.documentElement.classList.add('offline');
  $('#hOnline').parentElement.textContent = '🐫 Chơi một mình';
}
