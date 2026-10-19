# ỨNG DỤNG QUẢN LÝ SỨC KHỎE GIA ĐÌNH TÍCH HỢP TRỢ LÝ AI
### (Family Health Assistant Integrated with AI 4.0)

> **ĐỒ ÁN TỐT NGHIỆP / BÁO CÁO MÔN HỌC CHUYÊN NGÀNH KỸ THUẬT PHẦN MỀM**  
> **KHOA CÔNG NGHỆ THÔNG TIN - TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP. HỒ CHÍ MINH (IUH)**

---

## 👥 THÔNG TIN ĐỀ TÀI
- **Giảng viên hướng dẫn:** ThS. Châu Thị Bảo Hà
- **Sinh viên thực hiện:**
  - Đào Trọng Duy (MSSV: 22641761)
- **Tài liệu đặc tả gốc:** `tailieu.docx` (Nguồn sự thật duy nhất về yêu cầu hệ thống)
- **Bộ tài liệu kỹ thuật & nghiệm thu chính thức:**
  - 📋 [Báo cáo Kiểm toán 39 Use Cases (`docs/AUDIT.md`)](./docs/AUDIT.md)
  - 💾 [Báo cáo Tối ưu CSDL Neon Cloud (`docs/DB_OPTIMIZATION.md`)](./docs/DB_OPTIMIZATION.md)
  - 🧪 [Báo cáo Kiểm thử Toàn diện Hệ thống (`docs/TEST_REPORT.md`)](./docs/TEST_REPORT.md)
  - 🚀 [Hướng dẫn Đóng gói & Triển khai Sản phẩm (`docs/DEPLOY.md`)](./docs/DEPLOY.md)

---

## 🔑 TÀI KHOẢN TRẢI NGHIỆM DEMO (GIA ĐÌNH 3 THẾ HỆ - 12 THÁNG DỮ LIỆU)

| Phân hệ / Vai trò | Email đăng nhập | Mật khẩu | Họ và tên | Chức năng kiểm thử chính |
| :--- | :--- | :---: | :--- | :--- |
| **Web Admin** | `admin@familyhealth.vn` | `123456` | Quản trị viên | Thống kê hệ thống, quản lý người dùng, tài nguyên DB |
| **Chủ hộ (Owner)** | `ba.khuong@familyhealth.vn` | `123456` | Đào Trọng Khương (Ba) | Quản lý gia đình 3 thế hệ, phân quyền, cấp cứu SOS |
| **Phó chủ (Deputy)**| `me.tam@familyhealth.vn` | `123456` | Hoàng Thanh Tâm (Mẹ) | Tạo đơn thuốc, ghi nhận sinh hiệu, theo dõi tuân thủ |
| **Thành viên (Member)**| `trongduysv7@gmail.com` | `Password123!` | Đào Trọng Duy (Con) | Hồ sơ cá nhân, đo sinh hiệu, tư vấn Bác sĩ AI |

---

## 🌟 GIỚI THIỆU TỔNG QUAN
Trong bối cảnh chuyển đổi số y tế và xu hướng Y học 4.0, các nền tảng số hiện hành như **Apple Health** (tập trung vào sinh hiệu cá nhân), **Ada Health** (sàng lọc triệu chứng AI), **Medpro** (đặt khám trực tuyến) hay **Sổ Sức khỏe điện tử** (tiêm chủng quốc gia) chủ yếu phục vụ nhu cầu cá nhân đơn lẻ. Bài toán quản lý hồ sơ sức khỏe tập trung cho nhiều thế hệ trong cùng một hộ gia đình tại Việt Nam vẫn còn rời rạc.

**Hệ thống Quản lý Sức khỏe Gia đình tích hợp Trợ lý AI** ra đời nhằm giải quyết triệt để vấn đề này, cung cấp một hệ sinh thái trọn vẹn kết nối 3 thế hệ (Ông bà - Cha mẹ - Con cái):
1. **Quản lý y tế tập trung:** Số hóa hồ sơ khám bệnh, đơn thuốc 4 buổi, lịch tiêm chủng trọn đời, thẻ BHYT số, chỉ số sinh tồn và chi phí khám chữa bệnh.
2. **Trợ lý AI Y tế 4.0 (Multimodal Vision & RAG):** Ứng dụng kỹ thuật Retrieval-Augmented Generation (RAG) đối soát tri thức y học chuẩn WHO/Bộ Y tế để tư vấn triệu chứng, bóc tách đơn thuốc bằng thị giác máy tính (OCR), giải thích kết quả xét nghiệm cận lâm sàng và chủ động cảnh báo nguy cấp khi sinh hiệu bất thường.
3. **Nhắc nhở y lệnh & Lịch trực quan:** Hỗ trợ bộ chọn giờ bánh xe (Wheel Time Picker), ma trận lịch y tế trực quan (thuốc, khám, tiêm, xét nghiệm) và cảnh báo uống thuốc cả online/offline.

---

## 🏗️ KIẾN TRÚC HỆ THỐNG VÀ PHÂN QUYỀN

### 1. Kiến trúc Monorepo 3 tầng
```
family-health-assistant/
├── backend/          # RESTful API Server (Node.js, Express, TypeScript, JWT, PostgreSQL)
├── web/              # Cổng Web Quản trị & Y tế Gia đình (React 19, TypeScript, Vite)
├── mobile/           # Ứng dụng Di động Đa nền tảng (React Native, Expo SDK 57, TypeScript)
├── docs/             # Tài liệu kiểm toán (AUDIT.md), tối ưu DB, báo cáo test & triển khai
└── tailieu.docx      # Bản đặc tả yêu cầu nghiệp vụ chuẩn
```

### 2. Mô hình 4 Tác nhân (Actors) theo chuẩn phân quyền RBAC
1. **Chủ hộ (Family Owner):** Người khởi tạo nhóm gia đình, nắm quyền quản trị tối cao. Bổ nhiệm/bãi nhiệm Phó chủ hộ, xóa thành viên thường, giải tán nhóm hoặc chuyển giao quyền trước khi rời nhóm. Quản lý toàn quyền dữ liệu của bản thân và các thành viên phụ thuộc (trẻ em, người cao tuổi không dùng smartphone).
2. **Phó chủ hộ (Co-host / Caregiver):** Người được Chủ hộ phân quyền chia sẻ gánh nặng chăm sóc; có quyền tạo/sửa hồ sơ thành viên phụ thuộc, cập nhật sinh hiệu, đơn thuốc, lịch nhắc nhở; có quyền xóa thành viên thường. Tuyệt đối không có quyền phân quyền vai trò, không được xóa Chủ hộ/Phó chủ khác và không thể giải tán nhóm.
3. **Thành viên gia đình (Family Member):** Tham gia qua mã QR hoặc chuỗi mã mời 6 ký tự; tự quản lý hồ sơ, sinh hiệu, lịch nhắc cá nhân và hỏi đáp với Trợ lý AI. Không can thiệp vào dữ liệu của thành viên khác.
4. **Trợ lý AI Y tế (System AI Agent):** Tác nhân tự động hóa chủ động giám sát luồng sinh hiệu thời gian thực theo ngưỡng WHO, kích hoạt cảnh báo đỏ SOS, bóc tách OCR đơn thuốc và trả lời y khoa dựa trên RAG.

---

## 🚀 7 PHÂN HỆ VÀ 39 CHỨC NĂNG CỐT LÕI (BẢNG 1.1)

| Phân hệ | Số CN | Chức năng nổi bật |
| :--- | :---: | :--- |
| **1. Xác thực & Tài khoản** | 6 | Đăng ký (OTP 6 số đếm ngược 60s), Đăng nhập JWT, Đổi mật khẩu bcrypt, Quên mật khẩu OTP, Chế độ người cao tuổi (Senior Mode font +30%). |
| **2. Quản lý Nhóm gia đình** | 9 | Tạo không gian gia đình, Tạo hồ sơ người phụ thuộc, Sinh mã QR/Mã mời 6 ký tự, Quét mã camera gia nhập, Phân quyền Chủ/Phó, Giải tán/Rời nhóm. |
| **3. Hồ sơ bệnh án & Đơn thuốc**| 6 | Quản lý lịch sử khám, Số hóa đơn thuốc bằng AI Vision (Preview modal), Quản lý thuốc 4 buổi (Sáng/Trưa/Chiều/Tối), Cảnh báo tương tác thuốc nguy hiểm (Drug Interaction). |
| **4. Chỉ số sinh hiệu & Cảnh báo**| 5 | Ghi nhận 5 nhóm sinh hiệu (HA, Đường huyết, BMI, Thân nhiệt, SpO2), Biểu đồ xu hướng, Cảnh báo ngưỡng WHO, Điểm sức khỏe gia đình (Health Score 100đ), Cấp cứu SOS GPS. |
| **5. Lịch y tế & Nhắc nhở** | 3 | Wheel Time Picker, Lịch ma trận/Agenda trực quan chấm màu theo sự kiện, Thông báo offline/online & ghi nhận tuân thủ y lệnh ("Đã uống" / "Bỏ qua"). |
| **6. Chi phí y tế & Bảo hiểm** | 4 | Quản lý thẻ BHYT số 2 mặt, Ghi nhận chi phí (khám, xét nghiệm, thuốc, BHYT chi trả), Thống kê tài chính toàn gia đình, Xuất tóm tắt lâm sàng kèm mã QR Bác sĩ. |
| **7. Trợ lý AI Y tế 4.0** | 6 | Hỏi đáp y tế GPT-4.0 RAG, Sàng lọc triệu chứng chuẩn Ada Health (3 mức rủi ro), Nhập liệu giọng nói (Voice AI), Phân tích xét nghiệm (ALT, Glucose...), Tóm tắt bệnh án, Dự báo xu hướng sức khỏe 14 ngày. |

---

## 🛠️ CÔNG NGHỆ SỬ DỤNG
- **Backend API:** Node.js, Express Framework, TypeScript, PostgreSQL (Neon Cloud / Local), pg Pool, In-Memory Failover Store.
- **Web Admin Portal:** React 19, TypeScript, Vite, CSS Modules, Lucide Icons, Canvas Charts.
- **Mobile Application:** React Native (0.86), Expo SDK 57, TypeScript, React Navigation v7, Expo Notifications, Expo Image Picker, Expo Secure Store.
- **Trí tuệ nhân tạo (AI):** Google Gemini Multimodal Vision API, Local Vector Medical Knowledge Base (RAG).
- **Bảo mật & Mã hóa:** JSON Web Token (JWT), bcryptjs (salt rounds 10), OTP 6 chữ số có thời hạn 60s.

---

## ⚙️ CẤU HÌNH BIẾN MÔI TRƯỜNG (.ENV)
Tại thư mục `backend/`, cấu hình file `.env` dựa theo mẫu `.env.example`:

| Tên biến | Bắt buộc | Mô tả | Giá trị mẫu |
| :--- | :---: | :--- | :--- |
| `PORT` | Có | Cổng khởi chạy Backend API | `5000` |
| `NODE_ENV` | Có | Môi trường thực thi | `development` / `production` |
| `DATABASE_URL` | Tùy chọn | Chuỗi kết nối PostgreSQL (Neon / Supabase) | `postgresql://user:pass@host/db?sslmode=require` |
| `JWT_SECRET` | Có | Khóa bí mật ký JWT Token | `family_health_secret_key_2026_jwt` |
| `JWT_EXPIRES_IN` | Có | Thời gian hiệu lực phiên đăng nhập | `7d` |
| `GEMINI_API_KEY` | Có | API Key Google Gemini phục vụ AI RAG & Vision | `AIzaSy...` |
| `SMTP_USER` | Tùy chọn | Gmail gửi mã xác thực OTP thực tế | `your_email@gmail.com` |
| `SMTP_PASS` | Tùy chọn | Mật khẩu ứng dụng 16 chữ số của Google | `xxxx xxxx xxxx xxxx` |

---

## 🔑 TÀI KHOẢN THỬ NGHIỆM HỆ THỐNG (DEMO ACCOUNTS)

| Vai trò | Email đăng nhập | Mật khẩu | Mô tả dữ liệu |
| :--- | :--- | :---: | :--- |
| **Chủ hộ (Ba)** | `bo.cuong@familyhealth.vn` | `123456` | Chủ hộ Nguyễn Văn Cường, quản lý toàn bộ gia đình 3 thế hệ. |
| **Phó chủ hộ (Mẹ)**| `me.dung@familyhealth.vn` | `123456` | Lê Thị Dung, có quyền thêm/sửa thành viên phụ thuộc và sinh hiệu. |
| **Quản trị viên Web**| `admin@familyhealth.vn` | `123456` | Tài khoản quản trị toàn quyền trên Web Portal. |
| **Tài khoản cá nhân**| `trongduysv7@gmail.com` | `Password123!` | Tài khoản Đào Trọng Duy đã xác thực OTP email. |
| **Demo chung** | `demo@familyhealth.vn` | `123456` | Tài khoản thử nghiệm nhanh mọi tính năng. |

---

## 💻 HƯỚNG DẪN CÀI ĐẶT VÀ KHỞI CHẠY HỆ THỐNG

### 1. Khởi chạy Backend API
```bash
cd backend
npm install
npm run dev
# Server lắng nghe tại: http://localhost:5000/api
# Kiểm tra trạng thái: http://localhost:5000/api/health
```

### 2. Khởi chạy Cổng Web Quản trị (Web Portal)
```bash
cd web
npm install
npm run dev
# Truy cập giao diện tại: http://localhost:3000
```

### 3. Khởi chạy Ứng dụng Di động (Mobile App)
```bash
cd mobile
npm install
npx expo start
# Metro Bundler chạy tại: http://localhost:8081
# - Bấm 'w' để mở trên trình duyệt Web Responsive Mobile
# - Dùng app Expo Go trên điện thoại thật quét mã QR để trải nghiệm
```

---

## 🧪 KIỂM THỬ HỆ THỐNG TỰ ĐỘNG
Hệ thống tích hợp bộ kịch bản kiểm thử tự động toàn diện:
```bash
# Chạy toàn bộ 32 Use Cases cốt lõi:
node backend/scripts/test_all_features.js

# Kiểm thử Trí tuệ Nhân tạo AI (Voice-to-vitals, RAG, Prognosis):
node backend/scripts/test_ai_automation_features.js

# Kiểm thử tương tác đồng thời 2 tài khoản (Chủ hộ & Phó chủ):
node backend/scripts/test_two_accounts_collaboration.js
```

---

## 📦 HƯỚNG DẪN BUILD & ĐÓNG GÓI SẢN PHẨM

### 1. Đóng gói Web Admin Portal
```bash
cd web
npm run build
# Bản build tối ưu sẵn sàng deploy nằm trong thư mục web/dist/
```

### 2. Đóng gói Backend API
```bash
cd backend
npm run build
# Bản build Node.js JavaScript thuần nằm trong thư mục backend/dist/
```

### 3. Đóng gói Ứng dụng Mobile (.APK cho Android)
```bash
cd mobile
# Build file APK nội bộ qua Expo EAS:
npx eas build -p android --profile preview
```

---
*© 2026 Bản quyền thuộc về Đào Trọng Duy - Đồ án Tốt nghiệp Kỹ thuật Phần mềm, Đại học Công nghiệp TP. Hồ Chí Minh (IUH).*
