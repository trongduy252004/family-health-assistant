# Ghi chú kiểm tra lần cuối – 10/12/2026

Kiểm tra trên máy chủ thử (cổng 5001) với cơ sở dữ liệu thử nạp mới từ seed sáng 10/12. Mã nguồn ở commit `6226350` (nhánh develop, đã push).
Không thao tác gì trên Railway.

---

## 1. Các file báo cáo khóa luận hiện có

**Bản nên dùng (mới nhất)**

| File | Ngày sửa | Ghi chú |
|---|---|---|
| `Desktop\N22_UngDungQuanLiSucKhoeGiaDinhTichHopTroLyAI_CapNhat11.docx` | 10/12 | Báo cáo chính, bản mới nhất (CapNhat10 + sửa câu thứ tự model ở mục 2.3.3; 224 trang) |
| `Desktop\N22_UngDungQuanLiSucKhoeGiaDinhTichHopTroLyAI_Slide_v2.pptx` | 07/12 | Slide mới nhất (22 slide, **viết bằng tiếng Anh**) |
| `Desktop\N22_KichBanDemo_PhanBien_v4.docx` | 10/12 | Kịch bản demo mới nhất |
| `Desktop\N22_DoiChieuChucNang_Code_AI.xlsx` | 05/12 | Bảng đối chiếu chức năng – code |
| `family-health-assistant\docs\BAN_DO_BAO_CAO_VA_MA_NGUON.md` | 08/12 | Bản đồ báo cáo ↔ mã nguồn (có link bấm tới dòng code) |
| `Desktop\report_work\fig\` | 03–08/12 | Ảnh gốc các hình trong báo cáo (use case, activity, sequence, CSDL, kiến trúc, màn hình) |

**Bản cũ (giữ để đối chiếu, không dùng nữa)**

- Báo cáo:
  - `Desktop\KLTN\N22_UngDungQuanLiSucKhoeGiaDinhTichHopTroLyAI.pdf` (22/08)
  - `Desktop\KLTN\N22_…TroLyAI.docx` và `…_HoanChinh.docx`, cùng bản trong `Downloads\…_HoanChinh_DaChinhSua.docx` (18/11, ba file cùng dung lượng)
  - `Downloads\N22_…_CapNhat2.docx` và `.pdf` (28–30/11)
  - `family-health-assistant\N22_…_CapNhat7.docx` (01/12, file này nằm trong thư mục mã nguồn và chưa được git theo dõi)
  - `Desktop\N22_…_CapNhat9.docx` (05/12) và `CapNhat10.docx` (08/12)
  - `Desktop\report_work\v9_full.docx` và `capnhat8.pdf` (03/12)
- Slide: `Desktop\N22_…_Slide.pptx` (06/12)
- Kịch bản: `Desktop\N22_KichBanDemo_PhanBien.docx` (06/12), `_v2.docx` (07/12), `_v3.docx` (09/12)

**Không thuộc khóa luận** (báo cáo thực tập doanh nghiệp):
- `Desktop\Bao_cao_thuc_tap_doanh_nghiep_Dao_Trong_Duy.docx`
- `Downloads\DaoTrongDuy_Bao_cao_thuc_tap_doanh_nghiep.docx` và `.pdf`
- `Desktop\TTDN\…`

---

## 2. Kết quả chạy lại app

**Kiểm tra tự động**

- `npm test` (bộ kiểm thử API): **33/33 đạt**.
- `tsc --noEmit` backend và mobile: không lỗi.

**Chạy lại kịch bản demo v3**

| Bước | Kết quả | Ghi chú |
|---|---|---|
| A1 Trang chủ | Đạt | Thẻ "Lịch nhắc hôm nay – Cả nhà 2/31" |
| A2 Nhóm gia đình | Đạt | 3 vai trò, 3 hồ sơ phụ thuộc, mã mời FH8888 |
| B1 Quét phiếu khám | Đạt | Điền 10 mục trong **~1,5–3 giây** (trước đây ~50 giây) |
| B2 Thuốc nhập tay | Đạt | Aspirin 08:00 đến 07/01/2027; Ibuprofen 08:00 + 20:00 đến 13/12; có banner tương tác; tự tạo nhắc tái khám |
| B3 Bỏ trống nơi khám | Đạt | "Vui lòng nhập Cơ sở y tế / Bệnh viện" |
| C1 Hoàn thành → Hoàn tác | Đạt | |
| C2 Xác nhận sớm | Đạt | "sớm hơn 8 tiếng 24 phút so với lịch (20:00)" |
| C3 Đồng bộ sang tài khoản Thành viên | Đạt | Tài khoản Duy thấy bệnh án vừa thêm (kiểm tra qua API) |
| C4 Thành viên sửa, xóa | Đạt | Sửa và xóa đều trả 403 (kiểm tra qua API) |
| D1 Giọng nói "185 trên 125, nhịp tim 98" | Đạt | Tách đúng; thẻ "Tăng huyết áp cấp cứu"; lưu ở mức Nguy hiểm |
| D2 Phân tích xu hướng AI | Đạt | ~7 giây (trước đây ~15 giây) |
| D3 Tâm thu 400 | Đạt | "Huyết áp tâm thu phải trong khoảng 40 - 300 mmHg" |
| E1 Giãn cách mũi tiêm | Đạt | 409 "chỉ cách Mũi 1 (21/09/2026) 80 ngày…", gợi ý 20/12/2026 (xem lỗi 4) |
| F1 Hỏi đáp + câu ngoài y tế | Đạt | ~2 giây, 10 nguồn, có dùng chỉ số 185; câu giá vàng bị từ chối |
| F2 Tư vấn từ ảnh hộp thuốc | Đạt | ~2 giây, có đối chiếu thuốc đang dùng, dị ứng, chỉ số 185/125 |
| F3 Tạo, xóa lịch Vitamin D3 | Đạt | Tạo lúc 21:00; khi xóa phải bấm "Xác nhận xoá" |
| F4 Sàng lọc đau ngực | Đạt | Mức emergency (trong bộ `npm test`) |
| G1 Chi phí 350.000 đ / bỏ trống | Đạt | Tổng tăng đúng 350.000; bỏ trống thì báo 400 |
| G2 Báo cáo + đối chiếu khám (Duy) | Đạt | Ba Khương chuyển sang "Đáng lo"; AI đối chiếu 3 lần khám mất **~32 giây** |

Hai bước C3/C4 và E1–G2 chạy qua API, gửi đúng những lời gọi mà màn hình gửi đi, vì khung Browser trong app hay bị đứng hình. Phần giao diện của các bước này đã chạy đạt ngày 09/12.

**Đối chiếu tài liệu với code**

- File bản đồ: **184 link** tới code, tất cả đều trỏ đúng file và đúng dòng (có cả các dòng sau commit 6226350).
- Báo cáo CapNhat10 khớp code ở các điểm sau:
  - Phiên bản: Express 5, React Native 0.88, Expo 58, React 19, Node 22.
  - Kho tri thức gồm 24 tài liệu + 4 câu hỏi thường gặp, embedding 768 chiều.
  - Bảo mật: bcrypt 10 vòng; JWT 7 ngày; OTP 10 phút, gửi lại sau 60 giây; mật khẩu tối thiểu 8 ký tự.
  - Cơ sở dữ liệu: 20 bảng; bộ kết nối tối đa 10; tự kết nối lại sau 5 giây; chờ tối đa 15 giây.
  - Giao diện và giới hạn: chế độ người cao tuổi ×1,25; ảnh đại diện 256 px, nén 0,75; lưu tối đa 300 tin nhắn; cảnh báo uống sớm 120 phút.
  - Ngưỡng huyết áp ở Bảng 2.4 trùng với hàm phân loại `healthCalculator.ts`.
  - Tên file được nhắc trong báo cáo đều có trong mã nguồn.

---

## 3. Danh sách lỗi, chỗ lệch để cậu xem xét

> **Cập nhật 10/12:** đã sửa mục 1–5.
> - Mục 1: báo cáo mới `CapNhat11.docx`.
> - Mục 2: code dùng chung ngưỡng < 130/80 cho biểu đồ, thẻ phân tích và các bộ đọc chỉ số tự động; đã build lại bản web; `npm test` 33/33.
> - Mục 3: sửa file bản đồ (SOS, kịch bản v4, thứ tự model, ngưỡng huyết áp).
> - Mục 4–5: kịch bản mới `KichBanDemo_PhanBien_v4.docx`.
> - Mục 6 (Railway) cậu tự làm sau khi push.

### Nên sửa trước buổi phản biện

1. **Báo cáo lệch với code về thứ tự model đọc ảnh.**
   - Mục 2.3.3 "Nhận dạng ký tự quang học đa phương thức" ghi: "ưu tiên mô hình gemini-flash-latest trước khi dự phòng sang gemini-3.5-flash và gemini-flash-lite-latest".
   - Từ commit 6226350, code chạy theo thứ tự `gemini-flash-lite-latest` → `gemini-3.5-flash` → `gemini-flash-latest`. Nếu model lite báo quá tải (503) thì thử lại 1 lần sau 1,5 giây ([geminiVision.ts:25](../backend/src/services/geminiVision.ts#L25)).
   - Cách sửa: sửa câu trong báo cáo. Mục 2.3.1 vẫn đúng vì chỉ liệt kê tên ba model.
2. **Có ba bộ "ngưỡng bình thường" huyết áp khác nhau, cùng hiện trên màn hình Sinh hiệu.**
   - Phân loại mức cảnh báo: tâm thu < 130 và tâm trương < 80 ([healthCalculator.ts:26](../backend/src/utils/healthCalculator.ts#L26)). Khớp Bảng 2.4.
   - Biểu đồ ghi "Chuẩn: tâm thu 90-120, tâm trương 60-80" ([TrendChart.tsx:191](../mobile/src/components/common/TrendChart.tsx#L191)).
   - Thẻ phân tích ghi "Bình thường: 90 – 139" và "60 – 89" ([healthInsights.service.ts:116](../backend/src/services/healthInsights.service.ts#L116)).
   - Ngoài ra trợ lý tự động dùng mốc 140/90 ([aiAutomation.service.ts:452](../backend/src/services/aiAutomation.service.ts#L452)).
   - Ở bước D1–D2, hội đồng nhìn một màn hình là thấy hai con số chuẩn khác nhau. Có hai cách:
     - Thống nhất về một chuẩn.
     - Chuẩn bị câu trả lời: vùng biểu đồ là vùng lý tưởng, còn thẻ phân tích dùng ngưỡng của bác sĩ…
3. **Bản đồ báo cáo ↔ mã nguồn mô tả sai cách bấm nút SOS** (dòng 183 của file bản đồ).
   - File ghi "chạm nhanh dưới 0,4 giây thì gửi luôn".
   - Code thực tế: chạm nhanh thì **mở hộp thoại SOS** ([HomeScreen.tsx:165](../mobile/src/screens/home/HomeScreen.tsx#L165)); chỉ giữ đủ 2,5 giây mới gửi.
   - Cũng trong file này, dòng 15 vẫn ghi kịch bản `v2`, nay đã có `v3`.
4. **Kịch bản v3 bước E1 ghi cứng ngày.**
   - Kịch bản ghi "Mũi 1 đã tiêm 20/09/2026" và "Dời sang 19/12/2026".
   - Dữ liệu mẫu tính ngày lùi từ lúc chạy seed: Mũi 1 luôn là 80 ngày trước ngày seed. Seed hôm nay thì Mũi 1 là 21/09 và ngày gợi ý là 20/12.
   - Nên đổi thành "Mũi 1 cách đây khoảng 80 ngày; gợi ý dời sang khoảng 10 ngày sau".
5. **Ảnh phiếu khám mẫu có ngày khám cố định 09/12/2026, và AI lấy luôn ngày đó.**
   - Thuốc nhập ở B2 sẽ tính từ 09/12. Nếu demo sau 13/12 thì lịch Ibuprofen (10 viên) đã kết thúc, nên banner tương tác trên màn hình Lịch nhắc có thể không hiện.
   - Hẹn tái khám 23/12 trong ảnh cũng có thể đã qua.
   - Cách xử lý: trước khi bấm Lưu, đổi "Ngày khám" thành hôm nay; hoặc dùng ảnh phiếu khám ghi ngày gần buổi demo.
6. **Railway chưa được kiểm tra.**
   - Cần xác nhận Railway đã triển khai commit 6226350.
   - Cần chạy lại seed (mục 2.3 kịch bản) để có dữ liệu mẫu mới: hết mũi tiêm trùng, có chi phí tháng hiện tại.
   - Postgres trên Railway có lịch cập nhật bảo mật vào cuối tuần (thứ Bảy 17:00 đến thứ Hai 01:00 giờ VN). Nên bấm "Patch now" trước buổi demo.

### Nhỏ, có thể để nguyên (nêu ở "hướng phát triển" nếu bị hỏi)

7. Slide v2 viết hoàn toàn bằng **tiếng Anh**, trong khi báo cáo bằng tiếng Việt. Xác nhận lại đây là yêu cầu của cô hay hội đồng.
8. G2 "Phân tích xu hướng sức khỏe" (đối chiếu khám định kỳ) mất khoảng 30–45 giây. Kịch bản đã dặn bấm sớm. Báo cáo chỉ cam kết dưới 10 giây cho hỏi đáp và quét giấy tờ, nên không mâu thuẫn.
9. Câu bị từ chối (hỏi giá vàng) vẫn kèm 7 nhãn "Dựa trên dữ liệu" bên dưới.
10. Các điểm nhỏ đã ghi nhận ngày 09/12, chưa sửa:
    - Chỉ số nguy hiểm không gửi thông báo cho người nhà.
    - Màn hình triệu chứng có nhãn "Chuẩn Ada Health".
    - Lịch Zona hiện mũi năm 2060.
    - Thẻ đỏ cấp cứu hiện ngay khi gõ 400/90, dù giá trị này sẽ bị từ chối khi lưu.
    - Tiêu đề sổ tiêm không ghi tên thành viên.
