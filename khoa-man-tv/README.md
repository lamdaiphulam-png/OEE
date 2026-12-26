# Khoá Màn TV

Ứng dụng cho **Android TV / Google TV / TV box Android** (Android 7 trở lên): khoá màn hình TV bằng mã PIN và điều khiển TV từ điện thoại. Điện thoại Android hay iPhone đều dùng được, chỉ cần mở trình duyệt, không phải cài gì.

TV Samsung (Tizen), LG (webOS) và TV thường không cài được ứng dụng này, trừ khi gắn thêm TV box Android. Khi đó ứng dụng chỉ khoá được TV box, không khoá được các cổng hoặc kênh khác của TV.

## Làm được gì

- **Khoá / mở ngay** từ điện thoại, hoặc nhập PIN bằng remote để mở.
- **Hẹn giờ**: cho xem 15 phút, 30 phút, 1 giờ, 2 giờ rồi tự khoá. TV báo trước 5 phút và 1 phút.
- **Giờ cấm xem hằng ngày**, chọn theo thứ, ví dụ 21:00 đến 06:00.
- Lời nhắn riêng trên màn hình khoá. Lúc khoá, TV tạm dừng phim và tắt tiếng.
- **Điều khiển**: âm lượng, phát/dừng, mũi tên, OK, Quay lại, Trang chủ, gõ chữ, mở ứng dụng, bật/tắt màn hình.
- Khởi động lại TV vẫn giữ trạng thái khoá.

## Cài đặt

1. Tải APK: trên GitHub vào **Actions → Build Khoá Màn TV**, mở lượt chạy mới nhất, tải `khoa-man-tv-apk` và giải nén.
2. Chép APK sang TV bằng USB (hoặc ứng dụng gửi file) rồi cài, cho phép *cài ứng dụng không rõ nguồn gốc*.
3. Mở **Khoá Màn TV** trên TV, tạo mã PIN.
4. Bấm **Trợ năng** và bật dịch vụ *Khoá Màn TV*. Nếu TV không có mục này thì cấp quyền *Hiển thị trên ứng dụng khác*.
5. Quét mã QR trên TV bằng điện thoại dùng **cùng Wi-Fi**, nhập PIN. Nên thêm trang vào màn hình chính của điện thoại.
6. Bấm **Khoá thử ngay** để kiểm tra.

Nên đặt IP cố định cho TV trong cài đặt của router, nếu không địa chỉ có thể đổi và phải quét lại mã.

### Khi TV không cho cấp quyền

Một số TV ẩn hoặc chặn các mục trên với ứng dụng cài ngoài. Bật *Gỡ lỗi USB / mạng* trên TV rồi dùng máy tính:

```bash
adb connect <IP-của-TV>
adb shell appops set com.khoamantv SYSTEM_ALERT_WINDOW allow
adb shell settings get secure enabled_accessibility_services
adb shell settings put secure enabled_accessibility_services com.khoamantv/com.khoamantv.KeyService
adb shell settings put secure accessibility_enabled 1
```

Nếu lệnh `get` cho thấy TV đang bật dịch vụ trợ năng khác, hãy nối cả tên cũ vào lệnh `put`, cách nhau bằng dấu `:`, để không tắt mất dịch vụ đó. Xong thì tắt gỡ lỗi.

## Giới hạn cần biết

| | Bật Trợ năng | Chỉ có "Hiển thị trên ứng dụng khác" |
|---|---|---|
| Che màn hình | Có | Có, nhưng hệ thống có thể giấu lớp che ở vài trang cài đặt |
| Chặn phím Home, YouTube, Netflix trên remote | Có, tuỳ hãng TV | Không, ứng dụng có thể mở phía sau lớp che |
| Mũi tên, OK, Trang chủ, tắt màn hình từ điện thoại | Có | Không |

- Phím mũi tên và OK hoạt động đầy đủ từ **Android 13**. Bản cũ hơn chỉ dùng được với một số ứng dụng, thường không dùng được trong YouTube.
- "Bật màn hình" chỉ có tác dụng nếu TV vẫn giữ Wi-Fi khi ở chế độ chờ.
- Khi TV **đang mở**, người rành máy vẫn có thể vào Cài đặt để tắt quyền hoặc gỡ ứng dụng. Muốn chặn, hãy dùng thêm khoá Cài đặt hoặc hồ sơ trẻ em có sẵn của TV.
- Dữ liệu giữa điện thoại và TV đi qua `http` trong mạng nhà, không mã hoá. Đừng dùng lại mã PIN ngân hàng, và đừng mở cổng 8765 ra Internet.
- Sai PIN 5 lần thì phải chờ, thời gian chờ tăng dần từ 30 giây.

**Dùng khi không ở nhà:** cài một VPN riêng như Tailscale trên cả TV và điện thoại, rồi mở `http://<IP-Tailscale-của-TV>:8765`.

**Quên PIN:** gỡ ứng dụng rồi cài lại. Nếu TV đang khoá, dùng `adb uninstall com.khoamantv` hoặc khởi động TV vào chế độ an toàn.

**Cập nhật:** APK từ GitHub Actions ký bằng khoá thử tạm nên bản mới thường không cài đè được. Hãy gỡ bản cũ trước, rồi tạo lại PIN và cấp lại quyền.

## Phát triển

```bash
./gradlew testDebugUnitTest assembleDebug
```

Phần quyết định khoá (`LockEngine`), PIN (`PinGuard`), máy chủ (`HttpServer`, `Api`) không phụ thuộc Android. Chạy `FakeTv.main` trong thư mục `app/` để thử trang điều khiển trên máy tính.
