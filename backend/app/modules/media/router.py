from fastapi import APIRouter
from fastapi.responses import FileResponse, JSONResponse

from app.core.errors import AppError
from app.core.responses import ok

from .service import find_background_music_track, find_catalog_image, list_background_music_tracks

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
def get_catalog_image(path: str) -> FileResponse:
    """Images of the real catalog (data_clean/images). Immutable names, so they cache for a long time."""
    file = find_catalog_image(path)
    if file is None:
        raise AppError("NOT_FOUND", "Image not found.", 404)
    return FileResponse(file, headers={"Cache-Control": "public, max-age=604800"})
