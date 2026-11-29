// Kiểm tra nhanh máy chủ: khởi động, đăng ký, đánh quái, buôn bán, di chuyển, lệnh admin, xóa tài khoản.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const PORT = 3999, B = `http://localhost:${PORT}`;
const dir = mkdtempSync(path.join(tmpdir(), 'thuonglo-'));
const srv = spawn(process.execPath, ['server.js'], { cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_PASSWORD: 'admin-test-123' }, stdio: 'inherit' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(p, body, tok) {
  const r = await fetch(B + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json();
  if (!r.ok) throw new Error(`${p} ${r.status} ${j.error}`);
  return j;
}
const check = (ok, msg) => { if (!ok) throw new Error('Sai: ' + msg); console.log('✓', msg); };

try {
  for (let i = 0; i < 50; i++) { try { await api('/api/health'); break; } catch { await sleep(100); } }
  check((await api('/api/health')).ok, 'máy chủ khởi động');
  const { token } = await api('/api/register', { username: 'ci_test', password: 'secret1', name: 'Kiểm Thử', cls: 'kiem' });
  let s = await api('/api/state', null, token);
  check(s.me.level === 1 && s.town.monsters.length === 3, 'tạo nhân vật');
  const r = await api('/api/hunt', { monster: '0-0', autoPotion: true }, token);
  check(typeof r.result.win === 'boolean', 'đánh quái');
  s = (await api('/api/market', { side: 'buy', good: 'lua', qty: 2 }, token)).state;
  check(s.me.cargo.lua === 2, 'mua hàng');
  const adm = (await api('/api/login', { username: 'admin', password: 'admin-test-123' })).token;
  await api('/api/admin/player', { username: 'ci_test', action: 'level', value: 6 }, adm);
  await api('/api/admin/settings', { travelSecondsPerLeg: 1 }, adm);
  await api('/api/travel', { to: 'ngocmon' }, token);
  await sleep(1300);
  s = await api('/api/state', null, token);
  check(s.me.town === 'ngocmon', 'di chuyển sang thành khác');
  const have = s.me.cargo.lua || 0; // có thể đã bị cướp mất một phần trên đường
  if (have) s = (await api('/api/market', { side: 'sell', good: 'lua', qty: have }, token)).state;
  check(!s.me.cargo.lua, 'bán hàng');
  check((await api('/api/move', { x: 1, z: 2 }, token)).ok, 'cập nhật vị trí 3D');
  // Trang bị: chắc chắn rơi đồ, mặc, tháo, cất rương, lấy ra, bán.
  await api('/api/admin/player', { username: 'ci_test', action: 'level', value: 30 }, adm);
  await api('/api/admin/settings', { dropRate: 20 }, adm);
  await sleep(1200);
  const bag0 = (await api('/api/state', null, token)).me.bag.length;
  const hr = await api('/api/hunt', { monster: '1-0', autoPotion: true }, token);
  check(hr.result.win && hr.result.item && hr.state.me.bag.length === bag0 + 1, 'đánh quái rơi đồ có độ hiếm');
  const it = hr.result.item;
  s = (await api('/api/equip', { id: it.id }, token)).state;
  check(s.me.equip[it.slot]?.id === it.id && s.me.bag.length === bag0, 'mặc trang bị');
  s = (await api('/api/unequip', { slot: it.slot }, token)).state;
  check(!s.me.equip[it.slot] && s.me.bag.length === bag0 + 1, 'tháo trang bị');
  s = (await api('/api/chest', { op: 'put', id: it.id }, token)).state;
  check(s.me.chest.length === 1 && s.me.bag.length === bag0, 'cất vào rương kho');
  s = (await api('/api/chest', { op: 'take', id: it.id }, token)).state;
  check(s.me.bag.length === bag0 + 1, 'lấy ra từ rương');
  const g0 = s.me.gold;
  s = (await api('/api/sellitem', { id: it.id }, token)).state;
  check(s.me.bag.length === bag0 && s.me.gold === g0 + it.price, 'bán đồ');
  await api('/api/admin/settings', { dropRate: 1 }, adm);
  await api('/api/delete-account', { password: 'secret1' }, token);
  check((await api('/api/admin/overview', null, adm)).players === 1, 'xóa tài khoản');
  for (const p of ['/', '/admin', '/privacy', '/world3d.js', '/vendor/three.module.min.js', '/manifest.webmanifest']) {
    const res = await fetch(B + p); check(res.ok, `trang ${p}`);
  }
  console.log('Tất cả kiểm tra đều đạt.');
} catch (e) {
  console.error(e.message); process.exitCode = 1;
} finally { srv.kill('SIGTERM'); }
