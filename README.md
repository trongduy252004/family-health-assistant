# Ứng dụng quản lý sức khỏe gia đình tích hợp trợ lý AI

Khóa luận tốt nghiệp chuyên ngành Kỹ thuật phần mềm – Khoa Công nghệ Thông tin, Trường Đại học Công nghiệp Thành phố Hồ Chí Minh (nhóm N22, lớp DHKTPM18BTT).

- **Giảng viên hướng dẫn:** ThS. Châu Thị Bảo Hà
- **Sinh viên thực hiện:** Lê Đình Trường, Đào Trọng Duy

Ứng dụng di động (Android, iOS và bản web) giúp hộ gia đình nhiều thế hệ cùng lưu trữ và theo dõi sức khỏe của từng thành viên trong một nhóm chung: bệnh án, đơn thuốc, kết quả xét nghiệm, chỉ số sinh hiệu, lịch nhắc, lộ trình điều trị, sổ tiêm chủng và chi phí y tế. Trợ lý AI dùng Google Gemini kết hợp kỹ thuật truy xuất tăng cường sinh văn bản (RAG) để đọc giấy tờ y tế, nhận chỉ số bằng giọng nói, hỏi đáp theo hồ sơ, sàng lọc triệu chứng và thao tác dữ liệu theo câu lệnh tiếng Việt.

---

## Mục lục

1. [Tính năng](#tính-năng)
2. [Kiến trúc](#kiến-trúc)
3. [Công nghệ](#công-nghệ)
4. [Cấu trúc thư mục](#cấu-trúc-thư-mục)
5. [Cài đặt và chạy](#cài-đặt-và-chạy)
6. [Biến môi trường](#biến-môi-trường)
7. [Dữ liệu mẫu](#dữ-liệu-mẫu)
8. [Kiểm thử](#kiểm-thử)
9. [Đóng gói và triển khai](#đóng-gói-và-triển-khai)
10. [Trợ lý AI](#trợ-lý-ai)
11. [Tài liệu thiết kế](#tài-liệu-thiết-kế)

---

## Tính năng

Hệ thống có 38 chức năng thuộc 8 nhóm, phục vụ 3 tác nhân người dùng (trưởng nhóm, phó nhóm, thành viên) và 2 tác nhân hệ thống (trợ lý AI, dịch vụ thư điện tử).

| Nhóm chức năng | Chức năng chính |
| :--- | :--- |
| Tài khoản cá nhân | Đăng ký có mã xác thực một lần (OTP) qua email, đăng nhập JWT, quên/đổi mật khẩu, hồ sơ cá nhân (dị ứng, bệnh nền, liên hệ khẩn cấp), chế độ người cao tuổi chữ lớn, giao diện tối, hướng dẫn sử dụng |
| Nhóm gia đình | Tạo nhóm, mời bằng mã 6 ký tự hoặc mã QR, phân quyền trưởng nhóm / phó nhóm / thành viên, chuyển quyền trưởng nhóm, hồ sơ phụ thuộc cho trẻ nhỏ và người cao tuổi kèm người đồng quản lý |
| Hồ sơ khám chữa bệnh | Bệnh án theo loại giấy tờ (khám bệnh, tái khám, khám định kỳ, xét nghiệm, ra viện), đơn thuốc, bảng kết quả xét nghiệm tự gắn cờ cao/thấp; quét giấy tờ bằng AI để điền sẵn biểu mẫu và sửa lại đơn thuốc trước khi lưu; đối chiếu kết quả các lần khám định kỳ; tự sinh lịch nhắc tái khám |
| Chỉ số sinh hiệu | Huyết áp, đường huyết, nhịp tim, SpO₂, thân nhiệt, cân nặng/BMI và chỉ số tự theo dõi; nhập bằng bàn phím, giọng nói hoặc ảnh máy đo; biểu đồ xu hướng; cảnh báo 3 mức bình thường / cảnh báo / nguy hiểm; nút SOS gửi vị trí cho người thân |
| Lịch nhắc y tế | Nhắc uống thuốc, tái khám, đo chỉ số, tiêm chủng; xem theo ngày, tuần, tháng; thông báo trên điện thoại với "Đã uống", "Bỏ qua", "Báo lại"; lộ trình điều trị theo đợt và tỷ lệ tuân thủ |
| Sổ tiêm chủng | Tự lập lịch tiêm theo ngày sinh dựa trên Thông tư 52/2025/TT-BYT, thêm vắc-xin tự chọn, ghi nhận mũi đã tiêm, cảnh báo tiêm sớm hơn khoảng cách tối thiểu |
| Chi phí y tế | Khoản chi theo danh mục và thành viên, phần bảo hiểm chi trả, thống kê theo tháng/năm; báo cáo sức khỏe cả gia đình theo kỳ 3, 6 hoặc 12 tháng |
| Trợ lý AI | Hỏi đáp theo hồ sơ thành viên, sàng lọc triệu chứng 3 mức ưu tiên, nhận xét xu hướng sinh hiệu, tóm tắt bệnh án, tư vấn từ ảnh gửi kèm; trợ lý thao tác thêm/xem/sửa/xóa dữ liệu theo câu lệnh, có bước xác nhận trước khi xóa |

---

## Kiến trúc

Hệ thống theo mô hình client – server ba tầng:

```
┌──────────────────────────┐   HTTPS + JWT   ┌──────────────────────────────────────┐      ┌──────────────────┐
│ Ứng dụng React Native    │ ──────────────▶ │ Backend Node.js / Express            │ ───▶ │ PostgreSQL 15    │
│ (Android, iOS, Web)      │   REST / JSON   │ routes → auth middleware →           │ SQL  │ 20 bảng          │
│ màn hình, context, API,  │ ◀────────────── │ controllers → services → models      │      └──────────────────┘
│ thông báo cục bộ         │                 └──────────────┬───────────────────────┘
└──────────────────────────┘                                │
                                         ┌──────────────────┴──────────────────┐
                                         │ Google Gemini (hội thoại, đọc ảnh,  │
                                         │ giọng nói, embedding, gọi hàm)      │
                                         │ Brevo / Resend / SMTP (email OTP)   │
                                         └─────────────────────────────────────┘
```

Backend gồm 12 nhóm route, 12 controller, 8 service và 19 lớp model; đóng gói bằng Docker và chạy trên Railway cùng dịch vụ PostgreSQL.

---

## Công nghệ

- **Mobile:** React Native 0.88, Expo SDK 58, React 19, TypeScript, React Navigation, Expo Notifications, Expo Secure Store, Expo Camera / Image Picker
- **Backend:** Node.js 22, Express 5, TypeScript, PostgreSQL (`pg`), JSON Web Token, bcrypt
- **AI:** Google Gemini (`@google/genai`): mô hình Flash cho hội thoại, đọc ảnh, giọng nói và gọi hàm (function calling); `gemini-embedding-001` cho truy xuất tri thức; kho 24 tài liệu y khoa
- **Email:** Brevo API, dự phòng Resend, Google Apps Script webhook và SMTP (Nodemailer)
- **Triển khai:** Docker, Railway

---

## Cấu trúc thư mục

```
family-health-assistant/
├── backend/                    # API RESTful (Node.js, Express, TypeScript, PostgreSQL)
│   ├── src/
│   │   ├── config/             # Kết nối PostgreSQL (tự tạo bảng, ràng buộc, nạp danh mục), khóa JWT
│   │   ├── routes/             # 12 nhóm endpoint /api/*
│   │   ├── middlewares/        # Xác thực JWT
│   │   ├── controllers/        # Kiểm tra dữ liệu, phân quyền, điều phối nghiệp vụ
│   │   ├── services/           # AI hỏi đáp, trợ lý thao tác, đọc ảnh, embedding, email, báo cáo
│   │   ├── models/             # 19 lớp truy vấn bảng dữ liệu
│   │   ├── utils/              # Chuyển đổi tên trường, ngày giờ Việt Nam, quy tắc giãn cách mũi tiêm
│   │   ├── data/               # Kho tri thức y khoa, câu hỏi thường gặp, danh mục vắc-xin
│   │   └── server.ts           # Điểm khởi chạy, phục vụ cả API và bản web
│   ├── scripts/
│   │   ├── build/              # Chép dữ liệu JSON vào dist/ sau khi biên dịch
│   │   ├── seed/               # Dữ liệu mẫu gia đình 3 thế hệ
│   │   ├── test/               # Kiểm thử API và embedding
│   │   └── migrations/         # Câu lệnh SQL nâng cấp dữ liệu
│   └── public/mobile/          # Bản web của ứng dụng (xuất từ mobile/ bằng Expo Web)
├── mobile/                     # Ứng dụng di động (React Native, Expo, TypeScript)
│   └── src/
│       ├── screens/            # Màn hình: auth, home, family, records, vitals, reminders,
│       │                       #   treatment, vaccine, expenses, reports, ai, profile
│       ├── components/         # Thành phần giao diện dùng chung
│       ├── api/                # Lớp gọi API backend
│       ├── context/            # Đăng nhập, gia đình, thông báo, chế độ người cao tuổi, giao diện
│       ├── navigation/         # Điều hướng
│       └── theme/  types/  utils/  data/
├── diagrams/                   # Sơ đồ use case, lớp, cơ sở dữ liệu, kiến trúc (draw.io, Visual Paradigm)
├── Dockerfile                  # Image triển khai backend kèm bản web
├── docker-compose.yml          # Chạy trên máy: backend + PostgreSQL
└── railway.json                # Cấu hình triển khai Railway
```

---

## Cài đặt và chạy

Yêu cầu: Node.js 20 trở lên, PostgreSQL 15 (cài trên máy hoặc chuỗi kết nối đám mây), khóa Google Gemini API.

### Backend

```bash
cd backend
cp .env.example .env        # điền DATABASE_URL (hoặc DB_*), JWT_SECRET, GEMINI_API_KEY...
npm install
npm run dev                 # http://localhost:5001/api
npm run seed                # (tùy chọn) nạp dữ liệu mẫu gia đình 3 thế hệ
```

Khi khởi động, backend tự tạo các bảng còn thiếu, ràng buộc toàn vẹn và nạp danh mục vắc-xin; không cần chạy SQL thủ công. Kiểm tra kết nối tại `http://localhost:5001/api/health`.

### Mobile

```bash
cd mobile
npm install
npx expo start              # quét mã QR bằng Expo Go, hoặc bấm "w" để mở bản web
```

Ứng dụng đọc địa chỉ backend từ `EXPO_PUBLIC_API_URL` (ví dụ `http://<IP máy>:5001/api` khi chạy trên điện thoại thật cùng mạng Wi-Fi).

### Chạy bằng Docker

```bash
docker compose up --build   # backend kèm bản web tại http://localhost:5001 và PostgreSQL
```

---

## Biến môi trường

Tạo `backend/.env` theo mẫu [`backend/.env.example`](./backend/.env.example). Không commit tệp `.env`.

| Biến | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| `PORT` | Có | Cổng backend, mặc định `5001` |
| `NODE_ENV` | Có | `development` hoặc `production` |
| `DATABASE_URL` | Một trong hai | Chuỗi kết nối PostgreSQL đầy đủ |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Một trong hai | Kết nối PostgreSQL theo từng tham số |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Có | Khóa ký và thời hạn phiên đăng nhập, ví dụ `7d` |
| `GEMINI_API_KEY` | Có | Khóa Google Gemini cho hội thoại, đọc ảnh, giọng nói, embedding |
| `BREVO_API_KEY` | Không | Gửi email OTP qua Brevo (ưu tiên trên Railway) |
| `RESEND_API_KEY`, `RESEND_FROM` | Không | Dự phòng gửi email qua Resend |
| `GAS_EMAIL_WEBHOOK_URL`, `GAS_EMAIL_SECRET` | Không | Dự phòng gửi email qua Google Apps Script |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Không | Gửi email qua SMTP (ví dụ Gmail App Password) |
| `GEMINI_EMBED_MODEL`, `GEMINI_EMBED_DIM`, `EMBEDDING_TIMEOUT_MS` | Không | Tùy chỉnh mô hình embedding |
| `RAG_SEMANTIC_THRESHOLD`, `FAQ_SIMILARITY_THRESHOLD` | Không | Ngưỡng cosine khi tìm tri thức và câu hỏi thường gặp |

Email OTP được thử lần lượt Brevo → Resend → Google Apps Script → SMTP; cần cấu hình ít nhất một kênh để đăng ký và khôi phục mật khẩu hoạt động.

---

## Dữ liệu mẫu

`npm run seed` tạo một gia đình 3 thế hệ (ông bà, bố mẹ, con và hồ sơ phụ thuộc) với bệnh án, đơn thuốc, sinh hiệu, lịch nhắc, sổ tiêm chủng và chi phí. Tài khoản mẫu, ví dụ trưởng nhóm `ba.khuong@familyhealth.vn` và phó nhóm `me.tam@familyhealth.vn`, cùng mật khẩu mặc định được khai báo trong [`backend/scripts/seed/seed-demo-family.js`](./backend/scripts/seed/seed-demo-family.js). Chỉ dùng các tài khoản này trên cơ sở dữ liệu local hoặc môi trường demo.

Các lệnh bổ sung:

```bash
npm run seed:bulk           # thêm dữ liệu số lượng lớn cho biểu đồ, báo cáo
npm run seed:compare        # dữ liệu các lần khám định kỳ để đối chiếu
npm run seed:vitals         # chỉ nạp lại chỉ số sinh hiệu
```

---

## Kiểm thử

```bash
cd backend
npm run build               # kiểm tra biên dịch TypeScript
npm test                    # kiểm thử API (cần backend đang chạy và đã seed dữ liệu)
npm run test:embedding      # kiểm thử độ tương đồng cosine và nạp câu hỏi thường gặp
```

Kiểm thử chức năng theo phương pháp hộp đen (phân vùng tương đương, phân tích giá trị biên) gồm 50 ca cho 6 chức năng nhập liệu: đăng ký tài khoản, thêm bệnh án, thêm sinh hiệu, tạo lịch nhắc, ghi nhận mũi tiêm, thêm chi phí. Kết quả 50/50 ca đạt trên Android 14 và bản web khung điện thoại.

---

## Đóng gói và triển khai

### Docker trên máy local

```bash
docker compose up --build   # backend tại http://localhost:5001 (kèm bản web), PostgreSQL tại localhost:5432
docker compose down         # dừng, giữ dữ liệu trong volume pgdata
```

Thông tin đăng nhập trong `docker-compose.yml` chỉ dành cho local/demo.

### Railway

1. Tạo project Railway từ repository này; Railway build bằng [Dockerfile](./Dockerfile) theo [railway.json](./railway.json).
2. Thêm dịch vụ **PostgreSQL** trong cùng project.
3. Khai báo biến cho dịch vụ backend: `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `JWT_SECRET`, `GEMINI_API_KEY`, `BREVO_API_KEY` (hoặc kênh email khác), `NODE_ENV=production`. Railway tự cấp `PORT`.
4. Deploy, tạo public domain và kiểm tra `https://<domain>/api/health`.

### Bản web và Android

- **Bản web:** xuất ứng dụng bằng Expo Web rồi đặt vào `backend/public/mobile/` trước khi build Docker; backend phục vụ bản web và API cùng domain.
- **Android:** `cd mobile && npx eas build -p android --profile preview` để tạo tệp APK; đặt `EXPO_PUBLIC_API_URL=https://<domain>/api` trong môi trường build.

---

## Trợ lý AI

| Thành phần | Vị trí | Mô tả |
| :--- | :--- | :--- |
| Hỏi đáp theo hồ sơ | `backend/src/services/ai.service.ts` | Hàng rào phạm vi y tế, truy xuất tri thức, ghép hồ sơ thành viên rồi gọi Gemini; luôn kèm lời nhắc chỉ mang tính tham khảo |
| Trợ lý thao tác | `backend/src/services/aiAgent.service.ts` | Gemini function calling với 14 công cụ: thêm/sửa sinh hiệu, lịch nhắc, chi phí, bệnh án kèm đơn thuốc, ghi mũi tiêm, tạo hồ sơ phụ thuộc, tìm và xem dữ liệu, xóa (có xác nhận), phân quyền; máy chủ kiểm tra quyền trước khi thực hiện |
| Truy xuất tri thức (RAG) | `backend/src/services/embedding.service.ts` | Gemini Embedding trên 24 tài liệu và câu hỏi thường gặp, xếp hạng bằng độ tương đồng cosine; lỗi thì tìm theo từ khóa |
| Đọc ảnh, giọng nói | `backend/src/services/geminiVision.ts`, `aiAutomation.service.ts` | Đọc phiếu khám, đơn thuốc, phiếu xét nghiệm, màn hình máy đo; chuyển câu nói thành chỉ số; tự chuyển mô hình dự phòng khi lỗi |
| Xu hướng và tuân thủ | `backend/src/services/healthInsights.service.ts` | Hồi quy tuyến tính, so sánh hai nửa kỳ, đối chiếu lịch nhắc với nhật ký uống thuốc |
| Báo cáo gia đình | `backend/src/services/familyReport.service.ts` | Tổng hợp chi phí, lượt khám, chẩn đoán, xét nghiệm bất thường, tuân thủ thuốc theo kỳ |

Đánh giá truy xuất tri thức trên 40 câu hỏi, thực hiện trong quá trình phát triển để chọn cách tìm kiếm:

| Cách tìm | Top-1 | Top-3 |
| :--- | :---: | :---: |
| Từ khóa | 80% | 87,5% |
| multilingual-e5-base, tự host | 92,5% | 97,5% |
| **Gemini Embedding (mặc định)** | **97,5%** | **100%** |

---

## Tài liệu thiết kế

Thư mục [`diagrams/`](./diagrams) chứa sơ đồ use case tổng quát và chi tiết (draw.io), sơ đồ lớp thực thể, mô hình cơ sở dữ liệu quan hệ và sơ đồ kiến trúc client – server; tệp gốc Visual Paradigm nằm trong [`diagrams/visual-paradigm/`](./diagrams/visual-paradigm).

> Nội dung tư vấn của trợ lý AI chỉ mang tính tham khảo, không thay thế chẩn đoán của bác sĩ.
