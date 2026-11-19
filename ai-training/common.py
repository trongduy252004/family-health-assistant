"""Tiện ích dùng chung cho các script huấn luyện ViHealthBERT.

- Đọc / ghi file JSONL (UTF-8).
- Tách từ tiếng Việt bằng VnCoreNLP RDRSegmenter khi dùng bản word-level
  (model card ViHealthBERT yêu cầu: "INPUT TEXT MUST BE ALREADY WORD-SEGMENTED").
- Chọn thiết bị CPU / GPU.
"""
from __future__ import annotations

import json
import os
import random
from pathlib import Path
from typing import Iterable, List, Optional

MODEL_WORD = "demdecuong/vihealthbert-base-word"
MODEL_SYLLABLE = "demdecuong/vihealthbert-base-syllable"

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
OUTPUT_DIR = ROOT / "outputs"


def read_jsonl(path: os.PathLike) -> List[dict]:
    rows = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                rows.append(json.loads(line))
    return rows


def write_jsonl(path: os.PathLike, rows: Iterable[dict]) -> None:
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")


def set_seed(seed: int = 42) -> None:
    random.seed(seed)
    try:
        import numpy as np

        np.random.seed(seed)
    except ImportError:
        pass
    try:
        import torch

        torch.manual_seed(seed)
        if torch.cuda.is_available():
            torch.cuda.manual_seed_all(seed)
    except ImportError:
        pass


def is_word_model(model_name: str) -> bool:
    return model_name.rstrip("/").endswith("-word")


class Segmenter:
    """Bọc VnCoreNLP RDRSegmenter. Với bản syllable thì trả nguyên câu (không tách từ).

    Cài đặt (chỉ cho bản word):
        pip install py_vncorenlp   # cần Java 8+
        python -c "import py_vncorenlp; py_vncorenlp.download_model(save_dir='./vncorenlp')"
    """

    def __init__(self, enabled: bool, vncorenlp_dir: Optional[str] = None):
        self.enabled = enabled
        self._model = None
        if enabled:
            try:
                import py_vncorenlp  # type: ignore
            except ImportError as e:  # pragma: no cover - phụ thuộc môi trường
                raise SystemExit(
                    "Bản word-level cần tách từ bằng VnCoreNLP. Cài: pip install py_vncorenlp (cần Java), "
                    "hoặc dùng --model demdecuong/vihealthbert-base-syllable."
                ) from e
            save_dir = os.path.abspath(vncorenlp_dir or str(ROOT / "vncorenlp"))
            if not os.path.exists(os.path.join(save_dir, "VnCoreNLP-1.2.jar")):
                py_vncorenlp.download_model(save_dir=save_dir)
            cwd = os.getcwd()  # py_vncorenlp đổi thư mục làm việc khi khởi tạo
            self._model = py_vncorenlp.VnCoreNLP(annotators=["wseg"], save_dir=save_dir)
            os.chdir(cwd)

    def segment(self, text: str) -> str:
        if not self.enabled or not text.strip():
            return text.strip()
        sentences = self._model.word_segment(text)
        return " ".join(sentences)

    def segment_words(self, words: List[str]) -> List[str]:
        """Cho NER: giữ nguyên ranh giới từ đã gán nhãn, chỉ nối âm tiết bằng '_'."""
        if not self.enabled:
            return words
        return [w.replace(" ", "_") for w in words]


def get_device():
    import torch

    if torch.cuda.is_available():
        return torch.device("cuda")
    if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        return torch.device("mps")
    return torch.device("cpu")
