# OEE

Repo gồm hai công cụ:
- **Đội Bảo Trì Ca** (bên dưới): ứng dụng FastAPI nhiều người dùng, giao việc theo ca.
- **Nhân Sự Bảo Trì** (`hr/`): một file HTML cho quản lý, gồm KPI, đánh giá, kỹ năng, đào tạo, mục tiêu. Xem [hr/README.md](hr/README.md).

## Đội Bảo Trì Ca

Ứng dụng web quản lý đội bảo trì theo ca: nhân sự, công việc, dự án và lịch ca theo tuần.
Viết bằng Python + FastAPI, dữ liệu lưu trong SQLite.

### Chức năng
- **Lịch ca:** lưới tuần × 3 ca (Ca 1 06–14h, Ca 2 14–22h, Ca 3 22–06h). Mỗi ô hiện người trực, việc được giao và giờ công so với sức chứa của ca (8h × số người).
- **Công việc:** bảng theo trạng thái Chờ làm, Đang làm, Tạm hoãn, Hoàn thành. Có 4 loại việc (PM, CM, kiểm tra, cải tiến); mỗi việc có mã thiết bị, giờ công, ưu tiên và số phút dừng máy dự kiến.
- **Nhân sự:** vai trò, ca mặc định, kỹ năng, tài khoản đăng nhập, tải công việc trong tuần.
- **Dự án:** người phụ trách, thời gian, trạng thái, tiến độ (việc xong / tổng số việc).
- **Tóm tắt:** ca hiện tại, việc trong ca, số người trực, việc quá hạn, phút dừng máy dự kiến trong tuần.

### Phân quyền
| Quyền | Được làm gì |
|---|---|
| Trưởng ca / quản lý (`manager`) | Thêm, sửa, xóa nhân sự, dự án, công việc; tạo tài khoản và đặt mật khẩu |
| Nhân viên (`staff`) | Xem tất cả; chỉ đổi được trạng thái của việc giao cho chính mình |

### Cài đặt và chạy
```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# Tạo tài khoản quản lý đầu tiên (sẽ hỏi mật khẩu)
python -m app.create_admin --username truongca --name "Họ tên trưởng ca"

# Chạy máy chủ (mở cho các máy khác trong mạng nội bộ)
uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Sau đó mở `http://<địa-chỉ-máy-chủ>:8000`, đăng nhập bằng tài khoản quản lý, vào tab **Nhân sự** để thêm người và tạo tài khoản cho từng người.

Nếu quên mật khẩu quản lý, chạy lại `create_admin` với cùng `--username` để đặt mật khẩu mới.

### Cấu hình
| Biến môi trường | Mặc định | Ý nghĩa |
|---|---|---|
| `BAOTRI_DB` | `data/baotri.sqlite3` | Đường dẫn file cơ sở dữ liệu |
| `BAOTRI_SECURE_COOKIE` | (tắt) | Đặt `1` khi chạy sau HTTPS |
| `BAOTRI_ADMIN_PASSWORD` | – | Mật khẩu cho `create_admin` khi không muốn nhập tay |

Sao lưu: chỉ cần chép file `data/baotri.sqlite3`.

### Kiểm thử
```bash
pip install -r requirements-dev.txt
python -m pytest -q
```

### Cấu trúc
```
app/main.py          API và phân quyền
app/db.py            Lược đồ SQLite
app/security.py      Mã hóa mật khẩu (PBKDF2), phiên đăng nhập
app/create_admin.py  Lệnh tạo tài khoản quản lý
app/static/          Giao diện (HTML + JS)
tests/               Kiểm thử API
maintenance-team/    Bản trang tĩnh đầu tiên (giữ để tham khảo)
```
