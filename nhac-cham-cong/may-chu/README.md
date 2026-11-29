# Máy chủ điểm danh (Google Sheets + Apps Script)

Nhận điểm danh từ điện thoại công nhân và cho tài khoản quản lý xem báo cáo.
Miễn phí, không cần máy chủ riêng. Dữ liệu nằm trong một Google Sheet của bạn.

## Cài đặt (khoảng 10 phút, làm một lần, nên làm trên máy tính)

1. Vào https://sheets.new để tạo Google Sheet mới. Đặt tên, ví dụ *Điểm danh xe đón*.
2. Menu **Tiện ích mở rộng → Apps Script**. Xoá hết nội dung có sẵn, dán toàn bộ file `Code.gs` này vào, bấm **Lưu**.
3. Ở thanh trên, chọn hàm **caiDat** → bấm **Chạy**. Google hỏi quyền thì bấm *Xem xét quyền* → chọn tài khoản → *Nâng cao* → *Đi tới dự án* → *Cho phép*.
   Sheet sẽ có 2 trang tính: **DiemDanh** và **QuanLy**.
4. Bấm **Triển khai → Tùy chọn triển khai mới**. Bấm biểu tượng bánh răng → chọn **Ứng dụng web**.
   - Thực thi với tư cách: **Tôi**
   - Người có quyền truy cập: **Bất kỳ ai**
   Bấm **Triển khai** rồi sao chép **URL ứng dụng web** (dạng `https://script.google.com/macros/s/.../exec`).
5. Mở ứng dụng Xe đón → **Dành cho tổ trưởng** → **Sửa trên máy này** → dán URL vào ô **Địa chỉ ứng dụng web Apps Script** → **Kiểm tra kết nối** → **Xuất file lịch xe**, rồi tải file `lich-xe.json` lên GitHub như thường lệ.

## Tài khoản và phân quyền

Trang tính **QuanLy**, mỗi dòng là một tài khoản:

| Tài khoản | Họ tên | Mật khẩu | Vai trò | Tổ phụ trách |
|---|---|---|---|---|
| admin | Quản trị | *đổi ngay* | admin | |
| ql_lan | Quản lý Lan | ... | quanly | |
| tt_a | Tổ trưởng A | ... | totruong | Tổ A |
| tt_bc | Tổ trưởng B, C | ... | totruong | Tổ B, Tổ C |

- **admin**: toàn quyền, quản lý tài khoản. **quanly**: sửa phân ca và xem điểm danh tất cả. **totruong**: chỉ xem điểm danh tổ mình.
- "Tổ phụ trách" ghi **tên tổ** đúng như cột Tổ của công nhân, cách nhau dấu phẩy.
- Admin có thể sửa tài khoản ngay trong `quanly.html` → tab **Tài khoản** (mật khẩu ít nhất 6 ký tự).
- **Đổi mật khẩu mẫu `doi-mat-khau-nay` ngay.**
- Nâng cấp từ bản cũ: chạy `caiDat` một lần, cột Vai trò được thêm tự động (người không ghi tổ thành admin, người có tổ thành tổ trưởng).
- Không chia sẻ Google Sheet này cho người khác, vì mật khẩu nằm trong đó.

Quản lý đăng nhập tại `https://<tài-khoản>.github.io/<repo>/quanly.html`, hoặc bấm **Đăng nhập quản lý** trong ứng dụng.

## Tài khoản công nhân (trang tính TaiKhoanNV)

Mỗi dòng: Mã NV, Mã xác minh, mật khẩu đã mã hoá (đừng sửa), muối, thời điểm tạo, đăng nhập cuối, số lần sai, khoá đến.
Nên quản lý bằng tab **Tài khoản** trong `quanly.html` thay vì sửa tay. Khoá bí mật để ký phiên đăng nhập nằm trong *Cài đặt dự án → Thuộc tính tập lệnh* (`SECRET`); đổi giá trị này sẽ đăng xuất mọi công nhân.

## Lịch phân ca lưu ở đâu

Khi admin hoặc quản lý bấm **Lưu cho mọi người**, toàn bộ lịch (ca, điểm đón, công nhân, phân ca) được lưu vào trang tính **DuLieu** (dạng JSON, đừng sửa tay). Điện thoại công nhân đọc lịch từ đây.

## Dữ liệu ghi nhận

Mỗi lần công nhân bấm "Tôi đã có mặt" hoặc "Hôm nay không đi xe", một dòng được ghi vào **DiemDanh**: ngày ca, mã NV, tổ, ca, điểm đón, giờ xe, giờ có mặt, trạng thái, số phút muộn, mã thiết bị.
Mỗi người mỗi ngày chỉ có một dòng; gửi lại sẽ cập nhật dòng đó. Mất mạng thì điện thoại giữ lại và tự gửi khi có mạng (ghi "Gửi trễ").

## Khi sửa Code.gs

Sau khi sửa, vào **Triển khai → Quản lý các bản triển khai → Sửa (bút chì) → Phiên bản: Mới → Triển khai**. URL giữ nguyên.
