# Ứng dụng quản lý sức khỏe gia đình tích hợp trợ lý AI

Đồ án tốt nghiệp chuyên ngành Kỹ thuật phần mềm – Khoa Công nghệ Thông tin, Trường Đại học Công nghiệp Thành phố Hồ Chí Minh.

- **Giảng viên hướng dẫn:** Thạc sĩ Châu Thị Bảo Hà
- **Sinh viên thực hiện:** Lê Đình Trường, Đào Trọng Duy (MSSV 22641761)

Ứng dụng di động giúp một hộ gia đình nhiều thế hệ quản lý tập trung hồ sơ sức khỏe: bệnh án theo giấy tờ y tế Việt Nam,
đơn thuốc, chỉ số sinh hiệu, lịch nhắc, sổ tiêm chủng, thẻ bảo hiểm y tế và chi phí khám chữa bệnh. Trợ lý AI dùng
Google Gemini kết hợp truy xuất tri thức y khoa để quét giấy tờ, trả lời câu hỏi theo hồ sơ của từng thành viên,
sàng lọc triệu chứng và cảnh báo khi sinh hiệu bất thường.

---

## Mục lục

1. [Tính năng](#tính-năng)
2. [Cấu trúc thư mục](#cấu-trúc-thư-mục)
3. [Công nghệ](#công-nghệ)
4. [Cài đặt và chạy](#cài-đặt-và-chạy)
5. [Biến môi trường](#biến-môi-trường)
6. [Tài khoản dùng thử](#tài-khoản-dùng-thử)
7. [Kiểm thử](#kiểm-thử)
8. [Đóng gói và triển khai](#đóng-gói-và-triển-khai)
9. [Trợ lý AI](#trợ-lý-ai)

---

## Tính năng

| Phân hệ | Chức năng chính |
| :--- | :--- |
| Xác thực và tài khoản | Đăng ký có xác thực mã một lần qua email, đăng nhập JWT, quên/đổi mật khẩu, hồ sơ cá nhân, chế độ người cao tuổi, giao diện tối |
| Nhóm gia đình | Tạo nhóm, mời bằng mã 6 ký tự hoặc mã QR, vai trò trưởng nhóm / phó nhóm / thành viên, hồ sơ phụ thuộc cho trẻ nhỏ và ông bà, tách hồ sơ thành tài khoản riêng |
| Bệnh án và đơn thuốc | Bệnh án theo 6 loại giấy tờ (khám bệnh, tái khám, khám định kỳ, xét nghiệm, ra viện, tiêm chủng) với mã ICD-10; bảng chỉ số xét nghiệm tự gắn cờ cao/thấp; quét giấy tờ bằng AI tự nhận loại; đơn thuốc 3 trường tên thuốc, tổng số lượng, cách dùng; cảnh báo tương tác thuốc |
| Sinh hiệu và cảnh báo | Ghi nhận 8 nhóm chỉ số bằng bàn phím, giọng nói hoặc ảnh máy đo; biểu đồ xu hướng; phân loại theo ngưỡng của Tổ chức Y tế Thế giới; nút SOS gửi vị trí cho người thân |
| Lịch nhắc và tuân thủ | Lịch nhắc thuốc, tái khám, đo chỉ số, tiêm chủng; xem theo ngày, tuần, tháng; chuông nhắc với "Đã uống", "Bỏ qua", "Báo lại sau 10 phút"; báo cáo tuân thủ 30 ngày |
| Sổ tiêm chủng | Tự sinh lịch tiêm theo ngày sinh từ danh mục mốc tiêm chuẩn, kiểm tra khoảng cách tối thiểu giữa các mũi |
| Chi phí và bảo hiểm y tế | Thẻ bảo hiểm y tế, khoản chi theo danh mục, phần bảo hiểm chi trả, biểu đồ theo năm/tháng |
| Báo cáo và thống kê | Tổng hợp cả gia đình theo kỳ 3, 6 hoặc 12 tháng: chi phí, lượt khám, chẩn đoán hay gặp, xét nghiệm bất thường, tuân thủ thuốc, tình trạng từng thành viên |
| Trợ lý AI | Hỏi đáp theo hồ sơ thành viên, sàng lọc triệu chứng 3 mức, phân tích xu hướng sinh hiệu, tóm tắt khám cho bác sĩ; lịch sử chat tải dần khi kéo lên |

---

## Cấu trúc thư mục

```
family-health-assistant/
├── backend/                    # API RESTful (Node.js, Express, TypeScript, PostgreSQL)
│   ├── src/
│   │   ├── config/             # Kết nối PostgreSQL, tự tạo bảng và nạp dữ liệu danh mục khi khởi động
│   │   ├── controllers/        # Xử lý request theo từng phân hệ
│   │   ├── routes/             # Khai báo endpoint /api/*
│   │   ├── services/           # Nghiệp vụ AI: Gemini, truy xuất tri thức, đọc ảnh, phân tích xu hướng
│   │   ├── middlewares/        # Xác thực JWT
│   │   ├── utils/              # Tính toán chỉ số sức khỏe, trường bệnh án, quy tắc giãn cách mũi tiêm
│   │   ├── data/               # Kho tri thức y khoa, câu hỏi thường gặp, danh mục vắc-xin
│   │   ├── types/
│   │   └── server.ts           # Điểm khởi chạy, phục vụ cả bản web của ứng dụng
│   ├── scripts/
│   │   ├── build/              # Bước sau tsc: chép dữ liệu JSON vào dist/
│   │   ├── seed/               # Dữ liệu mẫu gia đình 3 thế hệ
│   │   ├── test/               # Kiểm thử API và embedding
│   │   ├── eval/               # Đánh giá chất lượng truy xuất tri thức
│   │   └── migrations/         # Câu lệnh SQL nâng cấp dữ liệu đã chạy trên môi trường thật
│   └── public/mobile/          # Bản web của ứng dụng (build từ mobile/ bằng Expo Web)
├── mobile/                     # Ứng dụng di động (React Native, Expo, TypeScript)
│   └── src/
│       ├── api/                # Gọi API backend
│       ├── screens/            # Màn hình theo phân hệ
│       ├── components/         # Thành phần giao diện dùng chung
│       ├── navigation/         # Điều hướng
│       ├── context/            # Trạng thái đăng nhập, gia đình, chế độ hiển thị
│       ├── theme/  types/  utils/  data/
├── ai/                         # Thành phần AI chạy tách rời (tùy chọn)
│   ├── embedding_service/      # Dịch vụ embedding tự host bằng mô hình Hugging Face
│   └── retrieval_eval/         # Bộ dữ liệu và kết quả đánh giá truy xuất tri thức
├── scripts/start-dev.bat       # Khởi động backend và Expo cùng lúc trên Windows
├── Dockerfile                  # Image triển khai: build backend kèm bản web
├── docker-compose.yml          # Chạy đầy đủ trên máy: backend, PostgreSQL, dịch vụ embedding
└── railway.json                # Cấu hình triển khai Railway
```

---

## Công nghệ

- **Mobile:** React Native 0.88, Expo SDK 58, React 19, TypeScript, React Navigation, Expo Notifications, Expo Secure Store
- **Backend:** Node.js 22, Express 5, TypeScript, PostgreSQL (`pg`), JWT, bcrypt, Nodemailer
- **AI:** Google Gemini (`@google/genai`) cho hội thoại, đọc ảnh và embedding; kho tri thức 24 tài liệu y khoa
- **Triển khai:** Docker, Railway (tự triển khai khi đẩy nhánh `develop`)

---

## Cài đặt và chạy

Yêu cầu: Node.js 20 trở lên, PostgreSQL (hoặc chuỗi kết nối PostgreSQL trên đám mây), khóa Gemini API.

### Backend

```bash
cd backend
cp .env.example .env        # điền DATABASE_URL, JWT_SECRET, GEMINI_API_KEY...
npm install
npm run dev                 # http://localhost:5001/api
npm run seed                # (tùy chọn) nạp dữ liệu mẫu gia đình 3 thế hệ
```

Khi khởi động, backend tự tạo bảng còn thiếu và nạp danh mục vắc-xin, không cần chạy SQL thủ công.

### Mobile

```bash
cd mobile
npm install
npx expo start              # quét mã QR bằng Expo Go, hoặc bấm "w" để mở trên trình duyệt
```

Trên Windows có thể chạy `scripts\start-dev.bat` để mở backend và Expo cùng lúc.

### Chạy bằng Docker

```bash
docker compose up --build   # backend kèm bản web tại http://localhost:5001, PostgreSQL, dịch vụ embedding
```

---

## Biến môi trường

Tạo `backend/.env` theo mẫu `backend/.env.example`.

| Biến | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| `PORT` | Có | Cổng backend, ví dụ `5001` |
| `NODE_ENV` | Có | `development` hoặc `production` |
| `DATABASE_URL` | Một trong hai | Chuỗi kết nối PostgreSQL đầy đủ |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Một trong hai | Kết nối PostgreSQL theo từng tham số |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Có | Khóa ký và thời hạn phiên đăng nhập, ví dụ `7d` |
| `GEMINI_API_KEY` | Có | Khóa Google Gemini cho hội thoại, đọc ảnh, embedding |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Không | Gửi mã xác thực qua email |
| `EMBEDDING_SERVICE_URL` | Không | Dùng dịch vụ embedding tự host thay cho Gemini Embedding |
| `RAG_SEMANTIC_THRESHOLD`, `FAQ_SIMILARITY_THRESHOLD` | Không | Ngưỡng cosine khi tìm tri thức và câu hỏi thường gặp |

---

## Tài khoản dùng thử

Có sau khi chạy `npm run seed`.

| Vai trò | Email | Mật khẩu |
| :--- | :--- | :---: |
| Trưởng nhóm (Ba) | `ba.khuong@familyhealth.vn` | `123456` |
| Phó nhóm (Mẹ) | `me.tam@familyhealth.vn` | `123456` |
| Thành viên (Con) | `trongduysv7@gmail.com` | `Password123!` |

---

## Kiểm thử

```bash
cd backend
npm run build               # kiểm tra biên dịch TypeScript
npm test                    # kiểm thử API toàn diện (cần backend đang chạy và đã seed dữ liệu)
npm run test:embedding      # kiểm thử hàm tính độ tương đồng và nạp câu hỏi thường gặp
npm run eval:retrieval      # đánh giá truy xuất tri thức trên 40 câu hỏi
```

---

## Đóng gói và triển khai

### Chạy toàn bộ bằng Docker trên máy local

Yêu cầu: Docker Desktop hoặc Docker Engine và Docker Compose.

```bash
docker compose up --build
```

Compose khởi động ba dịch vụ: backend tại `http://localhost:5001`, PostgreSQL tại `localhost:5432` và embedding service tại `http://localhost:8001`. Dữ liệu PostgreSQL được giữ trong volume `pgdata` khi container được tạo lại. Các thông tin đăng nhập trong `docker-compose.yml` chỉ dành cho local/demo; không dùng chúng trên môi trường production.

Để dừng các dịch vụ:

```bash
docker compose down
```

Lệnh trên giữ nguyên dữ liệu trong volume. Chỉ khi muốn xóa cả dữ liệu local mới dùng `docker compose down -v`.

### Triển khai backend và PostgreSQL trên Railway

1. Đẩy code lên GitHub và tạo project Railway từ repository. Chọn đúng nhánh triển khai trong cấu hình dịch vụ; repo hiện dự kiến dùng `develop`. Railway sẽ build bằng [Dockerfile](./Dockerfile) ở thư mục gốc theo [railway.json](./railway.json).
2. Thêm một dịch vụ **PostgreSQL** trong cùng Railway project. Không cần thêm database vào Dockerfile: Railway quản lý database như một dịch vụ riêng.
3. Trong **Variables** của dịch vụ backend, thêm các biến sau:

   | Biến | Giá trị |
   | :--- | :--- |
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` — thay `Postgres` bằng đúng tên dịch vụ database nếu tên khác |
   | `JWT_SECRET` | Chuỗi bí mật ngẫu nhiên, dài và riêng cho production |
   | `GEMINI_API_KEY` | API key của Google Gemini, cần cho tính năng AI |
   | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Cấu hình SMTP nếu cần gửi email OTP |
   | `NODE_ENV` | `production` |

   Backend ưu tiên `DATABASE_URL`; không cần đặt thêm `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` hoặc `DB_NAME`. Railway tự cấp biến `PORT`, backend sẽ lắng nghe trên cổng này. Không commit giá trị bí mật vào Git hoặc README.

4. Deploy dịch vụ backend. Xem **Deploy Logs** để kiểm tra lỗi build và khởi động. Backend tự tạo các bảng còn thiếu khi kết nối database lần đầu.
5. Tạo public domain cho backend trong Railway, rồi kiểm tra `https://<domain>/api/health`. Endpoint trả về trạng thái kết nối PostgreSQL; cần thấy trạng thái đã kết nối trước khi thử các API khác.
6. Nếu phát hành ứng dụng mobile, cấu hình `EXPO_PUBLIC_API_URL=https://<domain>/api` trong môi trường build Expo rồi build lại ứng dụng. Biến này được đọc lúc build, không thay đổi bằng Railway Variables của backend.

Railway hiện chỉ chạy Dockerfile backend, **không chạy dịch vụ embedding trong `docker-compose.yml`**. Để dùng AI trên Railway, cấu hình `GEMINI_API_KEY`; nếu muốn dùng embedding tự host, cần deploy dịch vụ embedding riêng và đặt `EMBEDDING_SERVICE_URL` trỏ tới địa chỉ nội bộ của dịch vụ đó.

### Bản web và Android

- **Bản web:** build/export mobile bằng Expo Web, sau đó đặt các file build trong `backend/public/mobile/` trước khi build Docker image. Backend sẽ phục vụ bản web và API cùng domain. Dockerfile hiện có không tự build ứng dụng Expo.
- **Android:** `cd mobile && npx eas build -p android --profile preview` để tạo tệp APK.

---

## Trợ lý AI

| Thành phần | Vị trí | Mô tả |
| :--- | :--- | :--- |
| Hỏi đáp theo hồ sơ | `backend/src/services/ai.service.ts` | Kiểm tra phạm vi y tế, nhận diện ý định, truy xuất tri thức, ghép hồ sơ thành viên rồi gọi Gemini; lưu tối đa 300 tin, tải theo trang 20 tin |
| Truy xuất tri thức | `backend/src/services/embedding.service.ts` | Gemini Embedding 768 chiều trên 24 tài liệu và câu hỏi thường gặp; lỗi thì tìm theo từ khóa |
| Đọc ảnh giấy tờ, máy đo | `backend/src/services/geminiVision.ts` | Gemini Vision trả về JSON theo loại giấy tờ, tự chuyển mô hình dự phòng khi lỗi |
| Xu hướng sinh hiệu, tuân thủ thuốc | `backend/src/services/healthInsights.service.ts` | Hồi quy tuyến tính, so sánh hai nửa kỳ, đối chiếu lịch nhắc với nhật ký uống thuốc |
| Giãn cách mũi tiêm | `backend/src/utils/vaccineIntervalRules.ts` | Khoảng cách tối thiểu giữa các mũi của khoảng 22 loại vắc-xin |

Kết quả đánh giá truy xuất tri thức trên 40 câu hỏi (chi tiết tại `ai/retrieval_eval/README.md`):

| Cách tìm | Top-1 | Top-3 |
| :--- | :---: | :---: |
| Từ khóa | 80% | 87,5% |
| ViHealthBERT mean pooling | 70% | 87,5% |
| multilingual-e5-base, tự host | 92,5% | 97,5% |
| **Gemini Embedding, mặc định** | **97,5%** | **100%** |

Muốn chạy truy xuất hoàn toàn offline, xem hướng dẫn dịch vụ embedding tự host tại `ai/README.md`.
