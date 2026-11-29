# Ứng dụng Android Thương Lộ (CH Play)

Ứng dụng Android mở máy chủ game trong một khung xem web (WebView). Mọi luật chơi chạy ở máy chủ, nên khi sửa game bạn chỉ cần cập nhật máy chủ. Chỉ phải phát hành bản ứng dụng mới khi đổi icon, tên hoặc địa chỉ máy chủ.

- Mã ứng dụng (package): `com.thuonglo.phuongdong`. Sau lần nộp đầu tiên **không đổi được nữa**.
- Android 7.0 trở lên, target API 36.
- Có màn hình "Không kết nối được máy chủ" kèm nút Thử lại. Nút Quay lại của điện thoại lùi trang trong game. Liên kết ra ngoài thì mở bằng trình duyệt.

## Các bước đưa lên CH Play

### 1. Đưa máy chủ game lên mạng (bắt buộc có https)

Ứng dụng cần một địa chỉ `https://` cố định, ví dụ `https://thuong-lo.onrender.com`. Xem phần *Đưa lên mạng* trong [`../README.md`](../README.md). Mở thử địa chỉ đó trên điện thoại. Nếu chơi được thì làm tiếp.

### 2. Khai báo cho GitHub

Vào kho trên GitHub → **Settings → Secrets and variables → Actions**.

- Tab **Variables** → *New repository variable*: `GAME_URL` = địa chỉ máy chủ ở bước 1.
- Tab **Secrets** → *New repository secret*, tạo 4 secret theo file `HUONG-DAN-KHOA-KY.txt` đi kèm khóa ký:
  `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

Khóa ký (`.jks`) là bằng chứng bạn là chủ ứng dụng. **Cất giữ cẩn thận và không đưa lên kho mã.** Mất khóa thì phải xin Google đặt lại mới cập nhật được ứng dụng.

Muốn tự tạo khóa mới thay vì dùng khóa có sẵn:

```bash
keytool -genkeypair -keystore thuong-lo-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 thuong-lo-upload.jks   # dán kết quả vào secret ANDROID_KEYSTORE_BASE64
```

### 3. Build

Tab **Actions** → **Build ứng dụng Android cho CH Play** → **Run workflow**. Khoảng 5 phút sau, mở lượt chạy đó và tải về:

- `thuong-lo-chplay-aab-vN`: file `.aab` để nộp CH Play.
- `thuong-lo-apk-vN`: file APK để cài thử trực tiếp lên điện thoại Android (cho phép *Cài ứng dụng không rõ nguồn gốc*).

Mỗi lần build, số phiên bản (versionCode) tự tăng theo số lượt chạy.

Workflow cũng tự chạy mỗi khi mã trong `thuong-lo/android/` thay đổi.

### Tự động đẩy lên Google Play

Sau khi đã tải tay file `.aab` **lần đầu** (Google bắt buộc lần đầu phải làm tay trong Play Console, xem bước 4–5), workflow có thể tự đẩy các bản sau lên Google Play:

1. **Google Cloud**: vào <https://console.cloud.google.com>, tạo dự án, bật *Google Play Android Developer API*. Vào **IAM → Service accounts** → tạo tài khoản dịch vụ → **Keys → Add key → JSON**, tải file JSON về.
2. **Play Console** → **Người dùng và quyền** → **Mời người dùng mới**, nhập email của tài khoản dịch vụ, cấp quyền *Phát hành bản phát hành cho kênh thử nghiệm* (và *phát hành chính thức* nếu muốn) cho ứng dụng Thương Lộ.
3. **GitHub** → Settings → Secrets and variables → Actions:
   - Secret `PLAY_SERVICE_ACCOUNT_JSON` = toàn bộ nội dung file JSON.
   - (Tùy chọn) Variable `PLAY_TRACK` = `internal` (mặc định), `alpha` (thử nghiệm kín), `beta` (thử nghiệm mở) hoặc `production`.
   - (Tùy chọn) Variable `PLAY_RELEASE_STATUS` = `draft` khi ứng dụng chưa được duyệt lần nào. Google từ chối bản `completed` cho ứng dụng nháp. Sau khi được duyệt thì xóa biến này.

Từ đó, mỗi lần mã Android trên nhánh `main` thay đổi, bản mới được build, ký và tải lên kênh đã chọn. Trang tóm tắt của lượt chạy ghi rõ đã tải lên hay chưa, và lý do nếu chưa. Có thể chạy tay rồi chọn kênh khác.

Lưu ý: luật chơi, giao diện và thế giới 3D đều nằm ở máy chủ. Sửa những phần đó chỉ cần máy chủ tự cập nhật (Render), không cần đẩy bản ứng dụng mới.

### 4. Tạo ứng dụng trên Google Play Console

1. Đăng ký tài khoản nhà phát triển tại <https://play.google.com/console> (phí một lần 25 USD, cần xác minh danh tính).
2. **Tạo ứng dụng**: tên *Thương Lộ Phương Đông*, ngôn ngữ mặc định Tiếng Việt, loại *Trò chơi*, *Miễn phí*.
3. Điền các mục ở **Bảng điều khiển → Thiết lập ứng dụng**:
   - **Chính sách quyền riêng tư**: `https://<máy-chủ-của-bạn>/privacy`
   - **Quyền truy cập vào ứng dụng**: chọn *Cần quyền truy cập đặc biệt*, tạo sẵn một tài khoản thử và ghi tên đăng nhập, mật khẩu cho người duyệt của Google.
   - **Quảng cáo**: Không chứa quảng cáo.
   - **Xếp hạng nội dung**: điền bảng câu hỏi. Game có bạo lực kiểu hoạt hình (đánh quái) và có chat giữa người chơi.
   - **Đối tượng mục tiêu**: từ 13 tuổi trở lên.
   - **An toàn dữ liệu**: có thu thập *Tên người dùng* và *Tin nhắn trong ứng dụng* (để vận hành game), dữ liệu được mã hóa khi truyền, người dùng **có thể yêu cầu xóa**. Đường dẫn xóa tài khoản: `https://<máy-chủ-của-bạn>/xoa-tai-khoan`
   - **Danh mục**: Trò chơi → Nhập vai (hoặc Mô phỏng).
4. **Trang thông tin cửa hàng**: dùng ảnh có sẵn trong thư mục `art/`:
   - Biểu tượng 512×512: `art/play-icon-512.png`
   - Ảnh nổi bật 1024×500: `art/play-feature-1024x500.png`
   - Ít nhất 2 ảnh chụp màn hình điện thoại: chụp từ ứng dụng sau khi cài thử.
5. Bật **Ký ứng dụng bởi Google Play** (mặc định đã bật). Khóa của bạn chỉ là *khóa tải lên*.

### 5. Thử nghiệm rồi phát hành

Tài khoản nhà phát triển cá nhân tạo sau 13/11/2023 phải **thử nghiệm kín** với ít nhất 12 người trong 14 ngày liên tục mới được phát hành chính thức:

1. **Kiểm thử → Thử nghiệm kín** → tạo bản phát hành → tải file `.aab` lên.
2. Thêm email của ít nhất 12 người thử (ví dụ anh em trong xưởng), gửi họ đường link tham gia.
3. Sau 14 ngày, vào **Phát hành chính thức** → tạo bản phát hành từ bản thử nghiệm → gửi Google duyệt (thường vài ngày).

### Cập nhật ứng dụng về sau

- Sửa game (luật chơi, giao diện web): chỉ cần cập nhật máy chủ, người chơi thấy ngay.
- Sửa ứng dụng Android: chạy lại workflow và tải file `.aab` mới lên Play Console.
