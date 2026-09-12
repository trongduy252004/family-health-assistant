# 🎓 BÁO CÁO TỔNG KẾT ĐỒ ÁN & HƯỚNG DẪN BẢO VỆ CHUYÊN NGÀNH KỸ THUẬT PHẦN MỀM (IUH)
**Đề tài:** ỨNG DỤNG HỖ TRỢ CHĂM SÓC SỨC KHỎE GIA ĐÌNH VÀ TRỢ LÝ Y TẾ AI (FAMILY HEALTH ASSISTANT)  
**Khoa Công nghệ Thông tin – Bộ môn Kỹ thuật Phần mềm – Đại học Công nghiệp TP.HCM (IUH)**

---

## MỤC LỤC
1. [Tổng Quan Hệ Thống & Hiện Trạng Đạt Được](#1-tổng-quan-hệ-thống--hiện-trạng-đạt-được)
2. [Chi Tiết 30 Chức Năng Thuộc 7 Phân Hệ (Bảng 1.1 Đề Tài)](#2-chi-tiết-30-chức-năng-thuộc-7-phân-hệ-bảng-11-đề-tài)
3. [Kiến Trúc Phần Mềm (Software Architecture)](#3-kiến-trúc-phần-mềm-software-architecture)
4. [Cơ Sở Dữ Liệu & Nơi Lưu Trữ Dữ Liệu (Data Storage)](#4-cơ-sở-dữ-liệu--nơi-lưu-trữ-dữ-liệu-data-storage)
5. [Quy Trình Triển Khai & Vận Hành (Localhost vs Railway)](#5-quy-trình-triển-khai--vận-hành-localhost-vs-railway)
6. [Bộ Câu Hỏi Phản Biện Chuyên Ngành KTPM & Hướng Dẫn Trả Lời Giảng Viên](#6-bộ-câu-hỏi-phản-biện-chuyên-ngành-ktpm--hướng-dẫn-trả-lời-giảng-viên)

---

## 1. TỔNG QUAN HỆ THỐNG & HIỆN TRẠNG ĐẠT ĐƯỢC

Hệ thống **Family Health Assistant** được phát triển nhằm giải quyết bài toán quản lý hồ sơ sức khỏe tập trung cho gia đình đa thế hệ, số hóa bệnh án/đơn thuốc bằng AI Vision và tư vấn sức khỏe ban đầu thông qua kỹ thuật RAG.

### 🌟 Điểm nổi bật đã hoàn thiện 100%:
- **Bám sát 100% bản vẽ thiết kế Figma**: Giao diện chuẩn y tế hiện đại (Emerald Green `#059669`, Dark Slate `#0F172A`), card bo góc, font chữ chuẩn, hỗ trợ trải nghiệm người dùng tối ưu.
- **Xác thực OTP Email thực tế**: Tích hợp giao thức SMTP Nodemailer gửi mã 6 số về hòm thư Gmail thật, giao diện nhập OTP 6 ô rời rạc (`xac-thuc-otp`).
- **Quét Camera phần cứng & Mã QR Quốc tế**: Tích hợp Camera điện thoại thật (Expo Image Picker), thuật toán sinh QR chuẩn ma trận quốc tế ISO/IEC 18004.
- **AI OCR Multimodal**: Chụp trực tiếp đơn thuốc/sổ khám bệnh bằng máy ảnh điện thoại, Gemini 2.5 Flash tự động bóc tách tên bệnh viện, chẩn đoán, thuốc, liều dùng và điền tự động vào form.
- **Trợ lý AI Y tế RAG**: Tính toán tương đồng Cosine Similarity trên tập vector tri thức y tế kết hợp thông tin tiền sử/sinh hiệu của thành viên để đưa ra lời khuyên cá nhân hóa.

---

## 2. CHI TIẾT 30 CHỨC NĂNG THUỘC 7 PHÂN HỆ (BẢNG 1.1 ĐỀ TÀI)

Hệ thống đáp ứng trọn vẹn **30/30 chức năng** quy định trong Bảng 1.1 của tài liệu đặc tả:

### 🔹 Phân hệ 1: Xác thực và Quản lý Tài khoản (5 Chức năng)
1. **Đăng ký tài khoản (`POST /api/auth/register`)**: Đăng ký bằng Họ tên, Email/SĐT, Mật khẩu (mã hóa một chiều Bcrypt salt 10). Tự động sinh mã OTP 6 số và gửi về hòm thư người dùng qua SMTP.
2. **Đăng nhập (`POST /api/auth/login`)**: Xác thực tài khoản, sinh chuỗi JWT (JSON Web Token) chứa định danh người dùng với thời hạn 7 ngày.
3. **Quản lý thông tin cá nhân (`GET /api/auth/me`, `PUT /api/auth/profile`)**: Cập nhật chiều cao, cân nặng (tự động tính chỉ số BMI), nhóm máu, tiền sử dị ứng, bệnh lý nền.
4. **Đổi mật khẩu (`PUT /api/auth/change-password`)**: Yêu cầu xác thực mật khẩu cũ trước khi cập nhật mật khẩu mới.
5. **Khôi phục mật khẩu (`POST /api/auth/forgot-password`, `POST /api/auth/reset-password`)**: Gửi OTP về email để xác nhận chính chủ trước khi đặt mật khẩu mới.

### 🔹 Phân hệ 2: Quản lý Nhóm Gia đình (8 Chức năng)
6. **Khởi tạo nhóm gia đình (`POST /api/family/create`)**: Tạo không gian gia đình, người tạo mặc định mang quyền `Chủ hộ` (Owner).
7. **Tạo hồ sơ thành viên phụ thuộc (`POST /api/family/dependent`)**: Quản lý hồ sơ trẻ nhỏ, người cao tuổi không có điện thoại riêng hoặc không cần tài khoản độc lập.
8. **Sinh mã QR mời thành viên (`GET /api/family/qr/:id`)**: Mã QR định dạng chuẩn quốc tế ISO/IEC 18004, cho phép quét nhanh bằng Camera hoặc copy mã mời 6 ký tự.
9. **Quét mã QR tham gia nhóm (`POST /api/family/join`)**: Mở camera quét mã QR của gia đình để gia nhập ngay lập tức.
10. **Phân quyền vai trò (`POST /api/family/assign-role`)**: Chủ hộ có quyền bổ nhiệm hoặc thu hồi vai trò `Phó chủ hộ` (Deputy) và `Thành viên` (Member).
11. **Xóa thành viên (`POST /api/family/remove-member`)**: Chủ hộ/Phó chủ hộ có thể loại bỏ thành viên vi phạm khỏi nhóm.
12. **Giải tán nhóm (`POST /api/family/dissolve`)**: Đặc quyền của Chủ hộ khi muốn xóa vĩnh viễn không gian gia đình và toàn bộ dữ liệu liên kết.
13. **Rời nhóm (`POST /api/family/leave`)**: Thành viên tự do rời nhóm. Chủ hộ muốn rời nhóm bắt buộc phải chuyển quyền cho thành viên khác trước (đảm bảo tính toàn vẹn dữ liệu nhóm).

### 🔹 Phân hệ 3: Quản lý Hồ sơ Khám Chữa Bệnh và Đơn Thuốc (4 Chức năng)
14. **Quản lý hồ sơ khám của bản thân (`POST /api/medical-records`)**: Ghi nhận lịch sử khám bệnh cá nhân gồm cơ sở y tế, ngày khám, lý do khám, chẩn đoán sơ bộ, kết luận bác sĩ.
15. **Quản lý hồ sơ khám của thành viên khác (`GET /api/medical-records/member/:id`)**: Cho phép Chủ hộ/Phó chủ hộ theo dõi và khởi tạo hồ sơ điều trị cho người thân trong gia đình.
16. **Quản lý danh mục đơn thuốc điều trị (`prescriptions` & `medications`)**: Bóc tách danh mục thuốc, hàm lượng, số lượng, thời điểm uống (Sáng/Trưa/Chiều/Tối), uống trước/sau ăn. Hỗ trợ **AI OCR** bóc tách tự động từ camera.
17. **Tra cứu và lọc lịch sử khám bệnh**: Tìm kiếm đa tiêu chí theo tên bệnh viện, triệu chứng, chẩn đoán và phân loại theo thành viên.

### 🔹 Phân hệ 4: Theo Dõi Chỉ Số Sinh Hiệu và Cảnh Báo (3 Chức năng)
18. **Ghi nhận chỉ số sinh hiệu (`POST /api/vitals`)**: Đo Huyết áp (tâm thu/tâm trương), Đường huyết (lúc đói, sau ăn, ngẫu nhiên), Nhịp tim, Thể trạng (Chiều cao, Cân nặng, BMI), Nhiệt độ cơ thể.
19. **Biểu đồ xu hướng sinh hiệu cá nhân (`VitalsScreen.tsx`)**: Biểu diễn trực quan dạng biểu đồ đường theo 4 mốc thời gian: `7 ngày`, `1 tháng`, `3 tháng`, `1 năm`.
20. **Cơ chế cảnh báo thông minh (`assessVitalWarningLevel`)**: Tự động so sánh với ngưỡng y khoa tiêu chuẩn để gắn nhãn màu: Xanh ngọc (Bình thường), Vàng (Cần chú ý), Đỏ (Nguy hiểm - Cảnh báo khẩn cấp).

### 🔹 Phân hệ 5: Lịch Y Tế và Nhắc Nhở Thông Minh (3 Chức năng)
21. **Thiết lập lịch nhắc nhở (`POST /api/reminders`)**: Đặt lịch uống thuốc, tái khám, tiêm chủng, xét nghiệm theo khung giờ cố định và tần suất ngày/tuần.
22. **Xem danh sách lịch y tế (`RemindersScreen.tsx`)**: Hiển thị danh sách lịch hẹn trong ngày và theo mốc thời gian.
23. **Thông báo nhắc lịch & Nhật ký tuân thủ (`POST /api/reminders/:id/log`)**: Người dùng bấm "Hoàn thành" hoặc "Bỏ qua". Hệ thống lưu trữ lịch sử để Chủ hộ theo dõi mức độ chấp hành điều trị của cả nhà.

### 🔹 Phân hệ 6: Quản Lý Chi Phí Y Tế và Bảo Hiểm (3 Chức năng)
24. **Quản lý bảo hiểm y tế (`POST /api/insurances`)**: Lưu số thẻ BHYT, nơi đăng ký khám chữa bệnh ban đầu, hạn sử dụng và ảnh chụp thẻ.
25. **Ghi nhận chi phí y tế (`POST /api/expenses`)**: Ghi nhận chi tiết tiền công khám, chi phí xét nghiệm/cận lâm sàng, tiền mua thuốc và số tiền BHYT chi trả.
26. **Thống kê & trực quan hóa chi phí toàn gia đình (`ExpensesScreen.tsx`)**: Biểu đồ phân tích cơ cấu chi tiêu y tế theo từng thành viên và toàn bộ hộ gia đình.

### 🔹 Phân hệ 7: Trợ Lý AI Y Tế (4 Chức năng)
27. **Trò chuyện hỏi - đáp (`POST /api/ai/ask`)**: Tư vấn sức khỏe, kiến thức y khoa thường thức và xử lý sơ cứu tại nhà với disclaimer an toàn y tế.
28. **Phân tích kết quả xét nghiệm (Intent: `lab_analysis`)**: Nhận diện và diễn giải ý nghĩa các chỉ số chuyên môn như Men gan (ALT, AST), Cholesterol, Acid Uric (Gút), Đường huyết.
29. **Tóm tắt bệnh án (Intent: `record_summary`)**: Tổng hợp bệnh sử, đợt khám gần nhất và đơn thuốc đang uống thành một đoạn văn súc tích để người dùng trình bày nhanh với bác sĩ.
30. **Phân tích xu hướng (Intent: `vitals_trend`)**: Tự động liên kết dữ liệu chuỗi thời gian của Huyết áp/Đường huyết trong DB để đánh giá xu hướng ổn định hay biến động.

---

## 3. KIẾN TRÚC PHẦN MỀM (SOFTWARE ARCHITECTURE)

Dự án áp dụng mô hình **Client - Server hiện đại**, tuân thủ các nguyên lý thiết kế công nghiệp:

```
[ Mobile App (React Native / Expo) ]
                │  (HTTPS / RESTful API / JSON)
                ▼
[ Backend (Node.js / Express / TypeScript) ]
   ├── Routing Layer (Định tuyến API)
   ├── Middleware Layer (JWT Authentication, Rate Limit, CORS)
   ├── Controller Layer (Validation, Xử lý HTTP Request/Response)
   ├── Service Layer (Business Logic: AI Gemini, RAG Engine, SMTP Email)
   └── Data Access Layer (pg.Pool Connection Pooling)
                │
                ▼
[ PostgreSQL Database (Relational Schema 3NF) ] 
       (Kèm In-Memory Fallback phục vụ Demo)
```

### 1. Phía Backend (Node.js + Express + TypeScript)
- **Kiến trúc 3 lớp phân tầng (3-Tier Layered Architecture)**:
  - `Routes`: Ánh xạ URI và phương thức HTTP (`GET`, `POST`, `PUT`, `DELETE`).
  - `Controllers`: Nhận dữ liệu từ client, kiểm tra tính hợp lệ (Data Validation), gọi Services và đóng gói mã phản hồi HTTP (`200`, `201`, `400`, `403`, `404`, `500`).
  - `Services`: Nơi chứa toàn bộ nghiệp vụ chuyên sâu:
    - `ai.service.ts`: Thuật toán Vector Embedding & Cosine Similarity đối sánh với cơ sở tri thức y khoa `medical_vector_kb.json`. Tích hợp Google Gemini 2.5 Flash Vision OCR.
    - `email.service.ts`: Giao thức SMTP Nodemailer gửi email OTP kích hoạt tài khoản.
  - `Middlewares`: Bắt lỗi tập trung và bảo vệ Endpoint bằng JWT Access Token (`Bearer Token`).

### 2. Phía Frontend (React Native + Expo SDK 57 + TypeScript)
- **Component-Driven Architecture**: Chia nhỏ giao diện thành các nguyên tử (Atoms) và phân tử (Molecules) dùng chung (`Header`, `Button`, `InputField`, `HealthCard`, `WarningBadge`, `TrendChart`).
- **State Management**: Sử dụng **React Context API** quản lý trạng thái toàn cục gọn nhẹ:
  - `AuthContext`: Quản lý phiên đăng nhập, JWT token lưu trữ an toàn.
  - `FamilyContext`: Quản lý danh sách gia đình và trạng thái thành viên đang được chọn (`activeMember`).
- **Service Layer**: Tách biệt hoàn toàn phần gọi API thông qua Axios Client tập trung (`client.ts`), hỗ trợ cấu hình Base URL linh hoạt giữa `localhost` và `cloud railway`.

---

## 4. CƠ SỞ DỮ LIỆU & NƠI LƯU TRỮ DỮ LIỆU (DATA STORAGE)

### 📌 Trả lời câu hỏi: "Data lưu ở đâu? Hay đang dùng localhost?"
> **Câu trả lời chuẩn**:
> 1. **Cơ sở dữ liệu chính**: Hệ quản trị cơ sở dữ liệu quan hệ **PostgreSQL** đạt chuẩn **Dạng chuẩn 3 (3NF)**.
> 2. **Cơ chế lưu trữ linh hoạt**:
>    - **Khi chạy cục bộ (Local Development)**: Data lưu trữ tại máy chủ PostgreSQL nội bộ (`localhost:5432`) hoặc container Docker.
>    - **Khi triển khai thực tế (Production Cloud)**: Data được lưu trên cơ sở dữ liệu đám mây **Railway PostgreSQL**, kết nối thông qua chuỗi kết nối bảo mật `DATABASE_URL`.
>    - **Cơ chế chống lỗi khi thuyết trình (In-Memory Fallback Engine)**: Backend đã được thiết kế sẵn một kho dữ liệu In-Memory thông minh trong `db.ts`. Nếu máy tính demo bị mất mạng hoặc chưa bật Postgres service, backend sẽ **tự động chuyển sang In-Memory Store**, đảm bảo **buổi demo trước hội đồng giảng viên không bao giờ bị gián đoạn hay crash**!

### 📊 Lược đồ CSDL gồm 11 bảng quan hệ (Relational Schema):
1. `users`: ID (UUIDv4), họ tên, email, sđt, password_hash (Bcrypt), otp_code, sinh hiệu nền (nhóm máu, dị ứng, bệnh nền).
2. `families`: ID (UUIDv4), tên gia đình, mã mời (invite_code), ngày tạo, người tạo (FK -> users).
3. `family_members`: ID (UUIDv4), family_id (FK), user_id (FK), vai trò (`owner`, `deputy`, `member`), cờ người phụ thuộc (`is_dependent`), người giám hộ (`managed_by`).
4. `vital_signs`: Chỉ số sinh hiệu (Huyết áp tâm thu/trương, Đường huyết, Nhịp tim, Chiều cao, Cân nặng, BMI, mức cảnh báo, thời gian đo).
5. `medical_records`: Hồ sơ đợt khám (Bệnh viện, lý do khám, chẩn đoán sơ bộ, kết luận bác sĩ, ngày khám, ảnh chụp chứng từ).
6. `prescriptions`: Đơn thuốc của từng đợt khám bệnh (FK -> medical_records).
7. `medications`: Chi tiết thuốc trong đơn (Tên thuốc, hàm lượng, số lượng, cách dùng, thời điểm Sáng/Trưa/Chiều/Tối).
8. `reminders`: Lịch nhắc nhở (Loại nhắc, tiêu đề, tần suất, mốc giờ nhắc, trạng thái kích hoạt).
9. `reminder_logs`: Lịch sử tuân thủ (Lần nhắc dự kiến, trạng thái Hoàn thành / Bỏ qua, thời điểm thực hiện).
10. `health_insurances`: Thông tin thẻ BHYT (Mã thẻ, nơi ĐKKCB ban đầu, hạn dùng, ảnh thẻ).
11. `medical_expenses`: Chi phí y tế (Tiền khám, tiền xét nghiệm, tiền thuốc, tiền BHYT chi trả, tổng tiền tự trả).

---

## 5. QUY TRÌNH TRIỂN KHAI & VẬN HÀNH (LOCAL VS RAILWAY)

Hệ thống hỗ trợ 2 chế độ vận hành độc lập:

| Tiêu chí | Chạy Cục Bộ (Localhost) | Triển Khai Đám Mây (Railway Cloud) |
| :--- | :--- | :--- |
| **Mục đích** | Lập trình, sửa code nhanh trên máy | Demo trực tiếp, các thành viên test từ xa |
| **Backend URL** | `http://localhost:5000/api` hoặc IP LAN | `https://family-health-backend-production.up.railway.app/api` |
| **Cấu hình Mobile** | Sửa IP máy tính trong `mobile/src/api/client.ts` | Điền link Railway vào `mobile/src/api/client.ts` |
| **Cơ sở dữ liệu** | PostgreSQL Local / In-Memory Mock | Railway PostgreSQL Plugin (`DATABASE_URL`) |
| **Thao tác build** | `npm run build` -> `npm start` | Tự động hóa qua `railway.json` (Nixpacks Builder) |

---

## 6. BỘ CÂU HỎI PHẢN BIỆN CHUYÊN NGÀNH KTPM (IUH) & CÁCH TRẢ LỜI

Dưới đây là các câu hỏi trọng tâm giảng viên bộ môn Kỹ thuật Phần mềm (ĐH Công nghiệp TP.HCM - IUH) thường đặt ra khi chấm đồ án:

---

### ❓ Câu 1: Em hãy giải thích mô hình phân quyền 3 tác nhân trong ứng dụng. Hệ thống kiểm soát quyền (Authorization) ở Client hay Server?
> **Trả lời**:
> - Hệ thống phân thành 3 vai trò:
>   1. **Chủ hộ (Owner)**: Toàn quyền quản lý nhóm, phân quyền Phó chủ hộ, xóa thành viên, giải tán nhóm.
>   2. **Phó chủ hộ (Deputy)**: Có quyền ghi nhận sinh hiệu, tạo hồ sơ bệnh án cho người phụ thuộc, xóa thành viên thường nhưng không thể xóa Phó chủ hộ khác hoặc giải tán nhóm.
>   3. **Thành viên thường (Member)**: Quản lý dữ liệu cá nhân của chính mình và xem thông tin chung của gia đình.
> - **Về mặt kỹ thuật**: Phân quyền bắt buộc phải được **kiểm soát chặt chẽ tại Backend Server** (thông qua Middleware và Controller). Client chỉ ẩn/hiện nút giao diện để tối ưu UI/UX, còn mọi Request đều được Backend kiểm tra `role` từ bảng `family_members` trước khi thực thi truy vấn.

---

### ❓ Câu 2: Quá trình xác thực người dùng (Authentication) bằng JWT diễn ra như thế nào? Tại sao lại chọn JWT thay vì Session Cookie?
> **Trả lời**:
> - Khi người dùng đăng nhập thành công, Server dùng khóa bí mật (`JWT_SECRET`) để ký số một Token chứa `userId`, `email` và thời hạn `expiresIn: '7d'`. Token này được gửi về Client và lưu trữ trong bộ nhớ an toàn của thiết bị.
> - Trong mỗi Request tiếp theo, Client đính kèm Header: `Authorization: Bearer <token>`. Middleware `auth.middleware.ts` giải mã và xác thực tính toàn vẹn của Token trước khi cho phép đi tiếp vào Controller.
> - **Lý do chọn JWT**:
>   - **Stateless**: Server không cần tốn tài nguyên bộ nhớ (RAM) để lưu trữ phiên Session, rất phù hợp với kiến trúc RESTful API.
>   - **Khả năng mở rộng (Scalability)**: Dễ dàng mở rộng hệ thống theo chiều ngang (Scale-out) sang nhiều Server hoặc container mà không lo lắng về việc đồng bộ Session.
>   - Tương thích tốt và tự nhiên với các ứng dụng di động (Mobile App) hơn là Cookie.

---

### ❓ Câu 3: Kỹ thuật RAG (Retrieval-Augmented Generation) trong Trợ lý Y tế hoạt động ra sao? Điểm khác biệt so với việc gọi thẳng API LLM là gì?
> **Trả lời**:
> - Nếu chỉ gọi thẳng API LLM truyền thống, AI dễ gặp hiện tượng **"Ảo giác thông tin" (Hallucination)** và không nắm được tình trạng sức khỏe thực tế của người dùng.
> - Hệ thống áp dụng mô hình RAG gồm 3 bước:
>   1. **Retrieve (Truy xuất)**: Khi nhận câu hỏi của người dùng, hệ thống phân tích từ khóa và tính toán độ tương đồng **Cosine Similarity** trên kho tri thức y tế chuẩn (`medical_vector_kb.json`) để lấy các đoạn tài liệu y khoa đáng tin cậy nhất.
>   2. **Augment (Bổ sung ngữ cảnh)**: Hệ thống tự động truy vấn CSDL để lấy thông tin bệnh lý nền, tiền sử dị ứng và 5 lần đo huyết áp/đường huyết gần nhất của thành viên, sau đó ghép nối vào `Context Prompt`.
>   3. **Generate (Sinh câu trả lời)**: Gửi gói ngữ cảnh kèm câu hỏi tới mô hình **Gemini 2.5 Flash** với System Instruction nghiêm ngặt: Luôn trả lời bằng tiếng Việt, phân tích chuyên môn dựa trên tri thức đã cấp và luôn đính kèm quy tắc an toàn y tế.

---

### ❓ Câu 4: Khi người dùng chụp ảnh đơn thuốc bằng camera, quy trình xử lý OCR diễn ra như thế nào? Làm sao đảm bảo không bị quá tải dung lượng?
> **Trả lời**:
> - Ứng dụng sử dụng thư viện `expo-image-picker` kết nối phần cứng Camera native của điện thoại. Ảnh chụp được nén với tỷ lệ chất lượng chuẩn (`quality: 0.85`) và chuyển thành chuỗi mã hóa Base64.
> - Chuỗi Base64 được gửi qua API `POST /api/ai/ocr-scan`. Tại Backend, server đã cấu hình `express.json({ limit: '50mb' })` để tiếp nhận ảnh chất lượng cao mà không bị lỗi tràn tải.
> - Mô hình Multimodal AI Vision phân tích ảnh và trích xuất thành đối tượng JSON có cấu trúc gồm: cơ sở y tế, ngày khám, chẩn đoán và mảng thuốc (`medications`).
> - **Quy tắc công nghệ**: Hệ thống cung cấp màn hình **Xem trước (Preview)** để người dùng kiểm tra và chỉnh sửa trước khi lưu chính thức vào CSDL, đảm bảo tính chính xác tuyệt đối trong y tế.

---

### ❓ Câu 5: Thiết kế CSDL đã đảm bảo tính toàn vẹn (Referential Integrity) và giao dịch ACID như thế nào khi lưu đơn thuốc?
> **Trả lời**:
> - Khi lưu một hồ sơ khám bệnh kèm đơn thuốc, hệ thống phải ghi đồng thời vào 3 bảng: `medical_records`, `prescriptions` và `medications`.
> - Để đảm bảo **tính nguyên tố (Atomicity)** của ACID, Controller sử dụng **Database Transaction** (`BEGIN`, `COMMIT`, `ROLLBACK`):
>   - Nếu việc lưu danh sách thuốc thất bại, toàn bộ thao tác thêm đơn thuốc và bệnh án sẽ bị `ROLLBACK` ngay lập tức, tránh sinh ra dữ liệu rác mồ côi trong hệ thống.
> - Về tính toàn vẹn: Các khóa ngoại đều thiết lập ràng buộc `ON DELETE CASCADE` (ví dụ: khi xóa đơn thuốc thì các loại thuốc bên trong tự động bị xóa) hoặc `ON DELETE RESTRICT` (không cho phép xóa người dùng khi đang là người ghi nhận bệnh án).

---

### ❓ Câu 6: Nếu hệ thống có hàng ngàn gia đình cùng sử dụng một lúc, đâu là nút thắt cổ chai (Bottleneck) và phương án giải quyết của nhóm là gì?
> **Trả lời**:
> - **Nút thắt cổ chai tiềm năng**:
>   1. *Tần suất truy vấn cơ sở dữ liệu*: Các truy vấn tổng hợp sinh hiệu hoặc chi phí gia đình lặp đi lặp lại.
>   2. *Thời gian phản hồi của mô hình AI Vision / LLM*: Do phụ thuộc vào thời gian xử lý của mô hình bên thứ ba.
> - **Giải pháp tối ưu hóa kiến trúc (Software Engineering Solutions)**:
>   - **Connection Pooling**: Backend đã áp dụng `pg.Pool` với cơ chế tái sử dụng kết nối (`max: 10`, `idleTimeout: 30000ms`), giảm thiểu chi phí tạo/ngắt kết nối CSDL liên tục.
>   - **Database Indexing**: Đánh chỉ mục (Index) trên các cột thường xuyên tìm kiếm và lọc như `family_member_id`, `user_id`, `examination_date`.
>   - **Caching**: Tích hợp Redis Cache để lưu kết quả thống kê chi phí và danh sách thành viên gia đình (dữ liệu ít thay đổi).
>   - **Asynchronous Queue**: Với tác vụ gửi email OTP hoặc xử lý OCR nặng, có thể chuyển sang xử lý bất đồng bộ qua hàng đợi Message Queue (RabbitMQ / BullMQ) để giải phóng Request ngay lập tức cho người dùng.

---

## 7. KẾT LUẬN

Đồ án **Family Health Assistant** đã đáp ứng trọn vẹn:
- Chuẩn hóa toàn bộ **30 chức năng nghiệp vụ** theo tài liệu phân tích yêu cầu.
- Giao diện người dùng tuân thủ bản thiết kế chuẩn Figma.
- Kiến trúc phần mềm phân tầng rõ ràng, sẵn sàng mở rộng và bảo trì.
- Ứng dụng công nghệ mới (AI Multimodal OCR, RAG Engine, Camera Hardware, Nodemailer SMTP).

Tài liệu này là cơ sở vững chắc để nhóm tự tin báo cáo và đạt kết quả cao trước hội đồng giảng viên! 🚀
