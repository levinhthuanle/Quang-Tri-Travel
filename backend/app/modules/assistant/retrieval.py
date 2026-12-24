"""Hybrid retrieval over the catalog with Weaviate (vectors brought by us: e5-small) + BM25 on accent-folded text.

Vectors alone rank unaccented queries ("dia dao vinh moc") poorly, so each chunk also stores `searchText`, the folded
title + area + text, and queries run Weaviate hybrid search: BM25 over `searchText` with the folded query, plus the
vector of the original query. Filters: `kind` and `areaSlug`. Only active, non-demo records are indexed.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any, Protocol
from urllib.parse import urlparse

from sqlalchemy.orm import Session

from app.core.config import get_settings

from .embeddings import embed_passages, embed_query
from .knowledge import Chunk, build_chunks, fold

logger = logging.getLogger("app.assistant")

KINDS = ("place", "restaurant", "stay", "area")
TEXT_FIELDS = ("kind", "slug", "title", "areaSlug", "areaName", "text", "source", "href", "mapsUrl", "imageUrl")
HYBRID_ALPHA = 0.5  # 0 = BM25 only, 1 = vector only


@dataclass
class SearchHit:
    kind: str
    slug: str
    title: str
    area_slug: str
    area_name: str
    text: str
    source: str
    href: str | None
    maps_url: str | None
    image_url: str | None
    image_alt: str | None
    chunk_index: int
    score: float

    @classmethod
    def from_properties(cls, props: dict[str, Any], score: float) -> SearchHit:
        return cls(
            kind=props.get("kind") or "",
            slug=props.get("slug") or "",
            title=props.get("title") or "",
            area_slug=props.get("areaSlug") or "",
            area_name=props.get("areaName") or "",
            text=props.get("text") or "",
            source=props.get("source") or "",
            href=props.get("href") or None,
            maps_url=props.get("mapsUrl") or None,
            image_url=props.get("imageUrl") or None,
            image_alt=props.get("imageAlt") or None,
            chunk_index=int(props.get("chunkIndex") or 0),
            score=float(score or 0),
        )


class RetrievalError(Exception):
    pass


class Retriever(Protocol):
    def search(
        self, query: str, *, kinds: list[str] | None = None, area_slug: str | None = None, limit: int = 6
    ) -> list[SearchHit]: ...


def _connect() -> Any:
    import weaviate

    settings = get_settings()
    url = urlparse(settings.weaviate_url)
    secure = url.scheme == "https"
    return weaviate.connect_to_custom(
        http_host=url.hostname or "localhost",
        http_port=url.port or (443 if secure else 8080),
        http_secure=secure,
        grpc_host=url.hostname or "localhost",
        grpc_port=settings.weaviate_grpc_port,
        grpc_secure=secure,
    )


class WeaviateRetriever:
    """Opens a short-lived client per search (cheap on a local network; avoids stale gRPC channels in workers)."""

    def search(
        self, query: str, *, kinds: list[str] | None = None, area_slug: str | None = None, limit: int = 6
    ) -> list[SearchHit]:
        from weaviate.classes.query import Filter, MetadataQuery

        filters = []
        if kinds:
            filters.append(Filter.by_property("kind").contains_any(list(kinds)))
        if area_slug:
            filters.append(Filter.by_property("areaSlug").equal(area_slug))
        combined = None
        for item in filters:
            combined = item if combined is None else combined & item
        try:
            vector = embed_query(query)
            client = _connect()
        except Exception as exc:  # noqa: BLE001
            raise RetrievalError(f"Search index unavailable: {type(exc).__name__}") from exc
        try:
            collection = client.collections.get(get_settings().weaviate_collection)
            result = collection.query.hybrid(
                query=fold(query) or query,
                vector=vector,
                alpha=HYBRID_ALPHA,
                query_properties=["searchText"],
                filters=combined,
                limit=limit,
                return_metadata=MetadataQuery(score=True),
            )
            return [SearchHit.from_properties(obj.properties, obj.metadata.score) for obj in result.objects]
        except Exception as exc:  # noqa: BLE001
            raise RetrievalError(f"Search failed: {type(exc).__name__}") from exc
        finally:
            client.close()


_retriever_override: Retriever | None = None


def set_retriever_override(retriever: Retriever | None) -> None:
    """Tests: replace Weaviate with an in-memory retriever (None restores the default)."""
    global _retriever_override
    _retriever_override = retriever


def get_retriever() -> Retriever:
    return _retriever_override or WeaviateRetriever()


def _create_collection(client: Any, name: str) -> Any:
    from weaviate.classes.config import Configure, DataType, Property, Tokenization

    keyword = {"data_type": DataType.TEXT, "tokenization": Tokenization.FIELD, "index_searchable": False}
    stored = {"data_type": DataType.TEXT, "index_searchable": False, "index_filterable": False}
    return client.collections.create(
        name,
        vector_config=Configure.Vectors.self_provided(),
        properties=[
            Property(name="kind", **keyword),
            Property(name="slug", **keyword),
            Property(name="areaSlug", **keyword),
            Property(name="source", **keyword),
            Property(name="title", data_type=DataType.TEXT, index_searchable=False),
            Property(name="areaName", **stored),
            Property(name="text", **stored),
            Property(name="searchText", data_type=DataType.TEXT, tokenization=Tokenization.WORD),
            Property(name="href", **stored),
            Property(name="mapsUrl", **stored),
            Property(name="imageUrl", **stored),
            Property(name="imageAlt", **stored),
            Property(name="phone", **stored),
            Property(name="chunkIndex", data_type=DataType.INT),
            Property(name="latitude", data_type=DataType.NUMBER),
            Property(name="longitude", data_type=DataType.NUMBER),
        ],
    )


def index_knowledge(db: Session, *, recreate: bool = False) -> dict[str, int]:
    """Index every chunk of the catalog. Idempotent.

    recreate=True (the CLI): drop and recreate the collection (picks up schema changes; search is briefly empty).
    recreate=False (admin edits): upsert every chunk in place (deterministic ids) and delete chunks of records that
    no longer exist, so searches keep working during the rebuild.
    """
    from weaviate.classes.query import Filter

    settings = get_settings()
    chunks: list[Chunk] = build_chunks(db)
    vectors = embed_passages([chunk.text for chunk in chunks])
    client = _connect()
    try:
        name = settings.weaviate_collection
        if recreate and client.collections.exists(name):
            client.collections.delete(name)
        collection = client.collections.get(name) if client.collections.exists(name) else None
        collection = collection or _create_collection(client, name)
        with collection.batch.fixed_size(batch_size=100) as batch:  # batch import = upsert by uuid
            for chunk, vector in zip(chunks, vectors, strict=True):
                batch.add_object(properties=chunk.properties(), vector=vector, uuid=chunk.uuid)
        failed = collection.batch.failed_objects
        if failed:
            raise RetrievalError(f"{len(failed)} chunk(s) failed to index: {failed[0].message}")
        current = {chunk.uuid for chunk in chunks}
        stale = [str(obj.uuid) for obj in collection.iterator(return_properties=[]) if str(obj.uuid) not in current]
        if stale:
            collection.data.delete_many(where=Filter.by_id().contains_any(stale))
        total = len(collection)
    finally:
        client.close()
    counts = {kind: sum(1 for chunk in chunks if chunk.kind == kind) for kind in KINDS}
    return {
        **counts,
        "chunks": len(chunks),
        "records": len({(c.kind, c.slug) for c in chunks}),
        "removed": len(stale),
        "indexed": total,
    }
