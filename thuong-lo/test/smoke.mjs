// Kiểm tra nhanh máy chủ: khởi động, đăng ký, đánh quái, buôn bán, di chuyển, lệnh admin, xóa tài khoản.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const G = createRequire(import.meta.url)('../public/game.js');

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
  {
    // Thưởng bộ: 3 món cùng bậc nửa thưởng, đủ 6 món thưởng đầy đủ.
    const c = G.newCharacter('t', 'kiem'); c.level = 40;
    const base = G.stats(c).atk;
    G.SLOT_IDS.slice(0, 3).forEach((sl) => { c.equip[sl] = G.makeItem(sl, 40, 4, null, 'kiem'); });
    const half = G.stats(c);
    G.SLOT_IDS.forEach((sl) => { c.equip[sl] = G.makeItem(sl, 40, 4, null, 'kiem'); });
    const full = G.stats(c);
    check(half.set?.pieces === 3 && Math.abs(half.set.pct - 0.06) < 1e-9 && full.set?.full && Math.abs(full.set.pct - 0.12) < 1e-9 && full.atk > base, 'thưởng bộ trang bị (3 món nửa thưởng, đủ 6 món thưởng đầy đủ)');
  }
  const { token } = await api('/api/register', { username: 'ci_test', password: 'secret1', name: 'Kiểm Thử', cls: 'kiem' });
  let s = await api('/api/state', null, token);
  check(s.me.level === 1 && s.town.monsters.length === 4 && s.town.monsters[3].boss, 'tạo nhân vật (mỗi thành 3 quái + 1 boss)');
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
  // Boss: luôn rơi 2 món từ xanh dương trở lên, đồ theo nghề đúng nghề, hồi sinh sau 60 giây.
  await api('/api/admin/player', { username: 'ci_test', action: 'level', value: 60 }, adm);
  { const sp = (await api('/api/state', null, token)).me.statPoints; await api('/api/stat', { stat: 'str', n: Math.floor(sp / 2) }, token); await api('/api/stat', { stat: 'vit', n: sp - Math.floor(sp / 2) }, token); }
  await api('/api/admin/player', { username: 'ci_test', action: 'potions', value: 50 }, adm);
  await sleep(1200);
  // Boss nhiều máu: đánh nhiều đợt, máu boss giữ lại giữa các đợt.
  let br = null, bouts = 0, sawPartial = false, prevHp = Infinity, hpDrops = true;
  for (; bouts < 40; bouts++) {
    br = await api('/api/hunt', { monster: '1-3', autoPotion: true }, token);
    if (br.result.partial) { sawPartial = true; if (!(br.result.bossHp < prevHp)) hpDrops = false; prevHp = br.result.bossHp; }
    if (br.result.win || br.result.death) break;
    await sleep(1150);
  }
  check(sawPartial && hpDrops, `boss phải đánh nhiều đợt, máu boss giảm dần (${bouts + 1} đợt)`);
  check(br.result.win && br.result.items.length >= 2 && br.result.items.every((x) => x.rarity >= 2) && br.result.bossTier >= 0, 'boss có cấp bậc, rơi từ 2 món, từ xanh dương trở lên');
  const bst = (await api('/api/state', null, token)).me.bosses['1-3'];
  check(bst && bst.deadUntil > Date.now() && Number.isFinite(bst.x), 'máy chủ giữ vị trí và thời gian hồi sinh boss');
  check(br.result.items.every((x) => !x.cls || x.cls === 'kiem'), 'đồ theo nghề đúng nghề người đánh');
  await sleep(1200);
  let again = null; try { await api('/api/hunt', { monster: '1-3' }, token); } catch (e) { again = e.message; }
  check(again && again.includes('chưa hồi sinh'), 'boss phải chờ hồi sinh');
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
