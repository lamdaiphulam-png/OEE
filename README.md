# OEE – Công cụ phân tích & đánh giá nhân sự

Ứng dụng web một file (`index.html`), không cần cài đặt hay máy chủ, chạy được cả khi không có mạng. Mở `index.html` bằng trình duyệt (Chrome, Edge, Firefox) là dùng được.

## Phương pháp đánh giá

| Chỉ số | Công thức |
|---|---|
| Chuyên cần (A) | Ngày công thực tế ÷ Ngày công chuẩn |
| Hiệu suất (P) | Sản lượng thực tế ÷ Sản lượng mục tiêu (tối đa 100% khi tính OEE) |
| Chất lượng (Q) | Sản phẩm đạt ÷ Sản lượng thực tế |
| **OEE nhân sự** | A × P × Q (≥ 85% đẳng cấp thế giới, 60–85% khá, < 60% cần cải thiện) |
| Điểm năng lực | Trung bình có trọng số 5 tiêu chí (thang 1–5), quy về thang 100 |
| **Điểm tổng hợp** | OEE × w<sub>OEE</sub> + Năng lực × w<sub>NL</sub> → xếp loại A / B / C / D |

Trọng số, tên tiêu chí năng lực và ngưỡng xếp loại đều chỉnh được trong tab **Cấu hình tiêu chí**.

## Chức năng

- **Tổng quan**: chỉ số chính, điểm và OEE theo phòng ban, phân bố xếp loại, ma trận Hiệu quả × Năng lực, nhận định tự động (điểm nghẽn từng phòng ban, nhóm cần đào tạo), top 5 và 5 nhân viên cần hỗ trợ. Lọc theo phòng ban.
- **Nhân viên**: bảng tìm kiếm, lọc, sắp xếp; thêm / sửa / xóa nhân viên.
- **Hồ sơ đánh giá**: OEE cá nhân, so sánh với trung bình phòng ban, biểu đồ radar năng lực, xếp hạng, đề xuất phát triển; in báo cáo.
- **Nhập / Xuất**: nhập CSV (lưu từ Excel, UTF-8, phân tách `,` hoặc `;`), tải file mẫu, xuất kết quả CSV mở bằng Excel, sao lưu / khôi phục JSON.

## Dữ liệu

Dữ liệu được lưu trong trình duyệt (localStorage) của máy đang dùng, không gửi đi đâu. Hãy dùng **Sao lưu toàn bộ (JSON)** để chuyển dữ liệu sang máy khác hoặc lưu trữ. Lần mở đầu tiên có sẵn 24 nhân viên mẫu; bấm **Xóa toàn bộ** trước khi nhập dữ liệu thật.
