"""Writable image store for photos uploaded from the admin panel (2026-12-23).

Files live under `settings.uploads_dir` (Docker: named volume at /app/uploads) as `{folder}/{record id}/{random}.{ext}`
and are served by GET /api/media/uploads/{path}?w= through the same resize/WebP pipeline as catalog images.
Every upload is decoded and re-encoded with Pillow: that proves it is an image, applies the EXIF orientation and drops
all metadata (EXIF, GPS, ICC comments). Only JPEG, PNG and WebP are accepted.
"""

import io
import secrets
from pathlib import Path

from app.core.config import get_settings
from app.core.errors import AppError

UPLOADS_PREFIX = "/api/media/uploads/"
# Decoded size cap (pixels) against decompression bombs: a 10 MB file can still decode to gigabytes.
MAX_PIXELS = 60_000_000
_FORMATS = {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp"}
UPLOAD_SUFFIXES = frozenset(_FORMATS.values())


def uploads_root() -> Path:
    root = Path(get_settings().uploads_dir)
    if not root.is_absolute():
        root = Path(__file__).resolve().parents[3] / root
    return root.resolve()


def _invalid(message: str) -> AppError:
    return AppError("INVALID_IMAGE", message, 422)


def save_upload(data: bytes, folder: str, record_id: str) -> str:
    """Validate, normalize and store an uploaded image; returns its public URL (/api/media/uploads/...)."""
    from PIL import Image, ImageOps, UnidentifiedImageError

    limit = get_settings().upload_max_bytes
    if not data:
        raise _invalid("The file is empty.")
    if len(data) > limit:
        raise AppError("IMAGE_TOO_LARGE", f"Images must be at most {limit // (1024 * 1024)} MB.", 413)
    try:
        with Image.open(io.BytesIO(data)) as probe:
            fmt = probe.format
            if fmt not in _FORMATS:
                raise _invalid("Only JPEG, PNG and WebP images are accepted.")
            if probe.width * probe.height > MAX_PIXELS:
                raise _invalid("The image has too many pixels.")
            probe.verify()
        with Image.open(io.BytesIO(data)) as source:
            image = ImageOps.exif_transpose(source)
            image.load()
    except AppError:
        raise
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        raise _invalid("The file is not a valid image.") from None

    if fmt == "JPEG" and image.mode not in ("RGB", "L"):
        image = image.convert("RGB")
    elif fmt == "WEBP" and image.mode not in ("RGB", "RGBA"):
        image = image.convert("RGBA" if "A" in image.getbands() else "RGB")

    relative = Path(folder) / record_id / f"{secrets.token_hex(16)}{_FORMATS[fmt]}"
    target = uploads_root() / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    partial = target.with_suffix(".part")
    options = {"JPEG": {"quality": 92, "optimize": True}, "PNG": {"optimize": True}, "WEBP": {"quality": 90}}[fmt]
    image.save(partial, fmt, **options)  # no exif= / icc_profile=: metadata is dropped
    partial.replace(target)
    return UPLOADS_PREFIX + relative.as_posix()


def find_upload(path: str) -> Path | None:
    root = uploads_root()
    candidate = (root / path).resolve()
    if not candidate.is_relative_to(root) or candidate.suffix.lower() not in UPLOAD_SUFFIXES:
        return None
    return candidate if candidate.is_file() else None


def delete_upload(url: str) -> bool:
    """Remove the file behind an uploads URL (catalog URLs and anything else are left alone)."""
    if not url.startswith(UPLOADS_PREFIX):
        return False
    file = find_upload(url.removeprefix(UPLOADS_PREFIX))
    if file is None:
        return False
    file.unlink(missing_ok=True)
    return True
