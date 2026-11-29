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

- Dữ liệu cá nhân (phân ca, đổi ca, lịch sử 60 ngày, cài đặt nhắc) nằm trong bộ nhớ của ứng dụng trên điện thoại.
- **Xuất file sao lưu** / **Nhập file sao lưu** để chuyển sang máy mới hoặc khôi phục.
- Lịch sử 14 ngày có thể **Sao chép CSV** để gửi tổ trưởng qua Zalo hoặc Excel.

## Cập nhật lịch xe cho mọi người (tổ trưởng)

Giờ ca và giờ xe của từng điểm đón nằm trong một file chung: `data/lich-xe.json`.

1. Trong ứng dụng, mở **Dành cho tổ trưởng: sửa lịch xe**, bấm **Sửa lịch trên máy này** và sửa giờ, thêm hoặc xoá điểm đón.
2. Bấm **Xuất file lịch xe**. Bạn sẽ nhận được file `lich-xe.json`.
3. Trên GitHub, vào thư mục `nhac-cham-cong/data/` → *Add file* → *Upload files*, chọn file vừa xuất (thay file cũ), rồi bấm *Commit* vào nhánh `main`.
4. Khoảng 1–2 phút sau, mọi điện thoại sẽ nhận lịch mới ở lần mở ứng dụng tiếp theo.

Cũng có thể sửa trực tiếp file `lich-xe.json` trên GitHub. Mỗi lần sửa thì đổi `version`.

## Đăng ứng dụng (làm một lần)

Ứng dụng được đăng miễn phí bằng GitHub Pages qua workflow `.github/workflows/pages.yml`:

1. Gộp nhánh này vào `main`.
2. Trên GitHub: *Settings → Pages → Build and deployment → Source* chọn **GitHub Actions** (nếu chưa tự bật).
3. Sau khi workflow chạy xong, link ứng dụng là `https://<tên-tài-khoản>.github.io/<tên-repo>/`. Gửi link này cho công nhân.

Khi sửa `index.html`, `app.js` hoặc `style.css`, hãy tăng `VERSION` trong `sw.js`. Ứng dụng trên điện thoại sẽ hiện "Có phiên bản ứng dụng mới".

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
| `sw.js` | Lưu ứng dụng để chạy khi mất mạng, tự lấy lịch xe mới |
