# Nhân Sự Bảo Trì

Công cụ quản lý nhân sự cho quản lý đội bảo trì, gói trong **một file HTML** (`index.html`). Không cần cài đặt, không cần máy chủ, không cần đăng nhập.

## Cách dùng
1. Chép file `index.html` vào máy của quản lý.
2. Mở bằng Chrome hoặc Edge (nhấp đúp vào file). Không dùng chế độ ẩn danh.
3. Thêm nhân sự, sau đó dùng các tab còn lại.

Dữ liệu lưu trong trình duyệt của máy đó. Chỉ người dùng máy đó xem được; nhân viên khác không truy cập.

## Sao lưu (quan trọng)
- Bấm **Xuất file sao lưu** để tải về file `nhansu-baotri-YYYY-MM-DD.json`. Trang sẽ nhắc khi đã quá 7 ngày chưa sao lưu.
- Xóa dữ liệu duyệt web, đổi trình duyệt hoặc đổi máy sẽ mất dữ liệu nếu không có file sao lưu.
- Muốn chuyển sang máy khác: xuất file ở máy cũ, mở `index.html` ở máy mới, bấm **Nhập file sao lưu**.

## Các tab
| Tab | Nội dung |
|---|---|
| Nhân sự | Danh sách, mã NV, vai trò, ca, ngày vào; xem hồ sơ tổng hợp từng người; đánh dấu đã nghỉ để giữ lịch sử |
| Giao việc | Giao việc có hạn, giờ công và phút dừng máy dự kiến. Khi **đóng việc** nhập ngày xong, giờ công và phút dừng máy thực tế. Có thể **đánh dấu làm lại / tái sự cố** và mở lại việc |
| Hiệu suất | KPI theo tháng cho từng người và cả đội (cách tính bên dưới) |
| Đánh giá | Chấm hằng tháng, 6 tiêu chí, thang 1–5, kèm KPI của tháng; điểm mạnh, cần cải thiện; mục tiêu kỳ tới tự thêm vào tab Mục tiêu. Tiêu chí sửa được |
| Kỹ năng | Ma trận mức 0–4 cho từng người × kỹ năng; số người tối thiểu cần ở mức 3 cho mỗi kỹ năng; cảnh báo kỹ năng thiếu người |
| Đào tạo & chứng chỉ | Kế hoạch đào tạo (khóa học, kèm cặp, tự học), khi hoàn thành có thể tự nâng mức kỹ năng. Chứng chỉ có ngày hết hạn, cảnh báo trước 30 ngày |
| Mục tiêu | Mục tiêu phát triển cá nhân, tiến độ %, hạn, trạng thái |

## Cách tính KPI (theo tháng)
| Chỉ số | Cách tính | Tốt / cảnh báo |
|---|---|---|
| Xong đúng hạn | Việc có hạn trong tháng đã xong hoặc đã quá hạn; tỷ lệ việc xong trước hoặc đúng ngày hạn | ≥ 90% / ≥ 75% |
| Giờ thực / dự kiến | Tổng giờ thực tế ÷ tổng giờ dự kiến của việc xong trong tháng | ≤ 110% / ≤ 130% |
| Dừng máy thực tế | Tổng phút dừng máy thực tế của việc xong trong tháng, so với dự kiến | – |
| Tỷ lệ làm lại | Việc xong trong tháng bị đánh dấu làm lại ÷ việc xong trong tháng | ≤ 5% / ≤ 10% |

Xếp loại đánh giá theo điểm trung bình: Xuất sắc ≥ 4,5 · Tốt ≥ 3,5 · Đạt ≥ 2,5 · dưới 2,5 là Cần cải thiện.

## Kiểm thử
```bash
npm install playwright && npx playwright install chromium   # nếu máy chưa có
node hr/tests/e2e.js
```
