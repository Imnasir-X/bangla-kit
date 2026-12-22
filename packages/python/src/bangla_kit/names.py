"""Compare names of people across Bangla and English letters.

This follows packages/core/src/names.ts step by step, so every language gives the same score.
Change that file first, then this one: the shared cases in spec/cases check both.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from functools import lru_cache
from typing import NamedTuple, Optional

from ._data import DATA, trim, utf16_len

_T = DATA["names"]
_HASANTA = "\u09cd"
_NUKTA = "\u09bc"
_BN_SOUNDS: dict[str, str] = _T["bnSounds"]
_LATIN_SOUNDS: list[list[str]] = _T["latinSounds"]
_COSTS: dict[str, int] = _T["soundCosts"]
_ACCENTS: dict[str, str] = _T["accents"]
_LETTERS: dict[str, str] = _T["letterNames"]
_COARSE: dict[str, str] = _T["coarse"]
_SETS = frozenset(_T["initialSets"])
_MAX_LENGTH = 300
_MAX_WORDS = 12
_KEEP = 62
_JOIN = 85
_SAME = 87
_VOWELS = frozenset("aeiou*+")
_IGNORED = frozenset("'\u2019\u2018`\u2060\ufeff\u00ad")


class NameReason(NamedTuple):
    #: spelling, similar, initial, joined, order, missing, prefix-conflict or late
    code: str
    a: str
    b: str
    score: int


@dataclass(frozen=True)
class NameMatch:
    #: 0 to 100. It ranks pairs. It is not a probability.
    score: int
    #: match, review or different
    verdict: str
    reasons: list[NameReason]


class _Word(NamedTuple):
    text: str
    sound: str
    cls: str
    weight: int
    initial: str


class _Pair(NamedTuple):
    i: int
    ni: int
    j: int
    nj: int
    score: int
    code: str


def _is_bn(c: str) -> bool:
    return "\u0980" <= c <= "\u09ff"


def _at(s: str, i: int) -> str:
    return s[i] if 0 <= i < len(s) else ""


def _clean(value: str) -> str:
    out: list[str] = []
    s = value.lower()
    i = 0
    while i < len(s):
        c, nxt = s[i], _at(s, i + 1)
        i += 1
        if c == "\u09dc":
            out.append("ড" + _NUKTA)
        elif c == "\u09dd":
            out.append("ঢ" + _NUKTA)
        elif c == "\u09df":
            out.append("য" + _NUKTA)
        elif c == "\u09c7" and nxt == "\u09be":
            out.append("\u09cb")
            i += 1
        elif c == "\u09c7" and nxt == "\u09d7":
            out.append("\u09cc")
            i += 1
        elif c == "\u0985" and nxt == "\u09be":
            out.append("আ")
            i += 1
        elif c == "\u0981":
            continue
        elif c == ":" and i > 1 and _is_bn(s[i - 2]):
            out.append("\u0983")
        elif "a" <= c <= "z" or (_is_bn(c) and not "\u09e4" <= c <= "\u09ef"):
            out.append(c)
        elif c in _ACCENTS:
            out.append(_ACCENTS[c])
        elif c in _IGNORED or "\u0300" <= c <= "\u036f" or "\u200b" <= c <= "\u200f":
            continue
        else:
            out.append(" ")
    return "".join(out)


_CLASSES: dict[str, tuple[str, int]] = {
    _clean(f): (c["id"], c["weight"]) for c in _T["classes"] for f in c["forms"]
}
_TITLES = frozenset(map(_clean, _T["titles"]))
_LATE = frozenset(map(_clean, _T["late"]))


def _letter_names(word: str) -> str:
    out, i = "", 0
    while i < len(word):
        hit = ""
        for name in _LETTERS:
            if len(name) > len(hit) and word.startswith(name, i):
                hit = name
        if not hit:
            return ""
        out += _LETTERS[hit]
        i += len(hit)
    return out


def _is_consonant(c: str) -> bool:
    return "\u0995" <= c <= "\u09b9" or c in ("\u09ce", "\u09f0", "\u09f1")


def _bn_sound(w: str) -> str:
    out = ""
    i = -1
    while i + 1 < len(w):
        i += 1
        c, start = w[i], out == ""
        if _is_consonant(c):
            letter = c
            if _at(w, i + 1) == _NUKTA:
                letter += _NUKTA
                i += 1
            prev = i - len(letter)
            joined = _at(w, prev) == _HASANTA
            nxt = _at(w, i + 1)
            before = _at(w, prev - 1) if joined else ""
            if joined and letter == "য" and before != "র":
                out += "Y"
            elif joined and letter == "ব" and before not in ("ব", "ম", "র"):
                out += "W"
            elif joined and letter == "ষ" and out.endswith("K"):
                pass
            elif joined and letter == "গ" and out.endswith("X"):
                pass
            elif joined and letter == "ঞ" and out.endswith("J"):
                out = out[:-1] + "GY"
            elif letter == "য" + _NUKTA:
                glide = "\u09be" <= nxt <= "\u09cc"
                if glide and _at(w, i - 2) in ("\u09cb", "ও", "উ"):
                    out = out[:-1] + "*W"
                    continue
                if not glide:
                    out += "i" if nxt == "" or _is_consonant(nxt) else "Y"
                    continue
                out += "Y"
            else:
                out += _BN_SOUNDS.get(letter) or _BN_SOUNDS.get(letter[0], "")
            if _is_consonant(nxt) or nxt in ("\u0982", "\u0983"):
                out += "*"
            elif nxt == "" and joined:
                out += "*"
            elif nxt == "" and _is_consonant(_at(w, prev)):
                out += "*" if _at(w, prev - 1) == _HASANTA else "+"
            elif "\u0985" <= nxt <= "\u0994":
                out += "*"
            continue
        n1, n2 = _at(w, i + 1), _at(w, i + 2)
        if c == "ই" and start and n1 == "উ":
            out += "Yu"
            i += 1
        elif c == "ই" and start and n1 == "য" and n2 == _NUKTA:
            out += "Y"
            i += 2
        elif c == "ও" and start and n1 == "য" and n2 == _NUKTA:
            out += "W"
            i += 2
        elif c in ("অ", "এ") and n1 == _HASANTA and n2 == "য":
            out += "a"
            i += 3 if _at(w, i + 3) == "\u09be" else 2
        else:
            out += _BN_SOUNDS.get(c, "")
    return out


def _latin_sound(w: str) -> str:
    out, i = "", 0
    if w[:2] in ("eu", "iu", "yu"):
        out, i = "Yu", 2
    elif w[:2] in ("ea", "ia"):
        out, i = "Ya", 2

    def vowel(k: int) -> bool:
        return _at(w, k) in ("a", "e", "i", "o", "u")

    while i < len(w):
        c = w[i]
        if c == "y" and not vowel(i + 1):
            out += "i"
            i += 1
        elif c == "w" and not vowel(i + 1) and _at(w, i - 1) in ("o", "a"):
            out = out[:-1] + "ou"
            i += 1
        elif c == "a" and _at(w, i + 1) == "u" and not vowel(i + 2):
            rest = w[i + 2 :]
            out += "au" if rest in ("l", "r") or rest.startswith("dd") else "ou"
            i += 2
        elif c == "c" and _at(w, i + 1) in ("e", "i", "y"):
            out += "S"
            i += 1
        else:
            for old, new in _LATIN_SOUNDS:
                if w.startswith(old, i):
                    out += new
                    i += len(old)
                    break
    return out


def _squeeze(s: str) -> str:
    out = ""
    for c in s:
        last = out[-1:]
        if c == last or (c == "Q" and last == "C") or (c == "G" and last == "X"):
            continue
        if last == "*" and c in "DFR" and out[-2:-1] == c:
            out = out[:-1]
            continue
        out += c
    return out


def _sound_of(text: str) -> str:
    out = run = ""
    for c in text + "\0":
        if run and (c == "\0" or _is_bn(run[0]) != _is_bn(c)):
            out += _bn_sound(run) if _is_bn(run[0]) else _latin_sound(run)
            run = ""
        run += c
    return _squeeze(out)


def _initials_of(text: str) -> str:
    if _is_bn(text[0]):
        letters = _letter_names(text)
        if not letters and len(text) == 1:
            return text
        return letters if len(letters) != 2 or text[0] == "এ" else ""
    if len(text) == 1 or text in _SETS:
        return text
    return "" if len(text) > 4 or any(c in "aeiouy" for c in text) else text


@lru_cache(maxsize=20000)
def _words_of(text: str) -> tuple[_Word, ...]:
    known = _CLASSES.get(text)
    if known:
        return (_Word(text, _sound_of(text), known[0], known[1], ""),)

    def initial(shown: str, letter: str) -> _Word:
        sound = _sound_of(letter)
        return _Word(shown, sound, "", 20, sound[:1])

    letters = _initials_of(text)
    if len(letters) == 1:
        return (initial(text, letters),)
    if letters:
        return tuple(initial(c, c) for c in letters)
    return (_Word(text, _sound_of(text), "", 100, ""),)


def _parse(value: str) -> tuple[list[_Word], bool]:
    words: list[_Word] = []
    late = False
    for part in _clean(value).split(" "):
        if not part or part in _TITLES:
            continue
        if part in _LATE:
            late = True
            continue
        cut = part.find("\u0983")
        if 0 < cut < len(part) - 1:
            head = part[: cut + 1]
            if head in _TITLES:
                part = part[cut + 1 :]
            elif head in _CLASSES:
                words.extend(_words_of(head))
                part = part[cut + 1 :]
        words.extend(w for w in _words_of(part) if w.sound)
    return words[:_MAX_WORDS], late


def _gap(s: str, i: int) -> int:
    c, last = s[i], i == len(s) - 1
    if c in "*+":
        return 0
    if last and c == "a" and i > 0 and s[i - 1] not in _VOWELS:
        return 150
    if c in _VOWELS:
        return 25 if last else 30
    if c == "H":
        return 30 if _at(s, i + 1) in _VOWELS else 10
    if c == "Y":
        return 15
    if c == "W":
        return 25
    return 180 if i == 0 else 100


def _cost(x: str, y: str) -> Optional[int]:
    return _COSTS.get(x + y if x < y else y + x)


def _swap(x: str, y: str, first: bool) -> int:
    if x == y:
        return 0
    c = _cost(x, y)
    if c is None:
        c = 160 if (x in _VOWELS) != (y in _VOWELS) else 100
    return c * 2 if first and c >= 40 and x not in _VOWELS else c


def _size(s: str) -> int:
    return sum(10 if c in "*+" else 40 if c in _VOWELS else 60 if c in "HYW" else 100 for c in s)


@lru_cache(maxsize=50000)
def _sound_score(a: str, b: str, least: int) -> int:
    """0 to 100. It stops with 0 as soon as the score cannot reach ``least``."""
    if a == b:
        return 100
    size = max(_size(a), _size(b))
    if not size:
        return 0
    limit = (101 - least) * size
    gaps = [_gap(b, j) for j in range(len(b))]
    row = [0]
    for g in gaps:
        row.append(row[-1] + g)
    for i, x in enumerate(a):
        g = _gap(a, i)
        nxt = [row[0] + g]
        for j, y in enumerate(b):
            nxt.append(
                min(row[j] + _swap(x, y, i == 0 and j == 0), row[j + 1] + g, nxt[j] + gaps[j])
            )
        if min(nxt) * 160 >= limit:
            return 0
        row = nxt
    score = 100 - row[-1] * 160 // size
    return score if score >= least else 0


def _word_score(a: _Word, b: _Word, turned: bool) -> tuple[int, str]:
    if a.text == b.text:
        return 100, "same"
    if a.cls and a.cls == b.cls:
        return 100, "spelling"
    if {a.cls, b.cls} == {"md", "mst"}:
        return 0, "similar"
    if a.initial or b.initial:
        x, y = a.initial or a.sound[0], b.initial or b.sound[0]
        if a.initial and b.initial:
            return (100 if x == y else 0), "spelling"
        if turned:
            return 0, "initial"
        cost = 0 if x == y else _cost(x, y)
        return (90 if cost is not None and cost <= 20 else 0), "initial"
    # Two words from different known lists are different names, however close they sound.
    if a.cls and b.cls:
        return 0, "similar"
    score = _sound_score(a.sound, b.sound, _KEEP)
    return score, "spelling" if score >= _SAME else "similar"


def _weight(words: list[_Word], start: int, n: int) -> int:
    return sum(w.weight for w in words[start : start + n])


def _text(words: list[_Word], start: int, n: int) -> str:
    return " ".join(w.text for w in words[start : start + n])


def _whole(words: Iterable[_Word]) -> bool:
    return all(not w.initial for w in words)


def _join(words: Iterable[_Word]) -> str:
    return _squeeze("".join(w.sound for w in words))


def _join_score(words: list[_Word], one: _Word) -> int:
    if not _whole(words) or one.initial:
        return 0
    sound = _join(words)
    return 0 if abs(len(sound) - len(one.sound)) > 4 else _sound_score(sound, one.sound, _JOIN)


def _align(a: list[_Word], b: list[_Word], moved: str = "") -> tuple[int, list[_Pair]]:
    """``moved`` names the side whose first word came from the end: it has no neighbour to join."""
    lo_a, lo_b = int(moved == "a"), int(moved == "b")
    best: list[list[tuple[int, Optional[_Pair], int, int]]] = []
    for i in range(len(a) + 1):
        best.append([])
        for j in range(len(b) + 1):
            options: list[tuple[int, Optional[_Pair], int, int]] = []

            def take(ni: int, nj: int, score: int, code: str) -> None:
                w = _weight(a, i - ni, ni) + _weight(b, j - nj, nj)
                pair = _Pair(i - ni, ni, j - nj, nj, score, code)
                options.append((best[i - ni][j - nj][0] + w * score, pair, i - ni, j - nj))

            if i and j:
                score, code = _word_score(a[i - 1], b[j - 1], moved != "")
                if score >= _KEEP:
                    take(1, 1, score, code)
            for n in (2, 3):
                if i >= n + lo_a and j:
                    score = _join_score(a[i - n : i], b[j - 1])
                    if score >= _JOIN:
                        take(n, 1, score, "joined")
                if j >= n + lo_b and i:
                    score = _join_score(b[j - n : j], a[i - 1])
                    if score >= _JOIN:
                        take(1, n, score, "joined")
            if i:
                options.append((best[i - 1][j][0], None, i - 1, j))
            if j:
                options.append((best[i][j - 1][0], None, i, j - 1))
            # max() keeps the first of equal options, as the TypeScript code does.
            best[i].append(max(options, key=lambda o: o[0]) if options else (0, None, 0, 0))
    pairs: list[_Pair] = []
    i, j = len(a), len(b)
    while i or j:
        _, pair, i, j = best[i][j]
        if pair:
            pairs.append(pair)
    return best[-1][-1][0], pairs[::-1]


def _check(value: object) -> str:
    if not isinstance(value, str):
        raise TypeError("A name must be a string")
    if utf16_len(value) > _MAX_LENGTH:
        raise ValueError(f"A name can have at most {_MAX_LENGTH} characters")
    return value


def match_names(a: str, b: str, *, match: int = 88, review: int = 70) -> NameMatch:
    """Compare two names of people, in Bangla or English letters, and say why.

    The score ranks pairs. It is not a probability, and two people can share a name. Use it to sort
    records for a person to check, together with a date of birth or an ID number. Do not use it
    alone to accept or refuse anyone.

    >>> match_names("মোঃ রহিম উদ্দিন", "Md. Raheem Uddin").verdict
    'match'
    """
    a, b = _check(a), _check(b)
    if not 0 <= review <= match <= 100:
        raise ValueError("Thresholds need 0 <= review <= match <= 100")
    left, late_a = _parse(a)
    right, late_b = _parse(b)
    reasons: list[NameReason] = []
    if late_a != late_b:
        reasons.append(NameReason("late", trim(a) if late_a else "", trim(b) if late_b else "", 0))
    if not left or not right:
        return NameMatch(0, "different", reasons)

    total = _weight(left, 0, len(left)) + _weight(right, 0, len(right))
    gain, pairs = _align(left, right)
    turned = False
    if sum(p.ni for p in pairs) < len(left) and sum(p.nj for p in pairs) < len(right):
        first, second = left, right
        for x, y, moved in (
            (first[-1:] + first[:-1], second, "a"),
            (first, second[-1:] + second[:-1], "b"),
        ):
            g, ps = _align(x, y, moved)
            if g - total * 5 > gain:
                gain, pairs, left, right, turned = g - total * 5, ps, x, y, True
    score = max(0, gain) // total

    used_a = {p.i + k for p in pairs for k in range(p.ni)}
    used_b = {p.j + k for p in pairs for k in range(p.nj)}
    for p in pairs:
        if p.code != "same":
            reasons.append(
                NameReason(p.code, _text(left, p.i, p.ni), _text(right, p.j, p.nj), p.score)
            )
    only_a = [w for k, w in enumerate(left) if k not in used_a]
    only_b = [w for k, w in enumerate(right) if k not in used_b]
    reasons.extend(NameReason("missing", w.text, "", 0) for w in only_a)
    reasons.extend(NameReason("missing", "", w.text, 0) for w in only_b)
    if turned:
        reasons.append(NameReason("order", "", "", 0))
    for p_cls, q_cls in (("md", "mst"), ("mst", "md")):
        l_word = next((w for w in only_a if w.cls == p_cls), None)
        r_word = next((w for w in only_b if w.cls == q_cls), None)
        if l_word and r_word:
            reasons.append(NameReason("prefix-conflict", l_word.text, r_word.text, 0))
            score = min(score, match - 1)
    score = max(0, score)

    def verdict() -> str:
        if score < review:
            return "different"
        if score < match or any(w.weight >= 50 for w in only_a + only_b):
            return "review"
        evidence = 0
        for p in pairs:
            w = max(_weight(left, p.i, p.ni), _weight(right, p.j, p.nj))
            if w >= 50 and (p.code == "initial" or p.score < _SAME):
                return "review"
            if p.code != "initial" and w > 20:
                evidence += w
        return "match" if evidence >= 70 else "review"

    return NameMatch(score, verdict(), reasons)


def name_keys(name: str) -> list[str]:
    """Keys for finding candidate pairs in a large list.

    Index each record under its keys, then run ``match_names`` only on records that share one.

    >>> name_keys("মোঃ রহিম") == name_keys("Md. Raheem")
    True
    """
    words, _ = _parse(_check(name))
    keys: set[str] = set()

    def add(sound: str) -> None:
        out = ""
        for c in sound:
            if c in _VOWELS or c in "HYW":
                continue
            k = _COARSE.get(c, c)
            if out[-1:] != k:
                out += k
        keys.add(out or "~" + _squeeze(sound).replace("*", "").replace("+", ""))

    real = [w for w in words if not w.initial]
    rare = [w for w in real if w.weight >= 90]
    for w in rare:
        add(w.sound)
    for x, y in zip(real, real[1:]):
        if x.weight > 20 and y.weight > 20:
            add(_join((x, y)))
    if not rare:
        keys.update(w.cls for w in real if w.weight > 20 or len(real) == 1)
    return sorted(keys)
