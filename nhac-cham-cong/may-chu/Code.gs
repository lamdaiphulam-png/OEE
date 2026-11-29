/**
 * Máy chủ cho ứng dụng "Nhắc giờ xe đón" — Google Apps Script + Google Sheet.
 *  - Lưu lịch phân ca, điểm đón, danh sách công nhân (trang tính DuLieu).
 *  - Nhận điểm danh từ điện thoại công nhân (trang tính DiemDanh).
 *  - Tài khoản phân quyền (trang tính QuanLy):
 *      admin    : toàn quyền, quản lý tài khoản
 *      quanly   : toàn quyền phân ca, điểm đón, xem điểm danh tất cả
 *      totruong : chỉ xem điểm danh của tổ mình, không sửa phân ca
 *    Công nhân không cần tài khoản: chỉ xem lịch và gửi điểm danh.
 *
 * Cài đặt / cập nhật: xem README.md trong thư mục này.
 * Sau khi dán bản mới: chạy hàm caiDat một lần, rồi Triển khai → Quản lý các bản triển khai → Sửa → Phiên bản mới.
 */

var SHEET_LOG = 'DiemDanh';
var SHEET_ACC = 'QuanLy';
var SHEET_DATA = 'DuLieu';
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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '') || !d.workerId) return { ok: false, error: 'Thiếu ngày hoặc mã NV' };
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
  if (p.action === 'ping') return json_({ ok: true });
  if (p.action === 'data') return json_({ ok: true, data: readData_() });
  return json_({ ok: false, error: 'Không rõ yêu cầu' });
}

function doPost(e) {
  var d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Dữ liệu không đọc được' }); }
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (d.action === 'checkin') return json_(checkin_(d));

    var m = auth_(d.user, d.pass);
    if (!m) { Utilities.sleep(800); return json_({ ok: false, error: 'Sai tài khoản hoặc mật khẩu', auth: false }); }
    var full = m.role === 'admin' || m.role === 'quanly';

    if (d.action === 'login') return json_({ ok: true, manager: m });
    if (d.action === 'report') return json_(report_(m, d.from || d.date, d.to || d.date));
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
