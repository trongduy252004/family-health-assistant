# BÁO CÁO TOÀN DIỆN: ĐÁNH GIÁ CHẤT LƯỢNG, BẢN ĐỒ LỖI VÀ KẾ HOẠCH HOÀN THIỆN TỪNG CHỨC NĂNG (FAMILY HEALTH ASSISTANT)

> **Ngày thực hiện test tự động & đánh giá:** 15/09/2026  
> **Môi trường thử nghiệm:** Web Platform (`Expo Web` + `Express/Node.js API` + `Gemini AI Engine`)  
> **Đơn vị / Dự án:** Đồ án Tốt nghiệp Kỹ thuật Phần mềm - Đại học Công nghiệp TP.HCM (IUH)

---

## 📌 MỤC LỤC
1. [Tổng Quan Kiến Trúc & Hiện Trạng Ứng Dụng](#1-tổng-quan-kiến-trúc--hiện-trạng-ứng-dụng)
2. [Kết Quả Chạy Thử Nghiệm Web Thực Tế (E2E Automated Testing)](#2-kết-quả-chạy-thử-nghiệm-web-thực-tế-e2e-automated-testing)
3. [Bản Đồ Lỗi & Điểm Yếu Cần Cải Thiện (Phân Cấp Nghiêm Trọng)](#3-bản-đồ-lỗi--điểm-yếu-cần-cải-thiện-phân-cấp-nghiêm-trọng)
4. [Góp Ý Chuyên Sâu Từ Góc Nhìn Người Dùng & Kỹ Thuật Phần Mềm](#4-góp-ý-chuyên-sâu-từ-góc-nhìn-người-dùng--kỹ-thuật-phần-mềm)
5. [Kế Hoạch Chi Tiết Hoàn Thiện Từng Phân Hệ (30 Chức Năng Chuẩn Chỉnh)](#5-kế-hoạch-chi-tiết-hoàn-thiện-từng-phân-hệ-30-chức-năng-chuẩn-chỉnh)
6. [Đề Xuất Các Bước Hành Động Tiếp Theo](#6-đề-xuất-các-bước-hành-động-tiếp-theo)

---

## 1. TỔNG QUAN KIẾN TRÚC & HIỆN TRẠNG ỨNG DỤNG

### 1.1. Hiện trạng tích hợp
- **Backend (`backend/src`)**: Kiến trúc MVC / Clean-ish Layered (Route -> Controller -> Service -> Model). Đã có cơ chế In-Memory Fallback khi không có kết nối MongoDB thật (rất an toàn khi demo offline).
- **Mobile / Web (`mobile/src`)**: Viết bằng React Native (Expo SDK 51). Sử dụng React Navigation (Bottom Tabs + Stack Screens), Axios kết nối API.
- **Trí tuệ nhân tạo (AI Engine)**: Kết nối Google Gemini API (với context y tế gia đình + các chỉ số sức khỏe của người dùng).
- **OCR & Camera**: Hỗ trợ quét toa thuốc / hồ sơ bằng camera di động (native) và upload file/canvas giả lập (web).

### 1.2. Nhận xét sơ bộ
- **Điểm mạnh:** Bộ khung 7 phân hệ và 30 chức năng đã hình thành đầy đủ các màn hình và luồng đi chính (Navigation flow). Các API cốt lõi (Auth, Family, Vitals, Reminders, AI Chat) phản hồi tốt.
- **Điểm hạn chế:** Nhiều chi tiết còn mang tính prototype:
  - Form validation còn lỏng lẻo, chưa chặn logic phi lý sinh học (ví dụ: huyết áp tâm thu nhỏ hơn tâm trương, giá trị âm).
  - Giao diện trên Web bị kéo dãn theo chiều ngang (chưa có container khống chế `maxWidth: 480px` chuẩn mobile container).
  - Còn sử dụng `Alert.alert()` của mobile, khi chạy trên web sẽ bị bật popup trình duyệt (`window.alert`) gây đơ giao diện và thiếu chuyên nghiệp.
  - Phản hồi trạng thái (Toast / SnackBar / Skeleton Loading) còn thiếu, người dùng khó cảm nhận được hệ thống đang xử lý hay đã lưu thành công.

---

## 2. KẾT QUẢ CHẠY THỬ NGHIỆM WEB THỰC TẾ (E2E AUTOMATED TESTING)

*Agent đã khởi chạy đồng thời Backend (port 5000) và Expo Web (port 8081), sau đó dùng Browser Subagent tự động thao tác qua các màn hình:*

| Luồng nghiệp vụ | Thao tác đã test | Trạng thái kỹ thuật | Ghi chú trải nghiệm |
|---|---|---|---|
| **1. Đăng ký & OTP** | Nhập Họ tên, SĐT, Mật khẩu -> Bấm "Tiếp tục" -> Hiện Modal OTP | ✅ Thành công hiển thị Modal OTP | Modal OTP trên Web nhập liệu hơi bất tiện do ô ẩn, chưa tự submit khi đủ 6 số. |
| **2. Đăng nhập** | Nhập SĐT `0912345678` + Pass `12345678` | ✅ Đăng nhập thành công, lưu Token | Tự động điều hướng mượt mà vào Home Dashboard. |
| **3. Trang chủ (Home)** | Xem Header chào hỏi, avatar, gia đình, chỉ số gần nhất | ✅ Render đầy đủ component | Bố cục trên màn hình rộng bị dàn trải, cần căn giữa (responsive container). |
| **4. Ghi nhận chỉ số (Vitals)** | Nhập Huyết áp `120/80 mmHg`, Nhịp tim `75 bpm` | ✅ Lưu thành công vào DB, hiện lên biểu đồ | Lưu xong chưa có Toast thông báo nổi, cần reload tab để thấy biểu đồ cập nhật mượt. |
| **5. Nhắc nhở uống thuốc** | Tạo lịch uống `Paracetamol` lúc `08:00 AM`, lặp lại hàng ngày | ✅ Tạo thành công, xuất hiện ở danh sách nhắc nhở | Form tạo cần bổ sung chọn ngày bắt đầu/kết thúc và hướng dẫn liều dùng trực quan hơn. |
| **6. Trợ lý AI (Gemini)** | Hỏi: *"Huyết áp của tôi 120/80 và nhịp tim 75 có bình thường không?"* | ✅ Phản hồi chi tiết, phân tích y khoa chuẩn | AI trả lời rất hay, nhưng chưa có streaming text (chờ 3-4s rồi hiện nguyên đoạn dài). |

---

## 3. BẢN ĐỒ LỖI & ĐIỂM YẾU CẦN CẢI THIỆN (PHÂN CẤP NGHIÊM TRỌNG)

### 🔴 MỨC ĐỘ 1: LỖI NGHIỆP VỤ & VALIDATION (Cần sửa ngay)
1. **Kiểm tra biên chỉ số sinh tồn (Vitals Bounds Check):**
   - *Hiện tượng:* Người dùng có thể nhập huyết áp tâm thu `50` và tâm trương `150` (ngược logic lâm sàng) hoặc nhịp tim `500` mà hệ thống vẫn lưu.
   - *Giải pháp:* Ràng buộc chặt: $BP_{sys} > BP_{dia} + 15$; Huyết áp từ 50-250; Nhịp tim từ 30-220 bpm; Đường huyết từ 2-35 mmol/L. Hiển thị cảnh báo trực tiếp bằng màu sắc (Xanh: bình thường, Vàng: tiền cao HA, Đỏ: khẩn cấp).
2. **Modal nhập mã OTP:**
   - *Hiện tượng:* Trên môi trường Web/Mobile, các ô 6 chữ số chưa tự động nhảy focus khi gõ xong số trước, và chưa tự động gọi hàm xác thực khi đã gõ đủ 6 ký tự.
   - *Giải pháp:* Bổ sung auto-focus chuỗi 6 ô `TextInput` riêng biệt và auto-submit.
3. **Cơ chế lưu trữ mật khẩu & cập nhật Profile:**
   - *Hiện tượng:* Chưa có chức năng "Quên mật khẩu / Đổi mật khẩu" trong màn hình Cài đặt cá nhân.
   - *Giải pháp:* Bổ sung màn hình Change Password và Forgot Password gửi mã về Email.

---

### 🟡 MỨC ĐỘ 2: TRẢI NGHIỆM NGƯỜI DÙNG & GIAO DIỆN (UI/UX)
1. **Bố cục Responsive trên Web (Mobile Container Wrapper):**
   - *Hiện tượng:* Khi mở trên máy tính để test hoặc trình chiếu cho giảng viên xem, app bị dãn ra 100% chiều ngang màn hình PC, khiến các nút bấm và thẻ nằm cách xa nhau, nhìn không giống ứng dụng di động.
   - *Giải pháp:* Bọc toàn bộ ứng dụng trong một Web Layout Container: `maxWidth: 480px`, `marginHorizontal: 'auto'`, đổ bóng viền mờ (`box-shadow`), giả lập như một chiếc điện thoại iPhone/Pixel sang trọng.
2. **Thay thế `Alert.alert` bằng Custom In-App Toast / SnackBar:**
   - *Hiện tượng:* Khi thêm thành công nhắc thuốc hoặc chỉ số, app gọi `Alert.alert("Thành công")`. Trên Web nó bật popup của trình duyệt làm ngưng luồng UI.
   - *Giải pháp:* Tạo component `<ToastNotification />` hiển thị góc trên/dưới với animation trượt nhẹ nhàng, có icon tick xanh / cảnh báo đỏ.
3. **Trạng thái rỗng (Empty States):**
   - *Hiện tượng:* Khi một thành viên gia đình chưa có hồ sơ bệnh án hoặc lịch khám, danh sách chỉ hiện khoảng trắng đơn điệu.
   - *Giải pháp:* Thêm hình minh họa vector y tế + câu kêu gọi hành động: *"Gia đình bạn chưa có hồ sơ nào. Bấm vào đây để chụp toa thuốc đầu tiên nhé!"*.
4. **Hiệu ứng Skeleton Loading:**
   - *Hiện tượng:* Khi đang tải dữ liệu từ API hoặc đang đợi AI trả lời, màn hình chỉ hiện vòng xoay `ActivityIndicator` xám xịt.
   - *Giải pháp:* Thêm Skeleton shimmer card để tăng cảm giác mượt mà (smoothness).

---

### 🟢 MỨC ĐỘ 3: TỐI ƯU HÓA HỆ THỐNG & TÍNH NĂNG NÂNG CAO
1. **Streaming câu trả lời AI (Server-Sent Events hoặc Chunked Text):**
   - Giúp chữ chạy từng từ giống ChatGPT / Gemini thật, tạo cảm giác hệ thống phản hồi tức thì.
2. **Cảnh báo tương tác thuốc (Drug-Drug Interaction Checker):**
   - Khi tạo nhắc nhở 2 loại thuốc uống cùng giờ, AI sẽ tự động phân tích xem 2 thuốc đó có kỵ nhau không. Đây là tính năng ghi điểm tuyệt đối trong đồ án tốt nghiệp KTPM.
3. **Xuất báo cáo PDF hồ sơ sức khỏe:**
   - Tạo nút "Xuất báo cáo gửi Bác sĩ" (PDF bao gồm đồ thị huyết áp 30 ngày, danh sách dị ứng, tiền sử bệnh).

---

## 4. GÓP Ý CHUYÊN SÂU TỪ GÓC NHÌN NGƯỜI DÙNG & KỸ THUẬT PHẦN MỀM

### 4.1. Góc nhìn Người dùng thực tế (Gia đình có người cao tuổi & trẻ nhỏ)
1. **Chế độ chữ lớn (Elderly Accessibility):** Người lớn tuổi dùng app đo huyết áp thường mắt kém. Cần có chế độ tăng cỡ chữ hoặc thẻ chỉ số sinh tồn hiển thị font số cực lớn (Giant KPI cards).
2. **Chuyển đổi thành viên gia đình 1 chạm:** Ở đầu màn hình chính hoặc màn hình chỉ số, cần có thanh trượt ngang chọn nhanh thành viên: `[Tôi] [Bố] [Mẹ] [Bé Bo]`, bấm vào ai là toàn bộ dữ liệu chuyển sang người đó ngay lập tức.
3. **Âm thanh thông báo uống thuốc:** Thông báo nhắc thuốc cần phát âm thanh rõ ràng, kèm nút *"Đã uống"* và *"Báo lại sau 15 phút"*.

### 4.2. Góc nhìn Hội đồng chấm Đồ án IUH (Software Engineering Rubric)
1. **Clean Code & Design Patterns:**
   - Frontend: Sử dụng Custom Hooks (ví dụ: `useVitals`, `useFamily`, `useAIStream`) để tách rời Logic khỏi View.
   - Backend: Áp dụng DTO Validation (Joi/Zod) chặt chẽ ở tầng middleware trước khi dữ liệu chạm vào Controller.
2. **Bảo mật dữ liệu y tế cá nhân (HIPAA-inspired Security):**
   - Token JWT có thời hạn hợp lý + Refresh Token.
   - Mã hóa các trường dữ liệu nhạy cảm (ghi chú bệnh án, CMND/CCCD).
3. **Khả năng hoạt động khi mất mạng (Offline-first Experience):**
   - Dùng `@react-native-async-storage/async-storage` làm local cache. Khi mất mạng vẫn xem được hồ sơ đã lưu và biểu đồ cũ.

---

## 5. KẾ HOẠCH CHI TIẾT HOÀN THIỆN TỪNG PHÂN HỆ (30 CHỨC NĂNG CHUẨN CHỈNH)

Chúng ta sẽ chia lộ trình thực hiện thành **5 Giai Đoạn (Sprints)** rõ ràng:

```mermaid
graph TD
    A[Sprint 1: Nền tảng UI & Phân hệ Auth/Profile] --> B[Sprint 2: Quản lý Gia đình & Phân quyền]
    B --> C[Sprint 3: Chỉ số Sinh tồn & Biểu đồ Lâm sàng]
    C --> D[Sprint 4: Nhắc nhở Thuốc & Hồ sơ Bệnh án OCR]
    D --> E[Sprint 5: Trợ lý AI Gemini & Xuất Báo cáo PDF]
```

### 🗓️ SPRINT 1: NỀN TẢNG UI & PHÂN HỆ 1 (AUTH & PROFILE)
- **Mục tiêu:** Chuẩn hóa giao diện Web/Mobile, hoàn thiện luồng Xác thực không tì vết.
- **Nhiệm vụ cụ thể:**
  1. Xây dựng component `WebContainer` (giới hạn chiều rộng 480px, căn giữa, viền đẹp mắt khi chạy Web).
  2. Tạo component `Toast` toàn cục (thay thế toàn bộ `Alert.alert` khó chịu).
  3. Cải thiện màn hình Đăng ký: OTP input nhảy tự động, nút gửi lại mã có bộ đếm ngược 60 giây.
  4. Màn hình Cài đặt cá nhân: Cập nhật Avatar, thông tin cá nhân, nhóm máu, tiền sử dị ứng.

### 🗓️ SPRINT 2: PHÂN HỆ 2 (QUẢN LÝ GIA ĐÌNH & PHÂN QUYỀN)
- **Mục tiêu:** Quản lý thành viên mượt mà, phân chia vai trò rõ ràng.
- **Nhiệm vụ cụ thể:**
  1. Thanh chọn thành viên ngang (`MemberSelectorBar`) có avatar tròn và badge quan hệ (Bố, Mẹ, Con).
  2. Modal mời thành viên: Sinh mã QR / Link mời gia đình.
  3. Phân quyền truy cập: Thành viên phụ trách chỉ được xem hoặc có quyền sửa.

### 🗓️ SPRINT 3: PHÂN HỆ 4 (CHỈ SỐ SỨC KHỎE & BIỂU ĐỒ)
- **Mục tiêu:** Ghi nhận và trực quan hóa dữ liệu sinh tồn đạt chuẩn y khoa.
- **Nhiệm vụ cụ thể:**
  1. Form nhập liệu thông minh có validation logic: Huyết áp, Đường huyết, SPO2, Cân nặng/Chiều cao (tự tính BMI).
  2. Thước đo màu cảnh báo chuẩn WHO (Bình thường: Xanh lá, Cảnh báo: Vàng, Nguy hiểm: Đỏ).
  3. Biểu đồ xu hướng (Trend Chart) mượt mà, có bộ lọc: 7 ngày, 30 ngày, 1 năm.

### 🗓️ SPRINT 4: PHÂN HỆ 3 & 5 (NHẮC NHỞ UỐNG THUỐC & HỒ SƠ BỆNH ÁN OCR)
- **Mục tiêu:** Đơn giản hóa việc lưu trữ thuốc và bệnh án.
- **Nhiệm vụ cụ thể:**
  1. Lịch nhắc thuốc: Timeline trong ngày (Sáng, Trưa, Chiều, Tối). Đánh dấu checkbox "Đã uống".
  2. Quản lý kho thuốc trong nhà: Cảnh báo thuốc sắp hết hạn sử dụng.
  3. OCR Quét đơn thuốc: Cải thiện giao diện preview ảnh, cắt ảnh (crop) và trích xuất thuốc dạng thẻ có thể sửa trước khi lưu.

### 🗓️ SPRINT 5: PHÂN HỆ 6 & 7 (TRỢ LÝ AI RAG & BÁO CÁO Y TẾ)
- **Mục tiêu:** Tích hợp AI thông minh và xuất dữ liệu báo cáo chuyên nghiệp.
- **Nhiệm vụ cụ thể:**
  1. Khung chat AI: Gợi ý các câu hỏi nhanh ("Phân tích huyết áp tuần này", "Uống thuốc A chung với B được không?").
  2. Xuất báo cáo PDF: Báo cáo sức khỏe tổng hợp dạng file PDF đẹp mắt để gửi bác sĩ.
  3. Nút SOS Khẩn cấp: Bấm 1 nút gửi vị trí và thông tin bệnh lý cho người thân qua SMS/Điện thoại.

---

## 6. ĐỀ XUẤT CÁC BƯỚC HÀNH ĐỘNG TIẾP THEO

Để app đạt điểm tuyệt đối khi demo và người dùng sử dụng thuận tiện nhất, tớ đề xuất chúng ta bắt tay vào làm ngay:

1. **Bước 1 (Ưu tiên số 1):** Làm đẹp khung nhìn Web (`WebContainer`) + Xây dựng hệ thống thông báo (`Toast`) để ngay từ các bước sau, trải nghiệm test và nhìn demo trên Web sẽ cực kỳ cao cấp và xịn xò.
2. **Bước 2:** Chuẩn hóa **Phân hệ 1 (Auth & Profile)**: Tối ưu ô nhập OTP, xác thực email, cập nhật thông tin cá nhân.
3. **Bước 3:** Chuẩn hóa **Phân hệ 4 (Theo dõi chỉ số)**: Thêm kiểm tra y khoa WHO, cảnh báo màu sắc, tính BMI tự động.

👉 **Cậu hãy xem qua bản kế hoạch và danh sách lỗi ở trên nhé. Cậu muốn tụi mình bắt tay xử lý từ Bước 1 (Khung Web Container + Toast + Auth/OTP) trước hay cậu muốn tập trung vào phân hệ nào khác trước?**
