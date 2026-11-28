# Nhắc Nhở An Toàn Xưởng

Công cụ đào tạo và nhắc nhở an toàn lao động, chạy hoàn toàn trong trình duyệt (một file HTML, không cần cài đặt).

Mở `index.html` bằng trình duyệt trên máy tính, điện thoại hoặc TV ở xưởng.

## Gồm 4 phần
- **Hôm nay**: mỗi ngày một quy tắc (tự đổi theo ngày), khẩu hiệu ngắn, con số cần nhớ, Làm / Không làm, và 1 câu hỏi nhanh. Đếm số ngày học liên tiếp.
- **10 Quy tắc vàng**: thẻ lật theo màu biển báo ISO 7010. Nút **Chiếu lên TV xưởng** tự chuyển quy tắc mỗi 15 giây.
- **Kiểm tra**: 14 câu tình huống, mỗi lượt 5 câu. Câu sai quay lại sớm hơn (lặp lại ngắt quãng).
- **Giao ca 5 phút**: kịch bản họp đầu ca cho tổ trưởng, có nút sao chép.

## Sửa nội dung
Quy tắc nằm trong mảng `RULES`, câu hỏi trong mảng `QUIZ` ở file `nhac-nho-an-toan.html`.
Sau khi sửa, tạo lại `index.html` (bản chạy độc lập) bằng cách thêm phần `<!doctype html>…<head>` ở đầu file.
Tiến độ học lưu trên trình duyệt của từng người (localStorage).
