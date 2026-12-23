"""Trip assistant (feature 007): a RAG chatbot that answers from the catalog (Weaviate hybrid search, e5-small
embeddings) and plans trips with the recommendations engine. Public API: `router`."""

from .router import router

__all__ = ["router"]
