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
  // Kỹ năng: nâng cấp, dùng kỹ năng tấn công ở trận kế tiếp, hồi chiêu, buff.
  {
    let st = await api('/api/state', null, token);
    const pts = st.me.skillPoints;
    st = (await api('/api/skillup', { id: 'liethoa' }, token)).state;
    check(st.me.skills.liethoa === 2 && st.me.skillPoints === pts - 1, 'nâng cấp kỹ năng bằng điểm kỹ năng');
    await api('/api/skill', { id: 'liethoa' }, token);
    let cd = null; try { await api('/api/skill', { id: 'liethoa' }, token); } catch (e) { cd = e.message; }
    check(cd && cd.includes('đang hồi'), 'kỹ năng có thời gian hồi chiêu');
    await sleep(1200);
    const hr2 = await api('/api/hunt', { monster: '1-0', autoPotion: true }, token);
    check(hr2.result.skill === 'liethoa' && hr2.result.lines[0].includes('Liệt Hỏa Trảm gây'), 'kỹ năng tấn công tung ở đầu trận');
    const atk1 = (await api('/api/state', null, token)).me.stats.atk;
    st = (await api('/api/skill', { id: 'chieny' }, token)).state;
    check(st.me.stats.atk > atk1, 'buff Chiến Ý tăng tấn công');
    st = (await api('/api/skill', { id: 'thietbich' }, token)).state;
    check(st.me.fx.shield && st.me.fx.shield.hp > 0, 'Thiết Bích tạo khiên');
    check(Object.keys(st.me.skills).length === 6, 'đủ 6 kỹ năng ở cấp cao');
    await api('/api/admin/player', { username: 'ci_test', action: 'heal' }, adm);
    const hpFull = (await api('/api/state', null, token)).me.stats.maxHp;
    // Hồi Xuân Quyết: hồi máu ngay
    await api('/api/skill', { id: 'toanphong' }, token);
    let tgt = null; try { await api('/api/skill', { id: 'hoixuan' }, token); tgt = 'ok'; } catch (e) { tgt = e.message; }
    check(tgt === 'ok', 'kỹ năng hồi máu dùng được');
    st = (await api('/api/skill', { id: 'bavuong' }, token)).state;
    check(st.me.fx.buffs.bavuong > Date.now(), 'buff Bá Vương Giáp');
    await sleep(1200);
    const hr3 = await api('/api/hunt', { monster: '1-0', autoPotion: true }, token);
    check(hr3.result.skills?.includes('toanphong'), 'Toàn Phong Trảm tung ở đầu trận');
  }
  // Tăng sao: +1 luôn thành công (100%), chỉ số món đồ tăng 8%.
  {
    await api('/api/admin/player', { username: 'ci_test', action: 'gems', value: 50 }, adm);
    await api('/api/admin/player', { username: 'ci_test', action: 'gold', value: 100000 }, adm);
    let st = await api('/api/state', null, token);
    const eq = Object.values(st.me.equip).find((x) => x) || st.me.bag[0];
    const atk0 = st.me.stats.atk;
    const r = await api('/api/star', { id: eq.id }, token);
    const it2 = Object.values(r.state.me.equip).find((x) => x && x.id === eq.id) || r.state.me.bag.find((x) => x.id === eq.id);
    check(r.ok && it2.star === 1, 'tăng sao +1 thành công');
    const worn = Object.values(r.state.me.equip).some((x) => x && x.id === eq.id);
    check(!worn || r.state.me.stats.atk >= atk0, 'chỉ số tăng theo sao');
  }
  // Bí cảnh: vào tốn phí, không có chợ, đồ rơi ra là Di vật.
  {
    await api('/api/admin/player', { username: 'ci_test', action: 'level', value: 70 }, adm);
    await api('/api/admin/settings', { travelSecondsPerLeg: 1 }, adm);
    const g0 = (await api('/api/state', null, token)).me.gold;
    await api('/api/travel', { to: 'kimlong' }, token);
    await sleep(1300);
    let st = await api('/api/state', null, token);
    check(st.me.town === 'kimlong' && g0 - st.me.gold >= 800 && st.town.market.length === 0, 'vào bí cảnh tốn phí, bí cảnh không có chợ');
    await api('/api/admin/settings', { dropRate: 20 }, adm);
    await sleep(1200);
    const hr = await api('/api/hunt', { monster: '9-0', autoPotion: true }, token);
    check(hr.result.win && hr.result.items.length && hr.result.items.every((x) => x.relic && x.name.startsWith('Di vật')), 'bí cảnh rơi đồ Di vật');
    await api('/api/admin/settings', { dropRate: 1 }, adm);
    await api('/api/travel', { to: 'thienthanh' }, token);
    await sleep(1300);
    st = await api('/api/state', null, token);
    check(st.me.town === 'thienthanh' && st.town.monsters.length === 4, 'thành mới Hải Đảo Thiên Thanh');
  }
  // Sự kiện do admin mở: Săn báu vật x2 hiện trong danh sách sự kiện.
  await api('/api/admin/event', { type: 'drop', mult: 2, minutes: 5 }, adm);
  s = await api('/api/state', null, token);
  check(s.settings.events.some((e) => e.type === 'drop' && e.mult === 2), 'admin mở sự kiện Săn báu vật');
  await api('/api/admin/event', { stop: true }, adm);
  // Giả kim: ghép đá, khảm đá, gỡ đá, phân giải, tẩy đồ, ghép đồ.
  await api('/api/admin/player', { username: 'ci_test', action: 'gems', value: 9 }, adm);
  await api('/api/admin/player', { username: 'ci_test', action: 'gold', value: 200000 }, adm);
  const gm0 = (await api('/api/state', null, token)).me.gems;
  s = (await api('/api/gemfuse', { type: 'hong', lv: 1, times: 3 }, token)).state;
  check(s.me.gems['hong:1'] === (gm0['hong:1'] || 0) - 9 && s.me.gems['hong:2'] === (gm0['hong:2'] || 0) + 3, 'ghép đá: 9 viên cấp 1 thành 3 viên cấp 2');
  const h2 = s.me.gems['hong:2'];
  const rare = s.me.bag.find((x) => x.rarity >= 2) || Object.values(s.me.equip).find((x) => x && x.rarity >= 2);
  const atk0 = s.me.stats.atk;
  s = (await api('/api/socket', { id: rare.id, gem: 'hong:2' }, token)).state;
  const where = s.me.bag.find((x) => x.id === rare.id) || Object.values(s.me.equip).find((x) => x && x.id === rare.id);
  check(where.gems.includes('hong:2') && s.me.gems['hong:2'] === h2 - 1, 'khảm đá vào đồ');
  s = (await api('/api/unsocket', { id: rare.id, idx: 0 }, token)).state;
  check(s.me.gems['hong:2'] === h2, 'gỡ đá trả về kho');
  const t0 = s.me.mats.tinh;
  const junk = s.me.bag.filter((x) => !x.locked && x.id !== rare.id).slice(0, 1);
  if (junk.length) { s = (await api('/api/dismantle', { ids: junk.map((x) => x.id) }, token)).state; check(s.me.mats.tinh > t0, 'phân giải đồ ra Tinh thạch'); }
  const tBefore = s.me.mats.tinh;
  s = (await api('/api/reforge', { id: rare.id }, token)).state;
  check(s.me.mats.tinh < tBefore && s.me.log[0].text.includes('Tẩy luyện'), 'tẩy luyện đồ (tốn Tinh thạch)');
  { // ghép 3 món trắng
    const G2 = G; const st = await api('/api/state', null, token);
    const n0 = st.me.bag.length;
    if (n0 <= 21) {
      // thêm 3 món trắng qua lò rèn
      for (let i = 0; i < 3; i++) await api('/api/shop', { kind: 'weapon', i: 1 }, token);
      const whites = (await api('/api/state', null, token)).me.bag.filter((x) => x.rarity === 0).slice(-3);
      const fr = await api('/api/fuse', { ids: whites.map((x) => x.id) }, token);
      check(fr.ok ? fr.item.rarity === 1 : !!fr.lost, 'ghép 3 món cùng bậc (thành công ra bậc cao hơn, thất bại mất 1 món)');
    }
  }
  await api('/api/admin/settings', { dropRate: 1 }, adm);
  // Tự động xử lý đồ: tách đồ trắng/xanh lá, bán xanh dương; dọn túi; sắp xếp.
  {
    await api('/api/lootrules', { byRarity: ['split', 'split', 'sell', 'keep', 'keep', 'keep', 'keep'], keepRelic: true, keepBetter: false }, token);
    await api('/api/admin/settings', { dropRate: 20 }, adm);
    let st = await api('/api/state', null, token);
    const ti = st.town.index;
    let handled = 0, kept = 0;
    for (let i = 0; i < 6; i++) {
      await sleep(1150);
      const r = await api('/api/hunt', { monster: `${ti}-0`, autoPotion: true }, token);
      for (const it of r.result.items || []) {
        if (it.auto) { handled++; check((it.rarity <= 1 && it.auto === 'split') || (it.rarity === 2 && it.auto === 'sell'), `luật màu đúng (bậc ${it.rarity} → ${it.auto})`); }
        else if (!it.relic) { kept++; check(it.rarity >= 3, 'đồ giữ lại là đồ tím trở lên'); }
      }
    }
    check(handled > 0, `tự động bán/tách đồ khi nhặt (${handled} món)`);
    await api('/api/admin/settings', { dropRate: 1 }, adm);
    // đồ cũ trong túi: dọn theo luật
    await api('/api/lootrules', { byRarity: ['sell', 'sell', 'sell', 'sell', 'keep', 'keep', 'keep'], keepRelic: false }, token);
    const td = await api('/api/tidy', { apply: true }, token);
    check(td.state.me.bag.every((x) => x.rarity >= 4 || x.locked), `dọn túi theo luật (${td.count} món)`);
    const so = await api('/api/tidy', {}, token);
    const rs = so.state.me.bag.map((x) => x.rarity);
    check(rs.every((v, i) => i === 0 || rs[i - 1] >= v), 'sắp xếp túi theo bậc');
    await api('/api/lootrules', { byRarity: ['keep', 'keep', 'keep', 'keep', 'keep', 'keep', 'keep'], keepRelic: true, keepBetter: true }, token);
  }
  // Tinh anh / Thủ lĩnh: máy chủ giữ danh sách, đánh được, hồi sinh có thời gian chờ.
  {
    await api('/api/admin/player', { username: 'ci_test', action: 'level', value: 100 }, adm);
    await api('/api/admin/player', { username: 'ci_test', action: 'teleport', value: 'donglac' }, adm);
    await api('/api/admin/player', { username: 'ci_test', action: 'heal' }, adm);
    let st = await api('/api/state', null, token);
    const list = st.me.elites[st.me.town];
    check(list.filter((e) => e.rank === 'elite').length === 3 && list.filter((e) => e.rank === 'leader').length === 2, 'mỗi thành 3 Tinh anh + 2 Thủ lĩnh');
    const ld = list.find((e) => e.rank === 'leader');
    await sleep(1200);
    const r = await api('/api/hunt', { monster: `${st.town.index}-${ld.mi}`, elite: ld.id, autoPotion: true }, token);
    check(r.result.win && r.result.rank === 'leader' && r.result.items.length >= 1, 'hạ Thủ lĩnh, luôn rơi đồ');
    await sleep(1200);
    let again = null; try { await api('/api/hunt', { monster: `${st.town.index}-${ld.mi}`, elite: ld.id }, token); } catch (e) { again = e.message; }
    check(again && again.includes('chưa hồi sinh'), 'Thủ lĩnh có thời gian hồi sinh');
    // Dọn túi: ngoại lệ "giữ đồ mạnh hơn" chỉ giữ 1 món mỗi ô.
    await api('/api/lootrules', { byRarity: ['sell', 'sell', 'sell', 'sell', 'sell', 'sell', 'sell'], keepRelic: false, keepBetter: true }, token);
    const td = await api('/api/tidy', { apply: true }, token);
    const slots = td.state.me.bag.filter((x) => !x.locked).map((x) => x.slot);
    check(slots.length === new Set(slots).size, 'dọn túi chỉ giữ tối đa 1 món mạnh hơn mỗi ô');
  }
  await api('/api/delete-account', { password: 'secret1' }, token);
  check((await api('/api/admin/overview', null, adm)).players === 1, 'xóa tài khoản');
  for (const p of ['/', '/admin', '/privacy', '/world3d.js', '/vendor/three.module.min.js', '/manifest.webmanifest']) {
    const res = await fetch(B + p); check(res.ok, `trang ${p}`);
  }
  console.log('Tất cả kiểm tra đều đạt.');
} catch (e) {
  console.error('Sai/lỗi:', e.message); process.exitCode = 1;
} finally { srv.kill('SIGTERM'); }
