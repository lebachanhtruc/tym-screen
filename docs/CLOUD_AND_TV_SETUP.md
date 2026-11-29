# Hướng Dẫn Triển Khai TYM Screen (Cloud Miễn Phí + TV TCL Fire TV)

Tài liệu vận hành thực tế cho **TYM Production** — từ chạy thử nội bộ tại **Pâtisserie Dzung** đến triển khai Cloud (`\$0/tháng`) và mở rộng cho 10–50+ quán khách hàng.

---

## Phần 1: Chạy Thử Ngay Tại Chỗ (Local Pilot Mode — 30 Giây)

Không cần cấu hình Cloud trước. Web Studio tự động nạp sẵn **4 video dọc 9:16 của Pâtisserie Dzung**:

```bash
cd apps/admin-web
npm run dev
```

Mở trình duyệt: `http://localhost:3050`
- Mật khẩu mặc định: `tym2026`
- Nếu muốn TV TCL chung mạng Wi-Fi kết nối thử với máy Mac: mở app TYM Screen trên TV → bấm phím **MENU** (hoặc giữ **OK**) → nhập `http://<IP-máy-Mac>:3050`.

---

## Phần 2: Triển Khai Cloud Miễn Phí (`\$0/tháng`) Để Điều Khiển Từ Bất Cứ Đâu

### Bước 1 — Supabase PostgreSQL (Miễn phí)
1. Vào [supabase.com](https://supabase.com) → tạo Project mới (chọn region **East US / Canada Central** cho độ trễ thấp tại Montréal/Brossard).
2. Mở **SQL Editor** → chạy toàn bộ file `supabase/migrations/001_init_tym_screen.sql`.
3. Chạy tiếp file `supabase/seed_patisserie_dzung.sql` để tạo sẵn Organization **TYM Production** và quán **Pâtisserie Dzung — Brossard**.
4. Vào **Project Settings → API** copy:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`

### Bước 2 — Cloudflare R2 (10 GB miễn phí · `\$0` cước tải video)
1. Vào [dash.cloudflare.com](https://dash.cloudflare.com) → **R2 Object Storage** → tạo Bucket tên `tym-screen-media`.
2. Bật **Public Development URL** (hoặc gắn custom domain `media.tymscreen.ca`) để lấy `R2_PUBLIC_URL`.
3. Vào **Settings → CORS Policy** của Bucket, thêm rule cho phép trình duyệt upload trực tiếp:
   ```json
   [
     {
       "AllowedOrigins": ["https://your-app.vercel.app", "http://localhost:3050"],
       "AllowedMethods": ["PUT", "GET", "HEAD"],
       "AllowedHeaders": ["*"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```
4. Tạo **R2 API Token** (quyền *Object Read & Write* cho bucket `tym-screen-media`) để lấy `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`.

### Bước 3 — Deploy TYM Screen Studio lên Vercel (Miễn phí)
1. Push thư mục `TYM-Screen` lên GitHub.
2. Vào [vercel.com](https://vercel.com) → Import repo → đặt **Root Directory** = `apps/admin-web`.
3. Thêm các Environment Variables (theo mẫu `apps/admin-web/.env.example`):
   - `TYM_ADMIN_PASSCODE` (đặt mật khẩu quản trị riêng của bạn)
   - `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`
4. Bấm **Deploy** → bạn có ngay trang quản trị `https://tym-screen.vercel.app` dùng được trên cả iPhone & máy tính.

---

## Phần 3: Cài App `tym-screen-v1.0.0.apk` Lên TV TCL Fire TV

File cài đặt đã biên dịch sẵn nằm tại: `releases/tym-screen-v1.0.0.apk`

### Cách A — Cài trực tiếp từ máy Mac qua Wi-Fi (`adb` nhanh nhất, 1 phút)
1. Trên TV TCL Fire TV: vào **Settings → My Fire TV → About** → bấm nút **OK** 7 lần vào tên TV để mở **Developer Options**.
2. Vào **Developer Options** → bật **ADB Debugging** và **Apps from Unknown Sources**.
3. Xem địa chỉ IP của TV tại **Settings → My Fire TV → About → Network** (ví dụ `192.168.1.45`).
4. Trên máy Mac chạy:
   ```bash
   export PATH="/Users/lebachanhtruc/Library/Android/sdk/platform-tools:$PATH"
   adb connect 192.168.1.45:5555
   adb install -r "/Users/lebachanhtruc/Desktop/03_Dev_&_Projects/TYM-Screen/releases/tym-screen-v1.0.0.apk"
   ```

### Cách B — Cài bằng app Downloader ngay trên TV (không cần máy tính)
1. Tải app **Downloader by AFTVnews** miễn phí từ Amazon Appstore trên TV.
2. Bật quyền **Install Unknown Apps** cho Downloader trong Developer Options.
3. Upload file `tym-screen-v1.0.0.apk` lên Cloudflare R2 / GitHub Release → nhập link rút gọn vào Downloader → bấm **Install**.

### Ghép TV vào TYM Screen Studio (20 giây)
1. Mở app **TYM Screen** trên TV TCL.
2. Nhấn phím **MENU** trên remote → nhập URL Vercel của bạn (ví dụ `https://tym-screen.vercel.app`) → bấm **Lưu & Đồng bộ**.
3. TV hiện mã ghép 6 ký tự (ví dụ `K9P-4M2`).
4. Mở TYM Screen Studio trên điện thoại → bấm **+ Ghép TV Mới** → nhập mã `K9P-4M2`, chọn quán **Pâtisserie Dzung**, chọn góc xoay **90°** (hoặc **270°** tùy chiều treo TV dọc), chọn Playlist mặc định → **Xác nhận**.
5. Trong vòng 10–30 giây, TV tự tải toàn bộ video vào ổ cứng, xác thực SHA-256 và bắt đầu chạy vòng lặp vĩnh viễn kể cả khi rớt Wi-Fi!

---

## Phần 4: Lịch Tự Bật / Tắt Nguồn TV (Amazon Alexa Routines — `\$0`)

Vì TV TCL chạy **Amazon Fire TV**, bạn cài ứng dụng **Amazon Alexa** miễn phí trên điện thoại (đăng nhập chung tài khoản Amazon của TV) và tạo **3 Routines**:

| Routine | Lịch chạy | Hành động (Actions) | Mục đích |
|---|---|---|---|
| **1. Mở Tiệm Sáng** | **T4, T5, T6, T7, CN lúc 10:25** | 1. Turn On TCL Fire TV<br>2. Wait 15 seconds<br>3. Open **TYM Screen** on Fire TV | TV tự bật & phát video trước giờ mở cửa 10:30 |
| **2. Đóng Cửa Tối** | **T4, T5, T6, T7, CN lúc 20:05** | Turn Off TCL Fire TV | Tự tắt màn hình tiết kiệm điện & bền tấm nền |
| **3. Nhịp Chống Ngủ Sâu** | **Thứ 3 lúc 12:00 trưa** | 1. Turn On TCL Fire TV<br>2. Wait 5 minutes<br>3. Turn Off TCL Fire TV | Giữ Wi-Fi standby luôn tỉnh qua 2 ngày nghỉ T2–T3 |

> **Lưu ý trên TV TCL**: Vào **Settings → Display & Sounds → Power Controls** và bật **Fast Start / Wake on Wi-Fi (Networked Standby)** để TV nhận lệnh bật từ Alexa ngay cả khi đang tắt bằng remote.
