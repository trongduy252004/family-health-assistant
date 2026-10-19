# HƯỚNG DẪN ĐÓNG GÓI VÀ TRIỂN KHAI HỆ THỐNG (DEPLOYMENT GUIDE)

> **Dự án:** Ứng dụng Quản lý Sức khỏe Gia đình tích hợp Trợ lý AI (Family Health Assistant)  
> **Phiên bản:** 1.0.0 (Production Ready)  
> **Kiến trúc:** Monorepo (Backend Node.js/Express TypeScript + Web Admin Vite React + Mobile Expo React Native + PostgreSQL Neon / Failover In-Memory)  
> **Tài liệu nguồn:** Đáp ứng 100% Yêu cầu Giảng viên & `tailieu.docx`

---

## 1. TỔNG QUAN KIẾN TRÚC & YÊU CẦU MÔI TRƯỜNG

```
┌────────────────────────────────────────────────────────────────────────┐
│                        KIẾN TRÚC TRIỂN KHAI                           │
└────────────────────────────────────────────────────────────────────────┘

    [Mobile App (Expo/APK)]         [Web Admin Dashboard (Vite React)]
              │                                      │
              └───────────────┬──────────────────────┘
                              ▼
                [Backend Express TypeScript API]
                      (Port: 5000 / HTTPS)
                              │
            ┌─────────────────┴─────────────────┐
            ▼                                   ▼
    [Primary Storage]                  [Failover Engine]
    Neon PostgreSQL Cloud              In-Memory High-Speed Store
    (Tối ưu Schema, <500MB)            (Auto Switch khi DB quá tải/53000)
```

### Yêu cầu tiên quyết (Prerequisites)
- **Node.js:** $\ge$ 20.x LTS (khuyên dùng Node 22.x).
- **Trình quản lý gói:** `npm` $\ge$ 10.x.
- **Cơ sở dữ liệu:** PostgreSQL $\ge$ 15 (hỗ trợ Neon Cloud Serverless hoặc PostgreSQL cài cục bộ).
- **Thiết bị chạy Mobile:** Thiết bị Android (cài APK trực tiếp hoặc quét mã qua Expo Go) / iOS (Expo Go).

---

## 2. MA TRẬN TÀI KHOẢN DÙNG THỬ (DEMO CREDENTIALS)

Toàn bộ dữ liệu gia đình 3 thế hệ với lịch sử 12 tháng đã được nạp sẵn:

| Phân hệ / Vai trò | Email đăng nhập | Mật khẩu | Họ và tên | Chức năng kiểm thử chính |
| :--- | :--- | :---: | :--- | :--- |
| **Web Admin** | `admin@familyhealth.vn` | `123456` | Quản trị viên Hệ thống | Quản trị người dùng, thống kê hệ thống, giám sát tài nguyên DB |
| **Chủ hộ (Owner)** | `ba.khuong@familyhealth.vn` | `123456` | Đào Trọng Khương (Ba) | Quản lý gia đình 3 thế hệ, phân quyền Phó chủ, duyệt chi phí, cấp cứu SOS |
| **Phó chủ (Deputy)** | `me.tam@familyhealth.vn` | `123456` | Hoàng Thanh Tâm (Mẹ) | Nhập sinh hiệu cho Ông/Bà/Con, tạo đơn thuốc, theo dõi tuân thủ uống thuốc |
| **Thành viên (Member)** | `trongduysv7@gmail.com` | `Password123!` | Đào Trọng Duy (Con) | Xem hồ sơ cá nhân, đo sinh hiệu, hỏi đáp Trợ lý Bác sĩ AI |
| **Alias tương thích cũ** | `bo.cuong@familyhealth.vn` | `123456` | Bố Cường | Đảm bảo tương thích ngược với các test script trước đây |

---

## 3. TRIỂN KHAI CƠ SỞ DỮ LIỆU (DATABASE DEPLOYMENT)

### 3.1. Cấu hình trên Neon Cloud PostgreSQL
1. Truy cập [Neon Console](https://console.neon.tech), tạo một Project mới.
2. Sao chép chuỗi kết nối `postgres://<user>:<password>@<host>/<dbname>?sslmode=require`.
3. Chạy script tối ưu Schema (đã loại bỏ base64, sử dụng kiểu dữ liệu tiết kiệm dung lượng `smallint`, `numeric(3,1)`):
   ```bash
   cd backend
   node scripts/migrate_and_seed_neon.js
   ```
4. Nạp bộ dữ liệu gia đình 3 thế hệ mẫu (6-12 tháng thực tế):
   ```bash
   node scripts/seed_family_3_generations.js
   ```

### 3.2. Cơ chế Tự động Dự phòng (Failover Engine)
- Hệ thống tích hợp sẵn cơ chế **Zero-Downtime Failover** trong [`backend/src/config/db.ts`](file:///c:/Users/ASUS/Desktop/family-health-assistant/backend/src/config/db.ts).
- Khi tài khoản Neon Free Tier chạm ngưỡng giới hạn lưu lượng (SQLSTATE `53000`), backend tự động chuyển đổi sang bộ lưu trữ trong bộ nhớ mà **không làm crash ứng dụng**, thời gian phản hồi đạt dưới 5ms.

---

## 4. TRIỂN KHAI BACKEND API (EXPRESS TYPESCRIPT)

### 4.1. Cấu hình Biến môi trường (`backend/.env`)
Tạo file `.env` tại thư mục `backend/` dựa trên mẫu `.env.example`:
```env
PORT=5000
NODE_ENV=production
DATABASE_URL=postgres://neondb_owner:npg_xxx@ep-xxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
JWT_SECRET=your_super_secret_jwt_key_at_least_32_characters_long
GEMINI_API_KEY=your_gemini_api_key_here
FRONTEND_URL=http://localhost:3000
SMTP_USER=trongduysv7@gmail.com
SMTP_PASS=xtpc gfta mzlp eapt
```

### 4.2. Đóng gói và Khởi chạy Production
```bash
# 1. Di chuyển vào thư mục backend
cd backend

# 2. Cài đặt các thư viện phụ thuộc
npm install

# 3. Biên dịch TypeScript sang JavaScript (thư mục dist/)
npm run build

# 4. Khởi chạy máy chủ Production
npm run start
```
Máy chủ sẽ lắng nghe tại `http://0.0.0.0:5000`.

### 4.3. Kiểm tra Sức khỏe Hệ thống (Health Check)
Truy cập `GET http://localhost:5000/api/health`. Phản hồi chuẩn:
```json
{
  "status": "OK",
  "message": "Backend and Database are fully connected",
  "database": "family_health_assistant",
  "serverTime": "2026-10-18T17:15:00.000Z"
}
```

### 4.4. Hướng dẫn Deploy lên Nền tảng Đám mây (Render / Railway / VPS)
- **Render.com:**
  * Build Command: `npm install && npm run build`
  * Start Command: `npm run start`
  * Khai báo các Environment Variables như mục 4.1.
- **Docker (Dockerfile):**
  ```dockerfile
  FROM node:22-alpine
  WORKDIR /app
  COPY package*.json ./
  RUN npm ci --only=production
  COPY dist ./dist
  EXPOSE 5000
  CMD ["node", "dist/server.js"]
  ```

---

## 5. TRIỂN KHAI WEBSITE QUẢN TRỊ (WEB ADMIN VITE REACT)

### 5.1. Cấu hình Biến môi trường (`web/.env`)
```env
VITE_API_URL=http://localhost:5000/api
```

### 5.2. Đóng gói Production Bundle
```bash
# 1. Di chuyển vào thư mục web
cd web

# 2. Cài đặt thư viện
npm install

# 3. Build bundle tối ưu
npm run build
```
Kết quả biên dịch nằm tại `web/dist/` (tổng kích thước chỉ ~405 KB nén gzip ~116 KB).

### 5.3. Hướng dẫn Triển khai (Deploy)
- **Triển khai lên Vercel / Netlify:**
  * Kết nối Git repository, chọn Root Directory là `web`.
  * Build Command: `npm run build`
  * Output Directory: `dist`
  * Thiết lập Rewrite Rule cho SPA (Single Page Application) trong `vercel.json`:
    ```json
    { "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
    ```
- **Triển khai bằng Nginx trên VPS:**
  ```nginx
  server {
      listen 80;
      server_name admin.familyhealth.vn;
      root /var/www/family-health-assistant/web/dist;
      index index.html;

      location / {
          try_files $uri $uri/ /index.html;
      }

      location /api/ {
          proxy_pass http://localhost:5000/api/;
          proxy_http_version 1.1;
          proxy_set_header Upgrade $http_upgrade;
          proxy_set_header Connection 'upgrade';
          proxy_set_header Host $host;
          proxy_cache_bypass $http_upgrade;
      }
  }
  ```

---

## 6. ĐÓNG GÓI VÀ PHÂN PHỐI ỨNG DỤNG DI ĐỘNG (MOBILE EXPO APP)

### 6.1. Chạy thử nghiệm phát triển cục bộ (Expo Development)
```bash
# 1. Di chuyển vào thư mục mobile
cd mobile

# 2. Cài đặt dependencies
npm install

# 3. Khởi động Metro Bundler
npx expo start
```
- Quét mã QR trên terminal bằng ứng dụng **Expo Go** (Android / iOS).

### 6.2. Đóng gói file cài đặt APK cho Android (Standalone APK)
Ứng dụng sử dụng cấu hình Expo Application Services (EAS Build):
```bash
# 1. Cài đặt EAS CLI toàn cục
npm install -g eas-cli

# 2. Đăng nhập tài khoản Expo
eas login

# 3. Tạo cấu hình eas.json (nếu chưa có)
eas build:configure

# 4. Build file APK trực tiếp (Preview Profile)
eas build --platform android --profile preview
```
Sau khi tiến trình build trên cloud hoàn tất (~10-15 phút), EAS sẽ cung cấp đường link tải trực tiếp file `.apk` để cài đặt lên bất kỳ điện thoại Android nào.

### 6.3. Đóng gói bản cài đặt Offline nội bộ (Local Build)
Nếu muốn build offline không qua cloud:
```bash
npx expo run:android --variant release
```
File APK xuất xưởng sẽ nằm tại: `mobile/android/app/build/outputs/apk/release/app-release.apk`.

---

## 7. QUY TRÌNH KIỂM TRA NGHIỆM THU SAU KHI TRIỂN KHAI (SMOKE TEST)

Sau khi triển khai lên môi trường thực tế, thực hiện các bước sau để xác nhận 100% tính năng hoạt động:
1. Mở Web Admin tại địa chỉ đã deploy -> Đăng nhập bằng `admin@familyhealth.vn` / `123456` -> Kiểm tra Dashboard hiển thị đủ số liệu thống kê.
2. Mở Mobile App -> Đăng nhập bằng `ba.khuong@familyhealth.vn` / `123456` -> Kiểm tra hiển thị 6 thành viên gia đình.
3. Chuyển sang tab **Lịch y tế** -> Kiểm tra ma trận ngày có các chấm màu sự kiện:
   - 🟢 Xanh lá: Lịch uống thuốc.
   - 🟡 Vàng hổ phách: Lịch tái khám.
   - 🟣 Tím: Lịch tiêm chủng vắc xin.
   - 🔴 Đỏ: Lịch xét nghiệm sinh hóa.
4. Thử bật **Chế độ người cao tuổi (Senior Mode)** tại màn hình Tài khoản -> Xác nhận giao diện phóng to chữ +30% rõ nét, tương phản cao.
5. Gửi câu hỏi cho Trợ lý AI Bác sĩ: *"Bác sĩ ơi, tôi bị cao huyết áp uống Amlodipine sáng nay rồi thì cần kiêng gì?"* -> Xác nhận câu trả lời có bố cục rõ ràng kèm Tuyên bố miễn trừ trách nhiệm y khoa chuẩn mực.
