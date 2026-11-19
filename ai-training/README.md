# Huấn luyện mô hình ngôn ngữ y tế tiếng Việt (ViHealthBERT) cho Trợ lý AI

Thư mục này chứa **script huấn luyện và tài liệu** fine-tune mô hình **ViHealthBERT** cho hai bài toán NLP
phục vụ Trợ lý Sức khỏe Gia đình. Nó **độc lập** với app: backend/mobile hiện vẫn chạy bằng Gemini + luật,
các model ở đây dùng để thực nghiệm, đánh giá và làm minh chứng trong báo cáo đồ án.

## 1. ViHealthBERT là gì?

- Mô hình ngôn ngữ tiền huấn luyện cho **văn bản y tế tiếng Việt** (kiến trúc RoBERTa, ~135M tham số, bản *base*).
  Bài báo: *ViHealthBERT: Pre-trained Language Models for Vietnamese in Health Text Mining*, LREC 2022.
  Mã nguồn: <https://github.com/demdecuong/vihealthbert> (giấy phép MIT).
- Hai biến thể trên HuggingFace:

| Model ID | Đầu vào | Ghi chú |
|---|---|---|
| `demdecuong/vihealthbert-base-word` | Câu **đã tách từ** (VD `sinh_viên`) | Cần VnCoreNLP RDRSegmenter (Java) |
| `demdecuong/vihealthbert-base-syllable` | Câu thường, theo âm tiết | Không cần tách từ — **mặc định trong các script** |

- Đây là mô hình **mã hoá (encoder)**: dùng để phân loại, trích thực thể, tạo vector — **không** sinh câu trả lời
  như chatbot. Vì vậy trong hệ thống, ViHealthBERT đóng vai trò *hiểu câu hỏi*, còn Gemini đảm nhận *sinh câu trả lời*.
- Kết quả bài báo (NER, Macro-F1): PhoNER_COVID19 0.9677 (PhoBERT-base 0.942); ViMQ 0.8601 (PhoBERT-base 0.847).

## 2. Hai bài toán được huấn luyện

### 2.1. Phân loại ý định câu hỏi (Intent classification) — `train_intent.py`
Gán mỗi câu người dùng hỏi Trợ lý AI vào 1 trong 9 nhãn, khớp với các luồng trong
`backend/src/services/ai.service.ts` (hiện đang được đoán bằng regex):

| Nhãn | Ý nghĩa | Ví dụ |
|---|---|---|
| `general_qa` | Hỏi đáp sức khỏe chung | "Ăn gì tốt cho tim mạch?" |
| `lab_analysis` | Giải thích xét nghiệm | "Men gan ALT 95 có cao không?" |
| `record_summary` | Tóm tắt bệnh án | "Bác sĩ lần trước chẩn đoán mẹ bị gì?" |
| `vitals_trend` | Chỉ số sinh hiệu, xu hướng | "Huyết áp cả tuần trên 145 có đáng lo?" |
| `medication` | Thuốc, liều, tương tác | "Panadol uống chung Decolgen được không?" |
| `vaccination` | Tiêm chủng | "Tiêm HPV mấy mũi?" |
| `symptom_check` | Mô tả triệu chứng | "Bé ho có đờm 4 ngày chưa đỡ" |
| `emergency` | Dấu hiệu cấp cứu | "Ba đau ngực lan ra tay trái, vã mồ hôi" |
| `non_medical` | Ngoài phạm vi y tế (guardrail) | "Viết code JavaScript giúp tôi" |

**Dữ liệu** (`build_intent_dataset.py`): tập train/dev sinh từ template có biến thể (thành viên gia đình, tên thuốc,
chỉ số, triệu chứng…); tập **test là 53 câu viết tay** trong `data/intent_seed.jsonl`, không trùng template, để
đánh giá khách quan hơn.

### 2.2. Nhận diện thực thể y tế (NER) — `train_ner.py`
Trích từ câu người dùng các thực thể theo nhóm nhãn của bộ **ViMQ** (bài báo dùng để đánh giá) cộng thêm liều dùng:

`SYMPTOM_AND_DISEASE` · `MEDICINE` · `MEDICAL_PROCEDURE` · `DOSAGE` (định dạng BIO)

Ứng dụng: tự điền triệu chứng vào Sàng lọc triệu chứng, nhận tên thuốc để kiểm tra tương tác, bóc tách ghi chú bệnh án.
`data/ner_sample.jsonl` chỉ có 20 câu để **chạy thử quy trình**; để có model dùng được hãy dùng bộ ViMQ
(<https://github.com/tadeephuy/ViMQ>) chuyển về định dạng:

```json
{"tokens": ["Tôi", "bị", "đau", "đầu"], "tags": ["O", "O", "B-SYMPTOM_AND_DISEASE", "I-SYMPTOM_AND_DISEASE"]}
```

## 3. Cài đặt

Yêu cầu **Python 3.9–3.11** (khuyên dùng GPU; Google Colab bản miễn phí là đủ).

```bash
cd ai-training
python -m venv .venv
# Windows: .venv\Scripts\activate    |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

Chỉ khi dùng bản **word**: cài Java 8+ và `pip install py_vncorenlp` (script tự tải VnCoreNLP vào `ai-training/vncorenlp/`).

## 4. Các bước chạy

```bash
# B1. Sinh dữ liệu intent (train/dev từ template, test = câu viết tay)
python build_intent_dataset.py --per-intent 150

# B2. Fine-tune phân loại ý định (bản syllable, không cần Java)
python train_intent.py --model demdecuong/vihealthbert-base-syllable --epochs 5 --lr 3e-5 --batch-size 16

# B3. Fine-tune NER (dữ liệu mẫu để chạy thử; thay bằng ViMQ khi huấn luyện thật)
python train_ner.py --epochs 10
# hoặc: python train_ner.py --train data/ner_train.jsonl --dev data/ner_dev.jsonl --test data/ner_test.jsonl

# B4. Dự đoán thử
python predict.py --intent-model outputs/intent-vihealthbert-base-syllable \
                  --ner-model outputs/ner-vihealthbert-base-syllable \
                  "Mẹ tôi uống Amlodipin 5mg mà vẫn chóng mặt"
```

Mỗi lần train sinh ra trong `outputs/<task>-<model>/`: trọng số model, tokenizer, `label_map.json`,
`metrics.json` (loss/F1 từng epoch, thời gian train) và `test_report.txt` (precision/recall/F1 từng nhãn) —
dùng trực tiếp cho chương Thực nghiệm của báo cáo.

**So sánh để viết báo cáo:** chạy lại B2/B3 với `--model vinai/phobert-base` (cùng kiến trúc RoBERTa) để so
ViHealthBERT với PhoBERT trên cùng dữ liệu.

Kết quả đầu ra ví dụ của `predict.py`:

```json
{
  "text": "Mẹ tôi uống Amlodipin 5mg mà vẫn chóng mặt",
  "intent": "medication",
  "confidence": 0.93,
  "entities": [
    {"type": "MEDICINE", "text": "Amlodipin"},
    {"type": "DOSAGE", "text": "5mg"},
    {"type": "SYMPTOM_AND_DISEASE", "text": "chóng mặt"}
  ]
}
```
*(số liệu minh hoạ định dạng, không phải kết quả đã đo)*

## 5. Siêu tham số mặc định

| Tham số | Intent | NER |
|---|---|---|
| Learning rate | 3e-5 | 5e-5 |
| Epochs | 5 | 10 |
| Batch size | 16 | 16 |
| Max length | 128 token | 128 token |
| Optimizer | AdamW (weight decay 0.01), warmup tuyến tính 10% | như Intent |
| Chọn checkpoint | Macro-F1 cao nhất trên dev | Entity-F1 (seqeval) cao nhất trên dev |

## 6. Hướng tích hợp vào app (khi muốn triển khai)

1. Đóng gói model thành một service Python nhỏ (FastAPI) với 2 endpoint `/intent` và `/ner`.
2. Backend Node gọi service này trong `generateHealthAdvice` để lấy `intent` thay cho regex, và gọi `/ner`
   để lấy tên thuốc → `checkDrugInteractions`; nếu service không chạy thì giữ luồng hiện tại (regex + Gemini).
3. Dữ liệu sức khỏe được xử lý ngay trên máy chủ của nhóm, không phải gửi sang bên thứ ba cho bước hiểu câu hỏi.

## 7. Giới hạn cần nêu trong báo cáo

- Dữ liệu intent sinh từ template nên câu đa dạng chưa nhiều; nên bổ sung câu hỏi thật (đã ẩn danh) từ bảng
  `ai_conversations` rồi gán nhãn lại.
- Dữ liệu NER mẫu rất nhỏ, chỉ để kiểm tra quy trình — số liệu đánh giá phải lấy từ ViMQ hoặc dữ liệu tự gán nhãn.
- Model card ViHealthBERT không công bố max length / dữ liệu huấn luyện chi tiết; kiểm tra `config.json` trên HuggingFace.

## 8. Trích dẫn

```bibtex
@InProceedings{minh-EtAl:2022:LREC,
  author    = {Minh, Nguyen and Tran, Vu Hoang and Hoang, Vu and Ta, Huy Duc and Bui, Trung Huu and Truong, Steven Quoc Hung},
  title     = {ViHealthBERT: Pre-trained Language Models for Vietnamese in Health Text Mining},
  booktitle = {Proceedings of the Language Resources and Evaluation Conference},
  year      = {2022},
  pages     = {328--337},
  url       = {https://aclanthology.org/2022.lrec-1.35}
}
```
