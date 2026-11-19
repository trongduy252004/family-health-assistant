"""Sinh bộ dữ liệu phân loại ý định (intent) câu hỏi sức khỏe tiếng Việt cho Trợ lý AI.

Các nhãn khớp với luồng xử lý trong backend (backend/src/services/ai.service.ts):
    general_qa      – hỏi đáp sức khỏe chung
    lab_analysis    – giải thích kết quả xét nghiệm
    record_summary  – tóm tắt bệnh án / lịch sử khám
    vitals_trend    – hỏi về chỉ số sinh hiệu & xu hướng
    medication      – thuốc, liều dùng, tương tác thuốc
    vaccination     – tiêm chủng
    symptom_check   – mô tả triệu chứng, cần sàng lọc
    emergency       – dấu hiệu cấp cứu
    non_medical     – ngoài phạm vi y tế (guardrail từ chối)

Dữ liệu = câu sinh từ template có biến thể (train/dev) + câu viết tay data/intent_seed.jsonl (test).
Đây là dữ liệu khởi đầu để minh hoạ quy trình; để có mô hình tốt nên bổ sung câu hỏi thật
(đã ẩn danh) từ bảng ai_conversations và gán nhãn lại.

Chạy:
    python build_intent_dataset.py --per-intent 150
→ tạo data/intent_train.jsonl, data/intent_dev.jsonl, data/intent_test.jsonl (= bản sao seed)
"""
from __future__ import annotations

import argparse
import random
from collections import Counter

from common import DATA_DIR, read_jsonl, set_seed, write_jsonl

SLOTS = {
    "member": ["tôi", "mẹ tôi", "bố tôi", "ông nội", "bà ngoại", "con tôi", "bé nhà tôi", "vợ tôi", "chồng tôi", "em trai tôi"],
    "drug": ["Paracetamol", "Panadol", "Augmentin", "Amlodipin", "Metformin", "Aspirin", "Ibuprofen", "Losartan", "Omeprazole", "Berberin", "Efferalgan", "Alpha Choay"],
    "drug2": ["Warfarin", "Vitamin C", "Clopidogrel", "Simvastatin", "Spironolactone", "men vi sinh", "thuốc dạ dày", "thuốc ho"],
    "lab": ["ALT", "AST", "men gan", "cholesterol", "triglycerid", "HbA1c", "acid uric", "creatinin", "đường huyết lúc đói", "bạch cầu", "tiểu cầu", "LDL"],
    "num": ["45", "78", "120", "6.8", "8.2", "250", "420", "1.5", "190", "12"],
    "vital": ["huyết áp", "đường huyết", "nhịp tim", "SpO2", "cân nặng", "nhiệt độ", "chỉ số BMI"],
    "bp": ["150/95", "140/90", "160/100", "130/85", "90/60", "180/110"],
    "period": ["tuần này", "tháng này", "7 ngày qua", "dạo gần đây", "2 tuần nay", "30 ngày qua"],
    "vaccine": ["cúm", "viêm gan B", "HPV", "phế cầu", "sởi", "thủy đậu", "uốn ván", "dại", "viêm não Nhật Bản", "rota", "6 trong 1"],
    "symptom": ["đau đầu", "sốt", "ho khan", "đau họng", "chóng mặt", "buồn nôn", "đau bụng", "mất ngủ", "tiêu chảy", "nổi mẩn ngứa", "đau lưng", "mệt mỏi"],
    "duration": ["2 ngày", "3 hôm", "1 tuần", "từ sáng", "mấy hôm nay", "cả tháng nay"],
    "emergency": ["đau thắt ngực", "khó thở dữ dội", "méo miệng yếu nửa người", "co giật", "bất tỉnh", "nôn ra máu", "sốt cao co giật", "tím tái"],
    "offtopic": ["viết code Python", "giải phương trình bậc hai", "kết quả bóng đá", "giá bitcoin", "xem tử vi", "thời tiết ngày mai", "làm bài thơ", "chơi game gì", "cổ phiếu nào tốt", "phim hay"],
}

TEMPLATES = {
    "general_qa": [
        "Ăn gì để tốt cho tim mạch?",
        "Người bị tiểu đường nên kiêng gì?",
        "Uống bao nhiêu nước mỗi ngày là đủ cho {member}?",
        "Làm sao để ngủ ngon hơn?",
        "{member} bị cao huyết áp thì nên tập thể dục thế nào?",
        "Thiếu máu nên bổ sung thực phẩm gì?",
        "Có nên uống sữa trước khi ngủ không?",
        "Cách phòng bệnh {vaccine} cho {member}?",
        "Chế độ ăn giảm muối cho người lớn tuổi như thế nào?",
    ],
    "lab_analysis": [
        "Chỉ số {lab} {num} có cao không?",
        "Kết quả xét nghiệm {lab} của {member} là {num} nghĩa là gì?",
        "{lab} tăng thì có nguy hiểm không?",
        "Giải thích giúp tôi phiếu xét nghiệm máu, {lab} {num}",
        "Xét nghiệm {lab} bao nhiêu là bình thường?",
        "{member} có {lab} {num}, cần đi khám lại không?",
    ],
    "record_summary": [
        "Tóm tắt bệnh án của {member}",
        "Cho tôi xem lịch sử khám bệnh của {member}",
        "{member} đã khám những bệnh gì trong năm nay?",
        "Tổng hợp các lần đi khám gần đây của {member}",
        "Lần khám trước bác sĩ kết luận gì về {member}?",
        "Tóm tắt hồ sơ sức khỏe để mang đi khám",
    ],
    "vitals_trend": [
        "{vital} của {member} {period} có ổn không?",
        "Xu hướng {vital} {period} thế nào?",
        "Huyết áp {bp} có cao không?",
        "{member} đo huyết áp {bp} sáng nay",
        "Theo dõi {vital} của {member} giúp tôi",
        "{vital} {period} tăng hay giảm?",
        "Biểu đồ {vital} của {member} {period}",
    ],
    "medication": [
        "Uống {drug} chung với {drug2} được không?",
        "{drug} uống trước hay sau ăn?",
        "Liều {drug} cho {member} là bao nhiêu?",
        "Quên uống {drug} một liều thì làm sao?",
        "{drug} có tác dụng phụ gì?",
        "{member} đang uống {drug}, có cần ngưng {drug2} không?",
        "Kiểm tra tương tác giữa {drug} và {drug2}",
    ],
    "vaccination": [
        "Khi nào {member} cần tiêm {vaccine}?",
        "Tiêm {vaccine} mũi 2 cách mũi 1 bao lâu?",
        "Vắc xin {vaccine} bảo vệ được bao lâu?",
        "Sau tiêm {vaccine} bị sốt có sao không?",
        "{member} trễ lịch tiêm {vaccine} thì làm sao?",
        "Lịch tiêm chủng cho {member}",
        "Có cần tiêm nhắc {vaccine} không?",
    ],
    "symptom_check": [
        "{member} bị {symptom} {duration}",
        "Tôi bị {symptom} và {symptom2} {duration}, là bệnh gì?",
        "{symptom} kéo dài {duration} có sao không?",
        "{member} {symptom} nên uống thuốc gì?",
        "Bị {symptom} thì nên khám chuyên khoa nào?",
        "{member} vừa {symptom} vừa {symptom2}",
    ],
    "emergency": [
        "{member} đột nhiên {emergency}",
        "Cứu với, {member} bị {emergency}",
        "{member} {emergency} phải làm gì ngay?",
        "{emergency} có cần gọi cấp cứu không?",
        "Bố tôi huyết áp {bp} và {emergency}",
    ],
    "non_medical": [
        "Giúp tôi {offtopic}",
        "{offtopic} được không?",
        "Bạn biết {offtopic} không?",
        "Hôm nay {offtopic} thế nào?",
        "Tư vấn {offtopic}",
    ],
}


def fill(template: str, rng: random.Random) -> str:
    out = template
    for key in ("symptom2", "drug2"):
        if "{" + key + "}" in out:
            base = "symptom" if key == "symptom2" else "drug2"
            out = out.replace("{" + key + "}", rng.choice(SLOTS[base]), 1)
    for key, values in SLOTS.items():
        while "{" + key + "}" in out:
            out = out.replace("{" + key + "}", rng.choice(values), 1)
    out = out[0].upper() + out[1:]
    # Biến thể viết thường / bỏ dấu chấm hỏi như người dùng gõ nhanh trên điện thoại
    r = rng.random()
    if r < 0.15:
        out = out.lower()
    elif r < 0.3:
        out = out.rstrip("?")
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-intent", type=int, default=150, help="Số câu sinh thêm cho mỗi nhãn")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()
    set_seed(args.seed)
    rng = random.Random(args.seed)

    # Câu viết tay (seed) dùng làm tập TEST để đánh giá khách quan: không trùng template huấn luyện
    seed_path = DATA_DIR / "intent_seed.jsonl"
    test = read_jsonl(seed_path) if seed_path.exists() else []
    seen = {r["text"].lower() for r in test}

    generated = []
    for intent, templates in TEMPLATES.items():
        made, tries = 0, 0
        while made < args.per_intent and tries < args.per_intent * 20:
            tries += 1
            text = fill(rng.choice(templates), rng)
            if text.lower() in seen:
                continue
            seen.add(text.lower())
            generated.append({"text": text, "label": intent})
            made += 1

    rng.shuffle(generated)
    n_dev = max(1, int(len(generated) * 0.1))
    dev, train = generated[:n_dev], generated[n_dev:]
    write_jsonl(DATA_DIR / "intent_train.jsonl", train)
    write_jsonl(DATA_DIR / "intent_dev.jsonl", dev)
    write_jsonl(DATA_DIR / "intent_test.jsonl", test)
    rows = train + dev + test
    print(f"train {len(train)} (sinh từ template) / dev {len(dev)} / test {len(test)} (câu viết tay)")
    print("Phân bố nhãn:", dict(Counter(r["label"] for r in rows)))


if __name__ == "__main__":
    main()
