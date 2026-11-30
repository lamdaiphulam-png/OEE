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
const monIcon = (ti, i) => window.TLGame.MON_ICONS[ti]?.[i] || '👾';
const GOOD_ICON = { muoi: '🧂', tra: '🍵', lua: '🧵', ruou: '🍷', gom: '🏺', huong: '🌿', tham: '🧶', thuytinh: '🔮', ngoc: '💚', daquy: '💎' };

function toast(msg, bad = false) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : '');
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = 'toast'; }, 2600);
}

const OFFLINE = !!window.TL_OFFLINE;
const API = String(window.TL_API || '').replace(/\/+$/, '');
async function api(path, body) {
  if (OFFLINE) {
    try { return JSON.parse(JSON.stringify(await window.tlOfflineApi(path, body, token))); }
    catch (e) {
      if (e.status === 401 && path !== '/api/login' && path !== '/api/register') logout(e.message);
      throw new Error(e.message || 'Có lỗi xảy ra');
    }
  }
  let res;
  try {
    res = await fetch(API + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Không kết nối được máy chủ game. Nếu máy chủ vừa "ngủ", chờ 30–60 giây rồi thử lại.');
  }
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
  ['kiem', 'Kiếm khách', 'Cận chiến, máu trâu, giáp dày'],
  ['cung', 'Cung thủ', 'Bắn xa, sát thương cao, chí mạng lớn'],
  ['dao', 'Pháp sư', 'Phép từ xa, xuyên giáp, hút máu'],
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
    else fetch(API + '/api/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } }).catch(() => {});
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
  es = new EventSource(API + '/api/stream?token=' + encodeURIComponent(token));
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
  if (API) $('#adminLink').href = API + '/admin';


  const evs = S.settings.events || [];
  $('#eventRibbon').hidden = !evs.length;
  if (evs.length) $('#eventRibbon').textContent = evs.map((e) => `${e.icon || '🎊'} ${e.name} x${e.mult} · còn ${leftText(e.until)}`).join('   |   ');
  renderEvents(); renderAlchemy();

  renderTravelBanner();
  renderHunt(); renderMarket(); renderTravel(); renderShop(); renderChar(); renderLog();
  if (!$('#invModal').hidden) renderInv();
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
      h('span', { class: 'ic', 'aria-hidden': 'true' }, monIcon(t.index, i)),
      h('h4', {}, m.name),
      h('span', { class: 'lvl ' + cls }, `Cấp ${m.lv} · ${label}`),
      h('span', { class: 'meta num' }, `❤ ${fmt(m.hp)} · ⚔ ${m.atk} · 🛡 ${m.def} · ✨ ${fmt(m.xp)} KN`),
      h('button', { class: 'btn primary sm', disabled: !!me.travel, onclick: (e) => { e.stopPropagation(); selMonster = m.id; if (window.World3D?.active) { window.World3D.attackType(m.id); renderHunt(); } else hunt(); } }, 'Đánh')));
  });
}

async function hunt(monId = selMonster, eliteId = null) {
  if (!monId || !S) return null;
  const r = await act('/api/hunt', { monster: monId, autoPotion: $('#autoPotion').checked, ...(eliteId ? { elite: eliteId } : {}) });
  const b = $('#battle');
  if (!r) { if (!window.World3D?.active) $('#autoHunt').checked = false; return null; }
  const x = r.result;
  b.hidden = false;
  b.className = 'card battle ' + (x.win ? 'win' : x.partial ? 'partial' : 'lose');
  const bossBar = x.bossMax ? h('div', { class: 'boss-hp' }, h('i', { style: `width:${(100 * x.bossHp / x.bossMax).toFixed(1)}%` }), h('span', { class: 'num' }, `${fmt(x.bossHp)} / ${fmt(x.bossMax)}`)) : null;
  b.replaceChildren(...[
    h('h3', {}, x.win ? `Hạ gục ${x.foe}!` : x.partial ? `Đang đánh ${x.foe.replace(' (Boss)', '')}…` : `Thua ${x.foe}…`),
    x.partial ? bossBar : null,
    x.win ? h('div', { class: 'reward num' }, h('span', { class: 'x' }, `+${fmt(x.xp)} KN`), h('span', { class: 'g' }, `+${fmt(x.gold)} vàng`),
      x.drop ? h('span', {}, `🎁 ${x.drop}`) : null, (x.items || (x.item ? [x.item] : [])).map(itemTag), x.levelUp ? h('span', {}, `🎉 Lên cấp ${x.levelUp}!`) : null)
      : x.partial ? h('p', { class: 'muted small' }, 'Boss chưa gục, máu boss giữ nguyên giữa các lần đánh. Đánh tiếp, uống bình khi máu thấp; bỏ đi quá 10 giây boss sẽ hồi máu.')
      : h('p', {}, 'Bạn được đưa về quán trọ. Hãy nâng trang bị hoặc chọn quái dễ hơn.'),
    h('ul', {}, x.lines.map((l) => h('li', {}, l)))].filter(Boolean));
  if (x.levelUp) toast(`🎉 Chúc mừng! Bạn đã lên cấp ${x.levelUp}`);
  else if (x.autoGold || x.autoTinh) {
    toast(`🧹 Tự xử lý: ${x.autoGold ? `+${fmt(x.autoGold)} vàng` : ''}${x.autoGold && x.autoTinh ? ', ' : ''}${x.autoTinh ? `+${x.autoTinh} Tinh thạch` : ''}`);
  } else {
    const best = (x.items || (x.item ? [x.item] : [])).filter((i) => !i.auto).reduce((a, b) => (!a || b.rarity > a.rarity ? b : a), null);
    if (best && best.rarity >= 2) toast(`✨ Nhặt được [${RAR[best.rarity].name}] ${best.name}`);
  }
  if (x.death) $('#autoHunt').checked = false;
  return x;
}
window.tlHunt = hunt;
window.tlApi = api;
window.tlRefresh = () => refresh();
window.tlPotion = (type) => act('/api/potion', { type });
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
  if (S.town.special) { body.append(h('tr', {}, h('td', { colspan: 5, class: 'muted' }, 'Bí cảnh không có chợ. Hãy quay về thành để buôn bán.'))); return; }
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
  const route = S.towns.filter((t) => !t.special);
  const pts = route.map((t, i) => [W - 50 - i * ((W - 100) / (route.length - 1)), 70 + (i % 2 ? 40 : -10)]);
  const mk = (tag, a) => { const e = document.createElementNS(ns, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ');
  svg.append(mk('path', { d, fill: 'none', stroke: 'var(--line)', 'stroke-width': 10, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  svg.append(mk('path', { d, fill: 'none', stroke: 'var(--gold)', 'stroke-width': 2.5, 'stroke-dasharray': '8 7' }));
  const here = S.town.index;
  route.forEach((t, i) => {
    const [x, y] = pts[i];
    i = t.index;
    const locked = S.me.level < t.minLv;
    const g = mk('g', {});
    g.append(mk('circle', { cx: x, cy: y, r: i === here ? 15 : 11, fill: i === here ? 'var(--accent)' : locked ? 'var(--sunk)' : 'var(--surface)', stroke: locked ? 'var(--line)' : 'var(--gold)', 'stroke-width': 3 }));
    const label = mk('text', { x, y: y + (i % 2 ? 36 : -24), 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: locked ? 'var(--muted)' : 'var(--fg)' });
    label.textContent = t.name;
    const lv = mk('text', { x, y: y + (i % 2 ? 51 : -40) + (i % 2 ? 0 : 0), 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--muted)' });
    lv.textContent = locked ? `🔒 Cấp ${t.minLv}` : `Cấp ${t.minLv}+`;
    g.append(label, lv);
    svg.append(g);
  });
  const sun = mk('text', { x: 10, y: H - 4, 'font-size': 12, fill: 'var(--muted)' }); sun.textContent = '← Tây';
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
  const G = window.TLGame;
  const row = (t) => {
    const i = t.index, dist = G.legs(S.town.index, i);
    const here = i === S.town.index, locked = S.me.level < t.minLv;
    const cost = G.travelCost(S.town.index, i, S.guards[guardSel]);
    const secs = dist * S.settings.travelSecondsPerLeg;
    return h('div', { class: 'town-row' + (here ? ' here' : '') + (locked ? ' locked' : '') + (t.special ? ' special' : '') },
      h('div', {}, h('b', {}, (t.special ? '✨ ' : '') + t.name), h('span', { class: 'small muted' }, ` · cấp ${t.minLv}+`),
        h('div', { class: 'small muted' }, here ? 'Bạn đang ở đây' : t.special ? `${t.desc} · phí vào ${fmt(t.fee)} vàng · ${secs} giây` : `${dist} chặng · ${secs} giây · lộ phí ${fmt(cost)} vàng`)),
      here ? null : h('button', { class: 'btn ' + (locked ? '' : t.special ? 'gold' : 'primary') + ' sm', disabled: locked || !!S.me.travel,
        onclick: () => act('/api/travel', { to: t.id, guard: guardSel }) }, locked ? `Cần cấp ${t.minLv}` : t.special ? `Vào · ${fmt(cost)} vàng` : 'Khởi hành'));
  };
  list.append(...S.towns.filter((t) => !t.special).map(row),
    h('div', { class: 'label sp-head' }, '✨ Bí cảnh — rơi đồ x2,5, đồ Di vật mạnh hơn 15%, không có chợ, không gặp cướp'),
    ...S.towns.filter((t) => t.special).map(row));
}

function renderShop() {
  const me = S.me, sh = S.shop;
  const item = (it, kind, desc) => h('div', { class: 'item' + (it.owned ? ' owned' : '') },
    h('div', {}, h('b', {}, it.name), h('small', {}, desc)),
    it.owned ? h('span', { class: 'small muted' }, 'Đang dùng')
      : h('button', { class: 'btn sm' + (it.canBuy !== false ? ' primary' : ''), disabled: it.canBuy === false || !!me.travel,
        onclick: () => act('/api/shop', { kind, i: it.i }, `Đã mua ${it.name}`) }, it.canBuy === false ? `Cấp ${it.lv}` : `${fmt(it.price)} vàng`));
  $('#shopWeapons').replaceChildren(...sh.weapons.map((w) => item(w, 'weapon', `+${w.atk} tấn công · cần cấp ${w.lv} · vào túi đồ`)));
  $('#shopArmors').replaceChildren(...sh.armors.map((a) => item(a, 'armor', `+${a.def} phòng thủ, +${a.hp} máu · cần cấp ${a.lv} · vào túi đồ`)));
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
    ['Chí mạng', (st.crit * 100).toFixed(1) + '%'], ['Hút máu', Math.round(st.steal * 100) + '%'],
    ['Vũ khí', me.weaponName], ['Giáp', me.armorName], ['Phương tiện', `${me.caravanName} (${st.capacity} kiện)`],
    ['Quái đã hạ', fmt(me.kills)], ['Boss đã hạ', fmt(me.bossKills)], ['Số lần ngã', fmt(me.deaths)], ['Tổng lãi buôn', fmt(me.tradeProfit) + ' vàng'],
  ];
  $('#cStats').replaceChildren(...rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', { class: 'num' }, String(v))]));
  $('#cPoints').textContent = me.statPoints;
  $('#cStr').textContent = me.str; $('#cVit').textContent = me.vit;
  $$('[data-stat]').forEach((b) => { b.disabled = me.statPoints < +b.dataset.n; });
  renderSkills();
}

// ---------- Kỹ năng ----------
const skew = () => Date.now() - (S?.now || Date.now());
function skillLeft(id) { return Math.max(0, Math.ceil(((S.me.skillCd?.[id] || 0) + skew() - Date.now()) / 1000)); }
function skillActive(sk) {
  const now = Date.now() - skew(), fx = S.me.fx || {};
  if (sk.kind === 'atk') return window.TLGame.armedList(S.me, now).some((a) => a.id === sk.id) ? 'Sẵn sàng tung' : '';
  if (sk.heal) return '';
  if (sk.id === 'thietbich') return fx.shield && fx.shield.until > now && fx.shield.hp > 0 ? `Khiên ${fmt(fx.shield.hp)} · ${Math.ceil((fx.shield.until - now) / 1000)}s` : '';
  const u = fx.buffs?.[sk.id]; return u > now ? `Còn ${Math.ceil((u - now) / 1000)}s` : '';
}
async function castSkill(id, quiet = false) {
  const r = await act('/api/skill', { id }, quiet ? null : undefined);
  if (r) { window.World3D?.onCast?.(r.cast); if (!quiet) toast(`${window.TLGame.skillById(S.me.cls, id).icon} ${r.cast.name}!`); }
  return r;
}
window.tlCast = castSkill;
window.tlSkillLeft = skillLeft;
window.tlSkillActive = skillActive;
function renderSkills() {
  const G = window.TLGame, me = S.me;
  $('#skPts').textContent = me.skillPoints ?? 0;
  $('#skList').replaceChildren(...G.skillsOf(me.cls).map((sk) => {
    const lv = me.skills?.[sk.id] || 0, locked = !lv, left = locked ? 0 : skillLeft(sk.id), on = locked ? '' : skillActive(sk);
    return h('div', { class: 'sk-row sk-' + sk.kind + (sk.heal ? ' heal' : '') + (locked ? ' locked' : '') + (on ? ' active' : '') },
      h('span', { class: 'sk-ic' }, sk.icon),
      h('div', { class: 'sk-tx' },
        h('div', {}, h('b', {}, sk.name), h('span', { class: 'sk-kind' }, (sk.heal ? 'Hồi máu' : G.KIND_NAME[sk.kind])), h('span', { class: 'sk-lv num' }, locked ? `🔒 Cấp ${sk.unlock}` : `Cấp ${lv}/${G.SKILL_MAX}`)),
        h('div', { class: 'small' }, sk.desc(sk.power(Math.max(1, lv))), ` · hồi ${sk.cd}s`),
        !locked && lv < G.SKILL_MAX ? h('div', { class: 'small muted' }, `Cấp ${lv + 1}: ${sk.desc(sk.power(lv + 1))}`) : null,
        on ? h('div', { class: 'small sk-on' }, `✦ ${on}`) : null),
      h('div', { class: 'sk-btns' },
        h('button', { class: 'btn sm primary', disabled: locked || left > 0 || !!me.travel, onclick: () => castSkill(sk.id) }, left > 0 ? `${left}s` : 'Dùng'),
        h('button', { class: 'btn sm', title: 'Nâng cấp (1 điểm kỹ năng)', disabled: locked || lv >= G.SKILL_MAX || !(me.skillPoints > 0), onclick: () => act('/api/skillup', { id: sk.id }, `Đã nâng ${sk.name} lên cấp ${lv + 1}`) }, '+1')));
  }));
}
setInterval(() => { if (S && !$('[data-panel="char"]').hidden) renderSkills(); }, 1000);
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

// ---------- Hành trang: trang bị, túi đồ, rương kho ----------
const RAR = window.TLGame.RARITIES, SLOTS = window.TLGame.SLOTS;
let bagView = 'bag', selItem = null;
const statLine = (it) => [it.atk && `+${it.atk} tấn công`, it.def && `+${it.def} phòng thủ`, it.hp && `+${it.hp} máu`, it.crit && `+${(it.crit * 100).toFixed(1)}% chí mạng`].filter(Boolean);
const starTxt = (it) => (it.star ? ` +${it.star}` : '');
function itemTag(it) {
  return h('span', { class: 'itag' + (it.auto ? ' auto' : ''), style: `--rc:${RAR[it.rarity].color};--rt:${RAR[it.rarity].text}` }, `${SLOTS[it.slot].icon} ${it.name}${starTxt(it)}${it.autoSold ? ' (đã bán vì túi đầy)' : it.auto === 'sell' ? ' (tự bán)' : it.auto === 'split' ? ' (tự tách)' : ''}`);
}
function art(it, size = 40) {
  const sp = document.createElement('span'); sp.className = 'ci';
  sp.innerHTML = window.TLItemArt.svg(it, S?.me?.cls, size); // SVG tự vẽ, không chứa dữ liệu người dùng
  return sp;
}
function ghostArt(slot) {
  const sp = document.createElement('span'); sp.className = 'ci';
  sp.innerHTML = window.TLItemArt.ghost(slot, S?.me?.cls);
  return sp;
}
function cell(it, onclick, extra = '') {
  if (!it) return h('button', { class: 'cell empty ' + extra, onclick, 'aria-label': 'Ô trống' });
  const sel = selItem && selItem.id === it.id;
  return h('button', { class: 'cell ' + extra + (sel ? ' sel' : '') + (it.rarity >= 4 ? ' r' + Math.min(6, it.rarity) : '') + ((it.star || 0) >= 7 ? ' st7' : '') + (it.relic ? ' relic' : ''), 'data-id': it.id, 'aria-haspopup': 'dialog', style: `--rc:${RAR[it.rarity].color};--rt:${RAR[it.rarity].text}`, onclick, title: `[${RAR[it.rarity].name}] ${it.name}${starTxt(it)}` },
    art(it), h('span', { class: 'cl num' }, it.lv), it.star ? h('span', { class: 'cstar num' }, `+${it.star}`) : null, it.locked ? h('span', { class: 'lk' }, '🔒') : null);
}
function openInv() {
  if (!S) return;
  $('#invModal').hidden = false;
  renderInv();
  setTimeout(() => $('#invClose').focus(), 0);
}
function closeInv() { $('#invModal').hidden = true; selItem = null; }
window.tlOpenInv = openInv;
$$('[data-open-inv]').forEach((b) => b.addEventListener('click', openInv));
$('#invClose').addEventListener('click', closeInv);
$('#invModal').addEventListener('click', (e) => { if (e.target.id === 'invModal') closeInv(); });
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input,textarea,select')) return;
  if (e.key === 'Escape' && !$('#invModal').hidden) { if (selItem) { selItem = null; renderPop(); } else closeInv(); e.stopPropagation(); }
  else if ((e.key === 'i' || e.key === 'I' || e.key === 'b' || e.key === 'B') && S && !$('#game').hidden) { $('#invModal').hidden ? openInv() : closeInv(); }
}, true);
$$('[data-bag]').forEach((b) => b.addEventListener('click', () => { bagView = b.dataset.bag; selItem = null; renderInv(); }));
// ---------- Tự động xử lý đồ, dọn dẹp kho ----------
const LR_LABEL = { keep: 'Giữ', sell: 'Bán', split: 'Tách' };
function renderLootRules() {
  const R = S.me.lootRules || window.TLGame.defaultLootRules();
  $('#lrGrid').replaceChildren(...RAR.map((r, i) => h('div', { class: 'lr-row', style: `--rc:${r.color};--rt:${r.text}` },
    h('b', { class: 'lr-name' }, r.name),
    h('div', { class: 'lr-seg', role: 'group', 'aria-label': 'Xử lý đồ ' + r.name }, ['keep', 'sell', 'split'].map((a) =>
      h('button', { class: 'lr-b lr-' + a + (R.byRarity[i] === a ? ' on' : ''), 'aria-pressed': String(R.byRarity[i] === a), onclick: () => {
        const by = R.byRarity.slice(); by[i] = a;
        act('/api/lootrules', { byRarity: by }, `Đồ ${r.name}: ${LR_LABEL[a]}`);
      } }, LR_LABEL[a]))))));
  $('#lrRelic').checked = R.keepRelic !== false;
  $('#lrBetter').checked = R.keepBetter !== false;
  // Dự kiến khi bấm Dọn túi theo luật.
  const plan = window.TLGame.planLoot(S.me, S.me.bag);
  const cnt = { sell: 0, split: 0, keep: 0, better: 0, relic: 0, locked: 0 };
  for (const d of plan.values()) { cnt[d.act]++; if (d.act === 'keep' && d.why !== 'rule') cnt[d.why]++; }
  const extra = [cnt.better && `${cnt.better} món mạnh hơn đồ đang mặc`, cnt.relic && `${cnt.relic} Di vật`, cnt.locked && `${cnt.locked} món đã khóa`].filter(Boolean).join(', ');
  $('#lrPlan').textContent = `Dọn túi bây giờ: bán ${cnt.sell} món, tách ${cnt.split} món, giữ ${cnt.keep} món${extra ? ` (gồm ${extra} được giữ theo ngoại lệ)` : ''}.`;
}
$('#lrRelic').addEventListener('change', (e) => act('/api/lootrules', { keepRelic: e.target.checked }));
$('#lrBetter').addEventListener('change', (e) => act('/api/lootrules', { keepBetter: e.target.checked }));
try { const v = localStorage.getItem('tl_lootRules'); if (v !== null) $('#lootRules').open = v === '1'; } catch {}
$('#lootRules').addEventListener('toggle', () => { try { localStorage.setItem('tl_lootRules', $('#lootRules').open ? '1' : '0'); } catch {} });
$$('[data-tidy]').forEach((b) => b.addEventListener('click', async () => {
  const apply = b.dataset.tidy === 'apply';
  if (apply) {
    const G = window.TLGame;
    const plan = G.planLoot(S.me, S.me.bag);
    const n = [...plan.values()].filter((d) => d.act !== 'keep').length;
    if (!n) {
      const R = S.me.lootRules || G.defaultLootRules();
      return toast(R.byRarity.every((a) => a === 'keep') ? 'Tất cả màu đang để "Giữ". Chọn Bán hoặc Tách cho màu muốn dọn.' : 'Không có món nào cần dọn: các món còn lại đều thuộc màu "Giữ" hoặc được giữ theo ngoại lệ.', true);
    }
    if (!confirm(`Dọn ${n} món trong túi theo luật (bán / tách)?`)) return;
  }
  const r = await act('/api/tidy', { apply });
  if (r) toast(apply ? `🧹 Bán ${r.sold} món (+${fmt(r.gold)} vàng), tách ${r.split} món (+${r.tinh} Tinh thạch)` : 'Đã sắp xếp túi và rương');
}));

$$('[data-sellmax]').forEach((b) => b.addEventListener('click', async () => {
  const r = +b.dataset.sellmax;
  const n = S.me.bag.filter((x) => x.rarity <= r && !x.locked).length;
  if (!n) return toast('Không có món nào để bán', true);
  if (!confirm(`Bán ${n} món đồ ${r ? 'trắng và xanh lá' : 'trắng'} (trừ đồ đã khóa)?`)) return;
  const res = await act('/api/sellitem', { maxRarity: r });
  if (res) toast(`Đã bán ${res.count} món, được ${fmt(res.gold)} vàng`);
}));

function renderInv() {
  const me = S.me, st = me.stats;
  $('#invGold').textContent = fmt(me.gold);
  // Ô trang bị quanh nhân vật.
  const slotBtn = (k) => {
    const it = me.equip[k];
    const b = it ? cell(it, () => pick({ where: 'equip', id: it.id, slot: k }), 'slot')
      : h('button', { class: 'cell empty slot', disabled: true, 'aria-label': SLOTS[k].name + ' trống' }, ghostArt(k));
    return h('div', { class: 'slotwrap' }, b, h('span', { class: 'sn' }, SLOTS[k].name));
  };
  $('#dollGrid').replaceChildren(
    h('div', { class: 'dcol' }, slotBtn('helm'), slotBtn('armor'), slotBtn('boots')),
    h('div', { class: 'dfig' }, h('div', { class: 'dava' }, ({ kiem: '🗡️', cung: '🏹', dao: '☯️' })[me.cls]), h('b', {}, me.name), h('span', { class: 'muted small' }, `${me.className} · Cấp ${me.level}`)),
    h('div', { class: 'dcol' }, slotBtn('weapon'), slotBtn('ring'), slotBtn('amulet')));
  const rows = [['Máu', fmt(st.maxHp)], ['Tấn công', fmt(st.atk)], ['Phòng thủ', fmt(st.def)], ['Chí mạng', (st.crit * 100).toFixed(1) + '%']];
  $('#dollStats').replaceChildren(...rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', { class: 'num' }, v)]));
  renderSet(st.set);
  // Túi đồ hoặc rương kho.
  const list = bagView === 'bag' ? me.bag : me.chest, size = bagView === 'bag' ? window.TLGame.BAG_SIZE : window.TLGame.CHEST_SIZE;
  $$('[data-bag]').forEach((b) => b.classList.toggle('on', b.dataset.bag === bagView));
  $('#bagCount').textContent = `${me.bag.length}/${window.TLGame.BAG_SIZE}`;
  $('#chestCount').textContent = `${me.chest.length}/${window.TLGame.CHEST_SIZE}`;
  const cells = [];
  for (let i = 0; i < size; i++) { const it = list[i]; cells.push(cell(it, it ? () => pick({ where: bagView, id: it.id }) : null)); }
  $('#bagGrid').replaceChildren(...cells);
  $('#bagActions').hidden = bagView !== 'bag';
  renderLootRules();
  $('#chestNote').hidden = bagView !== 'chest';
  renderPop();
}

function pick(p) {
  selItem = selItem && selItem.id === p.id ? null : p;
  renderInv();
}

// Thưởng bộ trang bị: bộ đang có, số món, và bậc bộ (hiện đủ để người chơi biết cần mặc gì).
function renderSet(sb) {
  const G = window.TLGame, me = S.me;
  const pct = (x) => `+${Math.round(x * 100)}%`;
  $('#setBadge').textContent = sb ? `${sb.pieces}/${G.SET_FULL}` : '';
  $('#setBadge').style.color = sb ? RAR[sb.rarity].color : '';
  const count = (r) => Object.values(me.equip || {}).filter((it) => it && it.rarity >= r).length;
  const rows = Object.entries(G.SET_BONUS).map(([r, B]) => {
    const n = Math.min(count(+r), G.SET_FULL), on = sb && sb.rarity === +r;
    return h('li', { class: on ? 'on' : '', style: `--rc:${RAR[r].color}` },
      h('b', {}, B.name), h('span', { class: 'num' }, `${n}/${G.SET_FULL}`),
      h('small', {}, `3 món ${pct(B.pct / 2)} · đủ 6 ${pct(B.pct)}${B.crit ? `, +${Math.round(B.crit * 100)}% chí mạng` : ''}`));
  });
  $('#setBox').replaceChildren(
    h('p', { class: 'set-now' }, sb
      ? `${sb.name} (${sb.pieces}/${G.SET_FULL} món): ${pct(sb.pct)} tấn công, phòng thủ, máu${sb.crit ? `, +${Math.round(sb.crit * 100)}% chí mạng` : ''}${sb.full ? '' : ` · đủ 6 món: ${pct(sb.fullPct)}`}`
      : 'Mặc từ 3 món cùng bậc (từ xanh dương trở lên) để nhận thưởng bộ.'),
    h('ul', { class: 'set-list' }, rows));
}
// Ghi nhớ phần nào đang ẩn/hiện.
for (const id of ['foldStats', 'foldSet']) {
  const d = $('#' + id);
  try { const v = localStorage.getItem('tl_' + id); if (v !== null) d.open = v === '1'; } catch {}
  d.addEventListener('toggle', () => { try { localStorage.setItem('tl_' + id, d.open ? '1' : '0'); } catch {} });
}

function renderPop() {
  const pop = $('#itemPop'), me = S.me;
  let it = null;
  if (selItem) {
    const src = selItem.where === 'equip' ? Object.values(me.equip) : selItem.where === 'bag' ? me.bag : me.chest;
    it = src.find((x) => x && x.id === selItem.id) || null;
  }
  if (!it) { selItem = null; pop.hidden = true; return; }
  const R = RAR[it.rarity];
  const cur = selItem.where !== 'equip' ? me.equip[it.slot] : null;
  const SI = window.TLGame.itemStats, itS = SI(it), curS = cur ? SI(cur) : null;
  const cmp = (k, label, pct) => {
    const a = itS[k] || 0, b = curS ? curS[k] || 0 : 0;
    if (!a && !b) return null;
    const d = a - b, f = (v) => (pct ? (v * 100).toFixed(1) + '%' : v);
    return h('li', {}, `${label} +${f(a)}`, cur && d ? h('span', { class: d > 0 ? 'up' : 'down' }, ` ${d > 0 ? '▲' : '▼'}${f(Math.abs(d))}`) : null);
  };
  const busy2 = !!me.travel;
  const tooHigh = me.level < it.lv;
  const wrongCls = it.cls && it.cls !== me.cls;
  const clsName = it.cls ? window.TLGame.CLASSES[it.cls].name : null;
  const close = () => { selItem = null; renderPop(); $$('.cell.sel').forEach((c) => c.classList.remove('sel')); };
  const done = (p) => p.then((r) => { if (r) { selItem = null; renderInv(); } });
  let main = [], more = [];
  if (selItem.where === 'bag') {
    main = [
      h('button', { class: 'btn primary', disabled: tooHigh || wrongCls, onclick: () => done(act('/api/equip', { id: it.id }, `Đã mặc ${it.name}`)) }, wrongCls ? `Chỉ ${clsName}` : tooHigh ? `Cần cấp ${it.lv}` : '👕 Mặc vào'),
      h('button', { class: 'btn gold', disabled: !!it.locked, title: it.locked ? 'Đồ đã khóa' : '', onclick: () => done(act('/api/sellitem', { id: it.id }, `Đã bán ${it.name} được ${fmt(it.price)} vàng`)) }, `💰 Bán ${fmt(it.price)}`),
    ];
    more = [h('button', { class: 'btn sm', disabled: busy2, onclick: () => done(act('/api/chest', { op: 'put', id: it.id }, 'Đã cất vào rương')) }, '📦 Cất rương')];
  } else if (selItem.where === 'chest') {
    main = [h('button', { class: 'btn primary', disabled: busy2, onclick: () => done(act('/api/chest', { op: 'take', id: it.id }, 'Đã lấy ra túi')) }, '🎒 Lấy ra túi')];
  } else {
    main = [h('button', { class: 'btn primary', onclick: () => done(act('/api/unequip', { slot: it.slot }, `Đã tháo ${it.name}`)) }, '↩️ Tháo ra')];
  }
  more.push(h('button', { class: 'btn sm', onclick: () => act('/api/lockitem', { id: it.id }) }, it.locked ? '🔓 Mở khóa' : '🔒 Khóa'));
  if (selItem.where !== 'chest') more.push(h('button', { class: 'btn sm', onclick: () => { const id = it.id; closeInv(); alcMode = 'reforge'; alcSel = [id]; $('[data-tab="alchemy"]').click(); } }, '⚗️ Giả kim'));
  if (selItem.where !== 'chest') more.push(h('button', { class: 'btn sm', onclick: () => { const id = it.id; closeInv(); alcMode = 'star'; alcSel = [id]; $('[data-tab="alchemy"]').click(); } }, '⭐ Tăng sao'));
  pop.style.setProperty('--rc', R.color); pop.style.setProperty('--rt', R.text);
  pop.replaceChildren(...[
    h('div', { class: 'p-head' }, h('span', { class: 'd-ic' }, art(it, 44)),
      h('div', { class: 'p-title' }, h('b', { class: 'd-name' }, it.name + starTxt(it)), h('div', { class: 'small' }, h('span', { class: 'rtag' }, R.name), ` · ${SLOTS[it.slot].name} · cấp ${it.lv}`),
        h('div', { class: 'small ' + (wrongCls ? 'p-bad' : 'muted') }, clsName ? `Dùng cho: ${clsName}` : 'Mọi nghề đều dùng được')),
      h('button', { class: 'p-x', 'aria-label': 'Đóng', onclick: close }, '✕')),
    h('ul', { class: 'p-stats' }, cmp('atk', 'Tấn công'), cmp('def', 'Phòng thủ'), cmp('hp', 'Máu'), cmp('crit', 'Chí mạng', true),
      (window.TLGame.SOCKETS[it.rarity] || 0) ? h('li', { class: 'p-gems' }, `Lỗ khảm ${(it.gems || []).length}/${window.TLGame.SOCKETS[it.rarity]}: `, (it.gems || []).map((k) => h('span', {}, gemDot(k), ' ', gemStat(k), ' '))) : null),
    selItem.where !== 'equip' ? h('p', { class: 'p-cmp small muted' }, cur ? `So với đang mặc: ${cur.name}` : `Ô ${SLOTS[it.slot].name.toLowerCase()} đang trống — mặc vào sẽ mạnh hơn.`) : null,
    h('div', { class: 'p-main' }, main),
    h('div', { class: 'p-more' }, more)].filter(Boolean));
  pop.hidden = false;
  placePop();
}

// Đặt bảng ngay cạnh ô vừa chạm (trên điện thoại thì trượt lên từ đáy màn hình).
function placePop() {
  const pop = $('#itemPop');
  if (pop.hidden || !selItem) return;
  if (matchMedia('(max-width: 640px)').matches) { pop.style.left = pop.style.top = ''; return; }
  const c = document.querySelector(`.cell[data-id="${CSS.escape(selItem.id)}"]`);
  const host = $('.inv-box');
  if (!c) return;
  const hr = host.getBoundingClientRect(), cr = c.getBoundingClientRect();
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  let left = cr.right - hr.left + 10, top = cr.top - hr.top + host.scrollTop - 8;
  if (left + pw > hr.width - 8) left = cr.left - hr.left - pw - 10;
  if (left < 8) { left = Math.min(hr.width - pw - 8, Math.max(8, cr.left - hr.left)); top = cr.bottom - hr.top + host.scrollTop + 8; }
  top = Math.max(host.scrollTop + 8, Math.min(top, host.scrollTop + hr.height - ph - 8));
  pop.style.left = left + 'px'; pop.style.top = top + 'px';
}
addEventListener('resize', placePop);
$('.inv-box').addEventListener('scroll', placePop);
// Chạm ra ngoài thì đóng bảng chọn.
$('#invModal').addEventListener('click', (e) => {
  if (!selItem || e.target.closest('#itemPop') || e.target.closest('.cell[data-id]')) return;
  selItem = null; renderPop(); $$('.cell.sel').forEach((c) => c.classList.remove('sel'));
});

// ---------- Sự kiện ----------
function leftText(until) {
  const m = Math.max(1, Math.round((until - Date.now()) / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} giờ ${m % 60} phút` : `${m} phút`;
}
const vnTime = (t) => new Date(t + 7 * 3600_000).toISOString().slice(11, 16);
function renderEvents() {
  const G = window.TLGame, st = S.settings;
  const evs = st.events || [];
  $('#evNowList').replaceChildren(...(evs.length ? evs.map((e) => h('div', { class: 'ev-card on ev-' + e.type },
    h('span', { class: 'ev-ic' }, e.icon || '🎊'),
    h('div', {}, h('b', {}, `${e.name} x${e.mult}`), h('div', { class: 'small' }, G.EVENT_TYPES[e.type]?.desc || ''), h('div', { class: 'small ev-left' }, `⏳ Còn ${leftText(e.until)}${e.auto ? ' · theo lịch' : ' · admin mở'}`))))
    : [h('p', { class: 'muted' }, 'Hiện chưa có sự kiện nào. Xem lịch bên dưới.')]));
  const up = st.upcoming || [];
  const rows = G.EVENT_SCHEDULE.map((e) => {
    const T = G.EVENT_TYPES[e.type];
    const live = evs.some((x) => x.auto && x.type === e.type && vnTime(x.until) === String(e.to).padStart(2, '0') + ':00');
    return h('div', { class: 'ev-row ev-' + e.type + (live ? ' live' : '') }, h('span', { class: 'num' }, `${String(e.from).padStart(2, '0')}:00 – ${String(e.to).padStart(2, '0')}:00`),
      h('span', {}, `${T.icon} ${T.name} x${T.mult}`), live ? h('b', { class: 'ev-live' }, 'ĐANG DIỄN RA') : null);
  });
  $('#evSched').replaceChildren(...(st.autoEvents === false ? [h('p', { class: 'muted' }, 'Admin đang tắt sự kiện tự động.')] : rows),
    up[0] ? h('p', { class: 'small ev-next' }, `Tiếp theo: ${up[0].icon} ${up[0].name} lúc ${vnTime(up[0].start)}`) : null);
}

// ---------- Giả kim thuật ----------
let alcMode = 'reforge', alcSel = [];
const ALC_HELP = {
  star: 'Tăng sao món đồ (trong túi hoặc đang mặc) từ +1 đến +10: mỗi sao +8% toàn bộ chỉ số gốc. Tỉ lệ thành công giảm dần; thất bại từ +5 trở lên tụt 1 sao, trừ khi dùng Bùa bảo hộ (gấp 3 Tinh thạch).',
  reforge: 'Chọn 1 món đồ (trong túi hoặc đang mặc) để luyện lại toàn bộ chỉ số ngẫu nhiên. Giữ nguyên tên, bậc, đá khảm. Tốn vàng và Tinh thạch.',
  socket: 'Đồ từ bậc Hiếm có lỗ khảm: Hiếm 1 lỗ, Sử thi 2, Hoàng kim trở lên 3. Khảm đá để cộng chỉ số; gỡ đá tốn vàng, đá trả về kho.',
  fuse: 'Chọn 3 món cùng bậc trong túi để ghép thành 1 món bậc cao hơn (đúng nghề của bạn). Bậc càng cao tỉ lệ thành công càng thấp; thất bại mất 1 món ngẫu nhiên.',
  gems: 'Đá rơi từ quái (6%) và boss (2–5 viên). 3 viên cùng loại, cùng cấp ghép thành 1 viên cấp cao hơn (tối đa cấp 6).',
  dismantle: 'Chọn đồ không dùng để phân giải thành Tinh thạch (đá khảm trên đồ được trả về kho). Đồ đã khóa không phân giải được.',
};
$$('[data-alc]').forEach((b) => b.addEventListener('click', () => { alcMode = b.dataset.alc; alcSel = []; renderAlchemy(); }));
const gemLabel = (k) => { const G = window.TLGame, g = G.parseGem(k), T = G.GEM_TYPES[g.type]; return `${T.name} ${g.lv}`; };
const gemStat = (k) => { const G = window.TLGame, g = G.parseGem(k), T = G.GEM_TYPES[g.type], v = G.gemValue(g.type, g.lv); return T.stat === 'crit' ? `+${(v * 100).toFixed(1)}% ${T.label}` : `+${v} ${T.label}`; };
const gemDot = (k) => h('span', { class: 'gem-dot', style: `--gc:${window.TLGame.GEM_TYPES[window.TLGame.parseGem(k).type].color}` }, window.TLGame.parseGem(k).lv);
function alcItems() {
  const me = S.me;
  const eq = Object.values(me.equip || {}).filter(Boolean).map((it) => ({ it, eq: true }));
  const bag = me.bag.map((it) => ({ it, eq: false }));
  if (alcMode === 'fuse' || alcMode === 'dismantle') return bag;
  return [...eq, ...bag];
}
function renderAlchemy() {
  if (!S || $('[data-panel="alchemy"]').hidden) return;
  const G = window.TLGame, me = S.me;
  me.gems ??= {}; me.mats ??= { tinh: 0 };
  $('#alcTinh').textContent = fmt(me.mats.tinh || 0);
  $$('[data-alc]').forEach((b) => b.classList.toggle('on', b.dataset.alc === alcMode));
  $('#alcHelp').textContent = ALC_HELP[alcMode];
  const multi = alcMode === 'fuse' || alcMode === 'dismantle';
  // Chọn đồ
  if (alcMode === 'gems') $('#alcPick').replaceChildren();
  else {
    const list = alcItems();
    alcSel = alcSel.filter((id) => list.some((x) => x.it.id === id));
    $('#alcPick').replaceChildren(...(list.length ? list.map(({ it, eq }) => {
      const on = alcSel.includes(it.id);
      const b = cell(it, () => {
        if (multi) alcSel = on ? alcSel.filter((x) => x !== it.id) : [...alcSel, it.id].slice(alcMode === 'fuse' ? -3 : -50);
        else alcSel = on ? [] : [it.id];
        renderAlchemy();
      }, (on ? 'sel ' : '') + (eq ? 'eqd' : ''));
      if (it.gems?.length) b.append(h('span', { class: 'cg' }, it.gems.map(gemDot)));
      if (eq) b.append(h('span', { class: 'eqtag' }, 'Mặc'));
      return b;
    }) : [h('p', { class: 'muted' }, 'Không có món đồ nào.')]));
  }
  const W = $('#alcWork');
  const picked = alcSel.map((id) => alcItems().find((x) => x.it.id === id)?.it).filter(Boolean);
  const statTxt = (it) => statLine(it).join(', ') || '—';
  if (alcMode === 'reforge') {
    const it = picked[0];
    if (!it) return W.replaceChildren(h('p', { class: 'muted' }, 'Chọn một món đồ ở trên.'));
    const cost = G.reforgeCost(it);
    W.replaceChildren(h('div', { class: 'alc-box' }, itemTag(it), h('p', { class: 'small' }, `Chỉ số hiện tại: ${statTxt(it)}`),
      h('button', { class: 'btn primary', disabled: me.gold < cost.gold || (me.mats.tinh || 0) < cost.tinh, onclick: async () => {
        const r = await act('/api/reforge', { id: it.id });
        if (r) toast(`Tẩy luyện xong: ${statLine(r.after).join(', ')}`);
      } }, `⚗️ Tẩy luyện · ${fmt(cost.gold)} vàng + ${cost.tinh} Tinh thạch`)));
  } else if (alcMode === 'socket') {
    const it = picked[0];
    if (!it) return W.replaceChildren(h('p', { class: 'muted' }, 'Chọn một món đồ ở trên.'));
    const slots = G.SOCKETS[it.rarity], gems = it.gems || [];
    const owned = Object.entries(me.gems).filter(([, n]) => n > 0).sort();
    const sockets = [];
    for (let i = 0; i < slots; i++) {
      const k = gems[i];
      sockets.push(k ? h('div', { class: 'sock full' }, gemDot(k), h('span', {}, `${gemLabel(k)} · ${gemStat(k)}`),
        h('button', { class: 'btn sm', onclick: () => act('/api/unsocket', { id: it.id, idx: i }, 'Đã gỡ đá') }, `Gỡ · ${G.unsocketCost(G.parseGem(k).lv)} vàng`))
        : h('div', { class: 'sock' }, h('span', { class: 'muted' }, '○ Lỗ trống'),
          owned.length ? h('div', { class: 'sock-gems' }, owned.map(([gk, n]) => h('button', { class: 'btn sm', onclick: () => act('/api/socket', { id: it.id, gem: gk }, `Đã khảm ${gemLabel(gk)}`) }, gemDot(gk), ` ${gemLabel(gk)} ×${n}`)))
            : h('span', { class: 'small muted' }, 'Chưa có đá. Đánh quái, boss để nhặt đá.')));
    }
    W.replaceChildren(h('div', { class: 'alc-box' }, itemTag(it), slots ? h('div', { class: 'socks' }, sockets) : h('p', { class: 'muted' }, 'Món này không có lỗ khảm (cần từ bậc Hiếm trở lên).')));
  } else if (alcMode === 'fuse') {
    const r = picked[0]?.rarity;
    const same = picked.length === 3 && picked.every((x) => x.rarity === r);
    const note = picked.length < 3 ? `Đã chọn ${picked.length}/3 món.` : !same ? '3 món phải cùng bậc.' : r >= 6 ? 'Thần thoại là bậc cao nhất.' : `Ghép thành 1 món [${RAR[r + 1].name}] · tỉ lệ thành công ${Math.round(G.FUSE_RATE[r] * 100)}% · ${fmt(G.fuseCost(r))} vàng`;
    W.replaceChildren(h('div', { class: 'alc-box' }, h('div', { class: 'fuse-row' }, picked.map(itemTag)), h('p', { class: 'small' }, note),
      h('button', { class: 'btn primary', disabled: !same || r >= 6 || me.gold < G.fuseCost(r ?? 0), onclick: async () => {
        if (!confirm(`Ghép 3 món? Tỉ lệ thành công ${Math.round(G.FUSE_RATE[r] * 100)}%, thất bại sẽ mất 1 món ngẫu nhiên.`)) return;
        const res = await act('/api/fuse', { ids: alcSel });
        if (res) { alcSel = []; toast(res.ok ? `✨ Thành công: [${RAR[res.item.rarity].name}] ${res.item.name}` : `💥 Thất bại, mất ${res.lost.name}`, !res.ok); renderAlchemy(); }
      } }, '⚗️ Ghép đồ')));
  } else if (alcMode === 'gems') {
    const head = h('tr', {}, h('th', {}, 'Loại đá'), [1, 2, 3, 4, 5, 6].map((l) => h('th', { class: 'r' }, `Cấp ${l}`)));
    const body = G.GEM_IDS.map((t) => h('tr', {}, h('td', {}, gemDot(G.gemKey(t, 1)), ` ${G.GEM_TYPES[t].name}`, h('div', { class: 'small muted' }, G.GEM_TYPES[t].label)),
      [1, 2, 3, 4, 5, 6].map((l) => {
        const k = G.gemKey(t, l), n = me.gems[k] || 0;
        return h('td', { class: 'r' }, h('div', { class: 'num' + (n ? '' : ' muted') }, n), h('div', { class: 'small muted' }, gemStat(k)),
          l < 6 && n >= 3 ? h('button', { class: 'btn sm', title: `${fmt(G.gemFuseCost(l))} vàng mỗi lần`, onclick: () => act('/api/gemfuse', { type: t, lv: l, times: Math.floor(n / 3) }, `Đã ghép ${Math.floor(n / 3)} viên cấp ${l + 1}`) }, `Ghép ×${Math.floor(n / 3)}`) : null);
      })));
    W.replaceChildren(h('div', { class: 'table-wrap' }, h('table', { class: 'gem-table' }, h('thead', {}, head), h('tbody', {}, body))));
  } else if (alcMode === 'star') {
    const it = picked[0];
    if (!it) return W.replaceChildren(h('p', { class: 'muted' }, 'Chọn một món đồ ở trên.'));
    const st = it.star || 0, cost = G.starCost(it), rate = G.STAR_RATE[st];
    const now = G.itemStats(it), next = G.itemStats({ ...it, star: st + 1 });
    const stars = h('div', { class: 'star-row', 'aria-label': `${st} sao` }, [...Array(G.STAR_MAX)].map((_, i) => h('span', { class: i < st ? 'on' : '' }, '★')));
    const line = (k, label, pct) => (now[k] || next[k]) ? h('li', {}, `${label}: ${pct ? (now[k] * 100).toFixed(1) + '%' : fmt(now[k])}`, st < G.STAR_MAX ? h('span', { class: 'up' }, ` → ${pct ? (next[k] * 100).toFixed(1) + '%' : fmt(next[k])}`) : null) : null;
    const btn = (ward) => {
      const tinh = cost.tinh * (ward ? G.STAR_WARD_MUL : 1);
      return h('button', { class: 'btn ' + (ward ? '' : 'primary'), disabled: st >= G.STAR_MAX || me.gold < cost.gold || (me.mats.tinh || 0) < tinh, onclick: async () => {
        const r = await act('/api/star', { id: it.id, ward });
        if (r) toast(r.ok ? `⭐ Thành công! ${it.name} +${r.star}` : r.dropped ? `💔 Thất bại, tụt xuống +${r.star}` : `💔 Thất bại, giữ nguyên +${r.star}`, !r.ok);
      } }, `${ward ? '🛡️ Có bùa bảo hộ' : '⭐ Tăng sao'} · ${fmt(cost.gold)} vàng + ${tinh} Tinh thạch`);
    };
    W.replaceChildren(h('div', { class: 'alc-box' }, itemTag(it), stars,
      h('ul', { class: 'p-stats' }, line('atk', 'Tấn công'), line('def', 'Phòng thủ'), line('hp', 'Máu'), line('crit', 'Chí mạng', true)),
      st >= G.STAR_MAX ? h('p', { class: 'small' }, `Đã đạt +${G.STAR_MAX} sao tối đa.`)
        : h('p', { class: 'small' }, `Lên +${st + 1}: tỉ lệ thành công ${Math.round(rate * 100)}%. ${st >= G.STAR_SAFE ? 'Thất bại sẽ tụt xuống +' + (st - 1) + ' nếu không dùng bùa bảo hộ.' : 'Thất bại không mất sao.'}`),
      st < G.STAR_MAX ? h('div', { class: 'btn-row' }, btn(false), st >= G.STAR_SAFE ? btn(true) : null) : null));
  } else if (alcMode === 'dismantle') {
    const gain = picked.reduce((a, x) => a + G.dismantleGain(x), 0);
    W.replaceChildren(h('div', { class: 'alc-box' },
      h('p', { class: 'small' }, picked.length ? `Đã chọn ${picked.length} món → nhận ${gain} Tinh thạch.` : 'Chọn đồ ở trên, hoặc phân giải nhanh:'),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn primary', disabled: !picked.length || picked.some((x) => x.locked), onclick: async () => {
          if (!confirm(`Phân giải ${picked.length} món?`)) return;
          const r = await act('/api/dismantle', { ids: alcSel }); if (r) { alcSel = []; toast(`Nhận ${r.gain} Tinh thạch`); renderAlchemy(); }
        } }, '🔷 Phân giải đã chọn'),
        h('button', { class: 'btn sm', onclick: async () => { if (!confirm('Phân giải toàn bộ đồ trắng (trừ đồ khóa)?')) return; const r = await act('/api/dismantle', { maxRarity: 0 }); if (r) toast(`Phân giải ${r.count} món, nhận ${r.gain} Tinh thạch`); } }, 'Phân giải hết đồ trắng'),
        h('button', { class: 'btn sm', onclick: async () => { if (!confirm('Phân giải toàn bộ đồ trắng và xanh lá (trừ đồ khóa)?')) return; const r = await act('/api/dismantle', { maxRarity: 1 }); if (r) toast(`Phân giải ${r.count} món, nhận ${r.gain} Tinh thạch`); } }, 'Phân giải trắng + xanh lá'))));
  }
}

// ---------- Tabs ----------
$$('#tabs button[data-tab]').forEach((b) => b.addEventListener('click', () => {
  const tab = b.dataset.tab;
  $$('#tabs button[data-tab]').forEach((x) => x.classList.toggle('on', x === b));
  $$('.main-col > .panel').forEach((p) => { p.hidden = p.dataset.panel !== tab; });
  $('.side').classList.toggle('show', tab === 'chat');
  $('.log-card').hidden = tab === 'chat';
  if (tab === 'rank') loadRank();
  if (tab === 'alchemy') renderAlchemy();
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
  window.World3D?.onChatLine?.(m);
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
  if (S && !busy && !typing && $('#invModal').hidden && !$('#autoHunt').checked && document.visibilityState === 'visible') refresh();
}, 5000);

renderClassPick();
if (token) startGame(); else $('#auth').hidden = false;

// Bản chơi một người: tin hệ thống và chat được tạo ngay trên máy.
if (OFFLINE) {
  window.addEventListener('tl:chat', (e) => addChat(e.detail));
  document.documentElement.classList.add('offline');
  $('#hOnline').parentElement.textContent = '🐫 Chơi một mình';
}
