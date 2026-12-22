"""Bijoy (SutonnyMJ) text to Unicode and back. BETA, like the other packages.

This follows packages/core/src/bijoy.ts and internal/clusters.ts.
"""

from __future__ import annotations

import re
import unicodedata
from typing import NamedTuple, Optional

from ._data import DATA, SPACE

_HASANTA, _NUKTA, _RA, _YA = "\u09cd", "\u09bc", "\u09b0", "\u09af"
_ZWJ, _ZWNJ = "\u200d", "\u200c"
_REPH = _RA + _HASANTA
_CONSONANTS = frozenset(
    [chr(c) for c in range(0x0995, 0x09A9)]
    + [chr(c) for c in range(0x09AA, 0x09B1)]
    + [chr(c) for c in range(0x09B6, 0x09BA)]
    + ["\u09b2", "\u09dc", "\u09dd", "\u09df", "\u09ce"]
)
_VOWELS = frozenset(
    [chr(c) for c in range(0x0985, 0x098D)] + list("\u098f\u0990\u0993\u0994\u09e0\u09e1")
)
_PRE = frozenset("\u09bf\u09c7\u09c8")
_POST = frozenset("\u09be\u09c0\u09c1\u09c2\u09c3\u09c4\u09d7")
_KARS = _PRE | _POST | frozenset("\u09cb\u09cc")
_MODS = frozenset("\u0981\u0982\u0983")
_PHALA = frozenset(["\u09cd\u09b0", "\u09cd\u09af", "\u09cd\u09b0\u09cd\u09af"])
_RANK = {"phala": 0, "post": 1, "mod": 2}
_BN_DIGITS = "০১২৩৪৫৬৭৮৯"

# C1 controls are Windows-1252 text that was read as Latin-1.
_CP1252 = {}
for _b in range(0x80, 0xA0):
    try:
        _CP1252[_b] = bytes([_b]).decode("cp1252")
    except UnicodeDecodeError:
        pass


def _kind(u: str) -> str:
    if u == _HASANTA:
        return "has"
    if u == _REPH:
        return "reph"
    if u in _PHALA:
        return "phala"
    if u in _PRE:
        return "pre"
    if u in _POST:
        return "post"
    if u in _MODS:
        return "mod"
    if u[0] in _CONSONANTS:
        return "cons"
    return "vowel" if u[0] in _VOWELS else "other"


_DECODE: dict[str, tuple[str, str]] = {}
_ENCODE: dict[str, str] = {}
for _bj, _uni, _flag in DATA["bijoy"]["table"]:
    if _flag != "e":
        _DECODE[_bj] = (_uni, _kind(_uni))
    if _flag != "d":
        _ENCODE.setdefault(_uni, _bj)
_MAX_KEY = max(map(len, _DECODE))


class _Token:
    __slots__ = ("at", "kind", "moved", "u")

    def __init__(self, u: str, kind: str, at: int) -> None:
        self.u, self.kind, self.at, self.moved = u, kind, at, False


def _tokenise(text: str) -> list[_Token]:
    out, i = [], 0
    while i < len(text):
        for n in range(min(_MAX_KEY, len(text) - i), 0, -1):
            hit = _DECODE.get(text[i : i + n])
            if hit:
                out.append(_Token(hit[0], hit[1], i))
                i += n
                break
        else:
            out.append(_Token(text[i], "other", i))
            i += 1
    return out


def bijoy_to_unicode(text: str, *, strict: bool = False) -> str:
    """Convert Bijoy text to Unicode Bangla.

    English letters and digits are always read as Bijoy, so do not run English text through this.

    >>> bijoy_to_unicode("Avgvi †mvbvi evsjv")
    'আমার সোনার বাংলা'
    """
    if not isinstance(text, str):
        raise TypeError("bijoy_to_unicode expects a string")
    tokens = _tokenise(text.translate(_CP1252))

    i = 0
    while i < len(tokens):
        j = i
        while j < len(tokens) and tokens[j].kind in _RANK:
            j += 1
        if j > i:
            tokens[i:j] = sorted(tokens[i:j], key=lambda t: _RANK[t.kind])
        i = max(j, i + 1)

    def kind(k: int) -> str:
        return tokens[k].kind if 0 <= k < len(tokens) else ""

    # ি ে ৈ are typed before the consonant but belong after it.
    i = 0
    while i < len(tokens):
        tok = tokens[i]
        if tok.kind != "pre" or tok.moved:
            i += 1
            continue
        if kind(i + 1) != "cons":
            if strict:
                raise ValueError(f"Vowel sign without a consonant at index {tok.at}")
            i += 1
            continue
        end = i + 2
        while True:
            while kind(end) == "phala":
                end += 1
            if kind(end) == "has" and kind(end + 1) == "cons":
                end += 2
            else:
                break
        tok.moved = True
        del tokens[i]
        tokens.insert(end - 1, tok)

    # The reph is typed after the consonant but is written before the whole cluster.
    for r in range(len(tokens)):
        tok = tokens[r]
        if tok.kind != "reph":
            continue
        p = r - 1
        while kind(p) in ("mod", "post", "pre"):
            p -= 1
        while kind(p) == "phala":
            p -= 1
        if kind(p) != "cons":
            if strict:
                raise ValueError(f"Reph without a consonant at index {tok.at}")
            continue
        while p >= 2 and kind(p - 1) == "has" and kind(p - 2) == "cons":
            p -= 2
        del tokens[r]
        tokens.insert(p, _Token(tok.u, "other", tok.at))

    if strict:
        for tok in tokens:
            c = tok.u
            fine = c <= "\u007f" or "\u0980" <= c <= "\u09ff" or c in (_ZWJ, _ZWNJ)
            if tok.kind == "other" and not fine and not re.match(f"[{SPACE}]", c):
                raise ValueError(f'Cannot convert "{c}" at index {tok.at}')
    return unicodedata.normalize("NFC", "".join(t.u for t in tokens))


class _Cluster(NamedTuple):
    start: int
    text: str
    kind: str
    reph: bool = False
    consonants: tuple[str, ...] = ()
    kars: tuple[str, ...] = ()
    mods: tuple[str, ...] = ()
    final_hasanta: bool = False


def _clusters(s: str) -> list[_Cluster]:
    def at(k: int) -> str:
        return s[k] if k < len(s) else ""

    out: list[_Cluster] = []
    i = 0
    while i < len(s):
        j = i + 1
        if s[i] in _VOWELS:
            while at(j) in _MODS:
                j += 1
            out.append(_Cluster(i, s[i:j], "vowel", mods=tuple(s[i + 1 : j])))
            i = j
            continue
        j = i
        reph = s[i] == _RA and at(i + 1) == _HASANTA and at(i + 2) in _CONSONANTS
        if reph:
            j += 2
        if at(j) not in _CONSONANTS:
            out.append(_Cluster(i, s[i], "other"))
            i += 1
            continue
        consonants, final = [], False
        while True:
            letter = s[j]
            j += 1
            if at(j) == _NUKTA:
                letter += _NUKTA
                j += 1
            consonants.append(letter)
            k = j
            if at(k) == _ZWJ and at(k + 1) == _HASANTA:
                k += 1
            if at(k) != _HASANTA:
                break
            k += 1
            if at(k) == _ZWNJ:
                j, final = k + 1, True
                break
            if at(k) == _ZWJ:
                k += 1
            j = k
            if at(k) not in _CONSONANTS:
                final = True
                break
        kars_at = j
        if not final:
            while at(j) in _KARS:
                j += 1
        mods_at = j
        if not final:
            while at(j) in _MODS:
                j += 1
        out.append(
            _Cluster(
                i,
                s[i:j],
                "bn",
                reph,
                tuple(consonants),
                tuple(s[kars_at:mods_at]),
                tuple(s[mods_at:j]),
                final,
            )
        )
        i = j
    return out


def unicode_to_bijoy(text: str, *, strict: bool = False, latin: str = "keep") -> str:
    """Convert Unicode Bangla to Bijoy text, for print shops and old Word workflows.

    >>> unicode_to_bijoy("আমার সোনার বাংলা")
    'Avgvi †mvbvi evsjv'
    """
    if not isinstance(text, str):
        raise TypeError("unicode_to_bijoy expects a string")
    if latin not in ("keep", "error"):
        raise ValueError(f'Unknown latin option "{latin}"')

    def bad(what: str, where: int) -> ValueError:
        return ValueError(f"Cannot convert {what} at index {where}")

    g = _ENCODE.get
    out = seg = ""
    word_start = True

    def fixed(s: str) -> str:
        for old, new in DATA["bijoy"]["fixes"]:
            s = s.replace(old, new)
        return s

    for c in _clusters(unicodedata.normalize("NFC", text)):
        if c.kind == "other":
            out += fixed(seg)
            seg = ""
            word_start = True
            ch = c.text
            if "\u09e6" <= ch <= "\u09ef":
                out += str(_BN_DIGITS.index(ch))
            elif ch == "\u0965":
                out += "||"
            elif ch in (_ZWJ, _ZWNJ):
                pass
            elif g(ch) is not None:
                out += _ENCODE[ch]
            elif re.match("[A-Za-z]", ch) and latin == "error":
                raise bad(f'Latin letter "{ch}"', c.start)
            elif strict and "\u0980" <= ch <= "\u09ff":
                raise bad(f'"{ch}"', c.start)
            else:
                out += ch
            continue
        at_start, word_start = word_start, False
        if c.kind == "vowel":
            v = g(c.text[0])
            if v is None and strict:
                raise bad(f'"{c.text[0]}"', c.start)
            seg += (c.text[0] if v is None else v) + "".join(_ENCODE[m] for m in c.mods)
            continue

        pre = post = ""
        kars = list(c.kars)
        cons = c.consonants
        combo = g(_HASANTA.join(cons) + kars[0]) if kars else None
        if combo is not None:
            body = combo
            del kars[0]
        else:
            body = ""
            i = 0
            while i < len(cons):
                glyph: Optional[str] = None
                used = 1
                if cons[i] == _RA and cons[i + 1 : i + 2] == (_YA,) and _ZWJ in c.text:
                    glyph, used = g(_RA + _ZWJ + _HASANTA + _YA), 2
                n = min(len(cons) - i, 4)
                while n >= 2 and glyph is None:
                    glyph, used = g(_HASANTA.join(cons[i : i + n])), n
                    n -= 1
                join = i > 0
                if glyph is None:
                    used, letter = 1, cons[i]
                    phala = join and letter in (_RA, _YA)
                    glyph = g(_HASANTA + letter) if phala else g(letter)
                    if glyph is None:
                        if strict:
                            raise bad(f'"{letter}"', c.start)
                        glyph = letter
                    join = join and not phala
                body += (_ENCODE[_HASANTA] if join else "") + glyph
                i += used
        for k in kars:
            if k in "\u09cb\u09cc":
                pre += "\u2020" if at_start else "\u2021"
                post += _ENCODE["\u09be" if k == "\u09cb" else "\u09d7"]
            elif k == "\u09c7":
                pre += "\u2020" if at_start else "\u2021"
            elif k == "\u09c8":
                pre += "\u02c6" if at_start else "\u2030"
            elif k in _PRE:
                pre += _ENCODE[k]
            else:
                if strict and g(k) is None:
                    raise bad(f'"{k}"', c.start)
                post += _ENCODE.get(k, k)
        seg += pre + body + (_ENCODE[_REPH] if c.reph else "") + post
        seg += "".join(_ENCODE[m] for m in c.mods)
        if c.final_hasanta:
            seg += _ENCODE[_HASANTA]
    return out + fixed(seg)
