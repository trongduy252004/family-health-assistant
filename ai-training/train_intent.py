"""Fine-tune ViHealthBERT cho bài toán PHÂN LOẠI Ý ĐỊNH câu hỏi sức khỏe (sequence classification).

Ví dụ:
    # Bản syllable – không cần tách từ (không cần Java)
    python train_intent.py --model demdecuong/vihealthbert-base-syllable --epochs 5

    # Bản word – cần VnCoreNLP (pip install py_vncorenlp, Java 8+)
    python train_intent.py --model demdecuong/vihealthbert-base-word --epochs 5

Kết quả lưu ở outputs/intent-<tên model>/ gồm model, tokenizer, label_map.json, metrics.json.
"""
from __future__ import annotations

import argparse
import json
import time

import numpy as np
import torch
from sklearn.metrics import accuracy_score, classification_report, f1_score
from torch.utils.data import DataLoader, Dataset
from tqdm import tqdm
from transformers import AutoModelForSequenceClassification, AutoTokenizer, get_linear_schedule_with_warmup

from common import DATA_DIR, MODEL_SYLLABLE, OUTPUT_DIR, Segmenter, get_device, is_word_model, read_jsonl, set_seed


class IntentDataset(Dataset):
    def __init__(self, rows, tokenizer, label2id, segmenter: Segmenter, max_len: int):
        self.items = []
        for r in rows:
            text = segmenter.segment(r["text"])
            enc = tokenizer(text, truncation=True, max_length=max_len)
            self.items.append({"input_ids": enc["input_ids"], "label": label2id[r["label"]]})

    def __len__(self):
        return len(self.items)

    def __getitem__(self, idx):
        return self.items[idx]


def make_collate(pad_id: int):
    def collate(batch):
        max_len = max(len(b["input_ids"]) for b in batch)
        ids = torch.full((len(batch), max_len), pad_id, dtype=torch.long)
        mask = torch.zeros((len(batch), max_len), dtype=torch.long)
        for i, b in enumerate(batch):
            n = len(b["input_ids"])
            ids[i, :n] = torch.tensor(b["input_ids"])
            mask[i, :n] = 1
        labels = torch.tensor([b["label"] for b in batch], dtype=torch.long)
        return {"input_ids": ids, "attention_mask": mask, "labels": labels}

    return collate


@torch.no_grad()
def evaluate(model, loader, device):
    model.eval()
    preds, golds = [], []
    for batch in loader:
        batch = {k: v.to(device) for k, v in batch.items()}
        logits = model(input_ids=batch["input_ids"], attention_mask=batch["attention_mask"]).logits
        preds.extend(logits.argmax(-1).cpu().tolist())
        golds.extend(batch["labels"].cpu().tolist())
    return np.array(golds), np.array(preds)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default=MODEL_SYLLABLE)
    ap.add_argument("--epochs", type=int, default=5)
    ap.add_argument("--batch-size", type=int, default=16)
    ap.add_argument("--lr", type=float, default=3e-5)
    ap.add_argument("--max-len", type=int, default=128)
    ap.add_argument("--warmup-ratio", type=float, default=0.1)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--vncorenlp-dir", default=None)
    args = ap.parse_args()
    set_seed(args.seed)
    device = get_device()

    train_rows = read_jsonl(DATA_DIR / "intent_train.jsonl")
    dev_rows = read_jsonl(DATA_DIR / "intent_dev.jsonl")
    test_rows = read_jsonl(DATA_DIR / "intent_test.jsonl")
    labels = sorted({r["label"] for r in train_rows + dev_rows + test_rows})
    label2id = {l: i for i, l in enumerate(labels)}
    id2label = {i: l for l, i in label2id.items()}

    segmenter = Segmenter(enabled=is_word_model(args.model), vncorenlp_dir=args.vncorenlp_dir)
    tokenizer = AutoTokenizer.from_pretrained(args.model)
    model = AutoModelForSequenceClassification.from_pretrained(
        args.model, num_labels=len(labels), id2label=id2label, label2id=label2id
    ).to(device)

    collate = make_collate(tokenizer.pad_token_id)
    train_loader = DataLoader(
        IntentDataset(train_rows, tokenizer, label2id, segmenter, args.max_len),
        batch_size=args.batch_size, shuffle=True, collate_fn=collate,
    )
    dev_loader = DataLoader(IntentDataset(dev_rows, tokenizer, label2id, segmenter, args.max_len), batch_size=64, collate_fn=collate)
    test_loader = DataLoader(IntentDataset(test_rows, tokenizer, label2id, segmenter, args.max_len), batch_size=64, collate_fn=collate)

    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=0.01)
    total_steps = len(train_loader) * args.epochs
    scheduler = get_linear_schedule_with_warmup(optimizer, int(total_steps * args.warmup_ratio), total_steps)

    out_dir = OUTPUT_DIR / f"intent-{args.model.split('/')[-1]}"
    out_dir.mkdir(parents=True, exist_ok=True)
    best_f1, history = -1.0, []
    start = time.time()

    for epoch in range(1, args.epochs + 1):
        model.train()
        total_loss = 0.0
        for batch in tqdm(train_loader, desc=f"Epoch {epoch}/{args.epochs}"):
            batch = {k: v.to(device) for k, v in batch.items()}
            loss = model(**batch).loss
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            scheduler.step()
            optimizer.zero_grad()
            total_loss += loss.item()

        golds, preds = evaluate(model, dev_loader, device)
        dev_f1 = f1_score(golds, preds, average="macro")
        dev_acc = accuracy_score(golds, preds)
        history.append({"epoch": epoch, "train_loss": total_loss / len(train_loader), "dev_macro_f1": dev_f1, "dev_acc": dev_acc})
        print(f"  loss={total_loss / len(train_loader):.4f}  dev_acc={dev_acc:.4f}  dev_macroF1={dev_f1:.4f}")
        if dev_f1 > best_f1:
            best_f1 = dev_f1
            model.save_pretrained(out_dir)
            tokenizer.save_pretrained(out_dir)

    # Đánh giá trên tập test (câu viết tay) với checkpoint tốt nhất
    model = AutoModelForSequenceClassification.from_pretrained(out_dir).to(device)
    golds, preds = evaluate(model, test_loader, device)
    report = classification_report(golds, preds, labels=list(range(len(labels))), target_names=labels, digits=4, zero_division=0)
    print("\n=== TEST (câu viết tay) ===\n" + report)

    metrics = {
        "model": args.model,
        "epochs": args.epochs,
        "lr": args.lr,
        "batch_size": args.batch_size,
        "best_dev_macro_f1": best_f1,
        "test_accuracy": accuracy_score(golds, preds),
        "test_macro_f1": f1_score(golds, preds, average="macro"),
        "train_seconds": round(time.time() - start, 1),
        "history": history,
    }
    with open(out_dir / "label_map.json", "w", encoding="utf-8") as f:
        json.dump({"labels": labels, "word_segmented": is_word_model(args.model)}, f, ensure_ascii=False, indent=2)
    with open(out_dir / "metrics.json", "w", encoding="utf-8") as f:
        json.dump(metrics, f, ensure_ascii=False, indent=2)
    with open(out_dir / "test_report.txt", "w", encoding="utf-8") as f:
        f.write(report)
    print(f"Đã lưu model & kết quả vào {out_dir}")


if __name__ == "__main__":
    main()
