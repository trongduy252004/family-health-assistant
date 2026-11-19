"""Chạy thử model đã fine-tune trên câu nhập vào.

    python predict.py --intent-model outputs/intent-vihealthbert-base-syllable "Mẹ tôi huyết áp 160/100 và đau đầu"
    python predict.py --ner-model outputs/ner-vihealthbert-base-syllable "Uống Panadol 500mg chung với Augmentin được không"

In ra JSON (ý định + độ tin cậy, các thực thể) — cùng dạng dữ liệu mà backend có thể dùng để
chọn luồng xử lý (presetIntent trong /api/ai/chat) hoặc tự điền form.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import torch
from transformers import AutoModelForSequenceClassification, AutoModelForTokenClassification, AutoTokenizer

from common import Segmenter, get_device


def load_meta(model_dir: str) -> dict:
    p = Path(model_dir) / "label_map.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {"word_segmented": False}


@torch.no_grad()
def predict_intent(model_dir: str, text: str, device, top_k: int = 3) -> dict:
    meta = load_meta(model_dir)
    seg = Segmenter(enabled=meta.get("word_segmented", False))
    tok = AutoTokenizer.from_pretrained(model_dir)
    model = AutoModelForSequenceClassification.from_pretrained(model_dir).to(device).eval()
    enc = tok(seg.segment(text), return_tensors="pt", truncation=True, max_length=128).to(device)
    probs = model(**enc).logits.softmax(-1)[0]
    top = probs.topk(min(top_k, probs.numel()))
    return {
        "intent": model.config.id2label[int(top.indices[0])],
        "confidence": round(float(top.values[0]), 4),
        "top": [{"label": model.config.id2label[int(i)], "score": round(float(s), 4)} for s, i in zip(top.values, top.indices)],
    }


@torch.no_grad()
def predict_entities(model_dir: str, text: str, device) -> list:
    meta = load_meta(model_dir)
    seg = Segmenter(enabled=meta.get("word_segmented", False))
    tok = AutoTokenizer.from_pretrained(model_dir)
    model = AutoModelForTokenClassification.from_pretrained(model_dir).to(device).eval()
    words = seg.segment(text).split()

    ids, first_idx = [tok.cls_token_id], []
    for w in words:
        pieces = tok.encode(w, add_special_tokens=False) or [tok.unk_token_id]
        first_idx.append(len(ids))
        ids.extend(pieces)
    ids = ids[:127] + [tok.sep_token_id]
    logits = model(input_ids=torch.tensor([ids], device=device)).logits[0]
    tags = [model.config.id2label[int(logits[i].argmax())] if i < len(ids) else "O" for i in first_idx]

    entities, cur = [], None
    for w, t in zip(words, tags):
        w = w.replace("_", " ")
        if t.startswith("B-") or (t.startswith("I-") and (cur is None or cur["type"] != t[2:])):
            if cur:
                entities.append(cur)
            cur = {"type": t[2:], "text": w}
        elif t.startswith("I-") and cur:
            cur["text"] += " " + w
        else:
            if cur:
                entities.append(cur)
            cur = None
    if cur:
        entities.append(cur)
    return entities


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("text")
    ap.add_argument("--intent-model", default=None)
    ap.add_argument("--ner-model", default=None)
    args = ap.parse_args()
    if not args.intent_model and not args.ner_model:
        raise SystemExit("Cần ít nhất --intent-model hoặc --ner-model")
    device = get_device()
    out = {"text": args.text}
    if args.intent_model:
        out.update(predict_intent(args.intent_model, args.text, device))
    if args.ner_model:
        out["entities"] = predict_entities(args.ner_model, args.text, device)
    print(json.dumps(out, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
