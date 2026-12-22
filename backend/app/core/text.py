"""Approximation of `String.prototype.localeCompare(other, "vi")` for sorting in Python.

Primary strength: letters, with the Vietnamese letters ă/â/đ/ê/ô/ơ/ư sorting right after their base letter.
Secondary strength: tone marks. Tertiary: case. Good enough for display ordering (no ICU dependency).
"""

import unicodedata

_LETTER_MODIFIERS = {"̆": 1, "̂": 2, "̛": 3}  # breve (ă), circumflex (â ê ô), horn (ơ ư)
_TONES = {"̀": 1, "̉": 2, "̃": 3, "́": 4, "̣": 5}  # huyền, hỏi, ngã, sắc, nặng


def vi_sort_key(value: str) -> tuple:
    primary: list[tuple[int, int]] = []
    secondary: list[int] = []
    tertiary: list[int] = []
    for char in unicodedata.normalize("NFC", value):
        lower = char.lower()
        tertiary.append(0 if char == lower else 1)
        if lower == "đ":
            primary.append((ord("d"), 4))
            secondary.append(0)
            continue
        decomposed = unicodedata.normalize("NFD", lower)
        base, marks = decomposed[0], decomposed[1:]
        primary.append((ord(base), sum(_LETTER_MODIFIERS.get(mark, 0) for mark in marks)))
        secondary.append(sum(_TONES.get(mark, 0) for mark in marks))
    return (primary, secondary, tertiary)


def slugify(value: str, max_length: int | None = None) -> str:
    """Vietnamese-aware URL slug: "Đông Hà – Thành cổ" -> "dong-ha-thanh-co".

    "đ"/"Đ" are letters of their own (not d + combining mark), so they are mapped explicitly before stripping accents.
    Shared by the seed and the admin restaurant form so both produce identical slugs.
    """
    text = unicodedata.normalize("NFD", value.replace("đ", "d").replace("Đ", "D"))
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn").lower()
    out: list[str] = []
    dash = False
    for ch in text:
        if ch.isascii() and ch.isalnum():
            out.append(ch)
            dash = False
        elif not dash:
            out.append("-")
            dash = True
    slug = "".join(out).strip("-")
    return slug[:max_length].rstrip("-") if max_length else slug
