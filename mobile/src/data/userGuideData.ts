export interface GuideStep {
  title: string;
  desc: string;
}

export interface GuideSection {
  id: string;
  icon: string;
  badge: string;
  title: string;
  summary: string;
  color: string;
  bgColor: string;
  steps: GuideStep[];
  tips?: string;
}

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'roles',
    icon: '👨‍👩‍👧‍👦',
    badge: 'Cốt lõi',
    title: '1. Mô hình 3 Vai trò & Chuyển đổi Thành viên',
    summary: 'Quản lý sức khỏe đa thế hệ (Ông bà, Ba mẹ, Con cái) với phân quyền chặt chẽ.',
    color: '#0284C7',
    bgColor: '#E0F2FE',
    steps: [
      {
        title: 'Chủ hộ (Owner)',
        desc: 'Có toàn quyền khởi tạo nhóm gia đình, tạo hồ sơ phụ thuộc (cho Ông/Bà hoặc trẻ nhỏ chưa có điện thoại), phong/bãi nhiệm Phó chủ hộ, sinh mã mời QR và quản lý hồ sơ y tế của mọi thành viên.',
      },
      {
        title: 'Phó chủ hộ (Deputy)',
        desc: 'Hỗ trợ Chủ hộ chăm sóc gia đình: được phép thêm thành viên phụ thuộc, ghi nhận chỉ số sinh hiệu, tạo bệnh án, đơn thuốc, lịch nhắc và chi phí y tế cho các thành viên trong nhà.',
      },
      {
        title: 'Thành viên (Member)',
        desc: 'Theo dõi và cập nhật hồ sơ sức khỏe, sinh hiệu, lịch nhắc của cá nhân mình; trò chuyện với Bác sĩ AI và sử dụng tính năng cấp cứu SOS.',
      },
      {
        title: 'Cách chuyển đổi hồ sơ đang xem',
        desc: 'Tại thanh chọn thành viên ở đầu mỗi màn hình (hoặc ấn vào tên Nhóm gia đình trên thanh tiêu đề), chạm vào tên thành viên (VD: Ông ngoại, Bà ngoại, Bé Quỳnh Anh) để xem và nhập liệu đúng cho người đó.',
      },
    ],
    tips: 'Mẹo: Bạn có thể mời người thân vào nhóm bằng cách mở mục Nhóm gia đình -> đưa mã QR hoặc mã mời 6 ký tự cho người thân quét.',
  },
  {
    id: 'home',
    icon: '🏠',
    badge: 'Tab 1',
    title: '2. Trang chủ & Tiện ích Khẩn cấp 4.0',
    summary: 'Trung tâm điều khiển sức khỏe hằng ngày, nhập liệu giọng nói và cấp cứu SOS.',
    color: '#059669',
    bgColor: '#D1FAE5',
    steps: [
      {
        title: '3 Vòng tròn Sinh lực & Điểm Sức khỏe Gia đình',
        desc: 'Tự động chấm điểm sức khỏe trên thang 100 dựa trên độ ổn định sinh hiệu (40đ), tỷ lệ tuân thủ uống thuốc (40đ) và khám/tiêm định kỳ (20đ). Ấn vào thẻ để xem Tóm tắt tái khám cho Bác sĩ.',
      },
      {
        title: 'Nhập sinh hiệu bằng Giọng nói (Voice AI)',
        desc: 'Ấn nút "🎙️ Giọng nói AI" ở đầu Trang chủ, đọc tự nhiên như: "Huyết áp ông ngoại sáng nay 135 trên 85, nhịp tim 74, đường huyết 5.6" -> AI tự động bóc tách thành từng chỉ số và lưu vào sổ.',
      },
      {
        title: 'Hộp thuốc trực quan (Visual Pill-Box)',
        desc: 'Hiển thị các cữ thuốc trong ngày (Sáng, Trưa, Chiều, Tối) của thành viên đang chọn. Ấn "Uống ngay" để xác nhận đã uống thuốc.',
      },
      {
        title: 'Cấp cứu SOS & Thẻ Y tế Khẩn cấp (Medical ID)',
        desc: 'Khi có sự cố, ấn nút "🆘 SOS" để gửi cảnh báo kèm tọa độ GPS và gọi nhanh 115. Ấn "🪪 Thẻ Y Tế" để mở thông tin nhóm máu, dị ứng, bệnh nền phục vụ cấp cứu.',
      },
    ],
    tips: 'Mẹo: Cuối Trang chủ có mục "Sàng lọc triệu chứng AI" giúp phân loại mức độ nguy hiểm (Cấp cứu / Khám chuyên khoa / Tự chăm sóc) chỉ sau vài giây.',
  },
  {
    id: 'vitals',
    icon: '❤️',
    badge: 'Tab 2',
    title: '3. Theo dõi Sinh hiệu & Quét Máy đo bằng AI',
    summary: 'Ghi nhận 5 nhóm chỉ số chuẩn WHO và trực quan hóa bằng biểu đồ xu hướng.',
    color: '#DC2626',
    bgColor: '#FEE2E2',
    steps: [
      {
        title: 'Ghi nhận 5 nhóm chỉ số chuẩn y khoa',
        desc: 'Vào tab "Sinh hiệu" -> ấn "+ Nhập chỉ số" để ghi Huyết áp (Tâm thu/Tâm trương), Đường huyết, Nhịp tim, Thân nhiệt, SpO2 và Cân nặng/Chiều cao (tự tính BMI). Hệ thống tự động cảnh báo Bình thường / Cảnh báo / Nguy hiểm theo ngưỡng WHO.',
      },
      {
        title: 'Quét màn hình LCD máy đo bằng Camera AI',
        desc: 'Trong cửa sổ thêm chỉ số, ấn nút chụp ảnh màn hình máy đo huyết áp hoặc máy đo đường huyết điện tử -> AI Vision sẽ tự động đọc các con số trên màn hình LCD và điền vào biểu mẫu.',
      },
      {
        title: 'Xem Biểu đồ Xu hướng (7 ngày / 1 tháng / 3 tháng)',
        desc: 'Chọn loại chỉ số (Huyết áp, Đường huyết, Nhịp tim, Cân nặng, Nhiệt độ) và mốc thời gian để xem đường biểu diễn biến thiên và ngưỡng an toàn.',
      },
    ],
    tips: 'Mẹo: Ấn vào nút "⋯" ở góc mỗi bản ghi lịch sử sinh hiệu để Chỉnh sửa hoặc Xóa nếu nhập nhầm.',
  },
  {
    id: 'records',
    icon: '📋',
    badge: 'Tab 3',
    title: '4. Hồ sơ Bệnh án, Lộ trình Điều trị, Vắc-xin & Chi phí',
    summary: 'Số hóa bệnh án bằng OCR, kiểm tra tương tác thuốc, sổ tiêm chủng và BHYT.',
    color: '#7C3AED',
    bgColor: '#EDE9FE',
    steps: [
      {
        title: 'Bệnh án & Quét đơn thuốc AI OCR',
        desc: 'Tại mục "Bệnh án", ấn "+ Thêm hồ sơ" -> chọn "📷 Quét AI OCR" để chụp giấy khám bệnh/đơn thuốc. AI tự bóc tách nơi khám, chẩn đoán, danh sách thuốc và tự động kiểm tra Tương tác thuốc nguy hiểm.',
      },
      {
        title: 'Lộ trình Điều trị 4 buổi',
        desc: 'Chuyển sang tab con "💊 Lộ trình" để quản lý phác đồ điều trị dài ngày theo 4 buổi (Sáng, Trưa, Chiều, Tối) và chấm tuân thủ từng liều thuốc.',
      },
      {
        title: 'Sổ Tiêm chủng (67 mũi chuẩn Bộ Y tế)',
        desc: 'Chuyển sang tab con "💉 Tiêm chủng" để xem phác đồ vắc-xin theo độ tuổi của từng thành viên, tra cứu thông tin bệnh học và đánh dấu mũi Đã tiêm / Sắp tới / Quá hạn.',
      },
      {
        title: 'Chi phí Y tế & Thẻ BHYT số',
        desc: 'Chuyển sang tab con "💰 Chi phí & BHYT" để lưu thông tin & ảnh thẻ BHYT, ghi nhận hóa đơn viện phí (tiền khám, xét nghiệm, thuốc, BHYT chi trả) và xem biểu đồ thống kê 12 tháng.',
      },
      {
        title: 'Xuất Báo cáo QR cho Bác sĩ',
        desc: 'Ấn nút "📄 Xuất Báo Cáo Bác Sĩ (QR)" để tạo bản tổng hợp lâm sàng 30 ngày kèm mã QR cho bác sĩ quét khi đi tái khám.',
      },
    ],
  },
  {
    id: 'reminders',
    icon: '⏰',
    badge: 'Tab 4',
    title: '5. Lịch Y tế Chấm màu & Báo thức Nhắc thuốc',
    summary: 'Ma trận lịch trực quan 4 màu sự kiện và chuông báo thức y khoa thông minh.',
    color: '#D97706',
    bgColor: '#FEF3C7',
    steps: [
      {
        title: 'Ý nghĩa 4 chấm màu trên Lịch y tế',
        desc: '🟢 Chấm Xanh lá: Lịch uống thuốc hằng ngày.\n🟡 Chấm Vàng: Lịch khám / Tái khám định kỳ.\n🟣 Chấm Tím: Lịch tiêm chủng vắc-xin.\n🔴 Chấm Đỏ: Lịch xét nghiệm / Đo sinh hiệu.',
      },
      {
        title: 'Tạo lịch nhắc & Lặp lại linh hoạt',
        desc: 'Ấn "+ Thêm nhắc nhở" -> chọn loại nhắc nhở, khung giờ (có thể thêm nhiều cữ trong ngày) và tần suất lặp (Hằng ngày, Hàng tuần, Tùy chọn thứ).',
      },
      {
        title: 'Xác nhận Tuân thủ & Báo thức Y tế',
        desc: 'Khi đến giờ, ứng dụng đổ chuông báo thức y tế và gửi thông báo ra màn hình chính. Bạn có thể ấn "✅ Đã uống / Hoàn thành", "⏰ Báo lại sau 10 phút" hoặc "Bỏ qua". Tỷ lệ tuân thủ sẽ được tính vào Điểm sức khỏe gia đình.',
      },
      {
        title: 'Vuốt để Hoàn thành nhanh',
        desc: 'Trên danh sách nhắc nhở hàng ngày, vuốt từ phải sang hết bên trái để đánh dấu hoàn thành nhanh chóng.',
      },
    ],
  },
  {
    id: 'ai',
    icon: '🤖',
    badge: 'Tab 5',
    title: '6. Trợ lý Bác sĩ AI 4.0 (RAG & Cận lâm sàng)',
    summary: 'Hỏi đáp y khoa cá nhân hóa theo hồ sơ bệnh lý của từng thành viên.',
    color: '#0D9488',
    bgColor: '#CCFBF1',
    steps: [
      {
        title: 'Tư vấn y khoa có ngữ cảnh (RAG)',
        desc: 'Đặt câu hỏi về triệu chứng, chế độ dinh dưỡng, cách dùng thuốc hoặc chỉ số xét nghiệm (men gan ALT/AST, mỡ máu, HbA1c...). AI tự động đối chiếu với bệnh nền và dị ứng của thành viên đang chọn.',
      },
      {
        title: 'Đính kèm ảnh Xét nghiệm / Đơn thuốc trong Chat',
        desc: 'Ấn biểu tượng "📷" cạnh ô nhập tin nhắn để gửi ảnh phiếu xét nghiệm hoặc toa thuốc cho Bác sĩ AI giải thích chi tiết từng chỉ số.',
      },
      {
        title: 'Nghe đọc giọng nói (Text-to-Speech)',
        desc: 'Ấn nút "🔊 Nghe đọc" dưới mỗi câu trả lời của Bác sĩ AI để phát âm thanh cho Ông/Bà nghe dễ dàng.',
      },
    ],
    tips: 'Lưu ý: Trợ lý AI được trang bị hàng rào bảo vệ y khoa (Medical Guardrail) — chỉ trả lời các vấn đề sức khỏe/y tế và luôn kèm khuyến cáo tham khảo ý kiến Bác sĩ chuyên khoa.',
  },
  {
    id: 'profile',
    icon: '👤',
    badge: 'Tab 6',
    title: '7. Hồ sơ Cá nhân, Cài đặt & Chế độ Người cao tuổi',
    summary: 'Tùy chỉnh giao diện chữ lớn (+30%) cho Ông/Bà và bảo mật tài khoản.',
    color: '#4F46E5',
    bgColor: '#E0E7FF',
    steps: [
      {
        title: 'Chế độ Người cao tuổi (Senior Mode)',
        desc: 'Tại tab "Cá nhân", bật công tắc "👵 Chế độ người cao tuổi" để phóng to toàn bộ cỡ chữ lên +30%, tăng độ tương phản và kích thước nút bấm giúp Ông/Bà dễ đọc.',
      },
      {
        title: 'Chế độ Nền tối (Dark Mode)',
        desc: 'Bật công tắc "🌙 Giao diện tối" để dịu mắt khi sử dụng vào ban đêm và tiết kiệm pin.',
      },
      {
        title: 'Cập nhật Hồ sơ Y tế Gốc',
        desc: 'Cập nhật Nhóm máu (A+, O+, B+...), Chiều cao, Cân nặng, Tiền sử dị ứng và Bệnh lý nền để AI và Thẻ cấp cứu SOS sử dụng chính xác.',
      },
    ],
  },
];

