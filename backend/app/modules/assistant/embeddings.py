"""Self-hosted text embeddings: intfloat/multilingual-e5-small (384 dims) through fastembed (ONNX, CPU).

e5 expects prefixes: "passage: " for indexed documents, "query: " for search queries. The model is loaded lazily,
once per process (the first load downloads ~120 MB into EMBEDDING_CACHE_DIR; Docker keeps it on a volume).
"""

from __future__ import annotations

from functools import lru_cache
from threading import Lock
from typing import Any

from app.core.config import get_settings

E5_SMALL = "intfloat/multilingual-e5-small"
E5_SMALL_DIM = 384
_lock = Lock()
_registered: set[str] = set()


def _register(model: str) -> None:
    """e5-small is not built into fastembed: register it as a custom ONNX model (mean pooling, normalized)."""
    from fastembed import TextEmbedding
    from fastembed.common.model_description import ModelSource, PoolingType

    if model in _registered or model != E5_SMALL:
        return
    if not any(item["model"] == model for item in TextEmbedding.list_supported_models()):
        TextEmbedding.add_custom_model(
            model=model,
            pooling=PoolingType.MEAN,
            normalization=True,
            sources=ModelSource(hf=model),
            dim=E5_SMALL_DIM,
            model_file="onnx/model.onnx",
        )
    _registered.add(model)


@lru_cache(maxsize=1)
def _model(name: str, cache_dir: str) -> Any:
    from fastembed import TextEmbedding

    with _lock:
        _register(name)
        return TextEmbedding(name, cache_dir=cache_dir)


def _embed(texts: list[str]) -> list[list[float]]:
    settings = get_settings()
    model = _model(settings.embedding_model, settings.embedding_cache_dir)
    return [vector.tolist() for vector in model.embed(texts)]


def embed_passages(texts: list[str]) -> list[list[float]]:
    return _embed([f"passage: {text}" for text in texts])


def embed_query(text: str) -> list[float]:
    return _embed([f"query: {text}"])[0]
