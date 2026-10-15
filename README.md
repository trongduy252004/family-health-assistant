# ỨNG DỤNG QUẢN LÝ SỨC KHỎE GIA ĐÌNH TÍCH HỢP TRỢ LÝ AI
### FAMILY HEALTH ASSISTANT INTEGRATED WITH AI

> **ĐỒ ÁN TỐT NGHIỆP / KHÓA LUẬN TỐT NGHIỆP CHUYÊN NGÀNH KỸ THUẬT PHẦN MỀM**  
> **KHOA CÔNG NGHỆ THÔNG TIN - TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP. HỒ CHÍ MINH (IUH)**

---

## 👥 THÔNG TIN THỰC HIỆN
- **Giảng viên hướng dẫn:** ThS. Châu Thị Bảo Hà
- **Sinh viên thực hiện:**
  - Đào Trọng Duy
  - Lê Đình Trường
- **Tài liệu báo cáo chi tiết:** [tailieu.txt](./tailieu.txt) | [BAOCAO.md](./BAOCAO.md)

---

## 🌟 GIỚI THIỆU HỆ THỐNG
Hệ thống **Ứng dụng quản lý sức khỏe gia đình tích hợp trợ lý AI** là giải pháp toàn diện giúp số hóa và kết nối chăm sóc sức khỏe đa thế hệ trong hộ gia đình Việt Nam. Ứng dụng giải quyết triệt để vấn đề thất lạc sổ y bạ, quên lịch uống thuốc/tái khám và theo dõi chỉ số sinh hiệu thủ công.

Điểm đột phá của dự án là việc tích hợp **Trí tuệ nhân tạo thế hệ mới (OpenAI GPT-4.0 / GPT-4o Multimodal Vision kết hợp RAG)** cùng tiện ích **Bong bóng Trợ lý AI (AIAssistantBubble)** chủ động cảnh báo sức khỏe theo ngưỡng chuẩn WHO trên giao diện mà không cần người dùng phải mở khung chat.

---

## 🏗️ PHÂN QUYỀN 03 TÁC NHÂN (ACTORS)
Hệ thống thiết lập ma trận phân quyền nghiêm ngặt 3 cấp độ theo yêu cầu chuyên ngành Kỹ thuật Phần mềm:
1. **Chủ hộ (Family Owner):** Người khởi tạo nhóm gia đình, có toàn quyền quản trị, phân quyền (bổ nhiệm/hạ cấp Phó chủ hộ), giải tán nhóm hoặc bàn giao quyền chủ hộ trước khi rời nhóm. Quản lý hồ sơ cá nhân và thay mặt cho các thành viên phụ thuộc (người già, trẻ nhỏ).
2. **Phó chủ hộ (Caregiver / Co-host):** Người được Chủ hộ ủy quyền san sẻ việc chăm sóc; có quyền tạo, chỉnh sửa hồ sơ y tế, đơn thuốc, lịch nhắc nhở và cập nhật chỉ số cho các thành viên phụ thuộc; có quyền xóa thành viên thông thường. Không có quyền phân quyền hay giải tán nhóm.
3. **Thành viên gia đình (Member):** Tham gia qua mã QR hoặc mã mời; toàn quyền quản lý hồ sơ sức khỏe, đơn thuốc, chỉ số sinh hiệu và lịch nhắc nhở cá nhân; hỏi đáp trực tiếp với Trợ lý AI.

---

## 🚀 7 PHÂN HỆ VÀ 30 CHỨC NĂNG CỐT LÕI
1. **Phân hệ 1: Xác thực và Quản lý tài khoản (5 chức năng)**
   - Đăng ký tài khoản (xác thực OTP 6 số, đếm ngược 60s)
   - Đăng nhập bảo mật (Email/SĐT, cấp phát JWT)
   - Quản lý thông tin hồ sơ sức khỏe cá nhân (nhóm máu, dị ứng, bệnh nền)
   - Đổi mật khẩu an toàn (xác thực mật khẩu cũ + mã hóa bcrypt)
   - Khôi phục mật khẩu (OTP dùng 1 lần) và Modal xác nhận đăng xuất an toàn
2. **Phân hệ 2: Quản lý Nhóm gia đình (8 chức năng)**
   - Khởi tạo không gian nhóm gia đình
   - Tạo hồ sơ thành viên phụ thuộc (không cần tài khoản riêng)
   - Sinh mã QR định danh và chuỗi mã mời tham gia nhóm
   - Quét mã QR camera / Nhập mã tham gia nhóm
   - Phân quyền thành viên (Chỉ định/Bãi nhiệm Phó chủ hộ)
   - Xóa thành viên khỏi nhóm gia đình
   - Giải tán nhóm gia đình
   - Rời nhóm gia đình (Chủ hộ kèm chuyển giao quyền lực)
3. **Phân hệ 3: Quản lý Hồ sơ khám chữa bệnh và Đơn thuốc (4 chức năng)**
   - Thanh chọn thành viên trực quan `MemberSelectorBar`
   - Quản lý hồ sơ khám bệnh của bản thân và thành viên khác
   - Số hóa tự động đơn thuốc bằng OCR hình ảnh qua **GPT-4.0 Vision** kèm màn hình `Preview`
   - Quản lý danh mục thuốc theo liều lượng và thời điểm (Sáng, Trưa, Chiều, Tối)
   - Tra cứu, lọc lịch sử khám chữa bệnh đa tiêu chí
4. **Phân hệ 4: Theo dõi Chỉ số sinh hiệu và Cảnh báo thông minh (3 chức năng)**
   - Ghi nhận 5 nhóm chỉ số: Huyết áp (Sys/Dia/Heart Rate), Đường huyết (đói/no), Thể trạng BMI, Thân nhiệt, SpO2
   - Biểu đồ trực quan hóa xu hướng sinh hiệu chuỗi ngày
   - Cơ chế cảnh báo y tế chuẩn WHO và **Bong bóng Trợ lý AI (AIAssistantBubble)** hiển thị cảnh báo chủ động
5. **Phân hệ 5: Lịch y tế và Nhắc nhở thông minh (3 chức năng)**
   - Thiết lập lịch nhắc nhở với **Bộ chọn giờ bánh xe (Wheel Time Picker)**
   - Xem ma trận lịch y tế theo ngày/tuần/tháng
   - Thông báo nhắc lịch (Expo Notifications) và xác nhận tuân thủ y lệnh (Đã uống / Bỏ qua)
6. **Phân hệ 6: Quản lý Chi phí y tế và Bảo hiểm (3 chức năng)**
   - Quản lý thông tin thẻ Bảo hiểm Y tế (BHYT) kèm ảnh chụp thẻ 2 mặt
   - Ghi nhận chi tiết chi phí: Tiền khám, xét nghiệm, thuốc và BHYT chi trả
   - Thống kê và trực quan hóa cơ cấu tài chính y tế toàn gia đình
7. **Phân hệ 7: Trợ lý AI Y tế thế hệ 4.0 (4 chức năng)**
   - Trò chuyện hỏi - đáp y tế thông minh (GPT-4.0 kết hợp RAG tra cứu tri thức y khoa chuẩn)
   - Bóc tách và phân tích kết quả xét nghiệm cận lâm sàng (ALT/AST, Cholesterol, Acid Uric,...)
   - Tóm tắt lịch sử bệnh án phục vụ tái khám
   - Phân tích xu hướng sức khỏe đa biến và khuyến cáo an toàn y tế

---

## 🛠️ CÔNG NGHỆ SỬ DỤNG
- **Mobile Frontend:** React Native, Expo SDK 54, TypeScript, React Context API, Axios.
- **Backend RESTful API:** Node.js, Express Framework, TypeScript.
- **Database & Storage:** PostgreSQL, ChromaDB / Local Medical Vector Store.
- **AI & Computer Vision:** OpenAI API (GPT-4.0 / GPT-4o Multimodal Vision & Reasoning).
- **Security:** JSON Web Token (JWT), bcrypt hashing, mã xác thực OTP 60s.
- **DevOps & Deploy:** Docker, Docker Compose, Railway Cloud, Expo EAS.

---

## 💻 HƯỚNG DẪN CÀI ĐẶT VÀ CHẠY THỬ NGHIỆM

### 1. Khởi chạy Backend API
```bash
cd backend
npm install
npm run dev
# Backend chạy tại: http://localhost:5000
```

### 2. Khởi chạy Ứng dụng Di động (Mobile App)
```bash
cd mobile
npm install
npx expo start
# Ứng dụng chạy trên Expo Go / Trình giả lập: http://localhost:8081
```

### 3. Khởi chạy Cổng Quản Trị & Y Tế Gia Đình Trên Web (Web Portal)
```bash
cd web
npm install
npm run dev
# Cổng quản trị Web chạy tại: http://localhost:3000
```

---
*Bản quyền thuộc về Nhóm nghiên cứu Đề tài Tốt nghiệp KTPM - ĐH Công nghiệp TP.HCM (IUH).*
