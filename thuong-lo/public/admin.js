'use strict';
// Bảng điều khiển admin: dùng chung phiên đăng nhập với trang game.

const $ = (s) => document.querySelector(s);
const fmt = (n) => Math.floor(n).toLocaleString('vi-VN');
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}
function toast(msg, bad = false) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : '');
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = 'toast'; }, 2800);
}

let token = null;
try { token = localStorage.getItem('tl_token'); } catch {}
let O = null, players = [], selected = null;

async function api(path, body) {
  const res = await fetch(path, { method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({ error: 'Mất kết nối máy chủ' }));
  if (!res.ok) { const e = new Error(data.error || 'Lỗi'); e.code = res.status; throw e; }
  return data;
}

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  try {
    const r = await api('/api/login', { username: f.get('username'), password: f.get('password') });
    if (r.role !== 'admin') throw new Error('Tài khoản này không phải admin');
    token = r.token; try { localStorage.setItem('tl_token', token); } catch {}
    boot();
  } catch (err) { $('#loginErr').textContent = err.message; }
});

async function boot() {
  try { await loadOverview(); } catch (e) {
    $('#panel').hidden = true; $('#loginBox').hidden = false;
    if (token) $('#loginErr').textContent = e.message;
    return;
  }
  $('#loginBox').hidden = true; $('#panel').hidden = false;
  loadPlayers(); loadLogs();
}

async function loadOverview() {
  O = await api('/api/admin/overview');
  const tiles = [
    ['Người chơi', fmt(O.players)], ['Đang online', fmt(O.online)], ['Hoạt động 24 giờ', fmt(O.activeToday)], ['Mới hôm nay', fmt(O.newToday)],
    ['Cấp trung bình', O.avgLevel], ['Tổng vàng lưu hành', fmt(O.totalGold)], ['Bị khóa', fmt(O.banned)],
    ['Đông nhất', [...O.byTown].sort((a, b) => b.n - a.n)[0]?.name || '—'],
  ];
  $('#tiles').replaceChildren(...tiles.map(([k, v]) => h('div', { class: 'card tile' }, h('div', { class: 'label' }, k), h('div', { class: 'v num' }, String(v)))));
  const f = $('#settingsForm');
  for (const k of ['xpRate', 'goldRate', 'dropRate', 'tradeXpRate', 'travelSecondsPerLeg', 'banditRate', 'motd']) f.elements[k].value = O.settings[k];
  f.elements.maintenance.checked = O.settings.maintenance;
  f.elements.registrationOpen.checked = O.settings.registrationOpen;
  f.elements.autoEvents.checked = O.settings.autoEvents !== false;
  const s = O.settings;
  const evs = O.activeEvents || [];
  $('#evNow').textContent = evs.length
    ? 'Đang chạy: ' + evs.map((e) => `${e.icon || ''} ${e.name} x${e.mult} (còn ${Math.round((e.until - Date.now()) / 60000)} phút${e.auto ? ', theo lịch' : ''})`).join('; ')
    : 'Không có sự kiện nào đang chạy.';
  renderMarket();
}

function renderMarket() {
  const goods = Object.entries(O.goods);
  const head = h('tr', {}, h('th', {}, 'Thành'), goods.map(([, g]) => h('th', {}, g.name.split(' ')[0])));
  const rows = O.towns.map((t) => h('tr', {}, h('td', {}, t.name), goods.map(([id]) => {
    const m = O.market[t.id][id];
    return h('td', { class: m > 1.1 ? 'hi' : m < 0.9 ? 'lo' : '' }, m.toFixed(2));
  })));
  $('#mkt').replaceChildren(h('thead', {}, head), h('tbody', {}, rows));
}

async function loadPlayers() {
  const q = $('#q').value.trim();
  const r = await api('/api/admin/players?q=' + encodeURIComponent(q));
  players = r.players;
  const town = (id) => O.towns.find((t) => t.id === id)?.name || id;
  $('#plist').replaceChildren(...players.map((p) => h('tr', { class: p.username === selected ? 'sel' : '', onclick: () => { selected = p.username; renderDetail(); loadPlayers(); } },
    h('td', {}, p.username), h('td', {}, p.name), h('td', { class: 'r num' }, p.level), h('td', { class: 'r num' }, fmt(p.gold)), h('td', {}, town(p.town)),
    h('td', {}, p.role === 'admin' ? h('span', { class: 'st adm' }, 'Admin') : null, ' ', p.banned ? h('span', { class: 'st ban' }, 'Bị khóa') : p.online ? h('span', { class: 'st on' }, 'Online') : h('span', { class: 'small muted' }, ago(p.lastSeen))))));
  if (!players.length) $('#plist').append(h('tr', {}, h('td', { colspan: 6, class: 'muted' }, 'Không tìm thấy ai.')));
  if (selected) renderDetail();
}
function ago(t) {
  if (!t) return 'chưa vào';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.round(m / 60)} giờ trước` : `${Math.round(m / 1440)} ngày trước`;
}
let qTimer; $('#q').addEventListener('input', () => { clearTimeout(qTimer); qTimer = setTimeout(loadPlayers, 250); });

async function doAction(action, value, confirmText) {
  if (confirmText && !confirm(confirmText)) return;
  try {
    const r = await api('/api/admin/player', { username: selected, action, value });
    toast(r.message);
    if (action === 'delete') selected = null;
    await Promise.all([loadPlayers(), loadOverview(), loadLogs()]);
    if (!selected) $('#detail').hidden = true;
  } catch (e) { toast(e.message, true); }
}

function renderDetail() {
  const p = players.find((x) => x.username === selected);
  const box = $('#detail');
  if (!p) { box.hidden = true; return; }
  box.hidden = false;
  const inp = (attrs) => h('input', attrs);
  const goldIn = inp({ type: 'number', value: 1000, 'aria-label': 'Số vàng' });
  const xpIn = inp({ type: 'number', value: 5000, min: 0, 'aria-label': 'Kinh nghiệm' });
  const lvIn = inp({ type: 'number', value: p.level, min: 1, max: 60, 'aria-label': 'Cấp' });
  const potIn = inp({ type: 'number', value: 20, min: 0, 'aria-label': 'Số bình máu' });
  const gemIn = inp({ type: 'number', value: 3, min: 0, 'aria-label': 'Số đá mỗi loại và Tinh thạch' });
  const tpSel = h('select', { 'aria-label': 'Thành' }, O.towns.map((t) => h('option', { value: t.id, selected: t.id === p.town }, t.name)));
  const banIn = inp({ placeholder: 'Lý do khóa', value: p.banReason || '' });
  const pwIn = inp({ type: 'text', placeholder: 'Mật khẩu mới (≥ 6 ký tự)' });
  const cargo = Object.entries(p.cargo || {}).map(([g, n]) => `${n} ${O.goods[g]?.name || g}`).join(', ') || 'trống';
  box.replaceChildren(
    h('div', { class: 'row-between' }, h('div', {}, h('div', { class: 'label' }, 'Chi tiết'), h('h2', {}, `${p.name} (${p.username})`)),
      h('button', { class: 'btn sm', onclick: () => { selected = null; box.hidden = true; loadPlayers(); } }, 'Đóng')),
    h('p', { class: 'muted small' }, `${p.className} · cấp ${p.level} · ${fmt(p.xp)} KN · ${fmt(p.gold)} vàng · hạ ${fmt(p.kills)} quái, ngã ${p.deaths} lần · lãi buôn ${fmt(p.tradeProfit)} · bình máu ${p.potions.nho}/${p.potions.lon} · hàng: ${cargo}${p.travel ? ' · đang di chuyển' : ''} · tạo ngày ${new Date(p.created).toLocaleDateString('vi-VN')}`),
    h('div', { class: 'acts-grid' },
      goldIn, h('button', { class: 'btn sm gold', onclick: () => doAction('gold', +goldIn.value) }, 'Cộng/trừ vàng'),
      xpIn, h('button', { class: 'btn sm', onclick: () => doAction('xp', +xpIn.value) }, 'Tặng KN'),
      lvIn, h('button', { class: 'btn sm', onclick: () => doAction('level', +lvIn.value) }, 'Đặt cấp'),
      potIn, h('button', { class: 'btn sm', onclick: () => doAction('potions', +potIn.value) }, 'Tặng bình máu'),
      gemIn, h('button', { class: 'btn sm', onclick: () => doAction('gems', +gemIn.value) }, 'Tặng đá + Tinh thạch'),
      tpSel, h('button', { class: 'btn sm', onclick: () => doAction('teleport', tpSel.value) }, 'Dịch chuyển'),
      pwIn, h('button', { class: 'btn sm', onclick: () => doAction('password', pwIn.value) }, 'Đổi mật khẩu'),
      banIn, p.banned ? h('button', { class: 'btn sm', onclick: () => doAction('unban') }, 'Mở khóa')
        : h('button', { class: 'btn sm danger', disabled: p.role === 'admin', onclick: () => doAction('ban', banIn.value, `Khóa tài khoản ${p.username}?`) }, 'Khóa tài khoản')),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn sm', onclick: () => doAction('heal') }, 'Hồi đầy máu'),
      h('button', { class: 'btn sm', onclick: () => doAction(p.muted ? 'unmute' : 'mute') }, p.muted ? 'Bỏ cấm chat' : 'Cấm chat'),
      h('button', { class: 'btn sm', disabled: !p.online, onclick: () => doAction('kick') }, 'Đá ra khỏi game'),
      h('button', { class: 'btn sm', onclick: () => doAction('role', p.role === 'admin' ? 'player' : 'admin', p.role === 'admin' ? 'Gỡ quyền admin?' : `Cấp quyền admin cho ${p.username}?`) }, p.role === 'admin' ? 'Gỡ quyền admin' : 'Cấp quyền admin'),
      h('button', { class: 'btn sm danger', onclick: () => doAction('reset', null, `Làm lại nhân vật ${p.name} từ cấp 1?`) }, 'Làm lại nhân vật'),
      h('button', { class: 'btn sm danger', disabled: p.role === 'admin', onclick: () => doAction('delete', null, `Xóa vĩnh viễn tài khoản ${p.username}?`) }, 'Xóa tài khoản')));
}

async function loadLogs() {
  const r = await api('/api/admin/logs');
  $('#logs').replaceChildren(...r.logs.map((l) => h('li', {}, h('span', { class: 'muted small' }, new Date(l.t).toLocaleString('vi-VN') + ' · ' + l.who + ': '), l.text)));
  if (!r.logs.length) $('#logs').append(h('li', { class: 'muted' }, 'Chưa có thao tác nào.'));
}

const formJson = (f) => Object.fromEntries(new FormData(f));
$('#settingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, d = formJson(f);
  for (const k of ['xpRate', 'goldRate', 'dropRate', 'tradeXpRate', 'travelSecondsPerLeg', 'banditRate']) d[k] = +d[k];
  d.maintenance = f.elements.maintenance.checked; d.registrationOpen = f.elements.registrationOpen.checked; d.autoEvents = f.elements.autoEvents.checked;
  if (d.maintenance && !O.settings.maintenance && !confirm('Bật bảo trì sẽ đẩy mọi người chơi ra ngoài. Tiếp tục?')) return;
  try { await api('/api/admin/settings', d); toast('Đã lưu cài đặt'); loadOverview(); loadLogs(); } catch (err) { toast(err.message, true); }
});
$('#eventForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const d = formJson(e.target);
  try { await api('/api/admin/event', { type: d.type, name: d.name, mult: +d.mult, minutes: +d.minutes }); toast('Sự kiện đã bắt đầu'); loadOverview(); loadLogs(); } catch (err) { toast(err.message, true); }
});
$('#evStop').addEventListener('click', async () => { try { await api('/api/admin/event', { stop: true }); toast('Đã dừng sự kiện'); loadOverview(); loadLogs(); } catch (err) { toast(err.message, true); } });
$('#bcForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await api('/api/admin/broadcast', formJson(e.target)); e.target.reset(); toast('Đã gửi thông báo'); loadLogs(); } catch (err) { toast(err.message, true); }
});
$('#chatClear').addEventListener('click', async () => { if (!confirm('Xóa toàn bộ tin nhắn kênh thế giới?')) return; try { await api('/api/admin/chat-clear', {}); toast('Đã xóa chat'); loadLogs(); } catch (err) { toast(err.message, true); } });
$('#giftForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const d = formJson(e.target);
  if (!confirm(`Tặng ${d.gold} vàng và ${d.potions} bình máu cho TẤT CẢ người chơi?`)) return;
  try { await api('/api/admin/gift-all', { gold: +d.gold, potions: +d.potions, reason: d.reason }); toast('Đã gửi quà'); loadOverview(); loadPlayers(); loadLogs(); } catch (err) { toast(err.message, true); }
});
$('#mktReset').addEventListener('click', async () => { try { await api('/api/admin/market-reset', {}); toast('Đã đặt lại giá'); loadOverview(); loadLogs(); } catch (err) { toast(err.message, true); } });
$('#reload').addEventListener('click', boot);

setInterval(() => { if (!$('#panel').hidden && document.visibilityState === 'visible' && !document.activeElement?.closest('#detail, form')) { loadOverview().catch(() => {}); } }, 15000);
boot();
