from fastapi import APIRouter, Query
from fastapi.responses import FileResponse, JSONResponse

from app.core.errors import AppError
from app.core.responses import ok

from .service import (
    find_background_music_track,
    find_catalog_image,
    list_background_music_tracks,
    resized_catalog_image,
)

router = APIRouter(tags=["media"])


@router.get("/background-music")
def get_background_music() -> JSONResponse:
    return ok(list_background_music_tracks())


@router.get("/background-music/{track}")
def get_background_music_track(track: str) -> FileResponse:
    """Streams one track; Starlette's FileResponse answers Range requests (206/416)."""
    found = find_background_music_track(track)
    if found is None:
        raise AppError("NOT_FOUND", "Track not found.", 404)
    path, info = found
    return FileResponse(
        path,
        media_type=info["mimeType"],
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


@router.get("/media/catalog/{path:path}")
def get_catalog_image(path: str, w: int | None = Query(None, ge=16, le=4096)) -> FileResponse:
    """Images of the real catalog (data_clean/images). `?w=` returns a resized WebP (cached on disk); the frontend's
    image loader always sends it, so browsers never download the multi-megabyte originals."""
    file = find_catalog_image(path)
    if file is None:
        raise AppError("NOT_FOUND", "Image not found.", 404)
    if w is not None:
        file = resized_catalog_image(file, w)
    return FileResponse(file, headers={"Cache-Control": "public, max-age=2592000, immutable"})
