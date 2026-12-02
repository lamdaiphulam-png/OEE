# Thương Lộ Phương Đông

Game web nhiều người chơi thuộc thể loại thương lộ: dẫn đoàn buôn đi qua 6 thành từ Đông sang Tây, đánh quái để lên cấp và buôn hàng để làm giàu. Có kênh chat chung và bảng xếp hạng. Admin quản lý máy chủ ở trang `/admin`.

Thế giới, tên thành, quái vật và vật phẩm trong game đều là sáng tác riêng.

## Cách chơi

- **Thế giới 3D**: mỗi thành là một khung cảnh 3D riêng (kinh đô, cửa ải, ốc đảo, thành đá đỏ, cao nguyên tuyết, cảng biển). Chạm hoặc nhấp mặt đất để đi (hoặc dùng phím WASD/mũi tên), chạm vào quái để chạy tới đánh, kéo để xoay góc nhìn, cuộn hoặc chụm hai ngón để phóng to. Thấy người chơi khác cùng thành đi lại và bong bóng chat trên đầu họ. Bấm ⛶ để chơi toàn màn hình. Máy không hỗ trợ 3D (WebGL) vẫn chơi được bằng các thẻ quái như cũ. Đồ họa tự chọn mức theo sức máy: máy mạnh có phản chiếu bầu trời, bóng mềm và hiệu ứng toả sáng (bloom); máy yếu tắt bớt để không giật. Muốn ép một mức, thêm `?gfx=high` hoặc `?gfx=low` vào cuối link.
- **Phong cách nhập vai cổ điển**: góc nhìn cao từ trên xuống, đồng cỏ có vân lá và bụi cỏ cao lay theo gió, tên nhân vật chữ vàng viền đen, số sát thương đỏ to bật lên. Khi chơi toàn màn hình, các khung đều viền vàng: máu và kinh nghiệm góc trái trên, bản đồ nhỏ vuông có tên bản đồ và toạ độ ở góc phải trên, thanh kỹ năng và thanh menu ở giữa đáy màn hình.
- **Chế độ toàn màn hình kiểu game di động** (nút ⛶; trên điện thoại tự xoay ngang nếu máy cho phép): chân dung, thanh máu và kinh nghiệm ở góc trái, bản đồ nhỏ (chấm đỏ là quái, vàng là boss, xanh là người chơi khác), menu và bảng theo dõi sự kiện, boss, mục tiêu ở góc phải, **cần điều khiển** để đi ở góc dưới trái, cụm **nút đánh ⚔️** (đánh quái gần nhất), 3 nút kỹ năng có vòng hồi chiêu, bình máu, Auto, Boss ở góc dưới phải, chat ở giữa, thanh kinh nghiệm ở đáy. Thành có tường thành, tháp canh, cổng, tượng đá hộ vệ, cờ bay, sân lát đá và núi xa.

- **Săn quái**: mỗi thành có 3 loại quái. Đánh để nhận kinh nghiệm (KN), vàng và bình máu. Bật *Tự động săn* để cày. Bị hạ gục thì mất 10% KN của cấp hiện tại và 3% vàng.
- **Thanh công cụ trên màn hình 3D** (gọn 1 hàng, trên điện thoại 2 hàng; nút ✕ / ☰ để ẩn hiện, game nhớ lựa chọn): nút quái (biểu tượng + cấp, giữ chuột để xem tên) để đánh tay, **▶ Auto** tự đánh con quái gần nhất (bỏ qua quái mạnh hơn mình quá 5 cấp), **👑 Boss** cho tự săn ưu tiên boss khi tỉ lệ thắng ước tính từ 70%, bình máu, hành trang.
- **Trang bị rơi theo màu**: quái thường rơi đồ 16%. 7 bậc: trắng (Thường), xanh lá (Tốt), xanh dương (Hiếm), tím (Sử thi), vàng cam (Hoàng kim, khoảng 1%), đỏ (Huyền thoại, khoảng 0,15%), hồng ánh cầu vồng (Thần thoại, khoảng 0,02%); bậc càng cao chỉ số càng cao và càng nhiều dòng thưởng. Khi rơi đồ có cột sáng đúng màu; từ tím trở lên được báo lên kênh chat.
- **Quái Tinh anh và Thủ lĩnh**: ngoài quái thường, mỗi thành và bí cảnh luôn có 3 quái ◆ **Tinh anh** (to hơn, vòng sáng xanh; máu x3, đánh x1,3, kinh nghiệm và vàng x3, rơi đồ 45% và dễ ra đồ hiếm, 25% rơi đá) và 2 quái ⚜️ **Thủ lĩnh** (to hơn nữa, vòng sáng cam; máu x6, đánh x1,5, kinh nghiệm và vàng x6, luôn rơi 1–2 món từ xanh dương trở lên kèm 1–2 viên đá). Chúng đi lang thang ở chỗ ngẫu nhiên do máy chủ chọn; hạ xong hồi sinh ở chỗ khác sau 30 giây (Tinh anh) hoặc 45 giây (Thủ lĩnh). Auto cũng đánh chúng như quái thường gần nhất.
- **Boss**: mỗi thành có 1 boss (Hổ Vương Rừng Trúc, Sa Mạc Lang Chúa, Bọ Hung Hoàng Kim, Hỏa Thạch Cự Nhân, Băng Tuyết Yêu Hậu, Rồng cát cổ đại), mỗi lần hồi sinh xuất hiện ở **chỗ ngẫu nhiên** với **cấp bậc ngẫu nhiên**: Tinh anh (60%, máu x20, rơi 2 món), Khổng lồ (27%, x32, to hơn, 3 món), Hoàng kim (10%, x48, mạ vàng, 3 món từ tím), Thần thú (3%, x70, khổng lồ màu hồng, 4 món, 13% mỗi món là Thần thoại). **Máu boss giữ lại giữa các lần đánh**: mỗi lần đánh tối đa 6 hiệp, phải đánh nhiều đợt mới hạ được (thanh máu lớn trên đầu boss). Boss giáp dày, cứ 4 hiệp tung **tuyệt chiêu** (x2,2), dưới 30% máu thì **nổi giận** (+30% sức đánh), bỏ đi quá 10 giây thì tự hồi máu. Hạ xong chờ 60 giây; nút boss hiện cấp bậc, đồng hồ hồi sinh và **tỉ lệ thắng ước tính** (có tính bình máu).
- **Trang bị theo nghề**: vũ khí, áo giáp, mũ có hình và tên riêng cho từng nghề (Kiếm khách: kiếm, giáp sắt, mũ trụ; Cung thủ: cung, áo da, mũ trùm; Pháp sư: trượng, pháp bào, mũ phép) và chỉ đúng nghề mới mặc được. Đồ rơi ra và đồ mua ở lò rèn luôn đúng nghề người chơi. Giày, nhẫn, dây chuyền nghề nào cũng dùng được. Vũ khí từ xanh dương trở lên phát sáng theo màu trong 3D; mặc đồ cam thì có hạt sáng bay quanh người.
- **Hành trang** (nút 🎒 hoặc phím I): 6 ô trang bị (vũ khí, áo giáp, mũ, giày, nhẫn, dây chuyền) quanh nhân vật, túi đồ 24 ô, rương kho 60 ô. Chạm vào món đồ là hiện ngay bảng chọn **Mặc vào** hoặc **Bán** (kèm chỉ số so với đồ đang mặc, cất rương, khóa để không bán nhầm); chạm món đang mặc để tháo ra. Có nút bán nhanh đồ trắng và xanh lá. Vũ khí, giáp mua ở lò rèn cũng vào túi.
- **Tự động xử lý đồ và dọn kho** (Hành trang → *⚙️ Tự động xử lý đồ nhặt được*): mỗi màu chọn **Giữ / Bán / Tách** (tách = phân giải lấy Tinh thạch); đồ vừa rơi ra được xử lý ngay theo luật (kể cả khi Auto), túi đầy thì tự dọn theo luật trước khi nhặt. Ngoại lệ bật/tắt được: luôn giữ đồ Di vật, giữ **1 món mạnh nhất mỗi ô** nếu mạnh hơn đồ đang mặc (các món còn lại vẫn xử lý theo luật); mục luật hiện dự kiến khi dọn túi (bán bao nhiêu, tách bao nhiêu, giữ bao nhiêu và vì sao); đồ đã khóa luôn được giữ. Nút **↕️ Sắp xếp** xếp túi và rương theo bậc, ô trang bị, sao, cấp; nút **🧹 Dọn túi theo luật** áp dụng luật cho đồ đang có trong túi.
- **Thưởng bộ trang bị**: mặc nhiều món cùng bậc (từ xanh dương trở lên, đúng nghề, đủ cấp) được cộng % tấn công, phòng thủ, máu. 3 món: nửa thưởng; đủ 6 món: thưởng đầy đủ — Bộ Hiếm +5%, Sử thi +8%, Hoàng kim +12%, Huyền thoại +17% và +3% chí mạng, Thần thoại +24% và +6% chí mạng. Món bậc cao tính cho cả bộ bậc thấp hơn. Xem trong Hành trang, mục *Bộ trang bị* (gập lại được như mục *Chỉ số*).
- **Sự kiện hoạt động** (tab 🎉 Sự kiện, băng rôn trên đầu trang): ✨ **Nhân đôi kinh nghiệm** (đánh quái, buôn bán x2), 💎 **Săn báu vật** (rơi đồ và đá x2, dễ ra đồ hiếm; boss rơi đồ tốt hơn), 💰 **Mưa vàng** (vàng x2). Tự chạy mỗi ngày theo giờ Việt Nam: Mưa vàng 8–10h và 17–19h, Nhân đôi kinh nghiệm 11–13h và 19–21h, Săn báu vật 13–15h và 21–23h. Admin mở thêm được bất kỳ loại nào (hệ số, thời gian tùy chọn) hoặc tắt lịch tự động.
- **Giả kim thuật** (tab ⚗️ Giả kim, hoặc nút *Giả kim* khi chạm vào món đồ):
  - **Tẩy đồ**: luyện lại toàn bộ chỉ số ngẫu nhiên của món đồ (giữ tên, bậc, đá khảm), tốn vàng và Tinh thạch.
  - **Phân giải**: rã đồ không dùng thành Tinh thạch (đá khảm trên đồ được trả về kho); có nút phân giải nhanh đồ trắng, xanh lá.
  - **Ghép đồ**: 3 món cùng bậc thành 1 món bậc cao hơn đúng nghề. Tỉ lệ thành công: trắng→xanh lá 100%, →xanh dương 90%, →tím 80%, →Hoàng kim 65%, →Huyền thoại 50%, →Thần thoại 35%; thất bại mất 1 món ngẫu nhiên.
  - **Ghép đá**: 4 loại đá (Hồng ngọc: tấn công, Lam ngọc: phòng thủ, Lục ngọc: máu, Hoàng ngọc: chí mạng), cấp 1–6. Đá rơi từ quái (6%) và boss (2–5 viên). 3 viên cùng loại, cùng cấp ghép thành 1 viên cấp cao hơn.
  - **Khảm đá**: đồ Hiếm có 1 lỗ, Sử thi 2 lỗ, Hoàng kim trở lên 3 lỗ. Khảm đá để cộng chỉ số; gỡ đá tốn vàng, đá trả về kho.
  - **⭐ Tăng sao** (+1 đến +10): mỗi sao +8% toàn bộ chỉ số gốc của món đồ (+10 mạnh gấp 1,8 lần), giá bán cũng tăng. Tỉ lệ thành công 100%, 95%, 90%, 80%, 70%, 60%, 50%, 40%, 30%, 20%. Thất bại dưới +5 giữ nguyên sao; từ +5 trở lên tụt 1 sao, trừ khi dùng **Bùa bảo hộ** (gấp 3 Tinh thạch). Tốn vàng và Tinh thạch, tăng theo sao, bậc, cấp đồ. Đồ từ +7 có viền vàng phát sáng và được báo lên kênh chat. Mở từ tab Giả kim hoặc nút *⭐ Tăng sao* khi chạm vào món đồ.
- **Lên cấp**: mỗi cấp được 3 điểm tiềm năng để cộng vào Sức mạnh (tấn công) hoặc Thể lực (máu, phòng thủ). Cấp tối đa là 60.
- **Buôn bán**: mua đặc sản ở thành sản xuất, chở tới thành *đang cần* ở xa để bán giá cao. Mỗi đồng lãi cũng cho thêm KN. Mua nhiều làm giá tăng, bán nhiều làm giá giảm, và giá tự trôi về mức gốc theo thời gian.
- **Hành trình**: 9 thành nối nhau từ Đông sang Tây, thành càng xa càng cần cấp cao: Đông Lạc Kinh (1), Ải Ngọc Môn (6), Ốc Đảo Lục Tuyền (12), Hồng Thạch Thành (20), Chợ Bạch Ngọc (28), Cảng Hoàng Hôn (38), 🏝️ Hải Đảo Thiên Thanh (52, đảo nhiệt đới giữa biển xanh), ☁️ Vân Sơn Tiên Cảnh (68, núi tiên trên biển mây, đá trôi lơ lửng), 🌋 Hỏa Diệm Sơn (84, núi lửa, hồ dung nham). Khi chở hàng có thể gặp cướp; thuê tiêu sư hoặc tiêu cục để giảm nguy cơ.
- **Bí cảnh** (map đặc thù ra đồ đẹp, mục ✨ Bí cảnh trong Hành trình): ✨ **Bí Cảnh Kim Long** (cấp 25, phí vào 800 vàng, đền vàng với cột vàng và tượng rồng) và 🔮 **Thần Mộ Thiên Đế** (cấp 60, phí vào 3.000 vàng, lăng mộ tím với lửa linh hồn và tinh thể). Trong bí cảnh: rơi đồ x2,5 và dễ ra đồ hiếm hơn, mọi đồ rơi ra là **Di vật** (tên có chữ *Di vật*, chỉ số mạnh hơn 15%, ô đồ có ánh sáng lướt qua), boss luôn từ bậc Khổng lồ trở lên. Bí cảnh không có chợ và đường vào không gặp cướp.
- **Cấp tối đa 100**; lò rèn bán thêm vũ khí, giáp cấp 55, 65, 75, 85, 95.
- **Cửa hàng**: vũ khí, giáp, phương tiện chở hàng (lừa, lạc đà, xe ngựa…) và bình máu.
- **Hệ phái**: Kiếm khách (cận chiến, máu trâu, giáp dày), Cung thủ (bắn xa, sát thương cao, chí mạng lớn, được bắn trước 2 lượt khi quái chưa áp sát), Pháp sư (phép từ xa, sát thương cao nhất, xuyên 50% giáp, hút máu, được đánh trước 1 lượt). Trong 3D, Cung thủ và Pháp sư đứng xa bắn mũi tên, cầu phép; quái lao tới để đánh trả.
- **Kỹ năng** (tab Nhân vật, nút trên thanh công cụ 3D và trong chế độ toàn màn hình): mỗi nghề **6 kỹ năng** — 2 tấn công, 1 phòng thủ, 1 hồi máu, 2 buff — mở ở cấp 3, 8, 15, 22, 30, 40, nâng tới cấp 10 bằng điểm kỹ năng (mỗi lần lên cấp được 1 điểm). Kiếm khách: 🔥 Liệt Hỏa Trảm, 🛡️ Thiết Bích (khiên), ⚡ Chiến Ý (+tấn công), 🌀 Toàn Phong Trảm (4 nhát), 💚 Hồi Xuân Quyết (hồi máu), 🦁 Bá Vương Giáp (+phòng thủ). Cung thủ: 🏹 Liên Châu Tiễn (3 mũi), 💨 Ảo Ảnh Bộ (né đòn), 🦅 Ưng Nhãn (+chí mạng), 🌧️ Bạo Vũ Tiễn (mưa 6 mũi), 🍃 Thảo Dược Hồi Phong (hồi máu), 🎯 Cuồng Phong Tiễn Ý (+sát thương chí mạng). Pháp sư: 🌩️ Thiên Lôi (bỏ qua giáp), ❄️ Băng Giáp (giảm sát thương), 🌿 Linh Khí Hộ Thể (+máu), ☄️ Hỏa Long Thiên Giáng (2 thiên thạch, bỏ qua giáp), ✨ Hồi Phục Thuật (hồi máu), 🔮 Huyền Lực Bộc Phát (+tấn công phép). Nhiều kỹ năng tấn công sẵn sàng thì tung liên tiếp ở đầu trận. Khi bật Auto, kỹ năng tự dùng lúc sẵn sàng (phòng thủ khi đánh boss hoặc máu dưới 60%, hồi máu khi máu dưới 60%).

## Chơi trên web

<https://lamdaiphulam-png.github.io/OEE/thuong-lo/>

- **Khi đã có máy chủ online** (biến `GAME_URL` trên GitHub, xem phần dưới): link này là **game online nhiều người chơi**. Mọi người đăng ký tài khoản, thấy nhau trong thế giới 3D, chat, có bảng xếp hạng chung. Nhân vật lưu trên máy chủ nên đổi máy vẫn chơi tiếp được. Ứng dụng CH Play dùng chung máy chủ này.
- **Khi chưa có máy chủ**: link là bản chơi một người chạy trong trình duyệt, nhân vật lưu trên máy đang chơi. Không có chat chung, bảng xếp hạng chung và admin.

Trang tự cập nhật mỗi khi `thuong-lo/public/` trên nhánh `main` thay đổi.

## Bật chơi online nhiều người (làm một lần)

1. **Tạo máy chủ**: bấm [**Deploy to Render**](https://render.com/deploy?repo=https://github.com/lamdaiphulam-png/OEE), đăng nhập bằng tài khoản GitHub, nhập mật khẩu admin vào ô `ADMIN_PASSWORD`, bấm **Apply**. Render đọc file `render.yaml` và dựng máy chủ ở Singapore (gần Việt Nam), gói `starter` khoảng 7 USD/tháng, có ổ đĩa 1 GB giữ dữ liệu người chơi.
2. Đợi vài phút. Render cấp địa chỉ dạng `https://thuong-lo-xxxx.onrender.com`. Mở `https://…/api/health`, thấy `{"ok":true,…}` là máy chủ đã chạy.
3. **Nối link GitHub Pages vào máy chủ**: trên GitHub vào kho → **Settings → Secrets and variables → Actions → Variables → New repository variable**, tên `GAME_URL`, giá trị là địa chỉ ở bước 2.
4. Tab **Actions** → **Đăng ứng dụng lên GitHub Pages** → **Run workflow**. Khoảng 1 phút sau, link ở trên thành game online.
5. Đăng nhập trang quản trị tại `https://…onrender.com/admin` (tài khoản `admin`, mật khẩu ở bước 1).

Lưu ý:
- **Gói miễn phí của Render không giữ dữ liệu**: máy chủ ngủ sau 15 phút không ai chơi, mỗi lần ngủ hay cập nhật là mất hết tài khoản. Chỉ dùng để thử. Muốn thử miễn phí thì trong Render chọn **New → Web Service** → kho này, *Root Directory* `thuong-lo`, *Start Command* `npm start`, *Instance Type* **Free**, thêm biến `ADMIN_PASSWORD`. Lần đầu vào sau khi máy chủ ngủ phải chờ khoảng 30–60 giây.
- Bản chơi một người trước đó lưu trên máy từng người, không chuyển sang máy chủ online được. Người chơi tạo tài khoản mới trên bản online.
- Muốn chỉ cho phép trang của mình gọi máy chủ, đặt biến môi trường `ALLOWED_ORIGINS=https://lamdaiphulam-png.github.io` trên Render (mặc định cho phép mọi trang, vẫn an toàn vì đăng nhập dùng mã riêng chứ không dùng cookie).

## Chạy máy chủ

Chỉ cần Node.js 18 trở lên. Không phải cài thư viện nào.

```bash
cd thuong-lo
ADMIN_PASSWORD='mat-khau-cua-ban' npm start
```

Mở `http://localhost:3000` để chơi và `http://localhost:3000/admin` để quản trị.

| Biến môi trường | Ý nghĩa | Mặc định |
|---|---|---|
| `PORT` | Cổng máy chủ | `3000` |
| `ADMIN_USER` | Tên tài khoản admin | `admin` |
| `ADMIN_PASSWORD` | Mật khẩu admin. Đặt biến này để đổi mật khẩu bất cứ lúc nào | Tạo ngẫu nhiên lần đầu, in ra màn hình và lưu vào `data/admin-password.txt` |
| `DATA_DIR` | Thư mục lưu dữ liệu | `thuong-lo/data` |

Toàn bộ dữ liệu (tài khoản, nhân vật, chat, giá chợ, nhật ký admin) nằm trong `data/db.json`. Muốn sao lưu thì chép file này. Thư mục `data/` không được đưa lên git.

### Đưa lên mạng cho người khác chơi

GitHub Pages chỉ chạy trang tĩnh nên không chạy được máy chủ game. Hãy dùng một dịch vụ chạy Node.js hoặc Docker.

**Cách khuyên dùng: Render, tự cập nhật.** Kho đã có sẵn file `render.yaml`. Chỉ cần làm một lần:

1. Đăng nhập <https://dashboard.render.com> bằng tài khoản GitHub.
2. **New → Blueprint** → chọn kho này → nhập `ADMIN_PASSWORD` → **Apply**.
3. Render cấp địa chỉ dạng `https://thuong-lo-xxxx.onrender.com`. Đặt địa chỉ này vào biến `GAME_URL` trên GitHub (xem `android/README.md`).

Từ đó, mỗi lần nhánh `main` thay đổi, GitHub chạy workflow *Kiểm tra máy chủ game* (`npm test`). Workflow chạy xanh thì Render tự triển khai bản mới, dữ liệu người chơi vẫn giữ nguyên trên ổ đĩa `/data`. Gói `starter` (khoảng 7 USD/tháng) là gói rẻ nhất có ổ đĩa lưu trữ. Gói miễn phí sẽ mất dữ liệu mỗi lần triển khai và ngủ khi không có người chơi.

Cách khác:

- **Docker**: `docker build -t thuong-lo thuong-lo && docker run -p 3000:3000 -v thuong-lo-data:/data -e ADMIN_PASSWORD=... thuong-lo`
- **Render / Railway**: tạo Web Service từ repo, *Root directory* là `thuong-lo`, lệnh chạy `npm start`, thêm biến `ADMIN_PASSWORD`. Gắn ổ đĩa lưu trữ (persistent disk) và đặt `DATA_DIR` trỏ vào ổ đó, nếu không dữ liệu sẽ mất mỗi lần triển khai lại.

## Ứng dụng điện thoại (CH Play)

Thư mục [`android/`](android/) chứa ứng dụng Android và hướng dẫn từng bước đưa lên CH Play. Máy chủ có sẵn trang chính sách quyền riêng tư (`/privacy`) và người chơi tự xóa được tài khoản trong tab Nhân vật, hai thứ Google Play bắt buộc.

## Quyền admin

Đăng nhập trang `/admin` bằng tài khoản admin.

- **Tổng quan**: số người chơi, đang online, hoạt động 24 giờ, cấp trung bình, tổng vàng lưu hành, thành đông nhất.
- **Người chơi**: tìm kiếm, xem chi tiết. Có thể cộng/trừ vàng, tặng KN, đặt cấp, tặng bình máu, hồi máu, dịch chuyển, đổi mật khẩu, cấm chat, đá khỏi game, khóa/mở khóa, cấp/gỡ quyền admin, làm lại nhân vật, xóa tài khoản.
- **Cài đặt máy chủ**: hệ số KN, vàng, rơi đồ, KN từ buôn bán, thời gian đi đường, tỉ lệ gặp cướp, lời chào, đóng/mở đăng ký, chế độ bảo trì (chỉ admin vào được).
- **Sự kiện**: nhân KN (ví dụ x2 trong 60 phút), hiện băng rôn cho mọi người chơi.
- **Thông báo toàn server**, **xóa kênh chat**, **tặng quà toàn server**.
- **Kinh tế**: xem hệ số giá ở từng thành, đặt lại giá về mức gốc.
- **Nhật ký thao tác admin**.

## Cấu trúc

- `server.js`: máy chủ HTTP, API, đẩy chat và thông báo theo thời gian thực (Server-Sent Events), lưu dữ liệu.
- `public/game.js`, `public/core.js`: dữ liệu thế giới và luật chơi (chỉ số, chiến đấu, chợ, đi đường). Bản online chạy hai file này trên máy chủ nên người chơi không sửa được vàng hay cấp. Bản một người chạy chúng ngay trong trình duyệt (`public/offline.js`).
- `public/`: giao diện người chơi (`index.html`, `app.js`), thế giới 3D (`world3d.js`, hiệu ứng đồ họa trong `world3d-fx.js`, dùng thư viện three.js r160 đóng gói sẵn trong `public/vendor/`, giấy phép MIT) và trang admin (`admin.html`, `admin.js`).
