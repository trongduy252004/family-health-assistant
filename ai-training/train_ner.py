"""Fine-tune ViHealthBERT cho bài toán NHẬN DIỆN THỰC THỂ Y TẾ (NER, token classification).

Mục tiêu trong app: tự trích triệu chứng / bệnh, tên thuốc, thủ thuật – xét nghiệm, liều dùng từ câu
người dùng nhập (chat AI, ghi chú bệnh án, giọng nói) — cùng nhóm nhãn với bộ ViMQ mà bài báo
ViHealthBERT đánh giá (SYMPTOM_AND_DISEASE, MEDICINE, MEDICAL_PROCEDURE) + DOSAGE.

Định dạng dữ liệu (JSONL, mỗi dòng một câu, tách theo ÂM TIẾT / khoảng trắng, nhãn BIO):
    {"tokens": ["Tôi", "bị", "đau", "đầu"], "tags": ["O", "O", "B-SYMPTOM_AND_DISEASE", "I-SYMPTOM_AND_DISEASE"]}

data/ner_sample.jsonl chỉ có ~20 câu minh hoạ. Để huấn luyện thật hãy dùng bộ ViMQ
(https://github.com/tadeephuy/ViMQ) và chuyển về định dạng trên, rồi chạy:
    python train_ner.py --train data/ner_train.jsonl --dev data/ner_dev.jsonl --test data/ner_test.jsonl

Chạy thử nhanh với dữ liệu mẫu (tự chia 80/10/10):
    python train_ner.py --epochs 10
"""
from __future__ import annotations

import argparse
import json
import random
import time
from typing import List, Tuple

import torch
from seqeval.metrics import classification_report, f1_score
from torch.utils.data import DataLoader
from tqdm import tqdm
from transformers import AutoModelForTokenClassification, AutoTokenizer, get_linear_schedule_with_warmup

from common import DATA_DIR, MODEL_SYLLABLE, OUTPUT_DIR, Segmenter, get_device, is_word_model, read_jsonl, set_seed

IGNORE = -100


def to_word_level(tokens: List[str], tags: List[str], segmenter: Segmenter) -> Tuple[List[str], List[str]]:
    """Bản word-level: gộp âm tiết thành từ bằng VnCoreNLP, nhãn của từ = nhãn âm tiết đầu tiên."""
    if not segmenter.enabled:
        return tokens, tags
    words = segmenter.segment(" ".join(tokens)).split()
    out_words, out_tags, i = [], [], 0
    for w in words:
        n = len(w.split("_"))
        if i >= len(tags):
            break
        out_words.append(w)
        out_tags.append(tags[i])
        i += n
    return out_words, out_tags


def encode(tokens: List[str], tags: List[str], tokenizer, label2id, max_len: int):
    """Tách subword cho từng token rồi căn nhãn: chỉ subword đầu tiên mang nhãn (cách làm chuẩn cho BERT-NER).

    Làm thủ công (không dùng word_ids()) vì tokenizer của bản word là dạng "slow", không hỗ trợ word_ids.
    """
    ids = [tokenizer.cls_token_id]
    labels = [IGNORE]
    for tok, tag in zip(tokens, tags):
        pieces = tokenizer.encode(tok, add_special_tokens=False) or [tokenizer.unk_token_id]
        ids.extend(pieces)
        labels.extend([label2id[tag]] + [IGNORE] * (len(pieces) - 1))
    ids = ids[: max_len - 1] + [tokenizer.sep_token_id]
    labels = labels[: max_len - 1] + [IGNORE]
    return {"input_ids": ids, "labels": labels}


def make_collate(pad_id: int):
    def collate(batch):
        n = max(len(b["input_ids"]) for b in batch)
        ids = torch.full((len(batch), n), pad_id, dtype=torch.long)
        mask = torch.zeros((len(batch), n), dtype=torch.long)
        labels = torch.full((len(batch), n), IGNORE, dtype=torch.long)
        for i, b in enumerate(batch):
            k = len(b["input_ids"])
            ids[i, :k] = torch.tensor(b["input_ids"])
            mask[i, :k] = 1
            labels[i, :k] = torch.tensor(b["labels"])
        return {"input_ids": ids, "attention_mask": mask, "labels": labels}

    return collate


@torch.no_grad()
def predict_tags(model, loader, id2label, device):
    model.eval()
    all_pred, all_gold = [], []
    for batch in loader:
        batch = {k: v.to(device) for k, v in batch.items()}
        logits = model(input_ids=batch["input_ids"], attention_mask=batch["attention_mask"]).logits
        pred = logits.argmax(-1).cpu().tolist()
        gold = batch["labels"].cpu().tolist()
        for p_row, g_row in zip(pred, gold):
            p_tags, g_tags = [], []
            for p, g in zip(p_row, g_row):
                if g == IGNORE:
                    continue
                p_tags.append(id2label[p])
                g_tags.append(id2label[g])
            all_pred.append(p_tags)
            all_gold.append(g_tags)
    return all_gold, all_pred


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default=MODEL_SYLLABLE)
    ap.add_argument("--train", default=None)
    ap.add_argument("--dev", default=None)
    ap.add_argument("--test", default=None)
    ap.add_argument("--epochs", type=int, default=10)
    ap.add_argument("--batch-size", type=int, default=16)
    ap.add_argument("--lr", type=float, default=5e-5)
    ap.add_argument("--max-len", type=int, default=128)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--vncorenlp-dir", default=None)
    args = ap.parse_args()
    set_seed(args.seed)
    device = get_device()

    if args.train:
        train_rows = read_jsonl(args.train)
        dev_rows = read_jsonl(args.dev) if args.dev else []
        test_rows = read_jsonl(args.test) if args.test else []
    else:
        rows = read_jsonl(DATA_DIR / "ner_sample.jsonl")
        random.Random(args.seed).shuffle(rows)
        k = max(1, len(rows) // 10)
        test_rows, dev_rows, train_rows = rows[:k], rows[k : 2 * k], rows[2 * k :]
        print(f"[Dữ liệu mẫu] train {len(train_rows)} / dev {len(dev_rows)} / test {len(test_rows)} — chỉ để chạy thử quy trình")

    for r in train_rows + dev_rows + test_rows:
        assert len(r["tokens"]) == len(r["tags"]), f"Số token và nhãn không khớp: {r}"

    label_set = sorted({t for r in train_rows + dev_rows + test_rows for t in r["tags"]})
    if "O" in label_set:
        label_set.remove("O")
    labels = ["O"] + label_set
    label2id = {l: i for i, l in enumerate(labels)}
    id2label = {i: l for l, i in label2id.items()}

    segmenter = Segmenter(enabled=is_word_model(args.model), vncorenlp_dir=args.vncorenlp_dir)
    tokenizer = AutoTokenizer.from_pretrained(args.model)
    model = AutoModelForTokenClassification.from_pretrained(
        args.model, num_labels=len(labels), id2label=id2label, label2id=label2id
    ).to(device)

    def build(rows):
        out = []
        for r in rows:
            toks, tags = to_word_level(r["tokens"], r["tags"], segmenter)
            out.append(encode(toks, tags, tokenizer, label2id, args.max_len))
        return out

    collate = make_collate(tokenizer.pad_token_id)
    train_loader = DataLoader(build(train_rows), batch_size=args.batch_size, shuffle=True, collate_fn=collate)
    dev_loader = DataLoader(build(dev_rows or test_rows), batch_size=64, collate_fn=collate)
    test_loader = DataLoader(build(test_rows or dev_rows), batch_size=64, collate_fn=collate)

    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=0.01)
    total = len(train_loader) * args.epochs
    scheduler = get_linear_schedule_with_warmup(optimizer, int(total * 0.1), total)

    out_dir = OUTPUT_DIR / f"ner-{args.model.split('/')[-1]}"
    out_dir.mkdir(parents=True, exist_ok=True)
    best, history, start = -1.0, [], time.time()

    for epoch in range(1, args.epochs + 1):
        model.train()
        running = 0.0
        for batch in tqdm(train_loader, desc=f"Epoch {epoch}/{args.epochs}"):
            batch = {k: v.to(device) for k, v in batch.items()}
            loss = model(**batch).loss
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            scheduler.step()
            optimizer.zero_grad()
            running += loss.item()
        gold, pred = predict_tags(model, dev_loader, id2label, device)
        f1 = f1_score(gold, pred, zero_division=0)
        history.append({"epoch": epoch, "train_loss": running / len(train_loader), "dev_entity_f1": f1})
        print(f"  loss={running / len(train_loader):.4f}  dev_entity_F1={f1:.4f}")
        if f1 > best:
            best = f1
            model.save_pretrained(out_dir)
            tokenizer.save_pretrained(out_dir)

    model = AutoModelForTokenClassification.from_pretrained(out_dir).to(device)
    gold, pred = predict_tags(model, test_loader, id2label, device)
    report = classification_report(gold, pred, digits=4, zero_division=0)
    print("\n=== TEST ===\n" + report)

    with open(out_dir / "label_map.json", "w", encoding="utf-8") as f:
        json.dump({"labels": labels, "word_segmented": is_word_model(args.model)}, f, ensure_ascii=False, indent=2)
    with open(out_dir / "metrics.json", "w", encoding="utf-8") as f:
        json.dump(
            {
                "model": args.model,
                "best_dev_entity_f1": best,
                "test_entity_f1": f1_score(gold, pred, zero_division=0),
                "train_seconds": round(time.time() - start, 1),
                "history": history,
            },
            f, ensure_ascii=False, indent=2,
        )
    with open(out_dir / "test_report.txt", "w", encoding="utf-8") as f:
        f.write(report)
    print(f"Đã lưu model & kết quả vào {out_dir}")


if __name__ == "__main__":
    main()
