# 🚀 HƯỚNG DẪN CÀI ĐẶT & KIỂM THỬ DỰ ÁN (DÀNH CHO TEAM)

Tài liệu này hướng dẫn chi tiết cách cài đặt, khởi chạy và kiểm thử toàn bộ hệ thống **Family Health Assistant** (gồm Backend Express và Mobile App React Native Expo) từ mã nguồn trên nhánh `develop`.

---

## 📋 Yêu cầu môi trường cần có trước
1. **Node.js**: Phiên bản 18.x hoặc 20.x trở lên ([Tải tại nodejs.org](https://nodejs.org/)).
2. **Git**: Đã cài đặt trên máy tính.
3. **Ứng dụng trên điện thoại (để test app di động)**: Cài đặt ứng dụng **Expo Go** từ App Store (iOS) hoặc Google Play Store (Android).
4. *(Tùy chọn)* **Docker Desktop** nếu muốn chạy PostgreSQL cục bộ. *(Backend đã tích hợp sẵn cơ chế In-Memory Store tự động, nên ngay cả khi chưa bật PostgreSQL thì backend vẫn chạy mượt mà 100%)*.

---

## BƯỚC 1: Clone Repository & Chuyển Sang Nhánh `develop`

Mở Terminal (hoặc PowerShell / Git Bash) trên máy tính và chạy:

```bash
# 1. Clone mã nguồn dự án về máy
git clone https://github.com/trongduy252004/family-health-assistant.git

# 2. Di chuyển vào thư mục dự án
cd family-health-assistant

# 3. Chuyển sang nhánh develop (nhánh chứa code mới nhất)
git checkout develop
git pull origin develop
```

---

## BƯỚC 2: Cài Đặt & Khởi Động Backend (Express API Server)

Mở cửa sổ Terminal thứ nhất:

```bash
# 1. Di chuyển vào thư mục backend
cd backend

# 2. Cài đặt các thư viện cần thiết
npm install
```

### 3. Tạo tệp cấu hình `.env` cho Backend
Tạo một tệp tên là `.env` trong thư mục `backend/` (dựa theo mẫu `backend/.env.example`):
```env
PORT=5000
JWT_SECRET=family_health_secret_key_2026_jwt
GEMINI_API_KEY=your_gemini_api_key_here
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=mysecretpassword
DB_NAME=family_health_db

# Cấu hình gửi mã OTP về Email thật (Gmail SMTP)
# Để nhận email thật về hộp thư, sử dụng 'Mật khẩu ứng dụng' (App Password) của Google:
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_16_digit_app_password
SMTP_FROM=Family Health Assistant <your_email@gmail.com>
```
> 💡 **Cách tạo Mật khẩu ứng dụng Gmail (App Password):**
> 1. Truy cập [Google Account Security](https://myaccount.google.com/security) (Bật xác thực 2 bước 2FA).
> 2. Tìm kiếm **"Mật khẩu ứng dụng" (App Passwords)**.
> 3. Đặt tên app (ví dụ `Family Health`) -> Google cấp cho bạn mã 16 ký tự.
> 4. Dán vào `SMTP_PASS=xxxx xxxx xxxx xxxx` trong `.env`.
> *(Nếu chưa điền SMTP, hệ thống vẫn in mã OTP ra Terminal và hiển thị trên màn hình để kiểm thử nhanh offline).*

### 4. Biên dịch và khởi chạy Backend:
```bash
# Biên dịch mã nguồn TypeScript
npm run build

# Khởi chạy máy chủ Backend
npm start
```

> ✅ Khi thấy dòng chữ: `[Family Health Backend] Express server running at http://0.0.0.0:5000` là Backend đã hoạt động thành công!

### 🧪 Chạy thử bộ kiểm tra tự động E2E của Backend:
Mở một tab terminal khác tại thư mục `backend`, chạy:
```bash
node scripts/test_api.js
```
*(Nếu hiển thị `ALL END-TO-END BACKEND & API TESTS PASSED 100%` là mọi API xác thực OTP, gia đình, OCR, sinh hiệu và AI hoạt động hoàn hảo).*

---

## BƯỚC 3: Cài Đặt & Chạy Mobile App (React Native / Expo)

### ⚠️ Lưu ý quan trọng để test trên điện thoại thật:
Để điện thoại gọi được API của máy tính:
1. Đảm bảo điện thoại và máy tính **kết nối chung một mạng Wi-Fi**.
2. Kiểm tra địa chỉ IP mạng nội bộ (LAN IP) của máy tính:
   - Trên Windows: Mở Command Prompt gõ `ipconfig` -> Tìm dòng `IPv4 Address` (ví dụ: `192.168.1.15`).
   - Trên Mac: Gõ `ifconfig | grep inet`.
3. Mở tệp `mobile/src/api/client.ts`, thay `localhost` bằng địa chỉ IP đó:
   ```ts
   const API_BASE_URL = 'http://192.168.1.15:5000/api'; // Đổi 192.168.1.15 thành IP máy tính bạn
   ```

### Khởi chạy ứng dụng Mobile:
Mở cửa sổ Terminal thứ hai:

```bash
# 1. Di chuyển vào thư mục mobile
cd mobile

# 2. Cài đặt dependencies
npm install

# 3. Khởi chạy máy chủ Expo
npx expo start
```

### 📱 Cách mở app để trải nghiệm:
- **Cách 1 (Khuyên dùng - Trên điện thoại thật)**: Mở ứng dụng **Expo Go** trên điện thoại:
  - Trên **Android**: Bấm quét mã QR hiển thị trên màn hình Terminal máy tính.
  - Trên **iOS**: Mở Camera mặc định của iPhone quét mã QR, sau đó chọn mở bằng **Expo Go**.
- **Cách 2 (Trên máy tính Web)**: Nhấn phím `w` trong Terminal để chạy trực tiếp trên trình duyệt web.
- **Cách 3 (Trên máy ảo)**: Nhấn phím `a` (Android Emulator) hoặc `i` (iOS Simulator).

---

## BƯỚC 4: Triển Khai Backend Lên Railway (Railway Deployment)

Dự án đã được cấu hình sẵn tệp `railway.json` chuẩn Nixpacks:
1. Đăng nhập [railway.app](https://railway.app) bằng tài khoản GitHub.
2. Bấm **New Project** -> Chọn **Deploy from GitHub repo** -> Chọn repository `family-health-assistant`.
3. (Tùy chọn) Bấm **+ New** -> Chọn **Database** -> **Add PostgreSQL**. Railway sẽ tự sinh biến môi trường `DATABASE_URL`.
4. Vào mục **Settings** của service backend -> Phần **Networking** -> Bấm **Generate Domain** để nhận public URL (Ví dụ: `https://family-health-backend-production.up.railway.app`).
5. Vào mục **Variables** trên Railway, cấu hình các biến:
   - `JWT_SECRET`: Chuỗi bảo mật bất kỳ (VD: `family_health_secret_key_2026_jwt`)
   - `GEMINI_API_KEY`: Khóa API Google Gemini của bạn
   - `SMTP_USER` & `SMTP_PASS`: Tài khoản Gmail và App Password (để gửi email OTP thật)
   - `SMTP_HOST`: `smtp.gmail.com`
   - `SMTP_PORT`: `587`
6. Để Mobile App gọi tới Railway: Mở `mobile/src/api/client.ts` và thay `API_BASE_URL`:
   ```ts
   const API_BASE_URL = 'https://family-health-backend-production.up.railway.app/api';
   ```
   Sau đó cả nhóm ở bất kỳ đâu không cần chung Wi-Fi vẫn có thể test app chung một server!

---

## 🎯 KỊCH BẢN KIỂM THỬ NHANH CÁC TÍNH NĂNG CHÍNH

Sau khi app mở lên, bạn có thể kiểm thử luồng nghiệp vụ theo các bước sau:

### 1. Đăng ký tài khoản & Xác thực OTP 6 ô vuông
- Bấm **Đăng ký ngay** -> Điền họ tên, email, mật khẩu.
- Hệ thống hiển thị popup mã OTP gồm **6 ô vuông số riêng biệt** (chuẩn UX/UI Figma `xac-thuc-otp`).
- Nhập mã OTP 6 số hiển thị trên màn hình thử nghiệm -> Bấm **Xác nhận** để kích hoạt tài khoản.

### 2. Quản lý Gia đình & Mã QR Quốc tế
- Tại Trang chủ, bấm vào **Mã QR nhóm** hoặc khung hồ sơ ở trên cùng.
- Thử bấm **Mã QR nhóm**: Mã QR chuẩn quốc tế hiển thị, có thể dùng điện thoại khác (Camera iPhone, Android, Zalo, Google Lens) quét mã hoặc sao chép mã mời.
- Thử bấm **Quét QR bằng Camera**: Màn hình camera mở ra với khung kính ngắm chữ nhật 4 góc xanh ngọc để quét mã QR gia nhập nhóm.

### 3. Chụp ảnh Bệnh án & Tự động điền text (AI OCR - Phân hệ 1.4.3)
- Vào tab **Bệnh án** (📁) -> Bấm **Chụp ảnh bệnh án (AI OCR)**.
- Màn hình camera tài liệu mở ra -> Bấm nút chụp (Shutter) hoặc chọn ảnh.
- AI nhận diện và **tự động điền toàn bộ text** (Bệnh viện, ngày khám, chẩn đoán, thuốc, liều dùng) vào form.
- Người dùng kiểm tra, chỉnh sửa nếu muốn và bấm **Lưu hồ sơ khám bệnh**.

### 4. Nhật ký Sinh hiệu & Biểu đồ xu hướng
- Vào tab **Sinh hiệu** (❤️) -> Bấm `+` để đo Huyết áp, Đường huyết (chọn *Lúc đói / Sau ăn*), Nhịp tim.
- Xem biểu đồ xu hướng tự động vẽ theo các mốc `7 ngày`, `1 tháng`, `3 tháng`, `1 năm`.

### 5. Trợ lý Y tế AI (RAG Vector Search)
- Vào tab **Trợ lý AI** (🤖) -> Thử bấm các gợi ý 1 chạm như *"Tóm tắt bệnh án"*, *"Phân tích xét nghiệm (ALT/AST)"*, *"Tư vấn dinh dưỡng"*.

### 6. Hồ sơ Cá nhân & Cài đặt (Phân hệ 1.4.1)
- Vào tab **Cá nhân** (👤) -> Cập nhật chiều cao, cân nặng (hệ thống tự tính chỉ số BMI), chọn nhóm máu, tiền sử bệnh án -> Bấm **Lưu thay đổi**.
- Có thể đổi mật khẩu hoặc đăng xuất tài khoản.
