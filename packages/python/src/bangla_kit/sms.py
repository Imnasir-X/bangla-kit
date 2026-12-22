"""Count SMS parts and cost, and make a message cheaper without changing its words."""

from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from fractions import Fraction
from typing import Optional, Union

from ._data import DATA, SPACE
from .numbers import Number, parse_number

_T = DATA["sms"]
_BASIC, _EXTENDED = frozenset(_T["basic"]), frozenset(_T["extended"])
_GSM = _BASIC | _EXTENDED
_LIMITS = {"GSM-7": (160, 153), "UCS-2": (70, 67)}
Limits = Mapping[str, tuple[int, int]]


@dataclass(frozen=True)
class SmsInfo:
    encoding: str
    characters: int
    units: int
    segments: int
    per_segment: int
    remaining: int
    non_gsm_chars: list[str]
    cost: Optional[str] = None
    parts: Optional[list[str]] = None


def _money(value: Fraction) -> str:
    paisa = (abs(value.numerator) * 200 + value.denominator) // (value.denominator * 2)
    out = f"{paisa // 100}.{paisa % 100:02d}"
    return f"-{out}" if value < 0 and paisa else out


def _fraction(value: Number) -> Fraction:
    n = parse_number(value)
    f = Fraction(int(str(n.integer) + n.fraction), 10 ** len(n.fraction))
    return -f if n.negative else f


def sms_info(
    text: str,
    *,
    encoding: str = "auto",
    cost_per_segment: Optional[Number] = None,
    recipients: int = 1,
    limits: Optional[Limits] = None,
    parts: bool = False,
) -> SmsInfo:
    """Count the SMS a message needs, and what it costs.

    ``limits`` is for gateways that count differently, as ``{"GSM-7": (single, multi)}``.

    >>> sms_info("আপনার OTP: 1234").segments
    1
    """
    if not isinstance(text, str):
        raise TypeError("sms_info expects a string")
    if encoding not in ("auto", "gsm7", "ucs2"):
        raise ValueError(f'Unknown encoding "{encoding}", use auto, gsm7 or ucs2')
    if not isinstance(recipients, int) or recipients < 1:
        raise ValueError("recipients must be a whole number of 1 or more")
    non_gsm = list(dict.fromkeys(c for c in text if c not in _GSM))
    if encoding == "gsm7" and non_gsm:
        raise ValueError(f'"{non_gsm[0]}" is not in the GSM-7 alphabet')
    enc = "GSM-7" if encoding == "gsm7" or (encoding == "auto" and not non_gsm) else "UCS-2"
    single, multi = (limits or {}).get(enc, _LIMITS[enc])
    if single < 1 or multi < 2:
        raise ValueError("limits need whole numbers: single 1 or more, multi 2 or more")

    def width(c: str) -> int:
        if enc == "GSM-7":
            return 2 if c in _EXTENDED else 1
        return 2 if ord(c) > 0xFFFF else 1

    units = sum(map(width, text))
    chunks: list[str] = []
    if units > single:
        current, used = "", 0
        for c in text:
            if used + width(c) > multi:
                chunks.append(current)
                current, used = "", 0
            current += c
            used += width(c)
        chunks.append(current)
    elif text:
        chunks.append(text)
    split = len(chunks) > 1
    per = multi if split else single
    last = sum(map(width, chunks[-1])) if split else units
    cost = None
    if cost_per_segment is not None:
        cost = _money(_fraction(cost_per_segment) * len(chunks) * recipients)
    return SmsInfo(
        encoding=enc,
        characters=len(text),
        units=units,
        segments=len(chunks),
        per_segment=per,
        remaining=per - last,
        non_gsm_chars=[] if enc == "GSM-7" else non_gsm,
        cost=cost,
        parts=chunks if parts else None,
    )


@dataclass
class SmsChange:
    #: plain, hidden, space, compact or taka
    code: str
    before: str
    after: str
    count: int = 1


@dataclass(frozen=True)
class SmsPlan:
    before: SmsInfo
    #: The message to send. Equal to the input when nothing can be saved.
    text: str
    after: SmsInfo
    changes: list[SmsChange] = field(default_factory=list)
    saved_segments: int = 0
    #: Units to cut from the text to save one more segment
    units_to_next_saving: int = 0
    #: Characters, such as an emoji, that make an English message Unicode
    blockers: list[str] = field(default_factory=list)


def optimize_sms(
    text: str,
    *,
    cost_per_segment: Union[Number, Mapping[str, Number], None] = None,
    recipients: int = 1,
    limits: Optional[Limits] = None,
) -> SmsPlan:
    """Make a message cheaper to send without changing what it says.

    Curly quotes, long dashes and ৳ force a whole English message to the 70 character limit.
    They are replaced when that saves money. Words, numbers and Bangla text never change.

    >>> optimize_sms("Your bill is ৳500 – pay by Sunday" + "." * 60).text[:30]
    'Your bill is Tk 500 - pay by S'
    """

    def measure(t: str) -> SmsInfo:
        info = sms_info(t, recipients=recipients, limits=limits)
        price = (
            cost_per_segment.get(info.encoding)
            if isinstance(cost_per_segment, Mapping)
            else cost_per_segment
        )
        if price is None:
            return info
        return sms_info(t, recipients=recipients, limits=limits, cost_per_segment=price)

    before = measure(text)
    found: dict[tuple[str, str], SmsChange] = {}

    def note(code: str, old: str, new: str) -> None:
        if (code, old) in found:
            found[code, old].count += 1
        else:
            found[code, old] = SmsChange(code, old, new)

    plain, hidden, compact = _T["plain"], _T["hidden"], _T["compact"]
    blockers = list(
        dict.fromkeys(
            c for c in text if c not in hidden and c not in _GSM and c not in plain and c != "৳"
        )
    )
    out = ""
    for i, c in enumerate(text):
        pair = text[i - 1] + c if i else ""
        if pair in compact:
            note("compact", pair, compact[pair])
            out = out[:-1] + compact[pair]
        elif c in hidden:
            note("hidden", c, "")
        elif not blockers and c == "৳":
            note("taka", c, "Tk")
            if i and re.match("[A-Za-z0-9]", text[i - 1]):
                out += " "
            out += "Tk" if text[i + 1 : i + 2] == " " else "Tk "
        elif not blockers and c not in _GSM and c in plain:
            note("plain", c, plain[c])
            out += plain[c]
        else:
            out += c

    def tidy(pattern: str, new: str, s: str) -> str:
        def swap(m: re.Match[str]) -> str:
            note("space", m[0], new)
            return new

        return re.sub(pattern, swap, s)

    out = tidy(r"[ \t]+(?=\r?\n|\Z)", "", out)
    out = tidy(f"\\A[{SPACE}]+", "", out)
    out = tidy(" {2,}", " ", out)
    out = tidy(r"(?:\r?\n){3,}", "\n\n", out)
    out = tidy(f"[{SPACE}]+\\Z", "", out)

    after = measure(out)
    if before.cost is not None and after.cost is not None:
        cheaper = Fraction(after.cost) < Fraction(before.cost)
    else:
        cheaper = after.segments < before.segments
    changes = list(found.values())
    if not cheaper:
        out, after, changes = text, before, []
    cut = 0
    if after.segments == 2:
        cut = after.units - (limits or {}).get(after.encoding, _LIMITS[after.encoding])[0]
    elif after.segments > 2:
        cut = after.per_segment - after.remaining
    english = after.encoding == "UCS-2" and not any("\u0985" <= c <= "\u09b9" for c in blockers)
    return SmsPlan(
        before=before,
        text=out,
        after=after,
        changes=changes,
        saved_segments=before.segments - after.segments,
        units_to_next_saving=cut,
        blockers=blockers if english else [],
    )
