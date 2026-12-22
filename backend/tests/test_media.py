from urllib.parse import quote

import pytest

from app.core.config import get_settings
from app.modules.media.service import (
    list_background_music_tracks,
    mime_type_for_file,
    music_directory,
    title_from_file_name,
)


@pytest.fixture()
def music(tmp_path, monkeypatch):
    for name in ["Đàn bầu.mp3", "Chèo.m4a", "a song .ogg", "Ăn mừng.wav", "notes.txt", "cover.JPG", "Bolero.FLAC"]:
        (tmp_path / name).write_bytes(b"0123456789")
    (tmp_path / "folder.mp3").mkdir()
    monkeypatch.setattr(get_settings(), "music_dir", str(tmp_path))
    return tmp_path


def test_title_and_mime_type():
    assert title_from_file_name("Tiếng chợ đông.mp3") == "Tiếng chợ đông"
    assert title_from_file_name(" spaced .m4a") == "spaced"
    assert title_from_file_name(".mp3") == ".mp3"
    assert mime_type_for_file("x.M4A") == "audio/mp4"
    assert mime_type_for_file("x.webm") == "audio/webm"
    assert mime_type_for_file("x.bin") == "application/octet-stream"


def test_lists_supported_files_sorted_vietnamese(client, music):
    response = client.get("/api/background-music")
    assert response.status_code == 200
    tracks = response.json()["data"]
    assert [track["fileName"] for track in tracks] == [
        "a song .ogg",
        "Ăn mừng.wav",
        "Bolero.FLAC",
        "Chèo.m4a",
        "Đàn bầu.mp3",
    ]
    assert tracks[0] == {
        "fileName": "a song .ogg",
        "title": "a song",
        "url": "/api/background-music/a%20song%20.ogg",
        "mimeType": "audio/ogg",
    }
    assert tracks[4]["url"] == "/api/background-music/" + quote("Đàn bầu.mp3")
    assert tracks[2]["mimeType"] == "audio/flac"


def test_missing_directory_returns_empty_list(client, tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), "music_dir", str(tmp_path / "nope"))
    assert client.get("/api/background-music").json() == {"ok": True, "data": []}


def test_serves_a_track_with_its_mime_type_and_ranges(client, music):
    url = list_background_music_tracks()[4]["url"]
    response = client.get(url)
    assert response.status_code == 200
    assert response.content == b"0123456789"
    assert response.headers["content-type"] == "audio/mpeg"
    assert "immutable" in response.headers["cache-control"]

    partial = client.get(url, headers={"Range": "bytes=2-4"})
    assert partial.status_code == 206
    assert partial.content == b"234"
    assert partial.headers["content-range"] == "bytes 2-4/10"


@pytest.mark.parametrize(
    "name", ["notes.txt", "missing.mp3", "folder.mp3", "..%2F..%2Fpyproject.toml", "%2Fetc%2Fpasswd"]
)
def test_unknown_or_unsafe_tracks_are_404(client, music, name):
    response = client.get(f"/api/background-music/{name}")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"


def test_default_directory_is_backend_music_folder():
    directory = music_directory()
    assert directory.name == "music"
    assert (directory.parent / "pyproject.toml").exists()
    assert any(track["mimeType"] == "audio/mp4" for track in list_background_music_tracks())
