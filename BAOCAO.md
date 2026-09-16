# BÁO CÁO ĐỒ ÁN TỐT NGHIỆP
# ỨNG DỤNG QUẢN LÝ SỨC KHỎE GIA ĐÌNH TÍCH HỢP TRỢ LÝ AI

---

## CHƯƠNG 1: GIỚI THIỆU

### 1.1 Tổng quan

Trước sự bùng nổ của các giải pháp công nghệ số, hoạt động theo dõi và chăm sóc sức khỏe của đa số gia đình Việt Nam vẫn phụ thuộc nặng nề vào các phương thức truyền thống như sổ khám bệnh bản cứng, sổ tiêm chủng giấy hay việc ghi nhớ mang tính cảm tính của từng cá nhân. Thực trạng này tạo ra nhiều bất cập nghiêm trọng trong quản lý dữ liệu y tế: hồ sơ bệnh án dễ bị rách hỏng, thất lạc qua thời gian; thông tin tiền sử bệnh lý hay lịch sử dùng thuốc không được lưu trữ hệ thống, gây khó khăn cho bác sĩ trong các lần thăm khám tiếp theo. Đặc biệt, đối với các đối tượng cần theo dõi đặc biệt như người cao tuổi hay trẻ nhỏ, việc quản lý thủ công thường xuyên dẫn đến tình trạng bỏ quên lịch tái khám, uống thuốc không đúng liều lượng hoặc thất bại trong việc ghi nhận liên tục các chỉ số sinh hiệu quan trọng như huyết áp, đường huyết, nhịp tim. Khi các chỉ số biến động bất thường nhưng không được phát hiện kịp thời, nguy cơ xảy ra biến chứng y khoa nguy hiểm là rất cao.

Mặc dù thị trường đã xuất hiện một số giải pháp công nghệ y tế, phần lớn các ứng dụng hiện hành mới chỉ dừng lại ở việc phục vụ nhu cầu cá nhân hóa riêng lẻ hoặc giải quyết các thủ tục hành chính đơn thuần như đặt lịch hẹn khám tại bệnh viện. Tình trạng thiếu hụt một hệ sinh thái kết nối chung khiến việc chia sẻ dữ liệu và chăm sóc lẫn nhau giữa các thế hệ trong cùng một hộ gia đình gặp nhiều rào cản.

Nhằm giải quyết triệt để những bất cập trên, hệ thống "Ứng dụng quản lý sức khỏe gia đình tích hợp trợ lý AI" được nghiên cứu và phát triển như một giải pháp toàn diện. Điểm đột phá của hệ thống nằm ở việc tích hợp Trợ lý AI thông minh thế hệ mới (OpenAI GPT-4.0 / GPT-4o Multimodal Vision kết hợp RAG), cùng với AI Assistant Bubble hiển thị cảnh báo sức khỏe chủ động theo chuẩn WHO ngay trên màn hình chính mà không cần người dùng phải vào màn hình Chat.

---

### 1.2 Mục tiêu đề tài

- Khảo sát và phân tích nhu cầu thực tế của người dùng về việc theo dõi, quản lý sức khỏe trong phạm vi hộ gia đình.
- Xây dựng mô hình cơ sở dữ liệu lưu trữ và phân quyền quản lý hồ sơ y tế, chỉ số sinh hiệu, lịch tiêm chủng và chi phí khám chữa bệnh giữa các thành viên.
- Phát triển ứng dụng di động đa nền tảng (Android/iOS/Web) với giao diện trực quan, hỗ trợ ghi nhận chỉ số, nhắc lịch uống thuốc và gửi cảnh báo tự động.
- Tích hợp trợ lý AI thế hệ 4.0 sử dụng kỹ thuật RAG trên mô hình ngôn ngữ lớn GPT-4.0 (OpenAI) để trả lời thắc mắc, giải thích kết quả xét nghiệm và tóm tắt lịch sử bệnh án bằng tiếng Việt.
- Triển khai AI Assistant Bubble - bong bóng trợ lý chủ động hiển thị cảnh báo sức khỏe theo tiêu chuẩn WHO mà không cần người dùng nhập liệu chat.
- Kiểm thử và đánh giá toàn diện các tính năng của ứng dụng trên dữ liệu thực nghiệm.

---

### 1.3 Phạm vi đề tài

**Đối tượng người dùng:** Hộ gia đình đa thế hệ với 03 tác nhân chính: Chủ hộ, Phó chủ hộ và Thành viên gia đình.

#### Công nghệ và công cụ sử dụng

| Công cụ/Thư viện | Vai trò |
|---|---|
| React Native + Expo + TypeScript | Giao diện ứng dụng di động đa nền tảng (Android, iOS, Web) |
| Node.js (Express Framework) | Backend RESTful API xử lý toàn bộ logic nghiệp vụ |
| PostgreSQL | CSDL quan hệ lưu trữ toàn bộ dữ liệu y tế |
| OpenAI API (GPT-4.0 / GPT-4o) | Mô hình ngôn ngữ lớn thế hệ 4.0 xử lý hội thoại y tế, tóm tắt và phân tích |
| OpenAI GPT-4.0 Multimodal Vision | OCR thông minh bóc tách thông tin từ ảnh đơn thuốc, sổ khám sang JSON |
| RAG (Retrieval-Augmented Generation) | Tra cứu tài liệu y khoa từ knowledge base chuẩn kết hợp Cosine Similarity |
| medical_vector_kb.json | Knowledge base y khoa chuẩn dạng JSON, nạp động khi RAG cần |
| JWT + bcrypt | Xác thực người dùng và phân quyền truy cập an toàn |
| Context API (React) | Quản lý trạng thái toàn cục: AuthContext, FamilyContext, ToastContext |
| Expo Notifications | Gửi thông báo cục bộ nhắc lịch uống thuốc, tái khám |
| Railway | Triển khai Backend Node.js/Express dưới dạng cloud service HTTPS |
| Docker + Docker Compose | Container hóa Backend và PostgreSQL |
| Expo EAS | Build và đóng gói ứng dụng (.apk Android, .ipa iOS) |

#### Thuật toán áp dụng

- **Thuật toán Cosine Similarity trong RAG:** Tra cứu tài liệu y khoa từ cơ sở dữ liệu tri thức y tế chuẩn nhằm trích xuất ngữ cảnh tương thích gửi đến mô hình GPT-4.0.
- **Thuật toán so khớp ngưỡng y khoa chuẩn WHO (Rule-based Threshold Filtering):** So sánh chỉ số sinh hiệu (huyết áp, đường huyết, nhịp tim, nhiệt độ, SpO2) với ngưỡng chuẩn WHO để kích hoạt cảnh báo màu và thông báo trên AI Bubble.
- **Thuật toán tính BMI:** Tự động tính chỉ số khối cơ thể, phân loại theo thang WHO (Gầy/Bình thường/Thừa cân/Béo phì).

---

### 1.4 Mô tả yêu cầu

#### Bảng 1.1 - Bảng tương quan người dùng và chức năng (03 tác nhân chi tiết)

| STT | Tên chức năng chi tiết | Chủ hộ | Phó chủ hộ | Thành viên |
|:---:|---|:---:|:---:|:---:|
| **Phân hệ xác thực và quản lý tài khoản** |||||
| 1 | Đăng ký tài khoản (có xác thực OTP 6 chữ số) | X | X | X |
| 2 | Đăng nhập (Email/Số điện thoại) | X | X | X |
| 3 | Quản lý thông tin cá nhân | X | X | X |
| 4 | Đổi mật khẩu (xác thực mật khẩu cũ + bcrypt) | X | X | X |
| 5 | Khôi phục mật khẩu (OTP qua Email/SMS) | X | X | X |
| **Phân hệ quản lý nhóm gia đình** |||||
| 6 | Khởi tạo nhóm gia đình | X | - | - |
| 7 | Tạo hồ sơ thành viên phụ thuộc (trẻ em, người già) | X | X | - |
| 8 | Sinh mã QR và mã mời tham gia nhóm | X | X | - |
| 9 | Quét mã QR / Nhập mã tham gia nhóm | - | - | X |
| 10 | Phân quyền thành viên (Chỉ định/Bãi nhiệm Phó chủ hộ) | X | - | - |
| 11 | Xóa thành viên khỏi nhóm gia đình | X | X* | - |
| 12 | Giải tán nhóm gia đình | X | - | - |
| 13 | Rời nhóm (Chủ hộ kèm chuyển giao quyền lực) | X | X | X |
| **Phân hệ hồ sơ khám chữa bệnh và đơn thuốc** |||||
| 14 | Quản lý hồ sơ khám bệnh cá nhân | X | X | X |
| 15 | Quản lý hồ sơ khám bệnh thành viên khác | X | X | - |
| 16 | Quản lý danh mục đơn thuốc điều trị | X | X | X** |
| 17 | Tra cứu và lọc lịch sử khám bệnh | X | X | X** |
| **Phân hệ theo dõi chỉ số sinh hiệu và cảnh báo** |||||
| 18 | Ghi nhận chỉ số sinh hiệu (5 nhóm chỉ số) | X | X | X** |
| 19 | Biểu đồ trực quan hóa xu hướng sinh hiệu | X | X | X** |
| 20 | Cơ chế cảnh báo thông minh & AI Assistant Bubble (WHO) | X | X | X |
| **Phân hệ lịch y tế và nhắc nhở thông minh** |||||
| 21 | Thiết lập lịch nhắc nhở (Wheel Time Picker) | X | X | X** |
| 22 | Xem danh sách lịch y tế (Lịch ma trận) | X | X | X** |
| 23 | Thông báo nhắc lịch & Xác nhận tuân thủ y lệnh | X | X | X |
| **Phân hệ quản lý chi phí y tế và bảo hiểm** |||||
| 24 | Quản lý bảo hiểm y tế (kèm ảnh thẻ BHYT) | X | X | X** |
| 25 | Ghi nhận chi phí y tế (tiền khám, xét nghiệm, thuốc) | X | X | X** |
| 26 | Thống kê và trực quan hóa chi phí toàn gia đình | X | X | - |
| **Phân hệ trợ lý AI Y tế** |||||
| 27 | Trò chuyện hỏi - đáp y tế thông minh (GPT-4.0 RAG) | X | X | X |
| 28 | Bóc tách OCR đơn thuốc & phân tích kết quả xét nghiệm | X | X | X |
| 29 | Tóm tắt bệnh án thông minh phục vụ tái khám | X | X | X |
| 30 | Phân tích xu hướng sinh hiệu chuỗi thời gian bằng AI 4.0 | X | X | X |

*Ghi chú:*
- *X\*: Phó chủ hộ chỉ được xóa thành viên thông thường, không thể xóa Chủ hộ hay Phó chủ hộ khác.*
- *X\*\*: Thành viên chỉ thao tác trên dữ liệu thuộc quyền sở hữu của bản thân.*

---

### 1.4.1 Phân hệ xác thực và quản lý tài khoản

- **Đăng ký tài khoản:** Người dùng cung cấp: Họ và tên, email, số điện thoại, mật khẩu, xác nhận mật khẩu. Hệ thống gửi mã OTP 6 chữ số qua email với giao diện 6 ô nhập riêng biệt và bộ đếm ngược 60 giây (có thể gửi lại). Sau khi xác thực OTP thành công, hệ thống điều hướng đến trang đăng nhập.

- **Đăng nhập:** Người dùng nhập email hoặc số điện thoại đã đăng ký và mật khẩu. Khi thành công, Access Token (JWT) và Refresh Token được lưu vào AsyncStorage; ứng dụng điều hướng đến màn hình trang chủ.

- **Quản lý thông tin cá nhân:** Cập nhật đầy đủ: Ngày sinh, giới tính, nhóm máu, chiều cao, cân nặng, tiền sử dị ứng thuốc/thực phẩm, bệnh lý nền.

- **Đổi mật khẩu:** Yêu cầu nhập mật khẩu hiện tại, sau đó nhập mật khẩu mới (kiểm tra độ phức tạp). Mật khẩu mã hóa một chiều bằng bcrypt trước khi lưu. Phản hồi hiển thị qua hệ thống Toast in-app (ToastContext).

- **Khôi phục mật khẩu:** Nhập email/số điện thoại nhận OTP một lần có hạn 10 phút. Sau khi xác thực OTP, người dùng được đặt lại mật khẩu mới mà không cần mật khẩu cũ.

---

### 1.4.2 Phân hệ quản lý nhóm gia đình

- **Khởi tạo nhóm gia đình:** Chủ hộ tạo nhóm gia đình, đặt tên không gian gia đình sau khi đăng nhập lần đầu.

- **Tạo hồ sơ thành viên phụ thuộc:** Chủ hộ tạo hồ sơ ảo cho người phụ thuộc (người cao tuổi, trẻ em không có thiết bị). Bắt buộc ghi họ tên và giới tính.

- **Sinh mã QR mời thành viên:** Hệ thống sinh mã QR định danh duy nhất cho mỗi nhóm, không giới hạn thời gian hiệu lực, hiển thị qua QRCodeModal.

- **Quét mã QR tham gia nhóm:** Người dùng dùng camera thiết bị qua CameraScannerModal (expo-barcode-scanner) để quét mã QR và tự động tham gia nhóm.

- **Phân quyền:** Chủ hộ chỉ định vai trò: Phó chủ hộ, Thành viên, Người phụ thuộc.

- **Xóa thành viên:** Chủ hộ/Phó chủ hộ gỡ bỏ thành viên. Phó chủ hộ không được xóa Chủ hộ. Chủ hộ không thể tự xóa mình.

- **Giải tán nhóm:** Chủ hộ giải tán toàn bộ nhóm, xóa vĩnh viễn dữ liệu nhóm, không thể phục hồi.

- **Rời nhóm:** Mọi thành viên có thể rời. Chủ hộ phải chuyển quyền trước khi rời.

---

### 1.4.3 Phân hệ quản lý hồ sơ khám chữa bệnh và đơn thuốc

- **Quản lý hồ sơ khám chữa bệnh cá nhân:** Hỗ trợ 02 phương thức:
  - *Nhập liệu thủ công:* Ngày khám, cơ sở y tế, phân loại khám (khám mới/tái khám/tiêm chủng), lý do khám, chẩn đoán sơ bộ, kết luận bác sĩ, đính kèm hình ảnh chứng từ.
  - *OCR tự động qua AI:* Chụp ảnh trực tiếp bằng camera hoặc tải từ thư viện qua MedicalDocumentCameraModal. Gemini Vision (multimodal) trích xuất thông tin sang JSON có cấu trúc. Cung cấp bước Preview để kiểm tra trước khi lưu.

- **Quản lý hồ sơ thành viên khác:** Chủ hộ/Phó chủ hộ quản lý hồ sơ thành viên phụ thuộc. MemberSelectorBar cho phép chuyển đổi nhanh giữa các thành viên.

- **Quản lý đơn thuốc điều trị:** Nhập thủ công hoặc OCR qua OCRScanModal. Lưu: tên thuốc, hàm lượng, số lượng, hướng dẫn (trước/sau ăn), tần suất, phân bổ sáng/trưa/chiều/tối, ngày bắt đầu/kết thúc. Dữ liệu đơn thuốc là đầu vào tự động sinh lịch nhắc nhở.

- **Tra cứu lịch sử khám:** Tìm kiếm đa tiêu chí theo từ khóa và lọc theo thời gian hoặc thành viên.

---

### 1.4.4 Phân hệ theo dõi chỉ số sinh hiệu và cảnh báo

- **Ghi nhận chỉ số sinh hiệu** qua AddVitalModal, hỗ trợ:
  - Huyết áp: Tâm thu (Systolic), Tâm trương (Diastolic) - mmHg
  - Đường huyết: Glucose (mg/dL), trạng thái đo (lúc đói/sau ăn/ngẫu nhiên)
  - Nhịp tim (bpm), Chiều cao (cm), Cân nặng (kg) → Tự động tính BMI
  - Nhiệt độ cơ thể (°C)
  - SpO2 - Độ bão hòa oxy (%)

- **Biểu đồ xu hướng:** TrendChart biểu diễn theo đường thời gian: 7 ngày, 1 tháng, 3 tháng, 1 năm.

- **AI Assistant Bubble - Cảnh báo thông minh:** Component AIAssistantBubble phân tích chỉ số theo chuẩn WHO và hiển thị proactive:
  - Màu đỏ (Nguy cấp): HA ≥ 180/120 mmHg; SpO2 < 90%; Nhiệt độ > 39.5°C
  - Màu vàng (Cảnh báo): HA ≥ 140/90 mmHg; Đường huyết đói > 126 mg/dL; Nhịp tim > 100 hoặc < 60; SpO2 < 95%; Nhiệt độ > 37.5°C
  - Màu xanh lá (Bình thường): Tất cả chỉ số trong ngưỡng an toàn
  - Màu xanh dương (Thông tin): Chưa có dữ liệu, nhắc nhở đo sinh hiệu
  - Người dùng nhấn vào Bubble để xem chi tiết phân tích y khoa hoặc điều hướng đến AI Chat.

---

### 1.4.5 Phân hệ lịch y tế và nhắc nhở thông minh

- **Thiết lập lịch nhắc nhở:** Chọn thành viên, chọn loại nhắc (Uống thuốc, Xét nghiệm, Khám bệnh, Tái khám, Tiêm chủng,...), nhập tiêu đề và ghi chú. Tần suất: hàng ngày/tuần/tháng/ngày tùy chọn; khung giờ sáng/trưa/chiều/tối hoặc giờ cụ thể.

- **Xem danh sách lịch y tế:** Xem theo ngày hoặc theo thành viên.

- **Thông báo nhắc lịch:** Expo Notifications gửi thông báo đúng giờ. Hệ thống lưu lịch sử tuân thủ để Chủ hộ giám sát.

---

### 1.4.6 Phân hệ quản lý chi phí y tế và bảo hiểm

- **Quản lý bảo hiểm y tế:** Lưu trữ mã thẻ, nơi đăng ký khám ban đầu, ngày hết hạn. Hỗ trợ quét ảnh thẻ bảo hiểm.

- **Ghi nhận chi phí y tế:** Tiền công khám, chi phí cận lâm sàng/xét nghiệm, tiền mua thuốc, số tiền bảo hiểm chi trả.

- **Thống kê chi phí:** Biểu đồ cơ cấu chi tiêu y tế theo tháng/năm của từng thành viên hoặc toàn hộ gia đình.

---

### 1.4.7 Phân hệ trợ lý AI Y tế

- **Trò chuyện hỏi - đáp (AI Chat):** AIChatScreen trò chuyện với Gemini 2.0 Flash về kiến thức y khoa, triệu chứng ban đầu và sơ cứu cơ bản.

- **Phân tích kết quả xét nghiệm (RAG):** Tiếp nhận chỉ số xét nghiệm, áp dụng RAG tra cứu tài liệu y khoa từ medical_vector_kb.json và diễn giải bằng ngôn ngữ dễ hiểu.

- **Tóm tắt bệnh án:** Tổng hợp lịch sử bệnh lý và đơn thuốc thành đoạn văn ngắn gọn cho người dùng trình bày với bác sĩ.

- **Phân tích xu hướng (AI Bubble):** AIAssistantBubble kết nối dữ liệu sinh hiệu mới nhất để đưa ra cảnh báo chủ động theo thời gian thực, không cần vào màn hình Chat.

- **Quy tắc an toàn:** System prompt cố định: "Bạn là trợ lý y tế AI, chỉ tư vấn mang tính tham khảo, không thay thế bác sĩ chuyên khoa. Luôn khuyến nghị đến cơ sở y tế trong các trường hợp cấp cứu."

---

## CHƯƠNG 2: KIẾN TRÚC HỆ THỐNG

### 2.1 Kiến trúc tổng thể

Hệ thống áp dụng kiến trúc **Client-Server 3 tầng** (Three-Tier Architecture):

```
+----------------------------------------------------------+
|          TẦNG TRÌNH BÀY (Presentation Layer)             |
|     React Native + Expo (Mobile / Web App)               |
|   AuthContext | FamilyContext | ToastContext (State)      |
+------------------------+---------------------------------+
                         | HTTPS / RESTful API (JWT)
+------------------------v---------------------------------+
|          TẦNG LOGIC NGHIỆP VỤ (Business Layer)           |
|      Node.js / Express.js Backend (Railway Cloud)        |
|   Controllers -> Services -> Models (MVC Pattern)        |
|   ai.service.ts: Gemini API + RAG Knowledge Base         |
+-------------+----------------------+-----------------+---+
              |                      |
              | SQL Queries          | Gemini API Calls
+-------------v-----------+  +-------v-----------------+
|   PostgreSQL Database   |  |  Google Gemini API      |
|   (Railway Cloud)       |  |  (gemini-2.0-flash)     |
|   Lưu trữ persistent    |  |  LLM + Vision (OCR)     |
+-------------------------+  +-------------------------+
```

### 2.2 Kiến trúc Backend (MVC Pattern)

| Thành phần | Thư mục | Vai trò |
|---|---|---|
| Controller | src/controllers/ | Tiếp nhận HTTP request, gọi service, trả response |
| Service | src/services/ | Logic nghiệp vụ phức tạp (AI, email) |
| Model | src/models/ | Truy vấn CSDL PostgreSQL |
| Routes | src/routes/ | Định nghĩa endpoint API và middleware |
| Middleware | src/middlewares/ | JWT auth, xử lý lỗi chung |
| Config | src/config/ | Cấu hình DB pool, biến môi trường |

**Danh sách API Endpoints chính:**

| Module | Method | Endpoint | Chức năng |
|---|---|---|---|
| Auth | POST | /api/auth/register | Đăng ký tài khoản |
| Auth | POST | /api/auth/login | Đăng nhập |
| Auth | POST | /api/auth/verify-register-otp | Xác thực OTP đăng ký |
| Auth | POST | /api/auth/forgot-password | Quên mật khẩu |
| Auth | POST | /api/auth/reset-password | Đặt lại mật khẩu |
| Family | GET | /api/family/my-families | Lấy danh sách gia đình |
| Family | POST | /api/family/create | Tạo nhóm gia đình |
| Family | POST | /api/family/join-qr | Tham gia nhóm qua QR |
| Family | PUT | /api/family/:id/role | Phân quyền thành viên |
| Vitals | GET | /api/vitals/:memberId | Lấy chỉ số sinh hiệu |
| Vitals | POST | /api/vitals | Ghi nhận chỉ số mới |
| Records | GET | /api/records/:memberId | Lấy hồ sơ khám bệnh |
| Records | POST | /api/records | Tạo hồ sơ khám mới |
| Reminders | GET | /api/reminders | Lấy danh sách lịch nhắc |
| Reminders | POST | /api/reminders | Tạo lịch nhắc mới |
| Expenses | GET | /api/expenses/:memberId | Lấy chi phí y tế |
| Expenses | POST | /api/expenses | Ghi nhận chi phí |
| Insurance | GET | /api/insurance/:memberId | Lấy thông tin bảo hiểm |
| AI | POST | /api/ai/ask | Hỏi trợ lý AI |

### 2.3 Kiến trúc Frontend (React Native)

```
App.tsx
 +-- ToastProvider (Thông báo in-app không dùng Alert.alert)
 +-- AuthProvider (Quản lý đăng nhập/token)
      +-- FamilyProvider (Quản lý nhóm gia đình, activeMember)
           +-- Navigation (React Navigation)
                +-- AuthStack (Login, Register, ForgotPassword)
                +-- MainTabs (Bottom Tab Navigator)
                      +-- HomeTab --> HomeScreen
                      |    +-- MemberSelectorBar (Thanh chọn thành viên)
                      |    +-- AIAssistantBubble (Bong bóng AI cảnh báo chủ động)
                      +-- VitalsTab --> VitalsScreen
                      |    +-- MemberSelectorBar (Thanh chọn thành viên)
                      |    +-- AIAssistantBubble (Cảnh báo chủ động)
                      |    +-- TrendChart (Biểu đồ xu hướng)
                      +-- RecordsTab --> MedicalRecordsScreen
                      |    +-- MemberSelectorBar (Thanh chọn thành viên)
                      |    +-- MedicalDocumentCameraModal (OCR)
                      |    +-- OCRScanModal (Quét đơn thuốc)
                      +-- RemindersTab --> RemindersScreen
                      +-- AITab --> AIChatScreen
                      +-- ProfileTab --> ProfileScreen
```

**Components dùng chung (common):**

| Component | Chức năng |
|---|---|
| AIAssistantBubble | Bong bóng AI proactive cảnh báo sức khỏe theo WHO |
| MemberSelectorBar | Thanh chọn thành viên gia đình nhanh |
| TrendChart | Biểu đồ xu hướng chỉ số sinh hiệu |
| OCRScanModal | Modal quét OCR đơn thuốc qua Gemini Vision |
| MedicalDocumentCameraModal | Modal chụp ảnh sổ khám bệnh |
| CameraScannerModal | Modal quét mã QR (expo-barcode-scanner) |
| QRCodeModal | Modal hiển thị mã QR mời nhóm |
| Header | Thanh header đồng nhất toàn app |
| Button, InputField | UI components cơ bản |
| LoadingState, EmptyState | Trạng thái tải/rỗng dữ liệu |
| WarningBadge | Badge cảnh báo màu |

### 2.4 Luồng dữ liệu AI (RAG Pipeline)

```
Người dùng đặt câu hỏi trong AIChatScreen
        |
        v POST /api/ai/ask
ai.controller.ts nhận request
        |
        v
ai.service.ts: generateHealthAdvice()
        |
        +--[1]--> Truy vấn PostgreSQL lấy context sức khỏe thành viên
        |
        +--[2]--> RAG: loadVectorKnowledgeBase()
        |             --> retrieveRAGContext(question)
        |             --> So khớp từ khóa với medical_vector_kb.json
        |             --> Trích xuất tài liệu y khoa phù hợp
        |
        +--[3]--> Xây dựng System Prompt:
        |             = System Instruction + context sức khỏe + tài liệu RAG + câu hỏi
        |
        +--[4]--> Gửi đến Gemini API (gemini-2.0-flash)
        |
        v
Trả về response --> AIChatScreen hiển thị
```

### 2.5 Lưu trữ dữ liệu

| Loại dữ liệu | Nơi lưu trữ | Ghi chú |
|---|---|---|
| Tài khoản, hồ sơ y tế, sinh hiệu, thuốc, lịch nhắc, chi phí | PostgreSQL (Railway Cloud) | Persistent, online |
| JWT Access Token + Refresh Token | AsyncStorage (thiết bị) | Tồn tại qua phiên dùng |
| Knowledge base y khoa RAG | File JSON cục bộ (medical_vector_kb.json) | Nạp vào RAM khi cần |
| Ảnh chứng từ y tế | Railway File Storage | Upload qua API |

> **Lưu ý quan trọng:** Toàn bộ dữ liệu persistent được lưu trên PostgreSQL chạy trên Railway Cloud. Ứng dụng KHÔNG sử dụng localhost khi triển khai production.

---

## CHƯƠNG 3: TRIỂN KHAI VÀ KIỂM THỬ

### 3.1 Môi trường triển khai

| Thành phần | Môi trường | Ghi chú |
|---|---|---|
| Backend (Node.js/Express) | Railway Cloud | HTTPS endpoint |
| PostgreSQL | Railway Cloud | Internal Railway DB |
| Mobile App (Dev) | Expo Go | Quét QR để mở ngay |
| Mobile App (Prod) | EAS Build | APK Android / IPA iOS |
| Web App | Expo Web (react-native-web) | Chạy trên Browser |

### 3.2 Khởi động hệ thống (Development)

```bash
# Backend
cd backend
npm install
npm run dev      # Node.js Express chạy port 3000

# Mobile
cd mobile
npm install
npx expo start   # Metro Bundler - quét QR bằng Expo Go
```

### 3.3 Kết quả kiểm thử

| Chức năng | Kết quả |
|---|---|
| Đăng ký / Đăng nhập / Đổi mật khẩu | Hoạt động |
| Khôi phục mật khẩu qua OTP Email | Hoạt động |
| Tạo và quản lý nhóm gia đình | Hoạt động |
| Quét QR tham gia nhóm | Hoạt động |
| Nhập chỉ số sinh hiệu + AI Bubble cảnh báo | Hoạt động |
| OCR chụp ảnh đơn thuốc (Gemini Vision) | Hoạt động |
| OCR chụp ảnh sổ khám bệnh | Hoạt động |
| AI Chat (Gemini + RAG) | Hoạt động |
| AI Assistant Bubble cảnh báo chủ động | Hoạt động |
| Biểu đồ xu hướng sinh hiệu (TrendChart) | Hoạt động |
| Lịch nhắc nhở + Thông báo (Expo Notifications) | Hoạt động |
| Quản lý chi phí y tế + Biểu đồ thống kê | Hoạt động |
| Quản lý bảo hiểm y tế | Hoạt động |
| MemberSelectorBar chuyển đổi thành viên | Hoạt động |
| Toast thông báo in-app (ToastContext) | Hoạt động |

---

## CHƯƠNG 4: KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN

### 4.1 Kết quả đạt được

Hệ thống đã hoàn thành đầy đủ 30 chức năng thuộc 7 phân hệ:

1. Phân hệ Xác thực - Đăng ký (OTP), Đăng nhập, Quản lý tài khoản
2. Phân hệ Quản lý nhóm gia đình - Tạo nhóm, QR Code, Phân quyền
3. Phân hệ Hồ sơ khám bệnh và đơn thuốc - Nhập tay + OCR AI Gemini Vision
4. Phân hệ Sinh hiệu và cảnh báo - Nhập liệu, Biểu đồ, AI Bubble (WHO standards)
5. Phân hệ Lịch nhắc nhở - Thiết lập, xem, thông báo Expo Notifications
6. Phân hệ Chi phí và Bảo hiểm - Ghi nhận, Thống kê biểu đồ
7. Phân hệ Trợ lý AI - Chat, RAG, Tóm tắt bệnh án, Phân tích xu hướng

### 4.2 Hướng phát triển

- Tích hợp thiết bị IoT theo dõi sức khỏe thông minh (smartwatch, máy đo huyết áp Bluetooth)
- Triển khai vector database thực sự (ChromaDB/Pinecone) thay thế keyword matching RAG
- Kết nối với hệ thống bệnh viện (HIS - Hospital Information System) để đồng bộ kết quả xét nghiệm
- Thêm chức năng gọi video với bác sĩ gia đình (Telemedicine)
- Phân tích dự đoán rủi ro sức khỏe bằng Machine Learning

---

## PHỤ LỤC: CÂU HỎI PHỎNG VẤN KỸ THUẬT PHẦN MỀM (IUH)

*Các câu hỏi được chuẩn bị theo chương trình Kỹ thuật phần mềm của trường IUH, phù hợp với bảo vệ đồ án tốt nghiệp.*

---

### A. Kiến trúc & Thiết kế hệ thống

**Q1: Hệ thống sử dụng kiến trúc gì? Tại sao chọn kiến trúc đó?**

Hệ thống sử dụng kiến trúc Client-Server 3 tầng (Three-Tier Architecture), kết hợp MVC ở tầng backend. Lý do:
(1) Tách biệt rõ ràng Presentation - Business Logic - Data giúp dễ bảo trì và mở rộng;
(2) RESTful API cho phép tái sử dụng backend cho cả mobile và web;
(3) MVC phân chia trách nhiệm rõ ràng giữa controller (xử lý request), service (logic nghiệp vụ) và model (truy vấn CSDL).

**Q2: Context API hoạt động như thế nào trong ứng dụng?**

Context API là cơ chế quản lý trạng thái toàn cục (global state) của React. Ứng dụng dùng 3 Context: AuthContext (token, thông tin user), FamilyContext (danh sách gia đình, activeMember đang xem), ToastContext (thông báo toast in-app). Các component con subscribe vào context bằng hook useContext() mà không cần prop drilling qua nhiều tầng component.

**Q3: Tại sao không dùng Redux mà dùng Context API?**

Ứng dụng có phạm vi state không quá phức tạp (3 domain: auth, family, toast), không có nhiều side effects cần middleware như Redux Thunk/Saga. Context API đủ đáp ứng với hiệu năng tốt và code ít boilerplate hơn. Nếu ứng dụng mở rộng lớn hơn, có thể nâng cấp lên Zustand hoặc Redux Toolkit.

---

### B. Cơ sở dữ liệu

**Q4: Tại sao chọn PostgreSQL thay vì MongoDB?**

Dữ liệu y tế có tính quan hệ cao (User -> Family -> Member -> VitalSign -> Reminder -> Expense), cần đảm bảo tính toàn vẹn tham chiếu (Foreign Key). PostgreSQL là CSDL quan hệ mạnh mẽ, hỗ trợ transaction ACID, phù hợp với dữ liệu nhạy cảm như y tế. MongoDB phù hợp hơn cho dữ liệu phi cấu trúc, không phù hợp với mô hình quan hệ chặt chẽ này.

**Q5: Dữ liệu được lưu ở đâu khi chạy thực tế? Có dùng localhost không?**

Toàn bộ dữ liệu persistent (tài khoản, hồ sơ y tế, chỉ số sinh hiệu,...) được lưu trên PostgreSQL chạy trên Railway Cloud. Token JWT được lưu trong AsyncStorage của thiết bị. Knowledge base RAG lưu dạng file JSON cục bộ trên server. Ứng dụng KHÔNG sử dụng localhost khi deploy production - tất cả kết nối đều qua HTTPS đến Railway.

**Q6: Mô tả lược đồ CSDL chính?**

Các bảng chính: users (tài khoản) -> families (nhóm gia đình) -> family_members (thành viên, role) -> vital_signs (chỉ số sinh hiệu) -> medical_records (hồ sơ khám) -> medications (thuốc) -> reminders (lịch nhắc) -> expenses (chi phí) -> insurance (bảo hiểm). Quan hệ 1-N và N-M được thiết kế chuẩn 3NF.

---

### C. Bảo mật

**Q7: Hệ thống xác thực và phân quyền như thế nào?**

Sử dụng JWT (JSON Web Token): Sau khi đăng nhập thành công, server cấp Access Token (ngắn hạn) và Refresh Token (dài hạn). Mọi request đến protected API phải đính kèm Access Token trong header "Authorization: Bearer <token>". Middleware authenticateToken xác minh chữ ký JWT trước khi cho phép truy cập. Phân quyền dựa trên trường role trong bảng family_members (owner/co_owner/member/dependent).

**Q8: Mật khẩu được lưu như thế nào?**

Mật khẩu được mã hóa một chiều bằng bcrypt với salt factor 10 trước khi lưu vào CSDL. Khi đăng nhập, hệ thống dùng bcrypt.compare() để đối chiếu, không bao giờ giải mã ngược mật khẩu gốc. Điều này đảm bảo ngay cả khi CSDL bị lộ, mật khẩu gốc cũng không thể khôi phục.

**Q9: OTP được sinh và xác thực như thế nào?**

OTP 6 chữ số được sinh ngẫu nhiên, lưu tạm thời vào CSDL kèm thời gian hết hạn (10 phút). Sau khi người dùng nhập OTP, backend so sánh và kiểm tra thời gian hết hạn. OTP bị xóa sau khi sử dụng thành công (one-time use - dùng một lần).

---

### D. Trí tuệ nhân tạo

**Q10: RAG là gì? Tại sao cần RAG thay vì chỉ dùng LLM thuần túy?**

RAG (Retrieval-Augmented Generation) là kỹ thuật kết hợp tra cứu tài liệu thực tế với mô hình sinh văn bản. LLM thuần túy có thể "hallucinate" (bịa thông tin y tế), không có kiến thức cập nhật và không biết dữ liệu sức khỏe cá nhân của người dùng. RAG giải quyết: (1) Tra cứu tài liệu y khoa chuẩn từ knowledge base, (2) Đưa context sức khỏe cá nhân vào prompt, (3) LLM chỉ tổng hợp từ nguồn đã được kiểm chứng -> Tăng độ chính xác và an toàn.

**Q11: AI Assistant Bubble hoạt động như thế nào? Có cần kết nối internet không?**

AIAssistantBubble hoạt động hoàn toàn offline trên thiết bị. Component phân tích dữ liệu sinh hiệu mới nhất từ state cục bộ, áp dụng thuật toán so khớp ngưỡng WHO (Rule-based threshold filtering) để xác định mức độ cảnh báo, hiển thị insight mà không cần gọi API. Chỉ khi người dùng muốn tư vấn chi tiết, ứng dụng mới điều hướng sang AIChatScreen (cần internet để gọi Gemini API).

**Q12: Làm thế nào để đảm bảo AI không đưa ra lời khuyên nguy hiểm?**

Hệ thống áp dụng System Prompt cứng: mọi request đến Gemini đều kèm theo hướng dẫn "Bạn là trợ lý y tế AI, chỉ tư vấn mang tính tham khảo, không thay thế bác sĩ chuyên khoa. Luôn khuyến nghị đến cơ sở y tế gần nhất trong các trường hợp cấp cứu." Ngoài ra, AI Bubble chỉ dùng rule-based threshold (không phải LLM) để đưa ra cảnh báo lâm sàng, đảm bảo độ chính xác theo chuẩn WHO.

---

### E. Quy trình phát triển phần mềm

**Q13: Nhóm sử dụng quy trình phát triển phần mềm nào?**

Nhóm áp dụng phương pháp Agile/Scrum với các Sprint ngắn. Mỗi Sprint bao gồm: Sprint Planning -> Development -> Testing -> Review -> Retrospective. Git (GitHub) được sử dụng để quản lý phiên bản code với nhánh main (production) và develop (development). Pull Request + Code Review được thực hiện trước khi merge vào main.

**Q14: Sơ đồ Use Case chính của hệ thống?**

Có 3 actor: Chủ hộ, Phó chủ hộ, Thành viên gia đình. Use Case chính: Đăng ký/Đăng nhập, Quản lý nhóm gia đình, Ghi nhận sinh hiệu, Xem hồ sơ khám bệnh, Tương tác AI, Nhận thông báo. Chủ hộ kế thừa toàn bộ UC của Thành viên và có thêm UC quản trị (phân quyền, giải tán nhóm,...).

**Q15: Làm thế nào để kiểm thử ứng dụng di động?**

Ứng dụng được kiểm thử qua: (1) Manual E2E Testing trên Expo Go - iOS Simulator, Android Emulator và Browser; (2) API Testing bằng Postman/Insomnia cho tất cả endpoint backend; (3) Test case tự viết cho các function logic nghiệp vụ. Kết quả lỗi được ghi lại và fix theo mức độ nghiêm trọng.

---

### F. Câu hỏi chuyên sâu

**Q16: React Native khác gì so với native iOS/Android?**

React Native sử dụng JavaScript để viết một lần và chạy trên cả iOS/Android, bridge với native components thông qua JavaScript Interface (JSI). Native app viết bằng Swift/Kotlin cho hiệu năng tối đa nhưng cần 2 codebase riêng. React Native là lựa chọn tốt cho ứng dụng cần ra mắt nhanh trên cả 2 nền tảng với một team duy nhất.

**Q17: Expo khác gì so với React Native thuần?**

Expo là framework xây dựng trên React Native, cung cấp: (1) Managed Workflow với các API sẵn có (Camera, Notifications, FileSystem,...); (2) Expo Go cho phép preview ngay không cần build native; (3) EAS (Expo Application Services) để build và deploy cloud. Hạn chế: không dùng được tất cả native modules tùy ý nếu dùng Expo Managed Workflow.

**Q18: Giải thích cơ chế Refresh Token. Tại sao cần 2 loại token?**

Access Token có thời hạn ngắn (ví dụ 15 phút) để giảm rủi ro bị đánh cắp - nếu lộ, attacker chỉ có thể dùng trong thời gian ngắn. Refresh Token có thời hạn dài hơn (7 ngày) và lưu an toàn. Khi Access Token hết hạn, client tự động gửi Refresh Token đến /auth/refresh để nhận Access Token mới mà không cần đăng nhập lại, đảm bảo trải nghiệm người dùng liền mạch (seamless UX).

---

*Tài liệu được chuẩn bị cho mục đích báo cáo và bảo vệ đồ án tốt nghiệp tại Trường Đại học Công nghiệp TP.HCM (IUH).*
*Ngày cập nhật: Tháng 9/2026*
