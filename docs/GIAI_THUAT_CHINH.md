# Ba giải thuật chính trong ứng dụng

Tài liệu này giải thích ba giải thuật app tự cài đặt, để trả lời khi hội đồng hỏi "ứng dụng áp dụng giải thuật gì".
Cả ba đều **tính toán xác định**: cùng dữ liệu vào thì luôn ra cùng kết quả, giải thích được từng bước và không phụ thuộc AI.
Gemini chỉ đảm nhận việc hiểu ngôn ngữ, đọc ảnh và viết lời tóm tắt từ những con số mà các giải thuật này đã tính sẵn.

| # | Giải thuật | Dùng để | Code chính |
|---|---|---|---|
| 1 | Hồi quy tuyến tính (bình phương tối thiểu) | Phát hiện xu hướng tăng hoặc giảm của sinh hiệu | [healthInsights.service.ts#L126](../backend/src/services/healthInsights.service.ts#L126) |
| 2 | Độ tương đồng cosine và chọn top-k | Tìm tài liệu y khoa gần nghĩa nhất với câu hỏi (phần "truy xuất" trong RAG) | [embedding.service.ts#L57](../backend/src/services/embedding.service.ts#L57) |
| 3 | Phân loại theo ngưỡng y khoa (luật) | Xếp mỗi lần đo vào mức bình thường, cảnh báo hoặc nguy hiểm | [healthCalculator.ts#L21](../backend/src/utils/healthCalculator.ts#L21) |

---

## 1. Hồi quy tuyến tính – phân tích xu hướng sinh hiệu

### Bài toán
Một người đo huyết áp nhiều lần trong 30 ngày. Nhìn từng con số rời rạc thì khó biết huyết áp đang **tăng dần**, **giảm dần** hay chỉ **dao động quanh một mức**.
App cần một con số khách quan cho câu hỏi "mỗi tuần tăng hoặc giảm bao nhiêu".

### Ý tưởng
Coi mỗi lần đo là một điểm (t, v), trong đó t là số ngày kể từ lần đo đầu tiên và v là giá trị đo.
App tìm đường thẳng v = a + b·t đi "sát" các điểm nhất, nghĩa là tổng bình phương khoảng cách từ các điểm tới đường thẳng là nhỏ nhất (phương pháp bình phương tối thiểu).
**Hệ số góc b** chính là mức thay đổi trung bình mỗi ngày.

Công thức hệ số góc:

```
        Σ (tᵢ − t̄)(vᵢ − v̄)
  b = ─────────────────────        t̄, v̄ là trung bình của t và v
          Σ (tᵢ − t̄)²
```

Độ phức tạp O(n), với n là số lần đo, vì chỉ duyệt danh sách hai lần.

### Cài đặt trong code
- [linearSlopePerDay](../backend/src/services/healthInsights.service.ts#L126) tính đúng công thức trên. Nếu mẫu số bằng 0 (mọi lần đo cùng thời điểm) thì trả về 0.
- [analyzeMetric](../backend/src/services/healthInsights.service.ts#L146) phân tích từng chỉ số:
  1. Sắp các lần đo theo thời gian, rồi tính trung bình, nhỏ nhất, lớn nhất, độ lệch chuẩn, hệ số biến thiên (độ lệch chuẩn / trung bình) và số lần nằm ngoài vùng bình thường.
  2. Chỉ chạy hồi quy khi có **từ 3 lần đo** trở lên. Kỳ đo ngắn hơn 2 ngày thì hồi quy không có ý nghĩa, nên app coi độ dốc bằng 0.
  3. Đổi độ dốc theo ngày sang **theo tuần** (nhân 7), cho dễ đọc.
  4. So độ dốc với ngưỡng riêng của từng chỉ số ([bảng METRICS](../backend/src/services/healthInsights.service.ts#L115)), ví dụ tâm thu 3 mmHg/tuần, tâm trương 2, nhịp tim 4, đường huyết lúc đói 5:
     - lớn hơn +ngưỡng thì xu hướng **tăng**;
     - nhỏ hơn −ngưỡng thì xu hướng **giảm**;
     - còn lại là **ổn định**.
  5. So thêm trung bình nửa đầu kỳ với nửa sau kỳ, để kiểm tra chéo kết quả hồi quy.
  6. Đánh giá **tốt lên** hay **xấu đi** theo hướng có lợi của từng chỉ số. Huyết áp và đường huyết thì thấp hơn là tốt, nhưng không được xuống dưới ngưỡng thấp; SpO2 thì cao hơn là tốt; nhịp tim và thân nhiệt thì càng gần giữa vùng bình thường càng tốt.
- [buildAlerts](../backend/src/services/healthInsights.service.ts#L211) sinh cảnh báo, ví dụ "Huyết áp có xu hướng tăng" khi tâm thu tăng từ 3 mmHg/tuần và có ít nhất 4 lần đo.
- [analyzeVitalsTrend](../backend/src/services/healthInsights.service.ts#L354) gộp tất cả lại thành trạng thái chung (dòng 391):
  - **Đáng lo** (`concern`) khi có cảnh báo nguy hiểm;
  - **Cần theo dõi** (`watch`) khi có cảnh báo khác hoặc có chỉ số đang xấu đi;
  - **Tốt** (`good`) khi không có gì đáng chú ý.

### Ví dụ tính tay
Bốn lần đo tâm thu ở ngày 0, 2, 4, 6 lần lượt là 120, 124, 126, 130 mmHg.

- t̄ = 3, v̄ = 125
- Tử số: (−3)(−5) + (−1)(−1) + (1)(1) + (3)(5) = 32
- Mẫu số: 9 + 1 + 1 + 9 = 20
- b = 32 / 20 = **1,6 mmHg/ngày**, tức **11,2 mmHg/tuần**. Con số này lớn hơn ngưỡng 3, nên xu hướng là **tăng**.

### Hiện ở đâu trong app
Tab Sinh hiệu, nút **"Phân tích xu hướng bằng AI"** (bước D2 trong kịch bản demo). Thẻ kết quả ghi mức tăng mỗi tuần, vùng bình thường và lời khuyên.
Trạng thái chung của từng thành viên hiện ở **Báo cáo gia đình** (bước G2).

### Nếu bị hỏi "sao không dùng mô hình học máy?"
Dữ liệu một gia đình rất ít, mỗi người chỉ vài chục lần đo. Hồi quy tuyến tính đủ dùng, chạy nhanh, và giải thích được cho người dùng: "mỗi tuần tăng X mmHg".
Một mô hình học máy cần nhiều dữ liệu để huấn luyện và khó giải thích. Đó không phải điều cần ở một ứng dụng sức khỏe gia đình.

---

## 2. Độ tương đồng cosine – truy xuất tri thức cho trợ lý AI (RAG)

### Bài toán
Người dùng hỏi bằng lời tự nhiên, ví dụ "huyết áp ông tôi 185 có sao không".
Trước khi gửi câu hỏi cho Gemini, app phải tìm trong kho **24 tài liệu y khoa và 4 câu hỏi thường gặp** những đoạn **gần nghĩa** nhất, để AI trả lời dựa trên tài liệu chứ không tự bịa.
Tìm theo từ khóa dễ trượt khi người dùng nói khác chữ nhưng cùng ý, ví dụ "cao huyết áp" và "tăng huyết áp".

### Ý tưởng
1. **Embedding:** mô hình `gemini-embedding-001` chuyển mỗi đoạn văn thành một vector 768 chiều. Hai câu cùng nghĩa sẽ cho hai vector cùng hướng.
2. **Cosine:** đo độ giống nhau bằng cosine góc giữa hai vector:

```
                  q · d            Σ qᵢ·dᵢ
  cos(q, d) = ─────────── = ──────────────────────
               ‖q‖ · ‖d‖     √(Σ qᵢ²) · √(Σ dᵢ²)
```

   Giá trị gần 1 là rất giống nghĩa, gần 0 là không liên quan. Cosine chỉ xét **hướng** của vector, không xét độ dài, nên đoạn văn dài hay ngắn không ảnh hưởng tới điểm.
3. **Chọn top-k:** tính cosine giữa câu hỏi và từng tài liệu, bỏ các tài liệu dưới ngưỡng, sắp giảm dần rồi lấy k tài liệu đầu. Đây là tìm **láng giềng gần nhất** (nearest neighbour) bằng cách duyệt hết kho.
   Độ phức tạp O(N·d + N log N), với N là số tài liệu và d = 768. Kho nhỏ nên không cần chỉ mục vector.

### Cài đặt trong code
- [cosineSimilarity](../backend/src/services/embedding.service.ts#L57) cài đúng công thức trên. Hai vector khác chiều hoặc có độ dài 0 thì trả về 0.
- [rankKnowledgeDocs](../backend/src/services/embedding.service.ts#L148) xếp hạng tài liệu tri thức. App gọi hàm này với **k = 2** và **ngưỡng 0,645** ([RAG_SEMANTIC_THRESHOLD](../backend/src/services/ai.service.ts#L75)).
- [findSimilarFaq](../backend/src/services/embedding.service.ts#L166) tìm câu hỏi thường gặp tương tự, với **k = 3** và **ngưỡng 0,7**.
- Vector của tài liệu được tính một lần rồi lưu trong bộ nhớ đệm (`docEmbeddingCache`). Mỗi câu hỏi chỉ cần tính thêm vector của chính câu hỏi.
  Câu hỏi và tài liệu được nhúng với hai vai khác nhau (`RETRIEVAL_QUERY` và `RETRIEVAL_DOCUMENT`) để tăng độ chính xác.
- [retrieveRAGContext](../backend/src/services/ai.service.ts#L105) ghép hai kết quả trên thành ngữ cảnh, đưa vào lời nhắc (prompt) gửi Gemini.
  Nếu dịch vụ embedding lỗi, app tự chuyển sang **chấm điểm trùng từ khóa** ([keywordRank](../backend/src/services/ai.service.ts#L77)):
  - trùng chuyên mục được +5;
  - trùng từ trong tiêu đề được +3;
  - trùng từ trong nội dung được +1;
  - lấy 2 tài liệu có từ 3 điểm trở lên.

### Ví dụ tính tay (vector 3 chiều cho dễ nhìn)
q = (1, 2, 0) và d = (2, 1, 1).

- q·d = 2 + 2 + 0 = 4
- ‖q‖ = √5 ≈ 2,236; ‖d‖ = √6 ≈ 2,449
- cos ≈ 4 / 5,477 ≈ **0,73**. Con số này lớn hơn 0,645, nên tài liệu d được chọn.

### Đánh giá
Script [eval-retrieval.ts](../backend/scripts/eval/eval-retrieval.ts) đo độ chính xác trên 40 câu hỏi (kết quả ghi trong README):

| Cách tìm | Đúng ở vị trí 1 | Đúng trong 3 vị trí đầu |
|---|:---:|:---:|
| Từ khóa | 80% | 87,5% |
| **Gemini Embedding + cosine (mặc định)** | **97,5%** | **100%** |

### Hiện ở đâu trong app
Màn hình **Trợ lý AI** (bước F1). Dưới câu trả lời có các nhãn "Dựa trên dữ liệu" ghi tên tài liệu tri thức đã được chọn.

---

## 3. Phân loại theo ngưỡng y khoa – mức cảnh báo cho mỗi lần đo

### Bài toán
Mỗi lần lưu chỉ số, app phải cho biết ngay mức **Bình thường / Cảnh báo / Nguy hiểm**, để tô màu, hiện thẻ cảnh báo và đưa vào báo cáo.
Kết quả phải đúng theo hướng dẫn y khoa và nhất quán ở mọi nơi trong app.

### Ý tưởng
Đây là một **bộ phân loại theo luật** (rule-based classifier), giống cây quyết định viết tay:
- Mỗi chỉ số được so với các ngưỡng lấy từ hướng dẫn chuyên môn: AHA cho huyết áp, ADA cho đường huyết.
- Mức chung của lần đo là **mức nặng nhất** trong các chỉ số.
- Gặp một chỉ số nguy hiểm thì trả kết quả **Nguy hiểm** ngay, không xét tiếp (dừng sớm).

### Bảng ngưỡng (trùng Bảng 2.4 trong báo cáo)

| Chỉ số | Bình thường | Cảnh báo | Nguy hiểm |
|---|---|---|---|
| Huyết áp | < 130 / < 80 mmHg | 130–179 hoặc 80–119 | ≥ 180 hoặc ≥ 120 |
| Đường huyết lúc đói | 3,9–5,6 mmol/L | ≥ 5,7 hoặc < 3,9 | ≥ 7,0 hoặc < 3,0 |
| Đường huyết bất kỳ | 3,9–7,7 mmol/L | ≥ 7,8 hoặc < 3,9 | ≥ 11,1 hoặc < 3,0 |
| Nhịp tim lúc nghỉ | 60–100 bpm | > 100 hoặc < 60 | > 130 hoặc < 48 |
| SpO2 | ≥ 95% | 90–94% | < 90% |
| Thân nhiệt | 35,6–37,9 °C | ≥ 38,0 hoặc ≤ 35,5 | ≥ 39,5 hoặc < 35,0 |

Đường huyết nhập theo mg/dL (giá trị từ 35 trở lên) được tự đổi sang mmol/L bằng cách chia cho 18, rồi mới so ngưỡng.

### Cài đặt trong code
- [assessVitalWarningLevel](../backend/src/utils/healthCalculator.ts#L21) xét lần lượt huyết áp, đường huyết, nhịp tim, SpO2 và thân nhiệt.
  Độ phức tạp O(1): mỗi lần đo chỉ so một số ngưỡng cố định.
- Máy chủ gọi hàm này mỗi khi thêm hoặc sửa chỉ số ([vitalSign.controller.ts#L95](../backend/src/controllers/vitalSign.controller.ts#L95)) và lưu kết quả vào cột `warning_level`.
  Vì việc phân loại nằm ở máy chủ, người dùng sửa giao diện cũng không đổi được mức.
- Từ ngày 10/12/2026, các chỗ khác dùng **cùng ngưỡng < 130/80**:
  - vùng chuẩn trên biểu đồ ([TrendChart.tsx#L192](../mobile/src/components/common/TrendChart.tsx#L192));
  - dòng "Bình thường" trên thẻ phân tích xu hướng ([healthInsights.service.ts#L116](../backend/src/services/healthInsights.service.ts#L116));
  - hai bộ tự đọc chỉ số từ chữ và từ ảnh máy đo ([aiAutomation.service.ts](../backend/src/services/aiAutomation.service.ts)).

### Ví dụ

| Lần đo | Kết quả | Lý do |
|---|---|---|
| 122/78, nhịp tim 75 | Bình thường | Mọi chỉ số trong ngưỡng |
| 132/78 | Cảnh báo | Tâm thu ≥ 130 |
| 185/125, nhịp tim 98 | **Nguy hiểm** | Tâm thu ≥ 180, dừng ngay ở bước huyết áp |
| 118/76, SpO2 88% | **Nguy hiểm** | SpO2 < 90 |

### Hiện ở đâu trong app
Bước D1 trong kịch bản demo: nói "185 trên 125, nhịp tim 98". App hiện thẻ đỏ "Tăng huyết áp cấp cứu", lưu ở mức **Nguy hiểm**, và đẩy nút SOS lên trang chủ.

---

## Tóm tắt để nói trước hội đồng (khoảng 30 giây)

> Ứng dụng dùng ba giải thuật xác định. Thứ nhất, **hồi quy tuyến tính bình phương tối thiểu** tính mức tăng hoặc giảm sinh hiệu mỗi tuần, rồi so với ngưỡng để kết luận xu hướng. Thứ hai, **độ tương đồng cosine** giữa vector embedding của câu hỏi và của tài liệu y khoa chọn ra 2 tài liệu gần nghĩa nhất, cho trợ lý AI trả lời có căn cứ; cách này đúng ở vị trí đầu 97,5% so với 80% khi tìm theo từ khóa. Thứ ba, **bộ phân loại theo ngưỡng AHA/ADA** xếp mỗi lần đo vào ba mức, lấy mức nặng nhất và dừng ngay khi gặp chỉ số nguy hiểm. AI chỉ diễn đạt lại kết quả; các con số đều do ba giải thuật này tính ra.
