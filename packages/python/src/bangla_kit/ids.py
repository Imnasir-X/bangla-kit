"""Phone and national ID numbers. Format checks only: a well-formed number may not exist."""

from __future__ import annotations

import re
from datetime import date
from typing import NamedTuple, Optional

from ._data import DATA, SPACE
from .numbers import to_english_digits


class Phone(NamedTuple):
    national: str
    e164: str
    prefix: str
    #: The operator the prefix was issued to. Numbers can move to another operator.
    operator: str


def _national(value: str) -> Optional[str]:
    s = re.sub(f"[{SPACE}\\-().]", "", to_english_digits(value))
    if s.startswith("+880"):
        s = s[4:]
    elif s.startswith("00880"):
        s = s[5:]
    elif s.startswith("880") and len(s) == 13:
        s = s[3:]
    if len(s) == 10 and s.startswith("1"):
        s = "0" + s
    return s if re.fullmatch(r"01[3-9][0-9]{8}", s) else None


def parse_phone(value: str) -> Phone:
    """Read a Bangladeshi mobile number written in any common way. Raises ValueError if invalid.

    >>> parse_phone("০১৭১২-৩৪৫৬৭৮").e164
    '+8801712345678'
    """
    if not isinstance(value, str):
        raise TypeError("parse_phone expects a string")
    n = _national(value)
    if n is None:
        raise ValueError(f"Not a valid Bangladeshi mobile number: {value!r}")
    return Phone(n, "+88" + n, n[:3], DATA["operators"][n[:3]])


def is_valid_phone(value: object) -> bool:
    return isinstance(value, str) and _national(value) is not None


class Nid(NamedTuple):
    digits: str
    #: smart (10 digits), old (13) or old-with-year (17, starting with the birth year)
    kind: str
    birth_year: Optional[int] = None


def parse_nid(value: object) -> Optional[Nid]:
    """Check the format of a National ID number. Returns None if the format is wrong."""
    d = re.sub(f"[{SPACE}-]", "", to_english_digits(str(value)))
    if not re.fullmatch(r"[0-9]+", d):
        return None
    if len(d) == 10:
        return Nid(d, "smart")
    if len(d) == 13:
        return Nid(d, "old")
    if len(d) == 17 and 1900 <= int(d[:4]) <= date.today().year:
        return Nid(d, "old-with-year", int(d[:4]))
    return None


def is_valid_nid(value: object) -> bool:
    return parse_nid(value) is not None
