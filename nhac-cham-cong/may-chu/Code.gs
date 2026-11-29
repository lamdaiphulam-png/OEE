/**
 * Máy chủ nhận điểm danh cho ứng dụng "Nhắc giờ xe đón".
 * Chạy miễn phí trên Google Apps Script, dữ liệu nằm trong một Google Sheet.
 *
 * Cài đặt (xem README.md trong thư mục này):
 *  1. Tạo Google Sheet mới → Tiện ích mở rộng → Apps Script → dán toàn bộ file này.
 *  2. Chọn hàm "caiDat" → Chạy (một lần) để tạo các trang tính.
 *  3. Triển khai → Tùy chọn triển khai mới → Ứng dụng web
 *       Thực thi với tư cách: Tôi · Ai có quyền truy cập: Bất kỳ ai
 *  4. Sao chép URL ứng dụng web, dán vào ô "Địa chỉ máy chủ báo cáo" trong ứng dụng (mục tổ trưởng).
 */

var SHEET_LOG = 'DiemDanh';
var SHEET_MGR = 'QuanLy';
var LOG_HEADERS = ['Nhận lúc', 'Ngày ca', 'Mã NV', 'Họ tên', 'Tổ', 'Ca', 'Điểm đón', 'Giờ xe', 'Có mặt lúc', 'Trạng thái', 'Muộn (phút)', 'Mã thiết bị', 'Gửi trễ'];
var MGR_HEADERS = ['Tài khoản', 'Họ tên', 'Mật khẩu', 'Tổ phụ trách (để trống = tất cả)'];

/** Chạy một lần để tạo các trang tính. */
function caiDat() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var log = ss.getSheetByName(SHEET_LOG) || ss.insertSheet(SHEET_LOG);
  if (log.getLastRow() === 0) { log.appendRow(LOG_HEADERS); log.setFrozenRows(1); }
  log.getRange('B:B').setNumberFormat('@'); // giữ "Ngày ca" dạng chữ yyyy-mm-dd
  var mgr = ss.getSheetByName(SHEET_MGR) || ss.insertSheet(SHEET_MGR);
  if (mgr.getLastRow() === 0) {
    mgr.appendRow(MGR_HEADERS); mgr.setFrozenRows(1);
    mgr.appendRow(['quanly', 'Quản lý xưởng', 'doi-mat-khau-nay', '']);
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function str_(v, max) { return String(v == null ? '' : v).slice(0, max || 120); }
/** Ngày ca luôn đọc ra dạng yyyy-mm-dd, kể cả khi Google Sheet đã tự đổi thành ngày. */
function dateKey_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  return String(v).replace(/^'/, '').trim();
}

/** Công nhân gửi điểm danh. Mỗi người mỗi ngày ca giữ một dòng; gửi lại thì cập nhật dòng đó. */
function doPost(e) {
  var d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Dữ liệu không đọc được' }); }
  if (d.action !== 'checkin') return json_({ ok: false, error: 'Không rõ yêu cầu' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '') || !d.workerId) return json_({ ok: false, error: 'Thiếu ngày hoặc mã NV' });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_LOG);
    if (!sh) { caiDat(); sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_LOG); }
    var row = [new Date(), "'" + d.date, str_(d.workerId, 30), str_(d.name), str_(d.team), str_(d.shift, 20), str_(d.stop),
      str_(d.pick, 5), d.arrival ? new Date(d.arrival) : '', str_(d.status, 20), d.lateMin == null ? '' : Number(d.lateMin) || 0,
      str_(d.deviceId, 40), d.queued ? 'có' : ''];
    var last = sh.getLastRow();
    var found = -1;
    if (last > 1) {
      var keys = sh.getRange(2, 2, last - 1, 2).getValues();
      for (var i = keys.length - 1; i >= 0; i--) {
        if (dateKey_(keys[i][0]) === d.date && String(keys[i][1]) === row[2]) { found = i + 2; break; }
      }
    }
    if (found > 0) sh.getRange(found, 1, 1, row.length).setValues([row]);
    else sh.appendRow(row);
  } finally { lock.releaseLock(); }
  return json_({ ok: true, received: new Date().toISOString() });
}

function findManager_(user, pass) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_MGR);
  if (!sh || sh.getLastRow() < 2) return null;
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getDisplayValues();
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][0] && rows[i][0].trim().toLowerCase() === String(user || '').trim().toLowerCase() && rows[i][2] === String(pass || '')) {
      return { user: rows[i][0].trim(), name: rows[i][1], teams: rows[i][3].split(',').map(function (s) { return s.trim(); }).filter(String) };
    }
  }
  return null;
}

/** Quản lý đăng nhập và xem báo cáo. */
function doGet(e) {
  var p = e.parameter || {};
  if (p.action === 'ping') return json_({ ok: true });
  var m = findManager_(p.user, p.pass);
  if (!m) { Utilities.sleep(800); return json_({ ok: false, error: 'Sai tài khoản hoặc mật khẩu' }); }
  if (p.action === 'login') return json_({ ok: true, manager: m });
  if (p.action === 'report') {
    var from = p.from || p.date, to = p.to || p.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return json_({ ok: false, error: 'Ngày không hợp lệ' });
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_LOG);
    var out = [];
    if (sh && sh.getLastRow() > 1) {
      var vals = sh.getRange(2, 1, sh.getLastRow() - 1, LOG_HEADERS.length).getValues();
      for (var i = 0; i < vals.length; i++) {
        var r = vals[i], date = dateKey_(r[1]);
        if (date < from || date > to) continue;
        if (m.teams.length && m.teams.indexOf(String(r[4])) < 0) continue;
        out.push({ received: r[0] instanceof Date ? r[0].toISOString() : '', date: date, workerId: String(r[2]), name: r[3], team: r[4], shift: r[5],
          stop: r[6], pick: String(r[7]), arrival: r[8] instanceof Date ? r[8].toISOString() : '', status: r[9], lateMin: r[10], deviceId: r[11], queued: r[12] === 'có' });
      }
    }
    return json_({ ok: true, manager: m, rows: out });
  }
  return json_({ ok: false, error: 'Không rõ yêu cầu' });
}
