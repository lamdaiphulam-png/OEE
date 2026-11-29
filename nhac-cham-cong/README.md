# Nhắc giờ xe đón (ứng dụng điện thoại)

Ứng dụng web cài được lên điện thoại (PWA). Nó giúp công nhân ra điểm đón xe đúng giờ và luôn nhớ ca làm.
Không cần App Store hay CH Play, không cần tài khoản, chạy được khi mất mạng.

## Công nhân dùng thế nào

1. Mở link ứng dụng (xem phần Đăng ứng dụng). Android dùng Chrome, iPhone dùng Safari.
2. Cài lên màn hình chính:
   - **Android**: bấm "Cài vào điện thoại" trong ứng dụng, hoặc menu ⋮ → *Thêm vào màn hình chính*.
   - **iPhone**: bấm nút Chia sẻ → *Thêm vào MH chính*.
3. Chọn **điểm đón** và xếp **phân ca tuần**.
4. Bấm **Tải lịch xe (.ics)** rồi mở file và thêm vào Lịch của điện thoại. Lịch điện thoại sẽ báo thức 30 phút và 10 phút trước giờ xe, và báo tối hôm trước, kể cả khi ứng dụng đang tắt. Khi đổi ca hoặc đổi điểm đón thì tải lại lịch.
5. Tới điểm đón thì bấm **Tôi đã có mặt ở điểm đón** để theo dõi lịch sử đúng giờ, muộn hay lỡ xe.

## Lưu trữ dữ liệu

- Trên điện thoại công nhân chỉ có lịch sử 60 ngày và cài đặt nhắc. Điểm danh được gửi về Google Sheet.
- **Sao lưu và khôi phục chỉ dành cho admin và quản lý**: trong `quanly.html`, tab **Phân ca và điểm đón**, mục **Sao lưu và khôi phục**.
  - **Xuất file sao lưu** (.json): toàn bộ ca, điểm đón, công nhân, phân ca, đổi ca; có thể kèm điểm danh trong một khoảng ngày.
  - **Nhập file sao lưu**: xem trước thay đổi, khôi phục vào bản đang sửa, rồi bấm **Lưu cho mọi người**.
- Tổ trưởng và công nhân không có chức năng sao lưu hay khôi phục.

## Phân quyền

| Vai trò | Đăng nhập | Được làm gì |
|---|---|---|
| **Admin** | `quanly.html` | Toàn quyền: phân ca, điểm đón, ca làm việc, nhập/xuất Excel, xem điểm danh tất cả, **quản lý tài khoản** |
| **Quản lý** | `quanly.html` | Phân ca, điểm đón, ca làm việc, nhập/xuất Excel, xem điểm danh tất cả |
| **Tổ trưởng** | `quanly.html` | Chỉ xem điểm danh của tổ mình. Không sửa được phân ca |
| **Công nhân** | Trang chính, bằng **Mã NV + mật khẩu** | Chỉ xem ca, giờ xe, điểm đón của chính mình; điểm danh cho chính mình; chỉnh nhắc nhở, kiểu chuông, âm lượng, rung; đổi mật khẩu |

Quyền được kiểm tra trên máy chủ (Google Apps Script), không chỉ trên giao diện. **Ai cũng phải đăng nhập**: danh sách công nhân và phân ca không còn công khai.

### Tài khoản công nhân

1. Admin hoặc quản lý mở `quanly.html` → tab **Tài khoản** → **Tài khoản công nhân**. Cấp **mã xác minh** cho từng người: gõ tay (ví dụ ngày sinh `15051990`), bấm **Tạo mã ngẫu nhiên cho người chưa có**, hoặc **Nhập mã xác minh từ Excel** (cột "Mã NV" và "Mã xác minh"). Bấm **Lưu tài khoản công nhân**.
2. **Xuất danh sách mã (Excel)** để in phiếu, phát tận tay từng người.
3. Công nhân mở ứng dụng → **Tạo tài khoản lần đầu**: nhập mã NV, mã xác minh, đặt mật khẩu (ít nhất 6 ký tự). Mã NV gắn với ca làm và điểm đón của người đó.
4. Lần sau đăng nhập bằng **mã NV + mật khẩu**. Phiên đăng nhập giữ 60 ngày.
5. Quên mật khẩu: quản lý bấm **Đặt lại mật khẩu** → lưu; công nhân tạo lại tài khoản bằng mã xác minh. Nhập sai 5 lần sẽ bị khoá 15 phút (quản lý có nút **Mở khoá**).

Mật khẩu được mã hoá trên máy chủ. Điểm danh luôn ghi theo người đang đăng nhập, không thể điểm danh thay người khác bằng cách chọn tên.
Tài khoản nằm trong trang tính **QuanLy** của Google Sheet; admin thêm/sửa/xoá tài khoản ngay trong tab **Tài khoản**.

## Phân ca và điểm đón (admin, quản lý)

- Phân ca **theo từng công nhân**: mỗi người có ca riêng từ T2 đến CN và đổi ca theo ngày riêng. Tổ chỉ để nhóm người và giới hạn quyền xem của tổ trưởng.
- **Xếp nhanh**: chọn tổ, thứ, ca để xếp cho cả tổ một lần. **Đổi ca theo ngày** áp dụng cho một người hoặc cả tổ.
- Điểm đón ghi **tên chi tiết**, không dùng mã.
- Bấm **Lưu cho mọi người**: lịch được lưu lên máy chủ và điện thoại công nhân nhận ở lần mở ứng dụng tiếp theo. Không cần tải file lên GitHub.
- File `data/lich-xe.json` chỉ dùng làm bản mẫu ban đầu và chứa địa chỉ máy chủ (`reportUrl`).

## Đăng ứng dụng (làm một lần)

Ứng dụng được đăng miễn phí bằng GitHub Pages qua workflow `.github/workflows/pages.yml`:

1. Gộp nhánh này vào `main`.
2. Trên GitHub: *Settings → Pages → Build and deployment → Source* chọn **GitHub Actions** (nếu chưa tự bật).
3. Sau khi workflow chạy xong, link ứng dụng là `https://<tên-tài-khoản>.github.io/<tên-repo>/`. Gửi link này cho công nhân.

Khi sửa `index.html`, `app.js` hoặc `style.css`, hãy tăng `VERSION` trong `sw.js`. Ứng dụng trên điện thoại sẽ hiện "Có phiên bản ứng dụng mới".

## Nhập / xuất Excel (admin, quản lý)

Trong `quanly.html`, tab **Phân ca và điểm đón**:

1. Bấm **Xuất Excel**. File `phan-ca-diem-don-<ngày>.xlsx` gồm các trang:
   - **Ca**: mã ca, tên ca, giờ bắt đầu, giờ kết thúc.
   - **DiemDon**: tên điểm đón chi tiết và giờ xe đón theo từng mã ca (mỗi cột một ca).
   - **PhanCa**: mỗi công nhân một dòng: mã NV, họ tên, tổ, điểm đón (ghi đúng tên), ca từ T2 đến CN (mã ca hoặc "Nghỉ").
   - **DoiCa**: mã NV, họ tên, ngày, ca, dùng cho đổi ca theo ngày.
2. Sửa file trong Excel hoặc Google Sheets. Có thể thêm hoặc xoá dòng, nhưng **không đổi tên cột**.
3. Bấm **Nhập từ Excel** và chọn file. Ứng dụng báo lỗi theo từng dòng (trùng mã, sai giờ, mã tổ hoặc điểm đón không tồn tại…) và cho xem trước những gì sẽ được thêm, xoá hoặc sửa.
4. Bấm **Áp dụng vào bản đang sửa**, kiểm tra, rồi bấm **Lưu cho mọi người**.

Trang nào không có trong file khi nhập thì giữ nguyên dữ liệu cũ. Ví dụ, nhập một file CSV chỉ có bảng PhanCa thì chỉ thay danh sách công nhân và phân ca.
Giờ ghi được dạng `05:10`, `5h10` hoặc giờ của Excel. Ngày ghi được dạng `2026-12-01`, `01/12/2026` hoặc ngày của Excel.
Nhập và xuất Excel cần có mạng, vì thư viện đọc Excel được tải khi dùng.

## Tài khoản quản lý và báo cáo điểm danh

- Khi công nhân bấm **Tôi đã có mặt ở điểm đón** hoặc **Hôm nay không đi xe**, điểm danh được gửi về Google Sheet của xưởng. Mất mạng thì tự gửi lại sau.
- Quản lý mở `quanly.html` (nút **Đăng nhập quản lý** trong ứng dụng), đăng nhập bằng tài khoản trong trang tính **QuanLy**.
- Báo cáo theo ngày, lọc theo tổ và ca: đúng giờ, đến muộn, chưa điểm danh, không đi xe, chưa đến giờ. Đánh dấu "chung máy" khi một điện thoại điểm danh cho nhiều người.
- Cài máy chủ: xem `may-chu/README.md`.

## Ca làm việc

Mã ca: **S1, S2, S3, S6, S7, HC**. Tổ trưởng sửa giờ, thêm hoặc xoá ca trong mục **Ca làm việc**.

## Các file

| File | Vai trò |
|---|---|
| `index.html`, `style.css`, `app.js` | Giao diện và logic |
| `data/lich-xe.json` | Lịch xe chung do tổ trưởng cập nhật |
| `manifest.webmanifest`, `icons/` | Thông tin để cài lên màn hình chính |
| `quanly.html`, `quanly.js` | Trang quản lý xem báo cáo điểm danh |
| `may-chu/Code.gs` | Máy chủ Google Apps Script nhận điểm danh |
| `common.js` | Mô hình dữ liệu và gọi máy chủ, dùng chung cho hai trang |
| `excel.js` | Nhập / xuất Excel phân ca, điểm đón, công nhân |
| `sw.js` | Lưu ứng dụng để chạy khi mất mạng, tự lấy lịch xe mới |
