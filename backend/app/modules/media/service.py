"""Background music playlist (port of src/modules/media/playlist.ts @ 33cca9a)."""

import os
import unicodedata
from pathlib import Path
from typing import Any
from urllib.parse import quote

from app.core.config import get_settings
from app.modules.catalog import vi_sort_key

BACKEND_ROOT = Path(__file__).resolve().parents[3]

_MIME_TYPES = {
    ".aac": "audio/aac",
    ".flac": "audio/flac",
    ".m4a": "audio/mp4",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".webm": "audio/webm",
}
SUPPORTED_EXTENSIONS = frozenset(_MIME_TYPES)


def music_directory() -> Path:
    configured = Path(get_settings().music_dir)
    return configured if configured.is_absolute() else BACKEND_ROOT / configured


def title_from_file_name(file_name: str) -> str:
    stem, _extension = os.path.splitext(file_name)
    return stem.strip() or file_name


def mime_type_for_file(file_name: str) -> str:
    return _MIME_TYPES.get(os.path.splitext(file_name)[1].lower(), "application/octet-stream")


def list_background_music_tracks(directory: Path | None = None) -> list[dict[str, Any]]:
    directory = directory or music_directory()
    try:
        entries = [entry for entry in os.scandir(directory) if entry.is_file()]
    except OSError:
        return []
    names = sorted(
        (entry.name for entry in entries if os.path.splitext(entry.name)[1].lower() in SUPPORTED_EXTENSIONS),
        key=vi_sort_key,
    )
    return [
        {
            "fileName": name,
            "title": title_from_file_name(name),
            # encodeURIComponent keeps A-Z a-z 0-9 - _ . ! ~ * ' ( )
            "url": f"/api/background-music/{quote(name, safe="-_.!~*'()")}",
            "mimeType": mime_type_for_file(name),
        }
        for name in names
    ]


def find_background_music_track(file_name: str, directory: Path | None = None) -> tuple[Path, dict[str, Any]] | None:
    """Only names returned by the listing are served (no path traversal). Unicode normalization is ignored (NFC/NFD)."""
    directory = directory or music_directory()
    wanted = unicodedata.normalize("NFC", file_name)
    for track in list_background_music_tracks(directory):
        if unicodedata.normalize("NFC", track["fileName"]) == wanted:
            return directory / track["fileName"], track
    return None


CATALOG_IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp", ".gif"}


def catalog_images_root() -> Path:
    root = Path(get_settings().catalog_dir)
    if not root.is_absolute():
        root = Path(__file__).resolve().parents[3] / root
    return (root / "images").resolve()


def find_catalog_image(path: str) -> Path | None:
    """Resolve a path under data_clean/images; anything outside it, or not an image, is not found."""
    root = catalog_images_root()
    candidate = (root / path).resolve()
    if not candidate.is_relative_to(root) or candidate.suffix.lower() not in CATALOG_IMAGE_SUFFIXES:
        return None
    return candidate if candidate.is_file() else None


# Resized WebP copies of catalog images, made on first request and kept on disk (the originals are phone photos of
# 0.5–7 MB). Widths are snapped to a fixed set so the cache stays bounded whatever a client asks for.
CATALOG_WIDTHS = (256, 384, 640, 828, 1080, 1600, 1920)
CATALOG_QUALITY = 82


def snap_width(width: int) -> int:
    return next((w for w in CATALOG_WIDTHS if w >= width), CATALOG_WIDTHS[-1])


def resized_catalog_image(source: Path, width: int) -> Path:
    return resized_image(source, width, catalog_images_root())


def resized_image(source: Path, width: int, root: Path, namespace: str = "") -> Path:
    """Resized WebP copy of `source` (a file under `root`), cached on disk. `namespace` keeps cache keys of different
    roots apart (catalog images keep their historical keys with the empty namespace)."""
    import hashlib

    from PIL import Image, ImageOps

    width = snap_width(width)
    fingerprint = f"{namespace}{source.relative_to(root)}|{source.stat().st_mtime_ns}|{width}|q{CATALOG_QUALITY}"
    key = hashlib.sha256(fingerprint.encode()).hexdigest()[:32]
    cache_dir = Path(get_settings().media_cache_dir)
    if not cache_dir.is_absolute():
        cache_dir = BACKEND_ROOT / cache_dir
    target = cache_dir / key[:2] / f"{key}.webp"
    if target.exists():
        return target
    target.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(source) as image:
        image = ImageOps.exif_transpose(image)
        if image.mode not in ("RGB", "RGBA"):
            image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
        if image.width > width:
            image = image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)
        partial = target.with_suffix(".tmp")
        image.save(partial, "WEBP", quality=CATALOG_QUALITY, method=4)
        partial.replace(target)  # atomic: concurrent requests never read a half-written file
    return target
