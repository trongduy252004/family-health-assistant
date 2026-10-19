# BẢNG ĐỐI CHIẾU VÀ KIỂM TOÁN HỆ THỐNG (AUDIT REPORT)
**Dự án:** Ứng dụng quản lý sức khỏe gia đình tích hợp trợ lý AI  
**Tài liệu tham chiếu:** `tailieu.docx` (Đặc tả yêu cầu hệ thống) & Yêu cầu của Giảng viên  
**Ngày kiểm toán:** 18/10/2026  
**Người thực hiện:** Senior Full-stack Engineer & Tech Lead  

---

## I. TỔNG QUAN HIỆN TRẠNG HỆ THỐNG

| Thành phần | Công nghệ chính | Trạng thái hiện tại | Đánh giá |
| :--- | :--- | :---: | :--- |
| **Backend API** | Node.js, Express, TypeScript, JWT, bcrypt |  Đang hoạt động | Đạt chuẩn RESTful 3 lớp, 12 nhóm routes, có fallback In-memory Store khi DB chạm hạn ngạch quota. |
| **Cơ sở dữ liệu** | PostgreSQL (Neon Cloud) | ⚠️ Bị quá hạn ngạch (Quota limit 53000) | Cần tối ưu schema, dọn dữ liệu rác, chỉ số index và cấu trúc lưu trữ ở Giai đoạn 3. |
| **Ứng dụng Web Quản trị** | React, TypeScript, Vite, CSS Modules |  Đang hoạt động | 8 Views hoàn chỉnh: Dashboard, Family, Vitals, Records, Reminders, Expenses, AI, Vaccines. |
| **Ứng dụng Di động** | React Native, Expo SDK 57, TypeScript |  Đang hoạt động | 6 Tabs điều hướng: Home, Vitals, Records, Reminders, AI, Profile; tích hợp Expo Notifications, Image Picker. |

---

## II. BẢNG ĐỐI CHIẾU CHI TIẾT 39 CHỨC NĂNG (THEO BẢNG 1.1 TAILIEU.DOCX)

*Quy ước trạng thái:*
- **Đầy đủ**: Tính năng đã được cài đặt cả backend, frontend (web/mobile), hoạt động đúng đặc tả.
- **Thiếu một phần**: Đã có logic backend hoặc giao diện nhưng còn thiếu một số chi tiết phụ (vd: giao diện calendar chưa đủ view tuần/tháng, camera OCR cần tích hợp sâu hơn).
- **Chưa có**: Chưa được cài đặt.
- **Sai khác**: Cài đặt khác với mô tả trong `tailieu.docx`.

| STT | Tên chức năng chi tiết | Nguồn | Phân quyền (Owner/Deputy/Member/AI) | Trạng thái | File liên quan | Việc cần làm |
| :---: | :--- | :---: | :---: | :---: | :--- | :--- |
| **PHÂN HỆ 1** | **XÁC THỰC VÀ QUẢN LÝ TÀI KHOẢN** | | | | | |
| 1 | Đăng ký tài khoản (OTP 6 số đếm ngược 60s) | tailieu.docx (1.4.1) | X / X / X / - | **Đầy đủ** | `backend/src/controllers/auth.controller.ts`, `mobile/src/screens/auth/RegisterScreen.tsx` | Đã có bộ đếm ngược 60s, gửi OTP qua mail/SMS giả lập và kích hoạt. |
| 2 | Đăng nhập (Email/SĐT, bảo mật JWT) | tailieu.docx (1.4.1) | X / X / X / - | **Đầy đủ** | `backend/src/controllers/auth.controller.ts`, `mobile/src/screens/auth/LoginScreen.tsx`, `web/src/context/AuthContext.tsx` | Hỗ trợ cả email và SĐT, cấp JWT token lưu trữ an toàn (SecureStore / localStorage). |
| 3 | Quản lý thông tin hồ sơ sức khỏe cá nhân | tailieu.docx (1.4.1) | X / X / X / - | **Đầy đủ** | `mobile/src/screens/profile/ProfileScreen.tsx`, `web/src/views/DashboardView.tsx` | Nhóm máu, chiều cao, cân nặng, tiền sử dị ứng, bệnh nền, BHYT. |
| 4 | Đổi mật khẩu (mật khẩu cũ + bcrypt) | tailieu.docx (1.4.1) | X / X / X / - | **Đầy đủ** | `backend/src/routes/auth.routes.ts`, `mobile/src/screens/profile/ChangePasswordModal.tsx` | Xác thực mật khẩu cũ trước khi hash bcrypt mật khẩu mới. |
| 5 | Khôi phục mật khẩu (OTP dùng một lần) | tailieu.docx (1.4.1) | X / X / X / - | **Đầy đủ** | `mobile/src/screens/auth/ForgotPasswordScreen.tsx`, `backend/src/controllers/auth.controller.ts` | Gửi OTP 6 số xác minh trước khi cho phép đặt mật khẩu mới. |
| 6 | Chế độ người cao tuổi (Senior Mode Accessibility) | tailieu.docx (1.4.1) | X / X / X / - | **Thiếu một phần** | `mobile/src/screens/profile/ProfileScreen.tsx`, `mobile/src/theme/index.ts` | Toggle đã có ở Profile, cần hoàn thiện context để scale font (+30%) và kích thước nút trên toàn bộ các màn hình khác. |
| **PHÂN HỆ 2** | **QUẢN LÝ NHÓM GIA ĐÌNH** | | | | | |
| 7 | Khởi tạo không gian nhóm gia đình | tailieu.docx (1.4.2) | X / - / - / - | **Đầy đủ** | `backend/src/controllers/family.controller.ts`, `mobile/src/screens/family/FamilyModal.tsx` | Chỉ Chủ hộ tạo, tự động sinh mã mời duy nhất 6 ký tự. |
| 8 | Tạo hồ sơ thành viên phụ thuộc (trẻ em, người già) | tailieu.docx (1.4.2) | X / X / - / - | **Đầy đủ** | `backend/src/controllers/family.controller.ts`, `mobile/src/screens/family/FamilyModal.tsx` | Chủ hộ & Phó chủ tạo hồ sơ không cần số điện thoại riêng. |
| 9 | Chỉnh sửa thông tin thành viên gia đình | tailieu.docx (1.4.2) | X / X / X* / - | **Đầy đủ** | `backend/src/controllers/family.controller.ts` | Chủ/Phó sửa mọi người; Thành viên chỉ sửa tên hiển thị của bản thân. |
| 10 | Sinh mã QR định danh & chuỗi mã mời | tailieu.docx (1.4.2) | X / X / - / - | **Đầy đủ** | `mobile/src/screens/family/FamilyModal.tsx`, `web/src/views/FamilyManagementView.tsx` | Render mã QR đồ họa và mã chữ 6 ký tự. |
| 11 | Quét mã QR camera / Nhập mã tham gia nhóm | tailieu.docx (1.4.2) | - / - / X / - | **Đầy đủ** | `mobile/src/screens/family/FamilyModal.tsx` | Hỗ trợ nhập mã mời tay và quét camera để join nhóm. |
| 12 | Phân quyền thành viên (Chỉ định/Bãi nhiệm Phó chủ) | tailieu.docx (1.4.2) | X / - / - / - | **Đầy đủ** | `backend/src/controllers/family.controller.ts`, `web/src/views/FamilyManagementView.tsx` | Chỉ Chủ hộ có quyền thăng chức/hạ chức Phó chủ hộ. |
| 13 | Xóa thành viên ra khỏi nhóm gia đình | tailieu.docx (1.4.2) | X / X** / - / - | **Đầy đủ** | `backend/src/controllers/family.controller.ts` | Chủ hộ xóa bất kỳ ai; Phó chủ chỉ xóa thành viên thường, không được xóa Chủ hoặc Phó khác. |
| 14 | Giải tán không gian nhóm gia đình | tailieu.docx (1.4.2) | X / - / - / - | **Đầy đủ** | `backend/src/controllers/family.controller.ts` | Duy nhất Chủ hộ có quyền giải tán nhóm. |
| 15 | Rời nhóm (Chủ hộ kèm chuyển giao quyền lực) | tailieu.docx (1.4.2) | X / X / X / - | **Đầy đủ** | `backend/src/controllers/family.controller.ts` | Thành viên rời tự do; Chủ hộ bắt buộc chuyển giao quyền chủ hộ trước khi rời. |
| **PHÂN HỆ 3** | **HỒ SƠ KHÁM CHỮA BỆNH VÀ ĐƠN THUỐC** | | | | | |
| 16 | Quản lý hồ sơ khám bệnh của bản thân | tailieu.docx (1.4.3) | X / X / X / - | **Đầy đủ** | `backend/src/controllers/medicalRecord.controller.ts`, `mobile/src/screens/records/MedicalRecordsScreen.tsx` | Tạo, xem, cập nhật lịch sử khám bệnh cá nhân. |
| 17 | Quản lý hồ sơ khám bệnh của thành viên khác | tailieu.docx (1.4.3) | X / X / - / - | **Đầy đủ** | `mobile/src/screens/records/MedicalRecordsScreen.tsx`, `web/src/views/MedicalRecordsView.tsx` | Thanh `MemberSelectorBar` cho phép Chủ/Phó chuyển đổi quản lý người phụ thuộc. |
| 18 | Số hóa đơn thuốc bằng AI Vision (Preview bóc tách) | tailieu.docx (1.4.3) | X / X / X* / T | **Đầy đủ** | `mobile/src/screens/records/AddMedicalRecordModal.tsx`, `backend/src/controllers/ai.controller.ts` | Tích hợp Multimodal Vision trích xuất tên thuốc, liều lượng, hướng dẫn uống kèm modal xem trước. |
| 19 | Quản lý danh mục đơn thuốc điều trị theo 4 buổi | tailieu.docx (1.4.3) | X / X / X* / - | **Đầy đủ** | `mobile/src/screens/treatment/TreatmentRoadmapView.tsx`, `backend/src/controllers/treatment.controller.ts` | Phân bổ Sáng, Trưa, Chiều, Tối, liều dùng, chu kỳ ngày uống/ngày nghỉ. |
| 20 | Cảnh báo tương tác thuốc tự động (Drug Interaction) | tailieu.docx (1.4.3) | X / X / X / T | **Đầy đủ** | `backend/src/services/ai.service.ts`, `mobile/src/screens/records/AddMedicalRecordModal.tsx` | Tự động đối soát tương tác đối kháng/nguy hiểm (như Aspirin + Warfarin). |
| 21 | Tra cứu, lọc lịch sử khám chữa bệnh đa tiêu chí | tailieu.docx (1.4.3) | X / X / X* / - | **Đầy đủ** | `mobile/src/screens/records/MedicalRecordsScreen.tsx`, `web/src/views/MedicalRecordsView.tsx` | Tìm theo từ khóa (bệnh viện, bác sĩ, chẩn đoán) và lọc theo thời gian/thành viên. |
| **PHÂN HỆ 4** | **THEO DÕI CHỈ SỐ SINH HIỆU VÀ CẢNH BÁO** | | | | | |
| 22 | Ghi nhận 5 nhóm chỉ số sinh hiệu chuẩn y khoa | tailieu.docx (1.4.4) | X / X / X* / - | **Đầy đủ** | `mobile/src/screens/vitals/AddVitalModal.tsx`, `backend/src/controllers/vitalSign.controller.ts` | Huyết áp, Đường huyết, BMI, Thân nhiệt, SpO2. |
| 23 | Biểu đồ trực quan hóa xu hướng sinh hiệu | tailieu.docx (1.4.4) | X / X / X* / - | **Đầy đủ** | `mobile/src/screens/vitals/VitalsScreen.tsx`, `web/src/views/VitalsAnalyticsView.tsx` | Biểu đồ đường mốc 7 ngày, 1 tháng, 3 tháng và toàn bộ lịch sử. |
| 24 | Cảnh báo chủ động & Bong bóng Trợ lý AI WHO | tailieu.docx (1.4.4) | X / X / X / T | **Đầy đủ** | `mobile/src/screens/home/HomeScreen.tsx`, `backend/src/controllers/vitalSign.controller.ts` | Tự động đổi màu cảnh báo (normal, warning, danger) theo ngưỡng WHO. |
| 25 | Tổng hợp điểm số sức khỏe gia đình (Health Score) | tailieu.docx (1.4.4) | X / X / X / T | **Đầy đủ** | `backend/src/services/ai.service.ts`, `mobile/src/screens/home/HomeScreen.tsx` | Thang điểm 100 (Sinh hiệu 40đ, Tuân thủ 40đ, Định kỳ 20đ) kèm nhận định AI. |
| 26 | Cảnh báo khẩn cấp SOS và Thẻ y tế GPS | tailieu.docx (1.4.4) | X / X / X / - | **Đầy đủ** | `backend/src/controllers/emergency.controller.ts`, `mobile/src/screens/home/HomeScreen.tsx` | Nút SOS khẩn cấp, tọa độ GPS thời gian thực, Thẻ cấp cứu Medical ID và gọi 115. |
| **PHÂN HỆ 5** | **LỊCH Y TẾ VÀ NHẮC NHỞ THÔNG MINH** | | | | | |
| 27 | Thiết lập lịch nhắc nhở y tế (Wheel Time Picker) | tailieu.docx (1.4.5) | X / X / X* / T | **Đầy đủ** | `mobile/src/screens/reminders/AddReminderModal.tsx`, `backend/src/controllers/reminder.controller.ts` | Nhắc uống thuốc, tái khám, đo sinh hiệu, tiêm chủng. |
| 28 | Xem ma trận lịch y tế theo ngày/tuần/tháng | tailieu.docx (1.4.5) & Giảng viên (YC 6) | X / X / X* / - | **Thiếu một phần** | `mobile/src/screens/reminders/RemindersScreen.tsx`, `web/src/views/RemindersScheduleView.tsx` | Đã có danh sách nhắc nhở và bộ lọc; cần nâng cấp Calendar View trực quan (Agenda chấm màu theo sự kiện: thuốc, khám, tiêm, xét nghiệm) trên mobile. |
| 29 | Thông báo nhắc lịch & Ghi nhận tuân thủ y lệnh | tailieu.docx (1.4.5) | X / X / X / T | **Đầy đủ** | `mobile/src/context/NotificationContext.tsx`, `backend/src/controllers/reminder.controller.ts` | Nút "Đã uống" / "Bỏ qua", ghi log tuân thủ và cảnh báo nếu quên liều. |
| **PHÂN HỆ 6** | **QUẢN LÝ CHI PHÍ Y TẾ VÀ BẢO HIỂM** | | | | | |
| 30 | Quản lý bảo hiểm y tế (lưu ảnh thẻ BHYT 2 mặt) | tailieu.docx (1.4.6) | X / X / X* / - | **Đầy đủ** | `mobile/src/screens/expenses/AddInsuranceModal.tsx`, `web/src/views/ExpensesInsuranceView.tsx` | Mã số thẻ, nơi KCB ban đầu, hạn dùng, ảnh thẻ. |
| 31 | Ghi nhận chi tiết chi phí y tế | tailieu.docx (1.4.6) | X / X / X* / - | **Đầy đủ** | `mobile/src/screens/expenses/AddExpenseModal.tsx`, `backend/src/controllers/expense.controller.ts` | Tiền khám, tiền xét nghiệm, tiền thuốc, phần BHYT thanh toán, tổng thực chi. |
| 32 | Thống kê và trực quan hóa chi phí toàn gia đình | tailieu.docx (1.4.6) | X / X / - / - | **Đầy đủ** | `mobile/src/screens/expenses/ExpensesScreen.tsx`, `web/src/views/ExpensesInsuranceView.tsx` | Biểu đồ cơ cấu chi phí theo tháng, theo người và theo danh mục. |
| 33 | Xuất báo cáo y tế lâm sàng kèm mã QR bác sĩ | tailieu.docx (1.4.6) | X / X / X* / - | **Đầy đủ** | `backend/src/controllers/report.controller.ts`, `mobile/src/screens/records/MedicalRecordsScreen.tsx` | Xuất Doctor Summary 30 ngày kèm QR code để bác sĩ quét tra cứu ngay lập tức. |
| **PHÂN HỆ 7** | **TRỢ LÝ AI Y TẾ THẾ HỆ 4.0** | | | | | |
| 34 | Trò chuyện hỏi - đáp y tế thông minh (GPT-4.0 RAG) | tailieu.docx (1.4.7) | X / X / X / T | **Đầy đủ** | `backend/src/services/ai.service.ts`, `mobile/src/screens/ai/AIChatScreen.tsx` | RAG kết hợp tài liệu y tế chuẩn, hỏi đáp tiếng Việt ngữ cảnh từng người bệnh. |
| 35 | Sàng lọc triệu chứng lâm sàng (Smart Symptom Triage)| tailieu.docx (1.4.7) | X / X / X / T | **Đầy đủ** | `backend/src/controllers/ai.controller.ts`, `mobile/src/screens/ai/AIChatScreen.tsx` | Chuẩn Ada Health, phân cấp 3 mức: 🔴 Khẩn cấp, 🟡 Khám chuyên khoa, 🟢 Tự chăm sóc. |
| 36 | Tương tác nhập liệu bằng giọng nói (Voice AI) | tailieu.docx (1.4.7) | X / X / X / T | **Đầy đủ** | `backend/src/services/aiAutomation.service.ts`, `mobile/src/screens/home/HomeScreen.tsx` | Voice-to-vitals, bóc tách chỉ số sinh hiệu và liều thuốc từ giọng nói tiếng Việt. |
| 37 | Phân tích kết quả xét nghiệm cận lâm sàng | tailieu.docx (1.4.7) | X / X / X / T | **Đầy đủ** | `backend/src/controllers/ai.controller.ts`, `web/src/views/AIAssistantView.tsx` | Đối chiếu khoảng tham chiếu (ALT, AST, Uric, Glucose...) và đưa ra lời khuyên. |
| 38 | Tóm tắt lịch sử bệnh án phục vụ tái khám | tailieu.docx (1.4.7) | X / X / X / T | **Đầy đủ** | `backend/src/services/aiAutomation.service.ts`, `mobile/src/screens/records/MedicalRecordsScreen.tsx` | Tóm tắt hồ sơ đợt khám, đơn thuốc, diễn biến sức khỏe cho bác sĩ. |
| 39 | Phân tích xu hướng sức khỏe đa biến bằng AI 4.0 | tailieu.docx (1.4.7) | X / X / X / T | **Đầy đủ** | `backend/src/services/aiAutomation.service.ts`, `mobile/src/screens/home/HomeScreen.tsx` | Dự báo xu hướng 14 ngày tới dựa trên phân tích biến thiên huyết áp/đường huyết. |

---

## III. ĐỐI CHIẾU 8 YÊU CẦU BẮT BUỘC CỦA GIẢNG VIÊN

| STT | Yêu cầu của Giảng viên | Trạng thái | Hiện trạng trong Codebase | Việc cần làm tiếp theo |
| :---: | :--- | :---: | :--- | :--- |
| **1** | Tham khảo các ứng dụng hiện có (Apple Health, Ada Health, Medpro, Sổ SKĐT, ViHealthBERT, RAG), mô tả rõ ràng, cụ thể. | **Đầy đủ** | Đã được phân tích chi tiết trong `tailieu.docx` (Lời mở đầu, Chương 1) và áp dụng vào cấu trúc tính năng. | Giữ nguyên văn kiện và cấu trúc tham chiếu trong báo cáo đồ án. |
| **2** | Quản lý: thành viên gia đình, hồ sơ sức khỏe, bệnh án, lịch khám, tiêm chủng, chỉ số sức khỏe, bảo hiểm. | **Đầy đủ** | Đã triển khai đầy đủ cả Backend, Web và Mobile (bao gồm cả phân hệ tiêm chủng `vaccine_schedules` và bệnh án đa thế hệ). | Kiểm tra tính nhất quán dữ liệu khi liên kết giữa các bảng. |
| **3** | Nhắc nhở: uống thuốc, tái khám, khám định kỳ, xét nghiệm, tiêm chủng, theo dõi chỉ số, theo dõi chi phí. | **Đầy đủ** | Đã có bảng `reminders`, `reminder_logs`, thông báo qua Expo Notifications và Web Alerts. | Tích hợp hiển thị đồng bộ lên Calendar View có chấm màu theo loại. |
| **4** | Báo cáo, thống kê. | **Đầy đủ** | Đã có báo cáo chi phí y tế theo tháng/người, báo cáo lâm sàng xuất cho Bác sĩ (Doctor Summary), thống kê chỉ số sinh hiệu. | Tối ưu hóa giao diện hiển thị biểu đồ sắc nét hơn. |
| **5** | AI: chatbot sức khỏe (triệu chứng, toa thuốc, giải thích kết quả xét nghiệm, xu hướng sức khỏe, nguy cơ sức khỏe, tóm tắt bệnh án, nhắc nhở thông minh). | **Đầy đủ** | `ai.service.ts` và `aiAutomation.service.ts` hỗ trợ toàn bộ 7 năng lực AI này kèm RAG và disclaimer y tế. | Đảm bảo kết nối ổn định khi demo thực tế. |
| **6** | Giao diện xem lịch làm việc trực quan, dễ nhìn. | **Thiếu một phần** | Trên web có `RemindersScheduleView.tsx`, trên mobile có `RemindersScreen.tsx` dạng danh sách. | **Cần bổ sung Agenda Calendar View trên mobile** với các chấm màu đại diện cho 4 nhóm sự kiện (uống thuốc: xanh, khám: vàng, tiêm: tím, xét nghiệm: đỏ). |
| **7** | Dữ liệu thử phải thật và tương đối lớn. | **Cần thực hiện** | Hiện tại có các seed script thử nghiệm, nhưng DB Neon đang bị đầy dung lượng. | **Thực hiện ở Giai đoạn 4**: Seed bộ dữ liệu 6-12 tháng cho đúng gia đình 3 thế hệ (Ông Tuân, Bà Len, Ba Khương, Mẹ Tâm, Duy, Quỳnh Anh) với kích thước tối ưu. |
| **8** | Đóng gói, phân phối: website quản trị + ứng dụng di động, chạy được với dữ liệu thật, triển khai được. | **Đang sẵn sàng** | Web build Vite 0 lỗi, Mobile Metro bundle thành công, Backend Express hoạt động ổn định. | **Thực hiện ở Giai đoạn 7**: Đóng gói release và tạo tài liệu hướng dẫn triển khai hoàn chỉnh. |

---

## IV. KIỂM TRA SƠ ĐỒ CSDL (ERD), API VÀ PHÂN QUYỀN

### 1. Sơ đồ CSDL / ERD
- CSDL gồm 16 bảng quan hệ chính: `users`, `families`, `family_members`, `vital_signs`, `medical_records`, `prescriptions`, `medications`, `reminders`, `reminder_logs`, `health_insurances`, `medical_expenses`, `ai_conversations`, `vaccine_disease_info`, `vaccine_schedule_catalog`, `treatment_roadmaps`, `treatment_medications`.
- **Đánh giá:** Schema bao phủ 100% các thực thể trong `tailieu.docx`.
- **Vấn đề cần xử lý ở Giai đoạn 3:** Bảng đang sử dụng `UUID`, `TEXT` tự do và Neon đang báo lỗi dung lượng `53000 (exceeded quota)`. Cần tối ưu kiểu dữ liệu, xóa index dư thừa và dọn dữ liệu log/test cũ.

### 2. Danh sách API (12 Routes Modules)
- Đầy đủ 100% các endpoint tương ứng 39 use cases. Các route đều đi qua middleware xác thực JWT (`auth.middleware.ts`).

### 3. Ma trận Phân quyền (RBAC)
- **Chủ hộ (Owner):** Quyền tối cao, tạo gia đình, chỉ định/bãi nhiệm Phó chủ, xóa thành viên, giải tán nhóm, quản lý mọi hồ sơ.
- **Phó chủ hộ (Deputy):** Quản lý hồ sơ, thêm/sửa thành viên phụ thuộc, xóa thành viên thường, không được xóa Chủ hộ/Phó chủ khác, không được giải tán nhóm.
- **Thành viên (Member):** Chỉ xem và quản lý hồ sơ của chính mình, tương tác AI, tự do rời nhóm.
- **Đánh giá:** Phân quyền đã được cài đặt chặt chẽ trong `family.controller.ts` và khớp chính xác Bảng 1.1 trong `tailieu.docx`.

---

## V. KẾ HOẠCH HÀNH ĐỘNG VÀ PHÂN CẤP ƯU TIÊN

| Mức ưu tiên | Hạng mục công việc | Giai đoạn thực hiện |
| :---: | :--- | :---: |
| **P0 (Cực kỳ khẩn cấp)** | Tối ưu hóa Database Neon: Dọn dẹp dữ liệu rác, tối ưu schema, kiểm tra dung lượng bảng để thoát lỗi hạn ngạch. | **Giai đoạn 3** |
| **P0 (Bắt buộc)** | Dọn dẹp codebase: Xóa file rác, mock tạm, log thừa, chuẩn hóa `.env.example`, `README.md`. | **Giai đoạn 2** |
| **P1 (Yêu cầu giảng viên)** | Tạo kịch bản Seed dữ liệu gia đình 3 thế hệ (Tuân, Len, Khương, Tâm, Duy, Quỳnh Anh) 6-12 tháng nhất quán logic và nhỏ gọn. | **Giai đoạn 4** |
| **P1 (Yêu cầu giảng viên)** | Hoàn thiện Giao diện Lịch (Calendar View) trực quan chấm màu theo sự kiện (thuốc, khám, tiêm, xét nghiệm) trên mobile & Senior Mode. | **Giai đoạn 6** |
| **P1 (Chất lượng)** | Chạy toàn bộ kiểm thử Unit & Integration Tests, kiểm tra AI không bịa dữ liệu và xuất `docs/TEST_REPORT.md`. | **Giai đoạn 5** |
| **P2 (Bàn giao)** | Đóng gói production web admin, build file mobile, hướng dẫn deploy đầy đủ `docs/DEPLOY.md`. | **Giai đoạn 7** |

---
*Tài liệu này là kết quả kiểm toán chính thức của Giai đoạn 1.*
