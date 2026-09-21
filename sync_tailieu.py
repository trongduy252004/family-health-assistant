# -*- coding: utf-8 -*-
import os

content = """LỜI MỞ ĐẦU

1. Tổng quan tình hình nghiên cứu thuộc lĩnh vực của đề tài
Công nghệ số đang phát triển mạnh mẽ và tác động sâu rộng đến mọi mặt của đời sống kinh tế - xã hội trên toàn cầu. Những thay đổi mang tính cách mạng về khoa học và công nghệ số đã làm xuất hiện các mô hình mới trong quản lý, sản xuất và cung cấp dịch vụ, đồng thời đặt ra yêu cầu chuyển đổi số mạnh mẽ ở nhiều lĩnh vực, đặc biệt là ngành y tế.
Trong những năm gần đây, cùng với xu hướng Y học 4.0, các giải pháp y tế số và hồ sơ sức khỏe điện tử đã có sự phát triển đáng kể nhằm nâng cao chất lượng chăm sóc sức khỏe, hỗ trợ quản lý dữ liệu bệnh án và tăng khả năng tiếp cận dịch vụ y tế của người dân. Trên thế giới, nhiều nền tảng sức khỏe số đã được triển khai rộng rãi, tiêu biểu như Apple Health [1] và Ada Health [4]. Trong đó, Apple Health đóng vai trò là giải pháp trung tâm hỗ trợ tổng hợp, lưu trữ dữ liệu chỉ số sinh hiệu và theo dõi thể chất cá nhân tự động thông qua hệ sinh thái thiết bị thông minh. Bên cạnh đó, Ada Health lại nổi bật với khả năng hỗ trợ đánh giá triệu chứng chuyên sâu và cung cấp thông tin tư vấn sức khỏe ban đầu dựa trên trí tuệ nhân tạo. Tuy nhiên, các hệ thống này chủ yếu tập trung vào nhu cầu theo dõi sức khỏe của từng cá nhân, trong khi bài toán quản lý hồ sơ sức khỏe tập trung cho nhiều thành viên trong cùng một hộ gia đình vẫn còn nhiều thách thức cần được nghiên cứu và phát triển.
Tại Việt Nam, các nền tảng số đang dần khẳng định vai trò quan trọng trong hệ thống chăm sóc sức khỏe cộng đồng. Tiêu biểu như ứng dụng Sổ Sức khỏe điện tử [6] do Bộ Y tế chủ trì phát triển, giúp người dân theo dõi lịch sử tiêm chủng, tra cứu thông tin khám chữa bệnh cá nhân và kết nối dữ liệu y tế quốc gia. Bên cạnh đó, nền tảng Medpro [5] tập trung tối ưu hóa trải nghiệm khách hàng thông qua tính năng đặt lịch khám bệnh trực tuyến theo hẹn tại nhiều bệnh viện lớn, thanh toán viện phí từ xa và nhận kết quả xét nghiệm qua ứng dụng. Bên cạnh đó, trong lĩnh vực xử lý ngôn ngữ tự nhiên y tế, công trình “ViHealthBERT: Pre-trained Language Models for Vietnamese in Health Text Mining” [2] đã giới thiệu mô hình ngôn ngữ tiền huấn luyện chuyên ngành đầu tiên dành cho lĩnh vực y tế tiếng Việt. Kết quả nghiên cứu cho thấy mô hình đạt hiệu quả cao trên các tác vụ xử lý ngôn ngữ tự nhiên trong lĩnh vực y tế, đồng thời cung cấp các bộ dữ liệu phục vụ cho bài toán xác định nghĩa từ viết tắt y khoa trong ngữ cảnh (Acronym Disambiguation) và tóm tắt câu hỏi thường gặp trong lĩnh vực y tế (FAQ Summarization). Tuy nhiên, nghiên cứu này tập trung vào xây dựng và đánh giá mô hình ngôn ngữ chuyên ngành, chưa hướng tới việc phát triển hệ thống hội thoại tích hợp cơ chế Retrieval-Augmented Generation (RAG) trên dữ liệu hồ sơ sức khỏe của người dùng. Kỹ thuật Retrieval-Augmented Generation (RAG) [3] được đề xuất nhằm kết hợp khả năng truy xuất tri thức từ nguồn dữ liệu bên ngoài với khả năng sinh ngôn ngữ tự nhiên của mô hình ngôn ngữ lớn, từ đó nâng cao độ chính xác, khả năng cập nhật và tính tin cậy của câu trả lời do AI tạo ra.
Xuất phát từ những hạn chế của các giải pháp hiện có và nhu cầu quản lý sức khỏe hộ gia đình ngày càng tăng, đề tài “Ứng dụng quản lý sức khỏe gia đình tích hợp trợ lý AI” được thực hiện nhằm xây dựng nền tảng quản lý hồ sơ y tế tập trung cho toàn bộ thành viên trong gia đình theo mô hình phân quyền chặt chẽ giữa Chủ hộ, Phó chủ hộ và Thành viên gia đình. Đồng thời, hệ thống tích hợp Trợ lý AI thế hệ mới (OpenAI GPT-4.0 / Gemini Multimodal Vision kết hợp RAG) đóng vai trò là một tác nhân thông minh chủ động giám sát sức khỏe, hỗ trợ đọc hiểu đơn thuốc qua thị giác máy tính, giải thích kết quả xét nghiệm bằng tiếng Việt và tự động phát cảnh báo khẩn cấp khi các chỉ số sinh hiệu vượt ngưỡng an toàn chuẩn WHO.

2. Ý nghĩa khoa học và thực tiễn của đề tài
- Ý nghĩa khoa học: Đề tài đóng góp vào việc nghiên cứu và thực nghiệm mô hình truy xuất tăng cường phát sinh (RAG) kết hợp mô hình ngôn ngữ lớn đa phương thức (GPT-4.0 / Gemini Multimodal LLM) để xử lý dữ liệu y tế tiếng Việt phi cấu trúc, bóc tách ký tự quang học (OCR) từ chứng từ y tế thực tế, giúp giảm thiểu hiện tượng ảo giác (hallucination) của AI trong lĩnh vực chăm sóc sức khỏe. Bên cạnh đó, đề tài đề xuất mô hình phân quyền dữ liệu sức khỏe hộ gia đình đa thế hệ theo hướng tập trung, hỗ trợ lưu trữ và khai thác dữ liệu y tế hiệu quả.
- Ý nghĩa thực tiễn: Đề tài mang lại giải pháp ứng dụng di động trực quan giúp các hộ gia đình số hóa toàn diện việc theo dõi sức khỏe, hỗ trợ người chăm sóc quản lý hồ sơ bệnh án, lịch khám bệnh, lịch tiêm chủng, chi phí khám chữa bệnh và các chỉ số sức khỏe của người thân. Đồng thời, Trợ lý AI chủ động (AIAssistantBubble) giúp phát hiện sớm nguy cơ y khoa và hỗ trợ người dùng tiếp cận kiến thức y tế chính thống dễ dàng hơn, góp phần nâng cao chất lượng chăm sóc sức khỏe chủ động tại gia đình.

================================================================================
CHƯƠNG 1: GIỚI THIỆU TỔNG QUAN VÀ MÔ TẢ YÊU CẦU ĐỀ TÀI
================================================================================

1.1 Tổng quan
Trước sự bùng nổ của các giải pháp công nghệ số, hoạt động theo dõi và chăm sóc sức khỏe của đa số gia đình Việt Nam vẫn phụ thuộc nặng nề vào các phương thức truyền thống như sổ khám bệnh bản cứng, sổ tiêm chủng giấy hay việc ghi nhớ mang tính cảm tính của từng cá nhân. Thực trạng này tạo ra nhiều bất cập nghiêm trọng trong quản lý dữ liệu y tế: hồ sơ bệnh án dễ bị rách hỏng, thất lạc qua thời gian; thông tin tiền sử bệnh lý hay lịch sử dùng thuốc không được lưu trữ hệ thống, gây khó khăn cho bác sĩ trong các lần thăm khám tiếp theo. Đặc biệt, đối với các đối tượng cần theo dõi đặc biệt như người cao tuổi hay trẻ nhỏ, việc quản lý thủ công thường xuyên dẫn đến tình trạng bỏ quên lịch tái khám, uống thuốc không đúng liều lượng hoặc thất bại trong việc ghi nhận liên tục các chỉ số sinh hiệu quan trọng như huyết áp, đường huyết, nhịp tim, nồng độ oxy trong máu (SpO2). Khi các chỉ số biến động bất thường nhưng không được phát hiện kịp thời, nguy cơ xảy ra biến chứng y khoa nguy hiểm là rất cao.

Mặc dù thị trường đã xuất hiện một số giải pháp công nghệ y tế, phần lớn các ứng dụng hiện hành mới chỉ dừng lại ở việc phục vụ nhu cầu cá nhân hóa riêng lẻ hoặc giải quyết các thủ tục hành chính đơn thuần như đặt lịch hẹn khám tại bệnh viện. Tình trạng thiếu hụt một hệ sinh thái kết nối chung khiến việc chia sẻ dữ liệu và chăm sóc lẫn nhau giữa các thế hệ trong cùng một hộ gia đình gặp nhiều rào cản. Người trẻ bận rộn khó có thể nắm bắt chính xác diễn biến sức khỏe của cha mẹ già hay con trẻ, dẫn đến sự rời rạc, thiếu đồng bộ trong công tác chăm sóc sức khỏe toàn diện cho gia đình.

Nhằm giải quyết triệt để những bất cập trên, hệ thống "Ứng dụng quản lý sức khỏe gia đình tích hợp trợ lý AI" được nghiên cứu và phát triển như một giải pháp toàn diện, đóng vai trò là kho lưu trữ và trung tâm điều phối dữ liệu y tế số hóa cho toàn bộ thành viên trong hộ gia đình. Nền tảng di động này cho phép quản lý tập trung toàn bộ lịch sử y tế bao gồm: hồ sơ khám chữa bệnh, đơn thuốc điện tử, lịch tiêm phòng, nhật ký chỉ số sinh hiệu, bảo hiểm y tế và chi phí y tế phát sinh. Điểm đột phá của hệ thống nằm ở việc tích hợp Trợ lý AI thế hệ mới (OpenAI GPT-4.0 / Gemini Multimodal kết hợp RAG) thông minh. Không chỉ dừng lại ở mức lưu trữ thụ động, Trợ lý AI 4.0 đóng vai trò như một chuyên gia tư vấn đồng hành: hỗ trợ bóc tách quang học OCR đơn thuốc và bệnh án bằng thị giác máy tính, giải thích các thuật ngữ y khoa phức tạp trong kết quả xét nghiệm, chủ động phân tích xu hướng diễn biến sức khỏe theo thời gian, đồng thời đưa ra các cảnh báo sớm thông qua Bong bóng Trợ lý AI (AIAssistantBubble) hiển thị trực tiếp trên giao diện khi phát hiện chỉ số bất thường. Nhờ đó, người chăm sóc chính trong gia đình có thể chủ động theo dõi, nhận thông báo nhắc nhở lịch uống thuốc hay tái khám cho các thành viên khác, góp phần tối ưu hóa quy trình chăm sóc, nâng cao chất lượng cuộc sống và hướng tới mô hình quản lý sức khỏe chủ động, kết nối liên thế hệ trong kỷ nguyên số.

1.2 Mục tiêu đề tài
- Khảo sát và phân tích nhu cầu thực tế của người dùng về việc theo dõi, quản lý sức khỏe trong phạm vi hộ gia đình đa thế hệ.
- Xây dựng mô hình cơ sở dữ liệu quan hệ kết hợp phân quyền quản lý chặt chẽ giữa 03 tác nhân người dùng (Chủ hộ, Phó chủ hộ, Thành viên) đối với hồ sơ y tế, chỉ số sinh hiệu, lịch tiêm chủng, bảo hiểm và chi phí khám chữa bệnh.
- Phát triển ứng dụng di động đa nền tảng với giao diện trực quan, hỗ trợ số hóa tự động dữ liệu bằng hình ảnh, bộ chọn lịch CalendarPicker, bộ chọn giờ bánh xe Wheel Time Picker, nhắc lịch uống thuốc offline/online và gửi cảnh báo tự động theo chuẩn WHO.
- Tích hợp Trợ lý Trí tuệ nhân tạo thế hệ 4.0 (OpenAI GPT-4.0 / Gemini Multimodal Vision) ứng dụng kỹ thuật RAG trên cơ sở tri thức y khoa chuẩn để tư vấn triệu chứng, bóc tách đơn thuốc, giải thích kết quả xét nghiệm và tóm tắt lịch sử bệnh án bằng tiếng Việt chuẩn xác.
- Kiểm thử và đánh giá toàn diện các tính năng của ứng dụng trên dữ liệu thực nghiệm.

1.3 Phạm vi đề tài
Đối tượng người dùng và tác nhân hệ thống:
- Nhóm tác nhân con người (Human Actors): Gồm 03 tác nhân chính trong hộ gia đình đa thế hệ: Chủ hộ, Phó chủ hộ và Thành viên gia đình.
- Nhóm tác nhân hệ thống thông minh (System/AI Actor): Trợ lý AI Y tế (AI Assistant Agent) đóng vai trò là một tác nhân chủ động thực hiện các nhiệm vụ tự động hóa như giám sát chỉ số sinh hiệu theo thời gian thực, kích hoạt cảnh báo nguy cấp theo ngưỡng WHO, bóc tách OCR chứng từ y tế, kiểm tra tương tác thuốc và hỗ trợ hỏi đáp y khoa thông minh.

Công cụ và Công nghệ sử dụng:
- React Native + Expo SDK + TypeScript: Xây dựng giao diện ứng dụng di động chạy đồng thời trên hai nền tảng Android và iOS cho người dùng cuối, hỗ trợ Responsive Web phục vụ thử nghiệm linh hoạt.
- Node.js (Express Framework, TypeScript): Xây dựng hệ thống Backend RESTful API chuẩn kiến trúc 3 lớp xử lý toàn bộ logic nghiệp vụ, tính toán chỉ số và xác thực dữ liệu.
- PostgreSQL: Cơ sở dữ liệu quan hệ lưu trữ dữ liệu thông tin tài khoản, gia đình, thành viên, hồ sơ sức khỏe, bệnh án, đơn thuốc, lịch khám, tiêm chủng, xét nghiệm, chỉ số sinh hiệu, bảo hiểm y tế và chi phí khám chữa bệnh.
- ChromaDB / Local Vector Knowledge Base: Cơ sở dữ liệu vector lưu trữ và đánh chỉ mục ngữ nghĩa tài liệu y khoa chuẩn của WHO và Bộ Y Tế phục vụ cho module RAG.
- JWT + bcrypt: Sử dụng để xác thực người dùng không trạng thái (Stateless), quản lý phiên đăng nhập và mã hóa mật khẩu an toàn chống tấn công giải mã.
- Expo Notifications & Notification Center: Cung cấp cơ chế gửi thông báo cục bộ (nhắc lịch uống thuốc offline) và thông báo đẩy từ xa (cảnh báo chỉ số vượt ngưỡng tức thời) đến thiết bị di động, tích hợp Modal quản lý trung tâm thông báo (NotificationModal).
- OpenAI API / Google Gemini API: Cung cấp mô hình ngôn ngữ lớn thế hệ 4.0 xử lý hội thoại tư vấn y tế, phân tích xu hướng và tóm tắt hồ sơ bệnh án chuẩn xác.
- Multimodal Vision API: Trích xuất văn bản và bóc tách thông tin từ ảnh chụp đơn thuốc, bệnh án, phiếu xét nghiệm thành dữ liệu có cấu trúc JSON kèm màn hình rà soát xem trước (Preview Modal).
- Railway: Triển khai Backend Node.js/Express dưới dạng dịch vụ cloud, cung cấp RESTful API thông qua giao thức bảo mật HTTPS.
- Docker + Docker Compose: Container hóa Backend, PostgreSQL và ChromaDB, đảm bảo môi trường triển khai thống nhất và thuận tiện cho cấu hình hệ thống.
- Expo EAS: Xây dựng và đóng gói ứng dụng React Native cho Android (.apk) và iOS (.ipa).

Thuật toán áp dụng:
- Thuật toán tìm kiếm tương đồng vector (Cosine Similarity): Ứng dụng trong module RAG nhằm truy xuất chính xác các tài liệu y khoa và dữ liệu bệnh án tương thích với câu hỏi của người dùng [3].
- Thuật toán so khớp ngưỡng động (Rule-based Dynamic Threshold Filtering): So sánh các chỉ số sinh hiệu nhập vào với ngưỡng định mức chuẩn y khoa của WHO và Hội Tim mạch học Việt Nam theo độ tuổi để kích hoạt thông báo cảnh báo tức thì.
- Thuật toán tính chỉ số khối cơ thể (BMI): Tự động tính toán tỷ lệ thể trạng dựa trên chiều cao và cân nặng, phân loại mức độ dinh dưỡng theo thang chuẩn WHO.

1.4 Mô tả yêu cầu
Hệ thống "Ứng dụng quản lý sức khỏe gia đình tích hợp trợ lý AI" là nền tảng ứng dụng di động hướng tới đối tượng người dùng hộ gia đình đa thế hệ. Hệ thống tập trung giải quyết bài toán số hóa toàn diện dữ liệu y tế cá nhân, tự động hóa quy trình chăm sóc sức khỏe tại nhà và hỗ trợ ra quyết định thông qua trợ lý trí tuệ nhân tạo.

Hệ thống xác định 04 tác nhân (Actors) tương tác trong hệ sinh thái:
1. Chủ hộ (Family Owner): Là người dùng khởi tạo không gian nhóm gia đình và nắm quyền quản trị tối cao trong hệ thống. Chủ hộ chịu trách nhiệm thiết lập nhóm, phân quyền vai trò chỉ định hoặc bãi nhiệm Phó chủ hộ, chỉnh sửa thông tin thành viên, xóa thành viên thông thường, chuyển nhượng quyền chủ hộ hoặc giải tán nhóm gia đình. Đồng thời, Chủ hộ có toàn quyền quản lý hồ sơ khám chữa bệnh, thiết lập lịch uống thuốc, theo dõi chỉ số sinh hiệu và thống kê chi phí y tế cho bản thân cũng như tạo lập, giám sát dữ liệu thay cho các thành viên phụ thuộc như người cao tuổi, trẻ em hoặc người không có điện thoại thông minh.
2. Phó chủ hộ (Co-host / Caregiver): Là thành viên được Chủ hộ chỉ định nhằm chia sẻ công việc chăm sóc sức khỏe các thành viên. Phó chủ hộ có quyền tạo mới, chỉnh sửa thông tin thành viên phụ thuộc, theo dõi hồ sơ khám chữa bệnh, danh mục đơn thuốc, lịch nhắc nhở và cập nhật chỉ số sinh hiệu cho các thành viên khác trong nhóm. Về mặt quản trị, Phó chủ hộ được phép sinh mã QR mời thành viên, gỡ bỏ thành viên thông thường ra khỏi nhóm, nhưng không có quyền phân chia vai trò, không thể xóa Chủ hộ hay Phó chủ hộ khác, không thể chuyển giao quyền chủ hộ và không có quyền giải tán nhóm.
3. Thành viên gia đình (Family Member): Là người dùng tham gia vào nhóm gia đình thông qua mã mời hoặc quét mã QR. Tác nhân này có quyền tự quản lý hồ sơ khám chữa bệnh cá nhân, tự ghi nhận chỉ số sinh hiệu hàng ngày của bản thân, nhận thông báo nhắc nhở y tế cá nhân, chỉnh sửa thông tin hiển thị của chính mình, tự do rời nhóm và trực tiếp tương tác hỏi đáp với Trợ lý AI. Thành viên không được can thiệp vào dữ liệu y tế của người khác.
4. Trợ lý AI Y tế (Tác nhân Hệ thống / AI Assistant Agent): Là tác nhân thông minh tự động đóng vai trò giám sát chủ động và điều phối hỗ trợ y tế. Tác nhân này tự động lắng nghe và phân tích các luồng dữ liệu sinh hiệu mới nhập vào; tự động đối soát với thuật toán ngưỡng WHO để kích hoạt Bong bóng Trợ lý AI (AIAssistantBubble) và Banner cảnh báo khẩn cấp SOS trên màn hình chính; tự động bóc tách thị giác OCR từ ảnh đơn thuốc để gợi ý lịch uống thuốc; tự động kiểm tra tương tác thuốc (Drug-Drug Interaction); tính điểm sức khỏe gia đình và kết nối cơ sở tri thức RAG để giải đáp thắc mắc y khoa cho các thành viên.

Sau khi nghiên cứu và phân tích vai trò của từng tác nhân, hệ thống đã xác định được ma trận chức năng tổng quát dành cho các đối tượng, thể hiện chi tiết tại Bảng 1.1.

-------------------------------------------------------------------------------------------------------------
BẢNG 1.1: BẢNG TƯƠNG QUAN NGƯỜI DÙNG VÀ CHỨC NĂNG (PHÂN RÕ 3 TÁC NHÂN NGƯỜI DÙNG & TÁC NHÂN AI)
-------------------------------------------------------------------------------------------------------------
*Ký hiệu: 
 [X] : Có quyền thực hiện / Kích hoạt
 [-] : Không có quyền thực hiện
 [T] : Tác nhân AI thực hiện tự động / Phối hợp thông minh

STT | Tên chức năng chi tiết                               | Chủ hộ | Phó chủ hộ | Thành viên | Trợ lý AI (Hệ thống)
----+-----------------------------------------------------+--------+------------+------------+---------------------
    | PHÂN HỆ 1: XÁC THỰC VÀ QUẢN LÝ TÀI KHOẢN            |        |            |            |                     
1   | Đăng ký tài khoản (xác thực OTP 6 số đếm ngược 60s) |   X    |     X      |     X      |          -          
2   | Đăng nhập (Email/Số điện thoại, bảo mật JWT)        |   X    |     X      |     X      |          -          
3   | Quản lý thông tin hồ sơ sức khỏe cá nhân            |   X    |     X      |     X      |          -          
4   | Đổi mật khẩu (xác thực mật khẩu cũ + mã hóa bcrypt) |   X    |     X      |     X      |          -          
5   | Khôi phục mật khẩu (OTP dùng một lần)               |   X    |     X      |     X      |          -          
6   | Chuyển đổi giao diện người cao tuổi (Senior Mode)   |   X    |     X      |     X      |          -          
----+-----------------------------------------------------+--------+------------+------------+---------------------
    | PHÂN HỆ 2: QUẢN LÝ NHÓM GIA ĐÌNH                    |        |            |            |                     
7   | Khởi tạo không gian nhóm gia đình                   |   X    |     -      |     -      |          -          
8   | Tạo hồ sơ thành viên phụ thuộc (trẻ em, người già)  |   X    |     X      |     -      |          -          
9   | Chỉnh sửa thông tin thành viên trong nhóm gia đình  |   X    |     X      |     X*     |          -          
10  | Sinh mã QR định danh và chuỗi mã mời tham gia nhóm  |   X    |     X      |     -      |          -          
11  | Quét mã QR camera / Nhập mã tham gia nhóm           |   -    |     -      |     X      |          -          
12  | Phân quyền thành viên (Chỉ định/Bãi nhiệm Phó chủ)  |   X    |     -      |     -      |          -          
13  | Xóa thành viên ra khỏi nhóm gia đình                |   X    |     X**    |     -      |          -          
14  | Giải tán không gian nhóm gia đình                   |   X    |     -      |     -      |          -          
15  | Rời nhóm (Chủ hộ kèm chuyển giao quyền lực)         |   X    |     X      |     X      |          -          
----+-----------------------------------------------------+--------+------------+------------+---------------------
    | PHÂN HỆ 3: HỒ SƠ KHÁM CHỮA BỆNH VÀ ĐƠN THUỐC        |        |            |            |                     
16  | Quản lý hồ sơ khám bệnh của bản thân                |   X    |     X      |     X      |          -          
17  | Quản lý hồ sơ khám bệnh của thành viên khác         |   X    |     X      |     -      |          -          
18  | Số hóa đơn thuốc bằng AI Vision (Preview bóc tách)  |   X    |     X      |     X*     |          T          
19  | Quản lý danh mục đơn thuốc điều trị theo 4 buổi     |   X    |     X      |     X*     |          -          
20  | Cảnh báo tương tác thuốc tự động (Drug Interaction) |   X    |     X      |     X      |          T          
21  | Tra cứu, lọc lịch sử khám chữa bệnh đa tiêu chí     |   X    |     X      |     X*     |          -          
----+-----------------------------------------------------+--------+------------+------------+---------------------
    | PHÂN HỆ 4: THEO DÕI CHỈ SỐ SINH HIỆU VÀ CẢNH BÁO    |        |            |            |                     
22  | Ghi nhận 5 nhóm chỉ số sinh hiệu (HA, Đường,...)    |   X    |     X      |     X*     |          -          
23  | Biểu đồ trực quan hóa xu hướng sinh hiệu chuỗi ngày |   X    |     X      |     X*     |          -          
24  | Cảnh báo chủ động thông minh & Bong bóng AI WHO     |   X    |     X      |     X      |          T          
25  | Tổng hợp điểm số sức khỏe gia đình (Health Score)   |   X    |     X      |     X      |          T          
26  | Kích hoạt cảnh báo khẩn cấp SOS và Thẻ y tế GPS     |   X    |     X      |     X      |          -          
----+-----------------------------------------------------+--------+------------+------------+---------------------
    | PHÂN HỆ 5: LỊCH Y TẾ VÀ NHẮC NHỞ THÔNG MINH         |        |            |            |                     
27  | Thiết lập lịch nhắc nhở y tế (Wheel Time Picker)    |   X    |     X      |     X*     |          T          
28  | Xem ma trận lịch y tế theo ngày/tuần/tháng          |   X    |     X      |     X*     |          -          
29  | Thông báo nhắc lịch & Xác nhận tuân thủ y lệnh      |   X    |     X      |     X      |          T          
----+-----------------------------------------------------+--------+------------+------------+---------------------
    | PHÂN HỆ 6: QUẢN LÝ CHI PHÍ Y TẾ VÀ BẢO HIỂM        |        |            |            |                     
30  | Quản lý bảo hiểm y tế (lưu ảnh thẻ BHYT 2 mặt)      |   X    |     X      |     X*     |          -          
31  | Ghi nhận chi tiết chi phí y tế (tiền khám, thuốc..) |   X    |     X      |     X*     |          -          
32  | Thống kê và trực quan hóa chi phí toàn gia đình     |   X    |     X      |     -      |          -          
33  | Xuất báo cáo y tế lâm sàng kèm mã QR bác sĩ         |   X    |     X      |     X*     |          -          
----+-----------------------------------------------------+--------+------------+------------+---------------------
    | PHÂN HỆ 7: TRỢ LÝ AI Y TẾ THẾ HỆ 4.0               |        |            |            |                     
34  | Trò chuyện hỏi - đáp y tế thông minh (GPT-4.0 RAG)  |   X    |     X      |     X      |          T          
35  | Sàng lọc triệu chứng lâm sàng (Smart Symptom Triage)|   X    |     X      |     X      |          T          
36  | Tương tác nhập liệu bằng giọng nói (Voice AI)       |   X    |     X      |     X      |          T          
37  | Phân tích kết quả xét nghiệm cận lâm sàng (ALT,..)  |   X    |     X      |     X      |          T          
38  | Tóm tắt lịch sử bệnh án phục vụ tái khám            |   X    |     X      |     X      |          T          
39  | Phân tích xu hướng sức khỏe đa biến bằng AI 4.0     |   X    |     X      |     X      |          T          
-------------------------------------------------------------------------------------------------------------
*Ghi chú bổ sung cho Bảng 1.1:
- [X*]: Thành viên thông thường chỉ có quyền chỉnh sửa/thao tác trên hồ sơ và dữ liệu thuộc quyền sở hữu của chính mình.
- [X**]: Phó chủ hộ chỉ được xóa thành viên thông thường, không thể xóa Chủ hộ hay Phó chủ hộ khác.
- [T]: Đánh dấu các chức năng do Tác nhân Trợ lý AI thực hiện tự động hoặc phối hợp phân tích thông minh cùng người dùng.

1.4.1 Phân hệ xác thực và quản lý tài khoản
- Đăng ký tài khoản: Người dùng cung cấp các thông tin cơ bản gồm Họ và tên, email hoặc số điện thoại, mật khẩu và xác nhận lại mật khẩu. Hệ thống tự động sinh mã xác thực OTP 6 chữ số gửi qua email/SMS. Giao diện trang bị Modal nhập OTP chuyên biệt với bộ đếm ngược thời gian thực 60 giây và tùy chọn gửi lại mã. Sau khi xác thực OTP thành công, hệ thống điều hướng người dùng về trang đăng nhập.
- Đăng nhập: Người dùng nhập số điện thoại hoặc email đã đăng ký cùng mật khẩu. Hệ thống xác thực danh tính, cấp phát mã phiên làm việc JWT (JSON Web Token) được lưu trữ bảo mật trên thiết bị, sau đó chuyển sang màn hình tổng quan Dashboard.
- Quản lý thông tin cá nhân: Cho phép người dùng theo dõi và cập nhật toàn diện hồ sơ sức khỏe: Ngày sinh, giới tính, nhóm máu (A, B, AB, O), chiều cao, cân nặng, tiền sử dị ứng thuốc/thực phẩm, bệnh lý nền mãn tính và thông tin thẻ bảo hiểm y tế.
- Đổi mật khẩu: Áp dụng khi người dùng đang ở trạng thái đã đăng nhập vào hệ thống. Chức năng yêu cầu người dùng nhập mật khẩu hiện tại để xác thực tính chính danh, sau đó nhập mật khẩu mới và xác nhận mật khẩu mới. Hệ thống kiểm tra độ phức tạp của mật khẩu trước khi tiến hành mã hóa một chiều an toàn bằng thuật toán bcrypt và lưu trữ vào cơ sở dữ liệu.
- Khôi phục mật khẩu: Áp dụng khi người dùng quên mật khẩu tại màn hình đăng nhập. Người dùng nhập số điện thoại hoặc email đăng ký tài khoản. Hệ thống kiểm tra danh tính và gửi mã xác thực OTP 6 chữ số dùng một lần có giới hạn thời gian. Sau khi nhập chính xác mã OTP, hệ thống cấp quyền cho người dùng thiết lập lại mật khẩu mới mà không cần xác thực mật khẩu cũ, sau đó điều hướng người dùng đăng nhập lại bằng thông tin mới.
- Đăng xuất an toàn: Trang bị Modal xác nhận đăng xuất chuyên nghiệp. Khi người dùng xác nhận, hệ thống xóa sạch JWT token khỏi bộ nhớ thiết bị để ngăn ngừa truy cập trái phép.
- Chế độ Người cao tuổi (Senior Mode Accessibility): Tích hợp công tắc chuyển đổi giao diện 1-chạm giúp tự động phóng to phông chữ hiển thị (+30%), tăng độ tương phản màu sắc và phóng to kích thước các nút bấm giúp người cao tuổi mắt kém hoặc người suy giảm thị lực thao tác dễ dàng, chính xác.

1.4.2 Phân hệ quản lý nhóm gia đình
- Khởi tạo nhóm gia đình: Khi đã có tài khoản, Chủ hộ thiết lập nhóm gia đình, đặt tên không gian gia đình (ví dụ: "Gia đình Kiểu Mẫu"), tạo lập nhóm và tự động trở thành Chủ hộ quản trị không gian chung.
- Tạo hồ sơ thành viên phụ thuộc: Cho phép Chủ hộ hoặc Phó chủ hộ trực tiếp tạo hồ sơ ảo cho người phụ thuộc (trẻ nhỏ, người lớn tuổi không có smartphone) để chủ động quản lý bệnh án và theo dõi chỉ số thay cho họ. Hệ thống yêu cầu điền họ tên, giới tính và mối quan hệ gia đình.
- Chỉnh sửa thông tin thành viên: Cho phép Chủ hộ và Phó chủ hộ cập nhật, chỉnh sửa tên hiển thị và mối quan hệ gia đình của các thành viên trong nhóm thông qua nút thao tác chuyên biệt (biểu tượng cây bút chì). Thành viên thông thường cũng có quyền tự chỉnh sửa tên hiển thị của chính mình.
- Sinh mã QR mời thành viên: Hệ thống tự động tạo mã định danh duy nhất (Invite Code gồm 6 ký tự) và sinh mã QR đồ họa tương ứng cho từng nhóm gia đình. Người dùng khác có thể quét mã QR này hoặc nhập chuỗi mã mời để tham gia nhóm nhanh chóng.
- Quét mã QR tham gia nhóm: Tích hợp trực tiếp camera trên thiết bị di động cho phép người dùng quét mã QR lời mời của nhóm gia đình hoặc nhập mã mời bằng tay. Hệ thống tự động xác thực mã và kết nạp tài khoản vào danh sách thành viên ngay lập tức.
- Phân quyền: Chủ hộ có toàn quyền chỉ định vai trò trong gia đình bao gồm bổ nhiệm Phó chủ hộ để chia sẻ công việc chăm sóc, hoặc bãi nhiệm Phó chủ hộ trở về thành viên thông thường. Phó chủ hộ có quyền tạo/sửa thông tin hồ sơ và xóa thành viên thường, nhưng không được phép phân quyền cho người khác hoặc giải tán nhóm.
- Xóa thành viên: Chủ hộ hoặc Phó chủ hộ có quyền gỡ bỏ thành viên thông thường ra khỏi nhóm gia đình. Phó chủ hộ tuyệt đối không được xóa Chủ hộ hoặc Phó chủ hộ khác. Tài khoản Chủ hộ không thể tự xóa chính mình theo phương thức này.
- Giải tán nhóm: Trong trường hợp muốn chấm dứt hoạt động của nhóm gia đình, duy nhất Chủ hộ có quyền kích hoạt thao tác giải tán. Hành động này sẽ hủy liên kết toàn bộ thành viên và xóa dữ liệu nhóm khỏi hệ thống.
- Rời nhóm: Bất kỳ thành viên nào cũng có quyền rời nhóm. Tuy nhiên, để tránh tình trạng "nhóm gia đình mồ côi", nếu Chủ hộ muốn rời nhóm thì bắt buộc phải thực hiện thủ tục chuyển giao quyền Chủ hộ cho một thành viên trưởng thành khác trước khi rời khỏi nhóm.

1.4.3 Phân hệ quản lý hồ sơ khám chữa bệnh và đơn thuốc
- Thanh chọn thành viên (MemberSelectorBar): Tích hợp thanh trượt chọn nhanh hồ sơ thành viên ở đầu màn hình, giúp Chủ hộ và Phó chủ hộ chuyển đổi qua lại giữa các thành viên (bản thân, con nhỏ, cha mẹ già) để theo dõi hồ sơ điều trị riêng biệt.
- Quản lý hồ sơ khám bệnh của bản thân: Cung cấp giao diện trực quan cho phép người dùng theo dõi danh sách lịch sử thăm khám y tế hoặc khởi tạo một đợt khám bệnh mới theo 02 phương thức: Nhập liệu thủ công hoặc Số hóa tự động qua ảnh bằng AI Vision có màn hình rà soát xem trước (Preview Modal).
- Quản lý hồ sơ khám bệnh của thành viên khác: Cấp quyền cho Chủ hộ và Phó chủ hộ khởi tạo, chỉnh sửa hoặc theo dõi toàn bộ lịch sử thăm khám của các thành viên phụ thuộc (người cao tuổi, trẻ nhỏ) trong gia đình.
- Quản lý danh mục đơn thuốc điều trị theo 4 buổi: Cho phép bóc tách và quản lý chi tiết các loại thuốc trong mỗi đợt khám: Tên thuốc, hàm lượng, số lượng, hướng dẫn sử dụng (uống trước/sau ăn), tần suất dùng và phân bổ cụ thể theo 4 khung giờ: Sáng, Trưa, Chiều, Tối.
- Cảnh báo tương tác thuốc tự động (Drug-Drug Interaction Checker): Hệ thống tích hợp engine kiểm tra xung đột dược lý tự động (chuẩn Medisafe). Khi người dùng bổ sung đơn thuốc mới, AI tự động đối soát với danh mục các thuốc hiện có trong tủ thuốc; nếu phát hiện 2 loại thuốc có nguy cơ tương tác đối kháng hoặc tăng xuất huyết (như Aspirin kết hợp Warfarin), ứng dụng lập tức hiển thị banner cảnh báo đỏ và lời khuyên dược lâm sàng.
- Tra cứu và lọc lịch sử khám chữa bệnh: Cung cấp công cụ tìm kiếm theo từ khóa (tên bệnh viện, tên bác sĩ, lý do khám, chẩn đoán bệnh) kết hợp bộ lọc thời gian và thành viên.

1.4.4 Phân hệ theo dõi chỉ số sinh hiệu và cảnh báo
- Ghi nhận 05 nhóm chỉ số sinh hiệu chuẩn y khoa: Huyết áp, Đường huyết, Thể trạng & BMI, Thân nhiệt cơ thể, Nồng độ oxy trong máu (SpO2).
- Biểu đồ trực quan hóa xu hướng sinh hiệu: Biểu diễn chuỗi dữ liệu sinh hiệu theo dạng biểu đồ đường trực quan theo các mốc thời gian linh hoạt: 7 ngày gần nhất, 1 tháng, 3 tháng hoặc toàn bộ lịch sử.
- Cơ chế cảnh báo chủ động và Bong bóng Trợ lý AI (AIAssistantBubble): Hệ thống tích hợp thuật toán so khớp ngưỡng y khoa tiêu chuẩn của WHO. Khi phát hiện chỉ số bất thường nguy hiểm, hệ thống tự động đổi màu cảnh báo trực quan và kích hoạt Bong bóng Trợ lý AI hướng dẫn sơ cứu khẩn cấp ngay trên trang chủ.
- Tổng hợp điểm số sức khỏe gia đình (Family Health Score): Ứng dụng thuật toán chấm điểm sức khỏe toàn diện (thang điểm 100 phong cách Apple Health) tổng hợp từ: Độ ổn định sinh hiệu (40đ), Tỷ lệ tuân thủ uống thuốc đúng giờ (40đ) và Chăm sóc y tế định kỳ (20đ) kèm nhận định xu hướng của AI mỗi ngày.
- Cảnh báo khẩn cấp SOS và Thẻ y tế cấp cứu (Life360 Emergency Medical ID): Trang bị Nút nổi SOS khẩn cấp cố định; khi kích hoạt, hệ thống tự động gửi định vị GPS tọa độ thời gian thực đến điện thoại người thân, đồng thời hiển thị Thẻ Y Tế Cấp Cứu (Nhóm máu, Bệnh nền, Dị ứng, Thuốc đang dùng) và phím gọi nhanh Cấp cứu 115.

1.4.5 Phân hệ lịch y tế và nhắc nhở thông minh
- Thiết lập lịch nhắc nhở: Hỗ trợ đặt lịch: Uống thuốc, Tái khám, Đo chỉ số sinh hiệu, Tiêm chủng định kỳ.
- Bộ chọn giờ bánh xe (Wheel Time Picker): Tích hợp giao diện chọn thời gian dạng bánh xe cuộn mượt mà, trực quan như đồng hồ báo thức.
- Bộ chọn lịch ma trận (CalendarPicker): Cho phép xem và chọn ngày trực quan theo dạng lịch tháng, tuần hoặc ngày.
- Thông báo nhắc lịch & Ghi nhận tuân thủ y lệnh: Gửi thông báo nhắc lịch chính xác (offline/online) kèm nút bấm "✓ Hoàn thành (Đã uống)" hoặc "Bỏ qua" để lưu trữ tỷ lệ tuân thủ điều trị.
- Trung tâm thông báo (Notification Center): Tích hợp nút chuông và Modal quản lý thông báo (NotificationModal) xem lại lịch sử cảnh báo.

1.4.6 Phân hệ quản lý chi phí y tế và bảo hiểm
- Quản lý Bảo hiểm Y tế (BHYT): Số hóa và lưu trữ thông tin thẻ BHYT của từng thành viên gồm: Mã số thẻ, nơi đăng ký KCB ban đầu, hạn sử dụng, ảnh thẻ 2 mặt.
- Ghi nhận chi tiết chi phí y tế: Tiền công khám, chi phí xét nghiệm/cận lâm sàng, tiền mua thuốc và số tiền BHYT chi trả.
- Thống kê và trực quan hóa tài chính y tế gia đình: Tự động vẽ biểu đồ cơ cấu chi phí y tế theo tháng/năm của từng thành viên hoặc toàn bộ hộ gia đình.
- Xuất báo cáo y tế lâm sàng kèm mã QR xác thực bác sĩ (Doctor-Ready Summary): Cho phép xuất báo cáo y tế tổng hợp 30 ngày (sinh hiệu trung bình, đơn thuốc hiện hành, chẩn đoán gần nhất) kèm Mã QR định danh để bác sĩ tại bệnh viện quét điện thoại đối chiếu hồ sơ gốc nhanh chóng mà không cần cài app.

1.4.7 Phân hệ trợ lý AI Y tế thế hệ 4.0
- Trò chuyện hỏi - đáp y tế thông minh (GPT-4.0 RAG): Trò chuyện tự nhiên bằng tiếng Việt về kiến thức y khoa dựa trên cơ chế RAG đối soát cơ sở tri thức y học chuẩn.
- Sàng lọc triệu chứng lâm sàng thông minh (Smart Symptom Triage): Dẫn dắt quy trình hỏi bệnh lâm sàng tương tác (chuẩn Ada Health) qua việc chọn cơ quan đau, triệu chứng cụ thể, thời gian và mức độ; AI tự động phân cấp rủi ro 3 mức: 🔴 Khẩn cấp (gọi 115), 🟡 Khám chuyên khoa, 🟢 Tự chăm sóc tại nhà.
- Tương tác nhập liệu bằng giọng nói (Voice AI Assistant): Tích hợp công nghệ nhận diện giọng nói tiếng Việt cho phép người cao tuổi hoặc người dùng bận rộn nói trực tiếp câu hỏi hoặc chỉ số sinh hiệu vào micro mà không cần gõ bàn phím.
- Bóc tách và phân tích kết quả xét nghiệm: Tiếp nhận các chỉ số xét nghiệm cận lâm sàng (ALT/AST, Mỡ máu, Acid Uric, HbA1c,...), so sánh với khoảng tham chiếu chuẩn và đưa ra khuyến nghị chế độ ăn uống.
- Tóm tắt bệnh án: AI tự động tổng hợp lịch sử bệnh lý, các đợt khám và đơn thuốc thành đoạn tóm tắt ngắn gọn phục vụ tái khám.
- Phân tích xu hướng sức khỏe đa biến: Kết nối trực tiếp chuỗi số liệu sinh hiệu để nhận định xu hướng ổn định hay dao động của sức khỏe.
- Quy tắc an toàn y tế và Tuyên bố miễn trừ trách nhiệm (Medical Disclaimer): Luôn đính kèm khuyến cáo y khoa bắt buộc trong mọi phản hồi của Trợ lý AI.
"""

with open('tailieu.docx', 'w', encoding='utf-8') as f:
    f.write(content)

with open('tailieu.txt', 'w', encoding='utf-8') as f:
    f.write(content)

print("Synchronized tailieu.docx and tailieu.txt successfully!")
