/**
 * Máy chủ cho ứng dụng "Nhắc giờ xe đón" — Google Apps Script + Google Sheet.
 *  - Lưu lịch phân ca, điểm đón, danh sách công nhân (trang tính DuLieu).
 *  - Nhận điểm danh từ điện thoại công nhân (trang tính DiemDanh).
 *  - Tài khoản phân quyền (trang tính QuanLy):
 *      admin    : toàn quyền, quản lý tài khoản
 *      quanly   : toàn quyền phân ca, điểm đón, xem điểm danh tất cả
 *      totruong : chỉ xem điểm danh của tổ mình, không sửa phân ca
 *  - Tài khoản công nhân (trang tính TaiKhoanNV): đăng nhập bằng Mã NV + mật khẩu.
 *    Lần đầu tự tạo tài khoản bằng Mã NV + Mã xác minh do admin/quản lý cấp.
 *    Công nhân chỉ nhận lịch của chính mình và chỉ điểm danh cho chính mình.
 *
 * Cài đặt / cập nhật: xem README.md trong thư mục này.
 * Sau khi dán bản mới: chạy hàm caiDat một lần, rồi Triển khai → Quản lý các bản triển khai → Sửa → Phiên bản mới.
 */

var SERVER_VERSION = '2026-11-30.2'; // trang quản lý kiểm tra số này để biết máy chủ đã cập nhật chưa
var SHEET_LOG = 'DiemDanh';
var SHEET_ACC = 'QuanLy';
var SHEET_DATA = 'DuLieu';
var SHEET_WACC = 'TaiKhoanNV';
var WACC_HEADERS = ['Mã NV', 'Mã xác minh (dùng 1 lần)', 'Mật khẩu (đã mã hoá, đừng sửa)', 'Muối', 'Tạo tài khoản lúc', 'Đăng nhập cuối', 'Sai liên tiếp', 'Khoá đến', 'Họ tên', 'Mã hết hạn'];
var TOKEN_DAYS = 180;      // phiên đăng nhập; tự gia hạn mỗi lần điện thoại có mạng
var CODE_DAYS_ONE = 7;     // mã cấp lẻ khi công nhân yêu cầu
var CODE_DAYS_BULK = 30;   // mã cấp hàng loạt (nhập Excel, đợt đầu)
var LOG_HEADERS = ['Nhận lúc', 'Ngày ca', 'Mã NV', 'Họ tên', 'Tổ', 'Ca', 'Điểm đón', 'Giờ xe', 'Có mặt lúc', 'Trạng thái', 'Muộn (phút)', 'Mã thiết bị', 'Gửi trễ'];
var ACC_HEADERS = ['Tài khoản', 'Họ tên', 'Mật khẩu', 'Vai trò (admin / quanly / totruong)', 'Tổ phụ trách (tên tổ, cách nhau dấu phẩy)'];
var ROLES = ['admin', 'quanly', 'totruong'];
var CHUNK = 40000;

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function str_(v, max) { return String(v == null ? '' : v).slice(0, max || 120); }
function dateKey_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, ss_().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  return String(v).replace(/^'/, '').trim();
}
function norm_(s) { return String(s || '').trim().toLowerCase(); }

/** Chạy một lần sau mỗi lần dán bản mới: tạo hoặc nâng cấp các trang tính. */
function caiDat() {
  var ss = ss_();
  var log = ss.getSheetByName(SHEET_LOG) || ss.insertSheet(SHEET_LOG);
  if (log.getLastRow() === 0) { log.appendRow(LOG_HEADERS); log.setFrozenRows(1); }
  log.getRange('B:B').setNumberFormat('@');

  var acc = ss.getSheetByName(SHEET_ACC) || ss.insertSheet(SHEET_ACC);
  if (acc.getLastRow() === 0) {
    acc.appendRow(ACC_HEADERS); acc.setFrozenRows(1);
    acc.appendRow(['admin', 'Quản trị', 'doi-mat-khau-nay', 'admin', '']);
  } else {
    // Bản cũ có 4 cột (không có Vai trò): chèn cột Vai trò, người không giới hạn tổ thành admin.
    var head = acc.getRange(1, 1, 1, acc.getLastColumn()).getDisplayValues()[0].map(norm_);
    if (!head.some(function (h) { return h.indexOf('vai tr') === 0; })) {
      acc.insertColumnBefore(4);
      acc.getRange(1, 4).setValue(ACC_HEADERS[3]);
      acc.getRange(1, 5).setValue(ACC_HEADERS[4]);
      var n = acc.getLastRow() - 1;
      if (n > 0) {
        var teams = acc.getRange(2, 5, n, 1).getDisplayValues();
        acc.getRange(2, 4, n, 1).setValues(teams.map(function (t) { return [t[0] ? 'totruong' : 'admin']; }));
      }
    }
  }
  var dat = ss.getSheetByName(SHEET_DATA) || ss.insertSheet(SHEET_DATA);
  dat.getRange('A:A').setNumberFormat('@');
  var wa = ss.getSheetByName(SHEET_WACC) || ss.insertSheet(SHEET_WACC);
  if (wa.getLastRow() === 0) { wa.appendRow(WACC_HEADERS); wa.setFrozenRows(1); }
  else wa.getRange(1, 1, 1, WACC_HEADERS.length).setValues([WACC_HEADERS]); // bản cũ: thêm cột Họ tên, Mã hết hạn
  wa.getRange('A:D').setNumberFormat('@');
  secret_();
}

/* ---------- bảo mật: băm mật khẩu, phiên đăng nhập ---------- */
function secret_() {
  var props = PropertiesService.getScriptProperties();
  var s = props.getProperty('SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('SECRET', s); }
  return s;
}
function b64_(bytes) { return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, ''); }
function hash_(pass, salt) {
  var h = salt + '|' + pass;
  for (var i = 0; i < 300; i++) h = b64_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + '|' + salt, Utilities.Charset.UTF_8));
  return h;
}
function sign_(payload) { return b64_(Utilities.computeHmacSha256Signature(payload, secret_())).slice(0, 32); }
function makeToken_(id, passHash) {
  var exp = Date.now() + TOKEN_DAYS * 86400000;
  var payload = encodeURIComponent(id) + '.' + exp + '.' + passHash.slice(0, 10);
  return payload + '.' + sign_(payload);
}
/** Trả về {id, row} nếu phiên hợp lệ; đổi hoặc đặt lại mật khẩu làm mọi phiên cũ hết hạn. */
function checkToken_(tok) {
  var p = String(tok || '').split('.');
  if (p.length !== 4) return null;
  var payload = p[0] + '.' + p[1] + '.' + p[2];
  if (sign_(payload) !== p[3] || Number(p[1]) < Date.now()) return null;
  var id = decodeURIComponent(p[0]), acc = waccFind_(id);
  if (!acc || !acc.hash || acc.hash.slice(0, 10) !== p[2]) return null;
  return acc;
}

/* ---------- tài khoản công nhân ---------- */
function waccSheet_() { var sh = ss_().getSheetByName(SHEET_WACC); if (!sh) { caiDat(); sh = ss_().getSheetByName(SHEET_WACC); } return sh; }
function waccAll_() {
  var sh = waccSheet_(), out = [];
  if (sh.getLastRow() < 2) return out;
  var v = sh.getRange(2, 1, sh.getLastRow() - 1, WACC_HEADERS.length).getValues();
  for (var i = 0; i < v.length; i++) if (v[i][0] !== '') out.push({ row: i + 2, id: String(v[i][0]).trim(), code: String(v[i][1]).trim(), hash: String(v[i][2]), salt: String(v[i][3]),
    created: v[i][4], last: v[i][5], fails: Number(v[i][6]) || 0, lockUntil: v[i][7] instanceof Date ? v[i][7].getTime() : Number(v[i][7]) || 0,
    name: String(v[i][8] || ''), codeExp: v[i][9] instanceof Date ? v[i][9].getTime() : Number(v[i][9]) || 0 });
  return out;
}
function waccFind_(id) { var k = norm_(id), all = waccAll_(); for (var i = 0; i < all.length; i++) if (norm_(all[i].id) === k) return all[i]; return null; }
function waccWrite_(a) {
  var sh = waccSheet_();
  var row = [a.id, a.code || '', a.hash || '', a.salt || '', a.created || '', a.last || '', a.fails || 0, a.lockUntil ? new Date(a.lockUntil) : '',
    a.name || '', a.codeExp ? new Date(a.codeExp) : ''];
  if (a.row) sh.getRange(a.row, 1, 1, row.length).setValues([row]);
  else { sh.appendRow(row); a.row = sh.getLastRow(); }
}
function workerOf_(id) {
  var d = readData_(); if (!d || !d.workers) return null;
  var k = norm_(id);
  for (var i = 0; i < d.workers.length; i++) if (norm_(d.workers[i].id) === k) return d.workers[i];
  return null;
}
function locked_(a) { return a.lockUntil && a.lockUntil > Date.now(); }
function failed_(a) {
  a.fails = (a.fails || 0) + 1;
  if (a.fails >= 5) { a.lockUntil = Date.now() + 15 * 60000; a.fails = 0; }
  waccWrite_(a);
}
function codeValid_(a) { return !!a.code && (!a.codeExp || a.codeExp > Date.now()); }
function newCode_() {
  var n = 0, bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid(), Utilities.Charset.UTF_8);
  for (var i = 0; i < 4; i++) n = n * 256 + ((bytes[i] + 256) % 256);
  return String(100000 + n % 900000);
}
/** Tạo tài khoản lần đầu, hoặc đặt mật khẩu mới khi quên: cần mã xác minh còn hạn. Mã chỉ dùng được một lần. */
function workerRegister_(d) {
  var a = waccFind_(d.id);
  if (!a || !a.code) return { ok: false, error: 'Mã NV này không có mã xác minh còn hiệu lực (mỗi mã chỉ dùng được một lần). Xin quản lý cấp mã.' };
  if (locked_(a)) return { ok: false, error: 'Nhập sai quá nhiều lần. Thử lại sau 15 phút.' };
  if (!codeValid_(a)) return { ok: false, error: 'Mã xác minh đã hết hạn. Xin quản lý cấp mã mới.' };
  if (norm_(a.code) !== norm_(d.code)) { failed_(a); Utilities.sleep(600); return { ok: false, error: 'Mã xác minh không đúng.' }; }
  if (!d.pass || String(d.pass).length < 6) return { ok: false, error: 'Mật khẩu cần ít nhất 6 ký tự.' };
  var reset = !!a.hash;
  a.salt = Utilities.getUuid().slice(0, 12); a.hash = hash_(String(d.pass), a.salt);
  if (!reset) a.created = new Date();
  a.last = new Date(); a.fails = 0; a.lockUntil = 0; a.code = ''; a.codeExp = 0; // mã đã dùng
  waccWrite_(a);
  return { ok: true, token: makeToken_(a.id, a.hash), id: a.id, reset: reset };
}
function workerLogin_(d) {
  var a = waccFind_(d.id);
  if (a && locked_(a)) return { ok: false, error: 'Nhập sai quá nhiều lần. Thử lại sau 15 phút.' };
  if (!a || !a.hash) { Utilities.sleep(600); return { ok: false, error: 'Mã NV chưa có tài khoản. Bấm "Lần đầu / Quên mật khẩu" và dùng mã xác minh quản lý cấp.' }; }
  if (hash_(String(d.pass || ''), a.salt) !== a.hash) { failed_(a); Utilities.sleep(600); return { ok: false, error: 'Sai mật khẩu. Quên mật khẩu thì xin quản lý mã xác minh mới.' }; }
  a.fails = 0; a.last = new Date(); waccWrite_(a);
  return { ok: true, token: makeToken_(a.id, a.hash), id: a.id };
}
function workerMe_(a) {
  var d = readData_() || {};
  var w = workerOf_(a.id) || { id: a.id, name: a.name || a.id, team: '', stop: '', roster: ['OFF', 'OFF', 'OFF', 'OFF', 'OFF', 'OFF', 'OFF'], overrides: {}, unscheduled: true };
  a.last = new Date(); waccWrite_(a);
  return { ok: true, token: makeToken_(a.id, a.hash), data: { schema: d.schema || 3, version: d.version, updatedBy: d.updatedBy, shifts: d.shifts || {}, stops: d.stops || [], workers: [w] } };
}
function workerChangePass_(a, d) {
  if (hash_(String(d.old || ''), a.salt) !== a.hash) return { ok: false, error: 'Mật khẩu cũ không đúng.' };
  if (!d.pass || String(d.pass).length < 6) return { ok: false, error: 'Mật khẩu mới cần ít nhất 6 ký tự.' };
  a.salt = Utilities.getUuid().slice(0, 12); a.hash = hash_(String(d.pass), a.salt); waccWrite_(a);
  return { ok: true, token: makeToken_(a.id, a.hash) };
}
/** Danh sách tài khoản công nhân cho admin/quản lý: người trong lịch + người đã được cấp mã. Không bao giờ trả mật khẩu. */
function workerAccounts_() {
  var d = readData_() || { workers: [] }, seen = {}, out = [];
  var wacc = {}; waccAll_().forEach(function (a) { wacc[norm_(a.id)] = a; });
  function item(id, name, team, inSchedule) {
    var a = wacc[norm_(id)] || {};
    return { id: id, name: name || a.name || '', team: team || '', inSchedule: inSchedule, active: !!a.hash,
      code: codeValid_(a) ? a.code : '', codeExp: codeValid_(a) && a.codeExp ? new Date(a.codeExp).toISOString() : '',
      last: a.last instanceof Date ? a.last.toISOString() : '', locked: !!(a.lockUntil && a.lockUntil > Date.now()) };
  }
  (d.workers || []).forEach(function (w) { seen[norm_(w.id)] = 1; out.push(item(w.id, w.name, w.team, true)); });
  Object.keys(wacc).forEach(function (k) { if (!seen[k]) out.push(item(wacc[k].id, wacc[k].name, '', false)); });
  return out;
}
/** Cấp mã xác minh (một người hoặc hàng loạt), mở khoá. Admin/quản lý không đặt được mật khẩu của công nhân. */
function saveWorkerAccounts_(changes, days) {
  if (!Array.isArray(changes)) return { ok: false, error: 'Dữ liệu không hợp lệ' };
  if (changes.length > 5000) return { ok: false, error: 'Tối đa 5000 dòng mỗi lần' };
  var all = waccAll_(), byId = {}, issued = [], errors = [];
  all.forEach(function (a) { byId[norm_(a.id)] = a; });
  var sh = waccSheet_(), appends = [];
  changes.forEach(function (c, i) {
    var id = String(c && c.id || '').trim();
    if (!id) return;
    if (!/^[\w.\-\/]{1,30}$/.test(id)) { errors.push('Dòng ' + (i + 1) + ': mã NV "' + id + '" có ký tự lạ'); return; }
    var a = byId[norm_(id)] || { id: id, isNew: true };
    if (c.name) a.name = str_(c.name, 60).trim();
    if (c.code || c.gen) {
      var code = c.code ? str_(c.code, 40).trim() : newCode_();
      if (code.length < 4) { errors.push('Dòng ' + (i + 1) + ': mã xác minh của ' + id + ' cần ít nhất 4 ký tự'); return; }
      a.code = code; a.codeExp = Date.now() + (days || CODE_DAYS_BULK) * 86400000;
      issued.push({ id: a.id, name: a.name || '', code: a.code, exp: new Date(a.codeExp).toISOString(), active: !!a.hash });
    }
    if (c.unlock) { a.fails = 0; a.lockUntil = 0; }
    byId[norm_(id)] = a;
    if (a.isNew) { delete a.isNew; appends.push(a); } else waccWrite_(a);
  });
  if (appends.length) {
    var start = Math.max(sh.getLastRow(), 1) + 1;
    sh.getRange(start, 1, appends.length, WACC_HEADERS.length).setValues(appends.map(function (a) {
      return [a.id, a.code || '', '', '', '', '', 0, '', a.name || '', a.codeExp ? new Date(a.codeExp) : ''];
    }));
  }
  return { ok: true, issued: issued, errors: errors };
}

/* ---------- tài khoản ---------- */
function accCols_(sh) {
  var head = sh.getRange(1, 1, 1, Math.max(5, sh.getLastColumn())).getDisplayValues()[0].map(norm_);
  function find(prefix, dflt) { for (var i = 0; i < head.length; i++) if (head[i].indexOf(prefix) === 0) return i; return dflt; }
  return { user: find('tài khoản', 0), name: find('họ tên', 1), pass: find('mật khẩu', 2), role: find('vai tr', -1), teams: find('tổ phụ', 3) };
}
function readAccounts_() {
  var sh = ss_().getSheetByName(SHEET_ACC);
  if (!sh || sh.getLastRow() < 2) return [];
  var c = accCols_(sh);
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, Math.max(5, sh.getLastColumn())).getDisplayValues();
  return rows.filter(function (r) { return r[c.user]; }).map(function (r) {
    var teams = String(r[c.teams] || '').split(',').map(function (s) { return s.trim(); }).filter(String);
    var role = c.role >= 0 ? norm_(r[c.role]) : (teams.length ? 'totruong' : 'admin');
    if (ROLES.indexOf(role) < 0) role = 'totruong';
    return { user: String(r[c.user]).trim(), name: r[c.name], pass: r[c.pass], role: role, teams: teams };
  });
}
function auth_(user, pass) {
  var list = readAccounts_();
  for (var i = 0; i < list.length; i++) {
    if (norm_(list[i].user) === norm_(user) && list[i].pass && list[i].pass === String(pass || '')) {
      return { user: list[i].user, name: list[i].name, role: list[i].role, teams: list[i].teams };
    }
  }
  return null;
}

/* ---------- dữ liệu lịch (JSON chia nhỏ theo dòng trong DuLieu) ---------- */
function readData_() {
  var sh = ss_().getSheetByName(SHEET_DATA);
  if (!sh || sh.getLastRow() < 1) return null;
  var txt = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(function (r) { return r[0]; }).join('');
  if (!txt) return null;
  try { return JSON.parse(txt); } catch (e) { return null; }
}
function writeData_(obj) {
  var sh = ss_().getSheetByName(SHEET_DATA) || ss_().insertSheet(SHEET_DATA);
  var txt = JSON.stringify(obj), rows = [];
  for (var i = 0; i < txt.length; i += CHUNK) rows.push([txt.slice(i, i + CHUNK)]);
  sh.clear();
  sh.getRange('A:A').setNumberFormat('@');
  sh.getRange(1, 1, rows.length, 1).setValues(rows);
}

/* ---------- điểm danh ---------- */
function checkin_(d) {
  var acc = checkToken_(d.token);
  if (!acc) return { ok: false, error: 'Phiên đăng nhập hết hạn. Đăng nhập lại để gửi điểm danh.', auth: false };
  var w = workerOf_(acc.id) || { id: acc.id, name: acc.name || acc.id, team: '' };
  d.workerId = w.id; d.name = w.name; d.team = w.team || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) return { ok: false, error: 'Thiếu ngày ca' };
  var sh = ss_().getSheetByName(SHEET_LOG);
  if (!sh) { caiDat(); sh = ss_().getSheetByName(SHEET_LOG); }
  var row = [new Date(), "'" + d.date, str_(d.workerId, 30), str_(d.name), str_(d.team), str_(d.shift, 20), str_(d.stop),
    str_(d.pick, 5), d.arrival ? new Date(d.arrival) : '', str_(d.status, 20), d.lateMin == null ? '' : Number(d.lateMin) || 0,
    str_(d.deviceId, 40), d.queued ? 'có' : ''];
  var last = sh.getLastRow(), found = -1;
  if (last > 1) {
    var keys = sh.getRange(2, 2, last - 1, 2).getValues();
    for (var i = keys.length - 1; i >= 0; i--) {
      if (dateKey_(keys[i][0]) === d.date && String(keys[i][1]) === row[2]) { found = i + 2; break; }
    }
  }
  if (found > 0) sh.getRange(found, 1, 1, row.length).setValues([row]);
  else sh.appendRow(row);
  return { ok: true, received: new Date().toISOString() };
}
function report_(m, from, to) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return { ok: false, error: 'Ngày không hợp lệ' };
  var sh = ss_().getSheetByName(SHEET_LOG), out = [];
  var scope = m.role === 'totruong' ? m.teams.map(norm_) : null;
  if (sh && sh.getLastRow() > 1) {
    var vals = sh.getRange(2, 1, sh.getLastRow() - 1, LOG_HEADERS.length).getValues();
    for (var i = 0; i < vals.length; i++) {
      var r = vals[i], date = dateKey_(r[1]);
      if (date < from || date > to) continue;
      if (scope && scope.indexOf(norm_(r[4])) < 0) continue;
      out.push({ received: r[0] instanceof Date ? r[0].toISOString() : '', date: date, workerId: String(r[2]), name: r[3], team: r[4], shift: r[5],
        stop: r[6], pick: String(r[7]), arrival: r[8] instanceof Date ? r[8].toISOString() : '', status: r[9], lateMin: r[10], deviceId: r[11], queued: r[12] === 'có' });
    }
  }
  return { ok: true, manager: m, rows: out };
}

/* ---------- quản lý tài khoản (chỉ admin) ---------- */
function saveAccounts_(m, list) {
  if (!Array.isArray(list)) return { ok: false, error: 'Danh sách tài khoản không hợp lệ' };
  var old = readAccounts_(), byUser = {};
  old.forEach(function (a) { byUser[norm_(a.user)] = a; });
  var seen = {}, rows = [];
  for (var i = 0; i < list.length; i++) {
    var a = list[i], u = String(a.user || '').trim();
    if (!u) return { ok: false, error: 'Dòng ' + (i + 1) + ': thiếu tên tài khoản' };
    if (seen[norm_(u)]) return { ok: false, error: 'Tài khoản "' + u + '" bị trùng' };
    seen[norm_(u)] = 1;
    var role = ROLES.indexOf(a.role) >= 0 ? a.role : 'totruong';
    var pass = a.pass ? String(a.pass) : (byUser[norm_(u)] ? byUser[norm_(u)].pass : '');
    if (!pass) return { ok: false, error: 'Tài khoản "' + u + '" cần mật khẩu' };
    if (pass.length < 6) return { ok: false, error: 'Mật khẩu của "' + u + '" cần ít nhất 6 ký tự' };
    rows.push([u, str_(a.name, 60), pass, role, (a.teams || []).join(', ')]);
  }
  if (!rows.some(function (r) { return r[3] === 'admin'; })) return { ok: false, error: 'Cần giữ ít nhất một tài khoản admin' };
  if (!seen[norm_(m.user)]) return { ok: false, error: 'Không thể tự xoá tài khoản đang đăng nhập' };
  var sh = ss_().getSheetByName(SHEET_ACC);
  sh.clear();
  sh.getRange(1, 1, 1, ACC_HEADERS.length).setValues([ACC_HEADERS]);
  sh.setFrozenRows(1);
  sh.getRange(2, 1, rows.length, ACC_HEADERS.length).setNumberFormat('@').setValues(rows);
  return { ok: true };
}

/* ---------- cổng vào ---------- */
function doGet(e) {
  var p = e.parameter || {};
  if (p.action === 'ping') return json_({ ok: true, version: SERVER_VERSION });
  return json_({ ok: false, error: 'Không rõ yêu cầu' });
}

function doPost(e) {
  var d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Dữ liệu không đọc được' }); }
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (d.action === 'checkin') return json_(checkin_(d));
    if (d.action === 'workerLogin') return json_(workerLogin_(d));
    if (d.action === 'workerRegister') return json_(workerRegister_(d));
    if (d.action === 'me' || d.action === 'workerChangePass') {
      var acc = checkToken_(d.token);
      if (!acc) return json_({ ok: false, error: 'Phiên đăng nhập hết hạn. Đăng nhập lại.', auth: false });
      return json_(d.action === 'me' ? workerMe_(acc) : workerChangePass_(acc, d));
    }

    var m = auth_(d.user, d.pass);
    if (!m) { Utilities.sleep(800); return json_({ ok: false, error: 'Sai tài khoản hoặc mật khẩu', auth: false }); }
    var full = m.role === 'admin' || m.role === 'quanly';

    if (d.action === 'login') return json_({ ok: true, manager: m, version: SERVER_VERSION });
    if (d.action === 'report') return json_(report_(m, d.from || d.date, d.to || d.date));
    if (d.action === 'data') {
      var x0 = readData_();
      if (x0 && m.role === 'totruong') {
        var sc = m.teams.map(norm_);
        x0.workers = (x0.workers || []).filter(function (w) { return sc.indexOf(norm_(w.team)) >= 0; });
      }
      return json_({ ok: true, data: x0 });
    }
    if (d.action === 'workerAccounts') {
      if (!full) return json_({ ok: false, error: 'Chỉ admin và quản lý xem được tài khoản công nhân' });
      return json_({ ok: true, accounts: workerAccounts_() });
    }
    if (d.action === 'issueCode') {
      if (!full) return json_({ ok: false, error: 'Chỉ admin và quản lý cấp được mã xác minh' });
      var w1 = workerOf_(d.id);
      var r1 = saveWorkerAccounts_([{ id: w1 ? w1.id : d.id, name: d.name || (w1 && w1.name) || '', gen: true }], CODE_DAYS_ONE);
      if (!r1.issued.length) return json_({ ok: false, error: r1.errors[0] || 'Thiếu mã NV' });
      return json_({ ok: true, issued: r1.issued[0], inSchedule: !!workerOf_(d.id) });
    }
    if (d.action === 'saveWorkerAccounts') {
      if (!full) return json_({ ok: false, error: 'Chỉ admin và quản lý sửa được tài khoản công nhân' });
      return json_(saveWorkerAccounts_(d.changes, d.days));
    }
    if (d.action === 'saveData') {
      if (!full) return json_({ ok: false, error: 'Tài khoản tổ trưởng không được sửa phân ca' });
      var x = d.data;
      if (!x || typeof x !== 'object' || !x.shifts || !Array.isArray(x.stops) || !Array.isArray(x.workers)) return json_({ ok: false, error: 'Dữ liệu lịch không hợp lệ' });
      x.version = Utilities.formatDate(new Date(), ss_().getSpreadsheetTimeZone(), 'yyyy-MM-dd.HHmm');
      x.updatedBy = m.name || m.user;
      writeData_(x);
      return json_({ ok: true, version: x.version });
    }
    if (d.action === 'accounts') {
      if (m.role !== 'admin') return json_({ ok: false, error: 'Chỉ admin được quản lý tài khoản' });
      return json_({ ok: true, accounts: readAccounts_().map(function (a) { return { user: a.user, name: a.name, role: a.role, teams: a.teams }; }) });
    }
    if (d.action === 'saveAccounts') {
      if (m.role !== 'admin') return json_({ ok: false, error: 'Chỉ admin được quản lý tài khoản' });
      return json_(saveAccounts_(m, d.accounts));
    }
    return json_({ ok: false, error: 'Không rõ yêu cầu' });
  } finally { lock.releaseLock(); }
}
