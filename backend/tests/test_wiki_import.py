"""Pure filters of the Wikidata/Wikipedia importer (no network)."""

from app.seed.wiki_import import _clean_description, _is_quang_tri, _outside_old_quang_tri


def test_keeps_articles_about_quang_tri_only():
    assert _is_quang_tri("Thác Luồi là thác ở xã Hướng Hiệp, tỉnh Quảng Trị, Việt Nam.")
    hue = "Thác A Nor là thác ở huyện A Lưới, tỉnh Thừa Thiên Huế. " + "Mô tả. " * 120 + "Giáp Quảng Trị."
    assert not _is_quang_tri(hue)
    assert not _is_quang_tri("Một ngọn núi ở Lào.")


def test_drops_the_coastal_strip_of_hue_inside_the_box():
    assert _outside_old_quang_tri(16.562, 107.38)  # Camp Evans, Phong Điền
    assert not _outside_old_quang_tri(16.75, 107.19)  # Thành cổ Quảng Trị
    assert not _outside_old_quang_tri(16.60, 106.67)  # Đèo Làng Vây, inland


def test_description_keeps_prose_and_drops_reference_sections():
    text = (
        "Đoạn mở đầu đủ dài để được giữ lại trong mô tả của địa điểm.\nNgắn\n\n"
        "Tham khảo\nNguồn A đủ dài để bị bỏ đi khỏi mô tả của địa điểm này."
    )
    assert _clean_description(text) == "Đoạn mở đầu đủ dài để được giữ lại trong mô tả của địa điểm."
