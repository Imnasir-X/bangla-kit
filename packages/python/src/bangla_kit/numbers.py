"""Digits, number words, taka text and lakh/crore commas."""

from __future__ import annotations

import re
from decimal import Decimal
from typing import NamedTuple, Optional, Union

from ._data import DATA, trim

Number = Union[int, float, Decimal, str]
_WORDS: list[str] = DATA["words"]
_BN = "০১২৩৪৫৬৭৮৯"
_TO_BN = str.maketrans("0123456789", _BN)
_TO_EN = str.maketrans(_BN, "0123456789")
_NUMERIC = re.compile(r"([+-])?([0-9]+)(?:\.([0-9]+))?\Z")
# Commas only as Western (1,234,567) or lakh (12,34,567) grouping.
_GROUPED = re.compile(
    r"[+-]?(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,2}(?:,[0-9]{2})+,[0-9]{3})(?:\.[0-9]+)?\Z"
)


class Parsed(NamedTuple):
    negative: bool
    integer: int
    fraction: str


def to_bangla_digits(value: Union[str, int]) -> str:
    """Write 0-9 as ০-৯. Everything else stays."""
    return str(value).translate(_TO_BN)


def to_english_digits(value: str) -> str:
    """Write ০-৯ as 0-9. Everything else stays."""
    if not isinstance(value, str):
        raise TypeError("to_english_digits expects a string")
    return value.translate(_TO_EN)


def parse_number(value: Number) -> Parsed:
    """Read a number exactly. Text can have Bangla digits and commas."""
    if isinstance(value, bool) or not isinstance(value, (int, float, Decimal, str)):
        raise TypeError("Expected an int, float, Decimal or numeric string")
    if isinstance(value, str):
        text = to_english_digits(trim(value))
        if _GROUPED.match(text):
            text = text.replace(",", "")
    elif isinstance(value, Decimal):
        if not value.is_finite():
            raise ValueError("Number must be finite")
        text = format(value, "f")
    elif isinstance(value, float):
        text = repr(value)
        if text.endswith(".0"):
            text = text[:-2]
        if "e" in text or "n" in text:
            raise ValueError("This float cannot be read exactly, pass a string or a Decimal")
    else:
        text = str(value)
    m = _NUMERIC.match(text)
    if not m:
        raise ValueError(f"Not a valid number: {value!r}")
    integer, fraction = int(m[2]), m[3] or ""
    zero = integer == 0 and fraction.strip("0") == ""
    return Parsed(m[1] == "-" and not zero, integer, fraction)


def _integer_words(n: int, hundred: str, lakh_word: str) -> str:
    if n == 0:
        return _WORDS[0]
    parts = []
    crore, rest = divmod(n, 10_000_000)
    if crore:
        parts.append(_integer_words(crore, hundred, lakh_word) + " কোটি")
    lakh, rest = divmod(rest, 100_000)
    if lakh:
        parts.append(f"{_WORDS[lakh]} {lakh_word}")
    thousand, rest = divmod(rest, 1000)
    if thousand:
        parts.append(_WORDS[thousand] + " হাজার")
    hundreds, rest = divmod(rest, 100)
    if hundreds:
        parts.append(_WORDS[hundreds] + (" শত" if hundred == "formal" else "শো"))
    if rest:
        parts.append(_WORDS[rest])
    return " ".join(parts)


def to_words(
    value: Number,
    *,
    hundred: str = "formal",
    lakh: str = "লক্ষ",
    negative_word: str = "ঋণাত্মক",
    point_word: str = "দশমিক",
) -> str:
    """Write a number in Bangla words.

    >>> to_words(1250000)
    'বারো লক্ষ পঞ্চাশ হাজার'
    """
    n = parse_number(value)
    out = _integer_words(n.integer, hundred, lakh)
    if n.fraction:
        out += f" {point_word} " + " ".join(_WORDS[int(d)] for d in n.fraction)
    return f"{negative_word} {out}" if n.negative else out


def to_taka(
    value: Number,
    *,
    only: bool = True,
    hundred: str = "formal",
    lakh: str = "লক্ষ",
    negative_word: str = "ঋণাত্মক",
) -> str:
    """Write an amount the way a cheque does. Poisha are rounded half up.

    >>> to_taka("1250.50")
    'এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র'
    """
    n = parse_number(value)
    total = n.integer * 100 + int((n.fraction + "00")[:2])
    if len(n.fraction) > 2 and n.fraction[2] >= "5":
        total += 1
    taka, poisha = divmod(total, 100)
    parts = []
    if taka or not poisha:
        parts.append(_integer_words(taka, hundred, lakh) + " টাকা")
    if poisha:
        parts.append(_integer_words(poisha, hundred, lakh) + " পয়সা")
    out = " ".join(parts)
    if n.negative and total:
        out = f"{negative_word} {out}"
    return out + " মাত্র" if only else out


def format_lakh(value: Number, *, digits: str = "en", fraction_digits: Optional[int] = None) -> str:
    """Put commas the South Asian way.

    >>> format_lakh(1234567)
    '12,34,567'
    """
    negative, integer, fraction = parse_number(value)
    if fraction_digits is not None:
        if not isinstance(fraction_digits, int) or not 0 <= fraction_digits <= 20:
            raise ValueError("fraction_digits must be a whole number from 0 to 20")
        padded = fraction.ljust(fraction_digits + 1, "0")
        scaled = int(str(integer) + padded[:fraction_digits])
        if padded[fraction_digits] >= "5":
            scaled += 1
        integer, rest = divmod(scaled, 10**fraction_digits)
        fraction = str(rest).zfill(fraction_digits) if fraction_digits else ""
        if scaled == 0:
            negative = False
    head, out = str(integer)[:-3], str(integer)[-3:]
    while head:
        out = f"{head[-2:]},{out}"
        head = head[:-2]
    if fraction:
        out += "." + fraction
    if negative:
        out = "-" + out
    return to_bangla_digits(out) if digits == "bn" else out
