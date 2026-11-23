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
| **Trưởng nhóm (Owner)** | `ba.khuong@familyhealth.vn` | `123456` | Đào Trọng Khương (Ba) | Quản lý gia đình 3 thế hệ, phân quyền, cấp cứu SOS |
| **Phó nhóm (Deputy)**| `me.tam@familyhealth.vn` | `123456` | Hoàng Thanh Tâm (Mẹ) | Tạo đơn thuốc, ghi nhận sinh hiệu, theo dõi tuân thủ |
| **Thành viên (Member)**| `trongduysv7@gmail.com` | `Password123!` | Đào Trọng Duy (Con) | Hồ sơ cá nhân, đo sinh hiệu, tư vấn Bác sĩ AI |

---

## 🌟 GIỚI THIỆU TỔNG QUAN
Trong bối cảnh chuyển đổi số y tế và xu hướng Y học 4.0, các nền tảng số hiện hành như **Apple Health** (tập trung vào sinh hiệu cá nhân), **Ada Health** (sàng lọc triệu chứng AI), **Medpro** (đặt khám trực tuyến) hay **Sổ Sức khỏe điện tử** (tiêm chủng quốc gia) chủ yếu phục vụ nhu cầu cá nhân đơn lẻ. Bài toán quản lý hồ sơ sức khỏe tập trung cho nhiều thế hệ trong cùng một hộ gia đình tại Việt Nam vẫn còn rời rạc.

**Hệ thống Quản lý Sức khỏe Gia đình tích hợp Trợ lý AI** ra đời nhằm giải quyết triệt để vấn đề này, cung cấp một hệ sinh thái trọn vẹn kết nối 3 thế hệ (Ông bà - Cha mẹ - Con cái):
1. **Quản lý y tế tập trung:** Số hóa hồ sơ khám bệnh, đơn thuốc 4 buổi, lịch tiêm chủng trọn đời, thẻ BHYT số, chỉ số sinh tồn và chi phí khám chữa bệnh.
2. **Trợ lý AI Y tế 4.0 (Multimodal Vision & RAG):** Ứng dụng kỹ thuật Retrieval-Augmented Generation (RAG) đối soát tri thức y học chuẩn WHO/Bộ Y tế để tư vấn triệu chứng, bóc tách đơn thuốc bằng thị giác máy tính (OCR), giải thích kết quả xét nghiệm cận lâm sàng và chủ động cảnh báo nguy cấp khi sinh hiệu bất thường.
3. **Nhắc nhở y lệnh & Lịch trực quan:** Hỗ trợ bộ chọn giờ bánh xe (Wheel Time Picker), ma trận lịch y tế trực quan (thuốc, khám, tiêm, xét nghiệm) và cảnh báo uống thuốc cả online/offline.

### Tham khảo các ứng dụng hiện có

| Ứng dụng | Điểm mạnh | Hạn chế so với nhu cầu gia đình | Hệ thống này bổ sung |
| :--- | :--- | :--- | :--- |
| **Sổ sức khỏe điện tử (VNeID)** | Dữ liệu chính thống: tiêm chủng quốc gia, khám BHYT | Chỉ xem cá nhân; không nhắc uống thuốc, không nhập được giấy tờ từ cơ sở tư nhân | Hồ sơ cả gia đình 3 thế hệ, quét giấy tờ bất kỳ cơ sở nào, nhắc thuốc/tái khám |
| **Medpro / YouMed** | Đặt lịch khám, trả kết quả tại bệnh viện liên kết | Dữ liệu nằm ở từng bệnh viện, không tổng hợp lịch sử, không theo dõi sinh hiệu | Lưu tập trung bệnh án, xét nghiệm, đơn thuốc của mọi nơi khám |
| **eDoctor / Hello Bacsi** | Tư vấn bác sĩ, kiến thức y khoa | Tư vấn không biết hồ sơ của người hỏi | Chatbot AI đọc hồ sơ thật (thuốc đang dùng, chỉ số xét nghiệm, xu hướng sinh hiệu) |
| **Apple Health / Google Fit** | Đồng bộ thiết bị đeo, biểu đồ sinh hiệu | Cá nhân, không có bệnh án/BHYT/tiêm chủng Việt Nam | Phân tích xu hướng + cảnh báo theo ngưỡng WHO/ADA cho cả nhà |
| **Medisafe** | Nhắc uống thuốc, báo cáo tuân thủ | Không có tiếng Việt, không có bệnh án | Nhắc thuốc sinh tự động từ đơn thuốc quét, tương tác thuốc theo biệt dược VN |

### Yêu cầu chức năng chính
- **Quản lý:** thành viên gia đình (phân quyền chủ/phó/thành viên, hồ sơ người phụ thuộc), hồ sơ sức khỏe, bệnh án theo **loại giấy tờ y tế VN**, lịch khám, tiêm chủng, chỉ số sức khỏe, thẻ BHYT, chi phí y tế.
- **Nhắc nhở:** uống thuốc, tái khám (tự tạo từ ngày hẹn trên bệnh án), khám định kỳ, xét nghiệm, mũi tiêm tiếp theo, đo chỉ số; ghi nhận "Đã uống / Bỏ qua".
- **Báo cáo, thống kê:** màn **Báo cáo & thống kê** theo 3/6/12 tháng (chi phí theo tháng/loại/BHYT, lượt khám, chẩn đoán hay gặp, xét nghiệm bất thường, tuân thủ thuốc và tình trạng sinh hiệu từng người, tiêm chủng, lịch hẹn sắp tới).
- **AI:** chatbot sức khỏe theo ngữ cảnh gia đình (triệu chứng, toa thuốc, giải thích xét nghiệm, xu hướng & nguy cơ sức khỏe, tóm tắt bệnh án), quét giấy tờ, nhắc nhở thông minh.
- **Lịch trực quan:** xem theo ngày, **lịch tháng chấm màu** theo loại (thuốc, khám, xét nghiệm, tiêm), danh sách toàn bộ lịch nhắc.

### Trường dữ liệu bệnh án theo giấy tờ y tế Việt Nam

| Loại giấy tờ | Trường chung | Trường riêng |
| :--- | :--- | :--- |
| Phiếu khám / Sổ khám bệnh | Cơ sở y tế, khoa/phòng, bác sĩ, ngày, chẩn đoán + **mã ICD-10**, lời dặn, **ngày hẹn tái khám** | Lý do khám/triệu chứng, sinh hiệu lúc khám (HA, mạch, nhiệt độ, cân nặng, SpO₂) |
| Đơn thuốc | như trên | Mỗi thuốc: tên + hàm lượng, **tổng số lượng**, **cách dùng** |
| Phiếu kết quả xét nghiệm | như trên | Bảng chỉ số: tên, kết quả, đơn vị, khoảng tham chiếu → tự gắn cờ **Cao/Thấp** |
| Giấy ra viện | như trên | Ngày vào viện, ngày ra viện, phương pháp điều trị, thuốc ra viện |
| Phiếu tiêm chủng | Cơ sở, ngày tiêm, hẹn mũi tiếp | Tên vắc-xin, bệnh phòng ngừa, mũi số, số lô, phản ứng sau tiêm → tự ghi vào Sổ tiêm chủng |

AI quét giấy tờ **tự nhận diện loại** rồi chỉ bóc tách nhóm trường của loại đó (`scanMedicalDocumentImage` trong `backend/src/services/ai.service.ts`); form nhập tay chỉ hiện 4–6 ô chính theo loại, phần phụ gom vào "Thêm chi tiết".

---

## 🏗️ KIẾN TRÚC HỆ THỐNG VÀ PHÂN QUYỀN

### 1. Kiến trúc Monorepo
```
family-health-assistant/
├── backend/          # RESTful API Server (Node.js, Express, TypeScript, JWT, PostgreSQL) + phục vụ bản mobile chạy trên trình duyệt
├── mobile/           # Ứng dụng Di động Đa nền tảng (React Native, Expo, TypeScript) — giao diện duy nhất của hệ thống
└── ai-training/      # Script fine-tune ViHealthBERT (phân loại ý định & NER y tế tiếng Việt) + tài liệu thực nghiệm
```
> Cổng Web quản trị (React/Vite) đã được gỡ bỏ — toàn bộ nghiệp vụ thực hiện trên ứng dụng mobile.

### 2. Mô hình 4 Tác nhân (Actors) theo chuẩn phân quyền RBAC
1. **Trưởng nhóm (Family Owner):** Người khởi tạo nhóm gia đình, nắm quyền quản trị tối cao. Bổ nhiệm/bãi nhiệm Phó nhóm, xóa thành viên thường, giải tán nhóm hoặc chuyển giao quyền trước khi rời nhóm. Quản lý toàn quyền dữ liệu của bản thân và các thành viên phụ thuộc (trẻ em, người cao tuổi không dùng smartphone).
2. **Phó nhóm (Co-host / Caregiver):** Người được Trưởng nhóm phân quyền chia sẻ gánh nặng chăm sóc; có quyền tạo/sửa hồ sơ thành viên phụ thuộc, cập nhật sinh hiệu, đơn thuốc, lịch nhắc nhở; có quyền xóa thành viên thường. Tuyệt đối không có quyền phân quyền vai trò, không được xóa Trưởng nhóm/Phó nhóm khác và không thể giải tán nhóm.
3. **Thành viên gia đình (Family Member):** Tham gia qua mã QR hoặc chuỗi mã mời 6 ký tự; tự quản lý hồ sơ, sinh hiệu, lịch nhắc cá nhân và hỏi đáp với Trợ lý AI. Không can thiệp vào dữ liệu của thành viên khác.
4. **Trợ lý AI Y tế (System AI Agent):** Tác nhân tự động hóa chủ động giám sát luồng sinh hiệu thời gian thực theo ngưỡng WHO, kích hoạt cảnh báo đỏ SOS, bóc tách OCR đơn thuốc và trả lời y khoa dựa trên RAG.

---

## 🚀 7 PHÂN HỆ VÀ 39 CHỨC NĂNG CỐT LÕI (BẢNG 1.1)

| Phân hệ | Số CN | Chức năng nổi bật |
| :--- | :---: | :--- |
| **1. Xác thực & Tài khoản** | 6 | Đăng ký (OTP 6 số đếm ngược 60s), Đăng nhập JWT, Đổi mật khẩu bcrypt, Quên mật khẩu OTP, Chế độ người cao tuổi (Senior Mode font +30%). |
| **2. Quản lý Nhóm gia đình** | 9 | Tạo không gian gia đình, Tạo hồ sơ người phụ thuộc, Sinh mã QR/Mã mời 6 ký tự, Quét mã camera gia nhập, Phân quyền Chủ/Phó, Giải tán/Rời nhóm. |
| **3. Hồ sơ bệnh án & Đơn thuốc**| 6 | Bệnh án theo 6 loại (khám, tái khám, định kỳ, xét nghiệm, nằm viện, tiêm chủng) với ICD-10, khoa, bác sĩ, ngày hẹn tái khám tự tạo lịch nhắc; bảng chỉ số xét nghiệm tự gắn cờ Cao/Thấp; quét giấy tờ bằng AI tự nhận loại; đơn thuốc 3 trường (tên, tổng số lượng, cách dùng); cảnh báo tương tác thuốc. |
| **4. Chỉ số sinh hiệu & Cảnh báo**| 5 | Ghi nhận 5 nhóm sinh hiệu (HA, Đường huyết, BMI, Thân nhiệt, SpO2), Biểu đồ xu hướng, Cảnh báo ngưỡng WHO, Điểm sức khỏe gia đình (Health Score 100đ), Cấp cứu SOS GPS. |
| **5. Lịch y tế & Nhắc nhở** | 3 | Wheel Time Picker, xem theo Ngày / **Tháng (chấm màu theo loại lịch)** / Tất cả, Thông báo offline/online & ghi nhận tuân thủ y lệnh ("Đã uống" / "Bỏ qua"). |
| **6. Chi phí y tế, Bảo hiểm & Báo cáo** | 5 | Quản lý thẻ BHYT số 2 mặt, Ghi nhận chi phí (khám, xét nghiệm, thuốc, BHYT chi trả), Thống kê tài chính toàn gia đình, Xuất tóm tắt lâm sàng kèm mã QR Bác sĩ, **Báo cáo & thống kê sức khỏe gia đình** (`GET /api/reports/family-summary/:familyId?months=6`). |
| **7. Trợ lý AI Y tế** | 8 | Hỏi đáp y tế theo ngữ cảnh gia đình (Gemini + RAG), Sàng lọc triệu chứng (3 mức rủi ro), Nhập liệu giọng nói, Quét đơn thuốc & màn hình máy đo (Gemini Vision), Phân tích xét nghiệm, Tóm tắt bệnh án, **Phân tích xu hướng sinh hiệu & cảnh báo sớm**, **Báo cáo tuân thủ uống thuốc**. |

---

## 🤖 KIẾN TRÚC TRỢ LÝ AI

| Thành phần | Vị trí trong code | Mô tả |
| :--- | :--- | :--- |
| **Chat AI theo ngữ cảnh gia đình** | `backend/src/services/ai.service.ts` (`generateHealthAdvice`) | Tự nhận diện 9 loại câu hỏi (thuốc, tiêm chủng, sinh hiệu, xét nghiệm, cấp cứu...). Ghép **hồ sơ sức khỏe của thành viên** (tuổi, dị ứng, bệnh nền, thuốc đang dùng, bệnh án gần đây, sổ tiêm chủng, xu hướng sinh hiệu 30 ngày, tỉ lệ tuân thủ 14 ngày) + **6 lượt hội thoại gần nhất** + **tri thức RAG** rồi gửi Gemini. Câu trả lời hiển thị kèm **nguồn dữ liệu đã dùng**. Câu cấp cứu luôn được nhắc gọi 115. |
| **Phân tích xu hướng sinh hiệu** | `backend/src/services/healthInsights.service.ts` · `GET /api/insights/vitals-trend/:memberId?days=30` | Hồi quy tuyến tính theo thời gian (thay đổi/tuần), so sánh nửa đầu – nửa sau kỳ, hệ số biến thiên, số lần vượt ngưỡng WHO/ADA cho 8 chỉ số. Sinh cảnh báo (huyết áp cao kéo dài / có xu hướng tăng, hạ đường huyết, đường huyết dao động, SpO2 giảm, tăng/sụt cân nhanh, sốt nhiều lần...) kèm khuyến nghị. Gemini chỉ viết đoạn tóm tắt từ số liệu đã tính. |
| **Báo cáo tuân thủ uống thuốc** | `GET /api/insights/adherence/:memberId?days=30` | Đối chiếu lịch nhắc uống thuốc (tần suất, khoảng ngày) với nhật ký "Đã uống / Bỏ qua": tỉ lệ từng thuốc, theo tuần, chuỗi ngày liên tiếp, ngày trong tuần hay quên, gợi ý cải thiện từ AI. |
| **Quét đơn thuốc / máy đo / bệnh án** | `backend/src/services/geminiVision.ts` | Gemini Vision ép trả JSON, tự chuyển model khi lỗi, kiểm tra hợp lệ số liệu; báo lỗi rõ ràng thay vì trả dữ liệu mẫu. Quét bệnh án tự nhận 5 loại giấy tờ và chỉ trả nhóm trường tương ứng. |
| **Kiểm tra tương tác thuốc** | `checkDrugInteractions` trong `ai.service.ts` | ~30 nhóm hoạt chất (kèm biệt dược VN) & ~30 cặp tương tác + phát hiện trùng hoạt chất, bổ sung bằng AI. |
| **Giãn cách mũi tiêm** | `vaccineIntervalRules.ts` (mobile & backend) | Khoảng cách tối thiểu/khuyến nghị và thời gian bảo vệ của ~22 loại vắc-xin. |
| **ViHealthBERT (thực nghiệm)** | `ai-training/` | Fine-tune mô hình ngôn ngữ y tế tiếng Việt cho phân loại ý định câu hỏi & NER (triệu chứng, thuốc, thủ thuật, liều). Xem `ai-training/README.md`. |

Trên app mobile: thẻ **"AI phân tích xu hướng sinh hiệu"** ở Trang chủ và tab Sinh hiệu; thẻ **"Báo cáo tuân thủ uống thuốc"** ở Trang chủ và Lịch nhắc → "Tất cả lịch nhắc".

---

## 🛠️ CÔNG NGHỆ SỬ DỤNG
- **Backend API:** Node.js, Express Framework, TypeScript, PostgreSQL (Neon Cloud / Local), pg Pool, In-Memory Failover Store.
- **Mobile Application:** React Native (0.86), Expo SDK 57, TypeScript, React Navigation v7, Expo Notifications, Expo Image Picker, Expo Secure Store.
- **Trí tuệ nhân tạo (AI):** Google Gemini (chat & Vision), kho tri thức y khoa cục bộ cho RAG, thuật toán phân tích xu hướng/tuân thủ; ViHealthBERT (PyTorch, HuggingFace Transformers) cho thực nghiệm NLP y tế tiếng Việt.
- **Bảo mật & Mã hóa:** JSON Web Token (JWT), bcryptjs (salt rounds 10), OTP 6 chữ số có thời hạn 60s.

---

## ⚙️ CẤU HÌNH BIẾN MÔI TRƯỜNG (.ENV)
Tại thư mục `backend/`, cấu hình file `.env` dựa theo mẫu `.env.example`:

| Tên biến | Bắt buộc | Mô tả | Giá trị mẫu |
| :--- | :---: | :--- | :--- |
| `PORT` | Có | Cổng khởi chạy Backend API | `5001` |
| `EMBEDDING_SERVICE_URL` | Không | URL dịch vụ embedding tự host (Hugging Face). Bỏ trống = dùng Gemini Embedding | `http://localhost:8001` |
| `RAG_SEMANTIC_THRESHOLD` | Không | Ngưỡng cosine để coi tài liệu tri thức là liên quan | `0.645` (Gemini) / `0.82` (e5-base) |
| `FAQ_SIMILARITY_THRESHOLD` | Không | Ngưỡng cosine similarity FAQ | `0.7` (Gemini) / `0.86` (e5-base) |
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
| **Trưởng nhóm (Ba)** | `ba.khuong@familyhealth.vn` | `123456` | Trưởng nhóm Đào Trọng Khương, quản lý toàn bộ gia đình 3 thế hệ. |
| **Phó nhóm (Mẹ)**| `me.tam@familyhealth.vn` | `123456` | Hoàng Thanh Tâm, có quyền thêm/sửa thành viên phụ thuộc và sinh hiệu. |
| **Thành viên (Con)**| `trongduysv7@gmail.com` | `Password123!` | Tài khoản Đào Trọng Duy đã xác thực OTP email. |

---

## 💻 HƯỚNG DẪN CÀI ĐẶT VÀ KHỞI CHẠY HỆ THỐNG

### 1. Khởi chạy Backend API
```bash
cd backend
npm install
npm run dev
# Server lắng nghe tại: http://localhost:5001/api
# Kiểm tra trạng thái: http://localhost:5001/api/health
```

### Tìm tri thức theo nghĩa (embedding) cho Trợ lý AI

Mặc định backend dùng **Gemini Embedding** (`gemini-embedding-001`, 768 chiều) qua `GEMINI_API_KEY` sẵn có để tìm
tài liệu trong `backend/src/data/medical_vector_kb.json` (24 tài liệu) và `faq.json` gần nghĩa với câu hỏi; lỗi thì
quay về chấm điểm từ khoá. Kết quả đánh giá 40 câu hỏi (chi tiết: `ai-training/retrieval_eval/README.md`):

| Cách tìm | Top-1 | Top-3 |
| :--- | :---: | :---: |
| Từ khoá (cũ) | 80% | 87,5% |
| ViHealthBERT mean pooling | 70% | 87,5% |
| multilingual-e5-base (Hugging Face, tự host) | 92,5% | 97,5% |
| **Gemini Embedding (mặc định)** | **97,5%** | **100%** |

Muốn chạy hoàn toàn offline thì dùng dịch vụ tự host tại `ai-training/embedding_service` (docker-compose đã cấu hình
model `intfloat/multilingual-e5-base`):

```bash
cd ai-training/embedding_service
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8001
```

Kiểm tra service:

```bash
curl http://localhost:8001/health
curl -X POST http://localhost:8001/embedding \
  -H "Content-Type: application/json" \
  -d '{"text":"Huyết áp cao thì nên làm gì"}'
```

Chạy cùng toàn bộ stack bằng Docker:

```bash
docker compose up --build
```

Khi đặt `EMBEDDING_SERVICE_URL`, backend gửi câu hỏi/tài liệu (kèm tiền tố `query: ` / `passage: ` cho e5) tới dịch vụ
này thay cho Gemini. Nếu dịch vụ không khả dụng, backend tự động giữ RAG theo từ khóa. Chạy lại đánh giá:
`npx tsx scripts/eval_retrieval.ts` (backend) và `python ai-training/retrieval_eval/eval_hf.py vihealthbert e5-base`.

Chạy test:

```bash
cd ai-training/embedding_service
pytest -q tests/test_embedding.py

cd ../../backend
npm run test:embedding
npm run build
```

### 2. Khởi chạy Ứng dụng Di động (Mobile App)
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
# Kiểm thử toàn diện tất cả các phân hệ: Xác thực, RBAC, Gia đình, Chỉ số sinh tồn, Đơn thuốc, Lộ trình, Vaccine, BHYT, Chi phí, AI:
npm --prefix backend run test
# Hoặc chạy trực tiếp:
node backend/scripts/test_comprehensive.js
```

---

## 📦 HƯỚNG DẪN BUILD & ĐÓNG GÓI SẢN PHẨM

### 1. Đóng gói Backend API
```bash
cd backend
npm run build
# Bản build Node.js JavaScript thuần nằm trong thư mục backend/dist/
```

### 2. Đóng gói Ứng dụng Mobile (.APK cho Android)
```bash
cd mobile
# Build file APK nội bộ qua Expo EAS:
npx eas build -p android --profile preview
```

### 3. Huấn luyện mô hình ViHealthBERT (tuỳ chọn)
```bash
cd ai-training
pip install -r requirements.txt   # Python 3.9–3.11
python build_intent_dataset.py
python train_intent.py --epochs 5
python train_ner.py --epochs 10
```

---
*© 2026 Bản quyền thuộc về Đào Trọng Duy - Đồ án Tốt nghiệp Kỹ thuật Phần mềm, Đại học Công nghiệp TP. Hồ Chí Minh (IUH).*
