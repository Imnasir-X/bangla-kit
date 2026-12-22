"""Convert Bijoy text in Word, Excel and PowerPoint files to Unicode.

This follows packages/core/src/office.ts.
"""

from __future__ import annotations

import io
import re
import zipfile
import zlib
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Callable, Optional, Union

from ._data import SPACE
from ._xml import El, attr, find, parse_xml, prefix_for, write_xml
from .bijoy import _CP1252, bijoy_to_unicode

_MAX_PART = 256 * 1024 * 1024
_LEFTOVER = re.compile(
    "[A-Za-z\u0080-\u024f\u02c6\u02dc\u2020-\u2022\u2030-\u203a\u20ac\u2122\ufffd]"
)
_BANGLA = re.compile("[\u0980-\u09ff]")
_WORDS = re.compile(f"[{SPACE}]+|[^{SPACE}]+")


def is_bijoy_font(name: str) -> bool:
    """SutonnyMJ, SulekhaMJ and the other *MJ fonts hold Bijoy text. *OMJ fonts are Unicode."""
    n = name.strip().lower()
    return n.endswith("mj") and not n.endswith("omj")


@dataclass(frozen=True)
class ConvertedOffice:
    #: The new file. The input is never changed.
    file: bytes
    #: docx, xlsx or pptx
    kind: str
    #: Number of words that changed. 0 means the file had no Bijoy text.
    words: int
    fonts: list[str]
    #: The text of the new file, for a preview or a search index
    text: str
    #: Words that may not have converted fully, for a person to check. At most 200.
    check: list[str]
    #: What else to look at: numbers, list-numbers, formula-text or symbols, with a count
    notes: dict[str, int]


class _Job:
    def __init__(self, font: str, extra: Iterable[str]) -> None:
        self.font = font
        self.extra = {f.strip().lower() for f in extra}
        self.words = 0
        self.fonts: dict[str, None] = {}
        self.check: dict[str, None] = {}
        self.notes: dict[str, int] = {}

    def is_bijoy(self, name: Optional[str]) -> bool:
        return name is not None and (is_bijoy_font(name) or name.strip().lower() in self.extra)

    def note(self, code: str) -> None:
        self.notes[code] = self.notes.get(code, 0) + 1

    def convert(self, pieces: list[str]) -> list[str]:
        """Convert pieces of one text. A split word is converted whole, into its first piece."""
        starts, n = [], 0
        for p in pieces:
            starts.append(n)
            n += len(p)
        out = ["" for _ in pieces]
        k = 0
        for m in _WORDS.finditer("".join(pieces)):
            while k + 1 < len(starts) and starts[k + 1] <= m.start():
                k += 1
            word = m[0]
            if not re.match(f"[{SPACE}]", word):
                word = bijoy_to_unicode(word)
                if word != m[0]:
                    self.words += 1
                if _LEFTOVER.search(word) and len(self.check) < 200:
                    self.check[word] = None
            out[k] += word
        return out

    def one(self, text: str) -> str:
        return self.convert([text])[0]

    def flush(self, group: list[El], preserve: bool = True) -> None:
        for el, text in zip(group, self.convert([g.text for g in group])):
            el.set_text(text, preserve)
        group.clear()


class _Package:
    def __init__(self, data: bytes) -> None:
        try:
            self.zip = zipfile.ZipFile(io.BytesIO(data))
        except zipfile.BadZipFile:
            raise ValueError("This is not an Office file, or it is damaged") from None
        self.docs: dict[str, El] = {}
        self.changed: set[str] = set()
        self.all = [i.filename for i in self.zip.infolist()]

    def names(self, pattern: str) -> list[str]:
        return [n for n in self.all if re.search(pattern, n)]

    def read(self, name: str) -> bytes:
        info = self.zip.getinfo(name)
        if info.flag_bits & 1:
            raise ValueError("This file is password protected")
        try:
            with self.zip.open(info) as f:
                data = f.read(_MAX_PART + 1)
        except (zipfile.BadZipFile, zlib.error, EOFError, OSError, NotImplementedError) as e:
            raise ValueError("This is not an Office file, or it is damaged") from e
        if len(data) > _MAX_PART:
            raise ValueError("This file is too large to convert")
        return data

    def xml(self, name: str) -> Optional[El]:
        if name not in self.docs:
            if name not in self.all:
                return None
            self.docs[name] = parse_xml(self.read(name).decode("utf-8-sig"))
        return self.docs[name]

    def must(self, name: str) -> El:
        doc = self.xml(name)
        assert doc is not None
        return doc

    def save(self) -> bytes:
        out = io.BytesIO()
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            for info in self.zip.infolist():
                name = info.filename
                data = (
                    write_xml(self.docs[name]).encode("utf-8")
                    if name in self.changed
                    else self.read(name)
                )
                new = zipfile.ZipInfo(name, info.date_time)
                new.compress_type = info.compress_type
                new.external_attr = info.external_attr
                z.writestr(new, data)
        return out.getvalue()


# ---------- Word ----------

_W = (
    "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
    "http://purl.oclc.org/ooxml/wordprocessingml/main",
)
_RPR_ORDER = (
    "rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof "
    "snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd "
    "fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath rPrChange"
).split()
_Prop = Callable[[El, str], Optional[El]]


def _put_in_order(rpr: El, w: str, name: str) -> El:
    old = rpr.child(w + name)
    if old:
        return old
    el = El(w + name, rpr)
    at = _RPR_ORDER.index(name)
    later = {w + n for n in _RPR_ORDER[at + 1 :]}
    place = next(
        (i for i, k in enumerate(rpr.kids) if isinstance(k, El) and k.tag in later), len(rpr.kids)
    )
    rpr.kids.insert(place, el)
    return el


def _font_of(fonts: Optional[El], w: str) -> Optional[str]:
    first = attr(fonts, w + "ascii")
    return attr(fonts, w + "hAnsi") if first is None else first


def _resolver(styles: Optional[El], w: str) -> _Prop:
    """Finds a run property as Word does: run, character style, paragraph style, defaults."""
    by_id: dict[str, El] = {}
    base = defaults = None
    if styles:
        for s in styles.iter(w + "style"):
            by_id[s.get(w + "styleId") or ""] = s
            if s.get(w + "default") in ("1", "true") and s.get(w + "type") == "paragraph":
                base = s
        defaults = find(next(styles.iter(w + "rPrDefault"), None), w + "rPr")

    def chain(s: Optional[El]) -> list[El]:
        out: list[El] = []
        while s and s not in out:
            out.append(s)
            s = by_id.get(attr(s.child(w + "basedOn"), w + "val") or "")
        return out

    def style(ref: Optional[El]) -> Optional[El]:
        return by_id.get(attr(ref, w + "val") or "")

    def prop(run: El, name: str) -> Optional[El]:
        own = run.child(w + "rPr")
        ppr = find(run.ancestor(w + "p"), w + "pPr")
        places = [own]
        places += [s.child(w + "rPr") for s in chain(style(find(own, w + "rStyle")))]
        places += [s.child(w + "rPr") for s in chain(style(find(ppr, w + "pStyle")) or base)]
        places.append(defaults)
        for rpr in places:
            hit = find(rpr, w + name)
            if hit and (
                name != "rFonts"
                or any(w + a in hit.attrs for a in ("ascii", "hAnsi", "asciiTheme", "hAnsiTheme"))
            ):
                return hit
        return None

    return prop


def _set_word_font(fonts: El, w: str, font: str) -> None:
    for a in ("asciiTheme", "hAnsiTheme", "cstheme", "hint"):
        fonts.set(w + a, None)
    for a in ("ascii", "hAnsi", "cs"):
        fonts.set(w + a, font)


def _restyle(run: El, prop: _Prop, w: str, font: str) -> None:
    # Word reads size, bold and italic for Bangla from the "complex script" twins.
    twins = [(n, prop(run, n)) for n in ("b", "i", "sz")]
    twin_values = [(n, el, attr(el, w + "val")) for n, el in twins]
    rpr = run.child(w + "rPr")
    if not rpr:
        rpr = El(w + "rPr", run)
        run.kids.insert(0, rpr)
    _set_word_font(_put_in_order(rpr, w, "rFonts"), w, font)
    for name, source, value in twin_values:
        if source:
            _put_in_order(rpr, w, name + "Cs").set(w + "val", value)


def _symbol(code: Optional[str]) -> Optional[str]:
    try:
        n = int(code or "", 16)
    except ValueError:
        return None
    if 0xF000 <= n <= 0xF0FF:
        n -= 0xF000
    return _CP1252.get(n, chr(n)) if 0x20 <= n <= 0xFF else None


def _word(pkg: _Package, job: _Job) -> str:
    main = pkg.must("word/document.xml")
    w = prefix_for(main, _W)
    if w is None:
        raise ValueError("This Word file cannot be read")
    prop = _resolver(pkg.xml("word/styles.xml"), w)
    text = ""
    for name in pkg.names(
        r"^word/(document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$"
    ):
        changed, words = _word_part(pkg.must(name), w, prop, job)
        if changed:
            pkg.changed.add(name)
        if name == "word/document.xml":
            text = words
    # The styles still name the old font. Change them last, because the runs above read them.
    for name in ("word/styles.xml", "word/numbering.xml"):
        doc = pkg.xml(name)
        for fonts in list(doc.iter(w + "rFonts")) if doc else []:
            font = _font_of(fonts, w)
            if font is None or not job.is_bijoy(font):
                continue
            job.fonts[font] = None
            _set_word_font(fonts, w, job.font)
            pkg.changed.add(name)
            label = find(fonts.ancestor(w + "lvl"), w + "lvlText")
            if not label:
                continue
            old = label.get(w + "val") or ""
            label.set(
                w + "val",
                re.sub(
                    r"%[0-9]|[^%]+|%",
                    lambda m: m[0] if m[0].startswith("%") else job.one(m[0]),
                    old,
                ),
            )
            if re.search("%[0-9]", old):
                job.note("list-numbers")
    return text


def _word_part(doc: El, w: str, prop: _Prop, job: _Job) -> tuple[bool, str]:
    text: list[Union[str, El]] = []
    changed = False
    group: list[El] = []
    paragraph = revision = None
    is_text = (w + "t", w + "delText")
    for run in list(doc.iter(w + "r")):
        p = run.ancestor(w + "p")
        # A tracked deletion and the insertion beside it are two texts, not one word.
        change = run.ancestor(w + "del") or run.ancestor(w + "ins")
        if change is not revision:
            job.flush(group)
        revision = change
        if p is not paragraph:
            job.flush(group)
            if paragraph:
                text.append("\n")
            paragraph = p
        for sym in run.children(w + "sym"):
            if not job.is_bijoy(sym.get(w + "font")):
                continue
            ch = _symbol(sym.get(w + "char"))
            if ch is None:
                job.note("symbols")
                continue
            t = El(w + "t", run)
            t.set_text(ch)
            run.kids[run.kids.index(sym)] = t
        font = _font_of(prop(run, "rFonts"), w)
        plain = "".join(c.text for c in run.children(*is_text))
        bijoy = font is not None and job.is_bijoy(font) and not _BANGLA.search(plain)
        if bijoy and plain:
            job.fonts[font or ""] = None
            _restyle(run, prop, w, job.font)
            changed = True
        for c in run.children():
            if c.tag in is_text:
                if bijoy:
                    group.append(c)
                elif c.text:
                    job.flush(group)
                if c.tag == w + "t":
                    text.append(c)
            elif c.tag not in (w + "rPr", w + "lastRenderedPageBreak"):
                job.flush(group)
                text.append({w + "tab": "\t", w + "br": "\n"}.get(c.tag, ""))
    job.flush(group)
    return changed, "".join(t if isinstance(t, str) else t.text for t in text)


# ---------- shapes and text boxes in Excel and PowerPoint ----------

_A = (
    "http://schemas.openxmlformats.org/drawingml/2006/main",
    "http://purl.oclc.org/ooxml/drawingml/main",
)


def _drawing(doc: El, job: _Job, theme_font: Optional[str]) -> Optional[str]:
    a = prefix_for(doc, _A)
    if a is None:
        a = "a:"
    text = []
    changed = False
    for p in list(doc.iter(a + "p")):
        group: list[El] = []
        line: list[Union[str, El]] = []
        for r in p.children():
            if r.tag not in (a + "r", a + "fld"):
                if r.tag == a + "br":
                    job.flush(group, False)
                    line.append("\n")
                continue
            t = r.child(a + "t")
            if not t:
                continue
            line.append(t)
            rpr = r.child(a + "rPr")
            level = int(attr(p.child(a + "pPr"), "lvl") or 0) + 1
            font = attr(find(rpr, a + "latin"), "typeface")
            if font is None:
                font = attr(
                    find(p.parent, a + "lstStyle", f"{a}lvl{level}pPr", a + "defRPr", a + "latin"),
                    "typeface",
                )
            if font is None or font.startswith("+mn"):
                font = theme_font
            plain = t.text
            if font is None or not job.is_bijoy(font) or _BANGLA.search(plain):
                if plain:
                    job.flush(group, False)
                continue
            if not plain:
                continue
            group.append(t)
            job.fonts[font] = None
            changed = True
            if not rpr:
                rpr = El(a + "rPr", r)
                r.kids.insert(0, rpr)
            for tag in ("latin", "cs"):
                el = rpr.child(a + tag)
                if not el:
                    el = El(a + tag, rpr)
                    after = {"sym", "hlinkClick", "hlinkMouseOver", "rtl", "extLst"}
                    if tag == "latin":
                        after |= {"ea", "cs"}
                    place = next(
                        (
                            i
                            for i, k in enumerate(rpr.kids)
                            if isinstance(k, El) and k.tag[len(a) :] in after
                        ),
                        len(rpr.kids),
                    )
                    rpr.kids.insert(place, el)
                el.attrs = {}
                el.set("typeface", job.font)
        job.flush(group, False)
        text.append("".join(t if isinstance(t, str) else t.text for t in line))
    for el in doc.iter(a + "latin", a + "cs"):
        if job.is_bijoy(el.get("typeface")):
            el.attrs = {}
            el.set("typeface", job.font)
            changed = True
    return "\n".join(text) if changed else None


def _slides(pkg: _Package, job: _Job) -> str:
    theme = pkg.xml("ppt/theme/theme1.xml")
    minor = next(theme.iter("a:minorFont"), None) if theme else None
    theme_font = attr(find(minor, "a:latin"), "typeface")
    names = pkg.names(
        r"^ppt/(slides|notesSlides|slideLayouts|slideMasters|charts|diagrams)/[^/]+\.xml$"
    )

    def number(name: str) -> int:
        m = re.search(r"(\d+)\.xml$", name)
        return int(m[1]) if m else 0

    text = []
    for name in sorted(names, key=number):
        out = _drawing(pkg.must(name), job, theme_font)
        if out is None:
            continue
        pkg.changed.add(name)
        if name.startswith("ppt/slides/"):
            text.append(out)
    return "\n\n".join(text)


# ---------- Excel ----------

_S = (
    "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "http://purl.oclc.org/ooxml/spreadsheetml/main",
)


def _excel(pkg: _Package, job: _Job) -> str:
    styles = pkg.xml("xl/styles.xml")
    s = prefix_for(styles, _S) if styles else None
    if styles is None or s is None:
        raise ValueError("This Excel file cannot be read")
    sheet_styles = styles.child(s + "styleSheet")
    fonts_el = find(sheet_styles, s + "fonts")
    fonts = (
        [attr(f.child(s + "name"), "val") for f in fonts_el.children(s + "font")]
        if fonts_el
        else []
    )
    xfs = find(sheet_styles, s + "cellXfs")

    def pick(items: list[Optional[str]], i: int) -> Optional[str]:
        return items[i] if 0 <= i < len(items) else None

    cell_font = (
        [pick(fonts, int(x.get("fontId") or 0)) for x in xfs.children(s + "xf")] if xfs else []
    )

    def font_of(c: El) -> Optional[str]:
        return pick(cell_font, int(c.get("s") or 0))

    def convert_string(si: El, font: Optional[str]) -> bool:
        group: list[El] = []
        changed = False
        for k in si.children(s + "t", s + "r"):
            t = k if k.tag == s + "t" else k.child(s + "t")
            if not t:
                continue
            own = None if k is t else find(k, s + "rPr", s + "rFont")
            name = own.get("val") if own else font
            plain = t.text
            if name is not None and job.is_bijoy(name) and plain and not _BANGLA.search(plain):
                job.fonts[name] = None
                group.append(t)
                changed = True
            elif plain:
                job.flush(group)
            if own and job.is_bijoy(name):
                own.set("val", job.font)
                changed = True
        job.flush(group)
        return changed

    def plain_text(si: El) -> str:
        out = ""
        for k in si.children(s + "t", s + "r"):
            t = k if k.tag == s + "t" else k.child(s + "t")
            out += t.text if t else ""
        return out

    sheets = [
        (n, pkg.must(n), list(pkg.must(n).iter(s + "c")))
        for n in pkg.names(r"^xl/worksheets/[^/]+\.xml$")
    ]
    shared = "xl/sharedStrings.xml"
    sst = find(pkg.xml(shared), s + "sst")
    items = sst.children(s + "si") if sst else []

    # One shared string can be used by a Bijoy cell and by an English one. Those need two versions.
    bijoy_use: dict[int, str] = {}
    other_use: set[int] = set()
    for _, _, cells in sheets:
        for c in cells:
            if c.get("t") == "s":
                i = int((c.child(s + "v") or c).text)
                font = font_of(c)
                if font is not None and job.is_bijoy(font):
                    bijoy_use[i] = font
                else:
                    other_use.add(i)
    moved: dict[int, int] = {}
    for i, si in enumerate(list(items)):
        font = bijoy_use.get(i)
        other = i in other_use or font is None
        if sst and font is not None and other:
            copy = si.copy(sst)
            if convert_string(copy, font):
                sst.kids.append(copy)
                moved[i] = len(items)
                items.append(copy)
                pkg.changed.add(shared)
        if convert_string(si, None if other else font):
            pkg.changed.add(shared)
    if sst and moved and "uniqueCount" in sst.attrs:
        sst.set("uniqueCount", str(len(items)))

    text: list[str] = []
    quoted = 0
    columns: list[tuple[str, str]] = []
    for name, doc, cells in sheets:
        by_ref: dict[str, str] = {}
        row: Optional[El] = None
        line: list[str] = []
        for c in cells:
            if c.parent is not row:
                if row:
                    text.append("\t".join(line))
                row, line = c.parent, []
            font = font_of(c)
            bijoy = job.is_bijoy(font)
            kind = c.get("t") or "n"
            v = c.child(s + "v")
            shown = v.text if v else ""
            if kind == "s" and v:
                i = int(shown)
                if bijoy and i in moved:
                    i = moved[i]
                    v.kids = [str(i)]
                    pkg.changed.add(name)
                shown = plain_text(items[i]) if i < len(items) else ""
                if bijoy:
                    by_ref[c.get("r") or ""] = shown
            elif kind == "inlineStr":
                inline = c.child(s + "is")
                if inline and convert_string(inline, font):
                    pkg.changed.add(name)
                shown = plain_text(inline) if inline else ""
                if bijoy:
                    by_ref[c.get("r") or ""] = shown
            elif kind == "str" and v and bijoy and not _BANGLA.search(shown):
                shown = job.one(shown)  # the last result of a formula
                v.set_text(shown, False)
                pkg.changed.add(name)
            elif kind == "n" and v and bijoy:
                job.fonts[font or ""] = None
                job.note("numbers")
            f = c.child(s + "f")
            if f and re.search(f'"[^"]*[^{SPACE}"0-9][^"]*"', f.text):
                quoted += 1
            line.append(shown)
        if row:
            text.append("\t".join(line))

        parts = [
            s + side + end for end in ("Header", "Footer") for side in ("odd", "even", "first")
        ]
        for hf in list(doc.iter(*parts)):
            new = _header_footer(hf.text, job)
            if new != hf.text:
                hf.set_text(new, False)
                pkg.changed.add(name)

        # Excel refuses a table whose column names differ from its header cells.
        rels = pkg.xml(re.sub(r"([^/]+)$", r"_rels/\1.rels", name))
        for rel in rels.iter("Relationship") if rels else []:
            if not (rel.get("Type") or "").endswith("/table"):
                continue
            path = re.sub(r"^\.\./", "xl/", rel.get("Target") or "")
            path = re.sub("^/", "", path)
            table = find(pkg.xml(path), s + "table")
            at = re.match(r"([A-Z]+)(\d+)", attr(table, "ref") or "")
            if not table or not at or table.get("headerRowCount") == "0":
                continue
            first = _column_number(at[1])
            cols = table.child(s + "tableColumns")
            for i, col in enumerate(cols.children(s + "tableColumn") if cols else []):
                now = by_ref.get(_column_name(first + i) + at[2])
                old = col.get("name")
                if now is None or old is None or now == old:
                    continue
                col.set("name", now)
                columns.append((old, now))
                pkg.changed.add(path)
    if quoted and job.fonts:
        job.notes["formula-text"] = quoted
    if columns:
        for name, doc, _ in sheets:
            for f in list(doc.iter(s + "f")):
                old = new = f.text
                for a, b in columns:
                    new = new.replace(f"[{a}]", f"[{b}]")
                if new != old:
                    f.set_text(new, False)
                    pkg.changed.add(name)

    for name in pkg.names(r"^xl/comments/?[^/]*\.xml$"):
        for t in list(pkg.must(name).iter(s + "text")):
            if convert_string(t, None):
                pkg.changed.add(name)
    for name in pkg.names(r"^xl/(drawings|charts)/[^/]+\.xml$"):
        out = _drawing(pkg.must(name), job, None)
        if out is not None:
            pkg.changed.add(name)
            text.append(out)
    for n in styles.iter(s + "name"):
        if job.is_bijoy(n.get("val")):
            n.set("val", job.font)
            pkg.changed.add("xl/styles.xml")
    return "\n".join(text)


def _header_footer(code: str, job: _Job) -> str:
    """&"SutonnyMJ,Regular"Avwg sets the font for the text after it, up to the next section."""
    font: Optional[str] = None

    def one(m: re.Match[str]) -> str:
        nonlocal font
        if m[1] is not None:
            font = m[1]
            if not job.is_bijoy(font):
                return m[0]
            job.fonts[font] = None
            return f'&"{job.font}{m[2]}"'
        if m[0] in ("&L", "&C", "&R"):
            font = None
        if m[0].startswith("&") or not job.is_bijoy(font) or _BANGLA.search(m[0]):
            return m[0]
        return job.one(m[0])

    return re.sub(r'&"([^",]*)([^"]*)"|&[LCR]|&[0-9]+|&K[0-9A-F]{6}|&.|[^&]+', one, code)


def _column_number(name: str) -> int:
    n = 0
    for c in name:
        n = n * 26 + ord(c) - 64
    return n


def _column_name(n: int) -> str:
    out = ""
    while n > 0:
        n, k = divmod(n - 1, 26)
        out = chr(65 + k) + out
    return out


def convert_office(
    data: bytes, *, font: str = "Nirmala UI", bijoy_fonts: Iterable[str] = ()
) -> ConvertedOffice:
    """Convert the Bijoy text in a .docx, .xlsx or .pptx file to Unicode.

    Only text set in a Bijoy font changes, so English in Arial stays English. BETA: compare the
    result with the original before you replace it. Save old .doc, .xls and .ppt files as the new
    type first.

    ``bijoy_fonts`` names more fonts to treat as Bijoy, besides every name that ends in MJ.
    """
    if not isinstance(data, (bytes, bytearray, memoryview)):
        raise TypeError("convert_office expects bytes")
    data = bytes(data)
    if data[:2] == b"\xd0\xcf":
        raise ValueError(
            "This is an old .doc, .xls or .ppt file, or it has a password. "
            "Save it as .docx, .xlsx or .pptx first"
        )
    pkg = _Package(data)
    job = _Job(font, bijoy_fonts)
    if "word/document.xml" in pkg.all:
        kind, text = "docx", _word(pkg, job)
    elif "xl/workbook.xml" in pkg.all:
        kind, text = "xlsx", _excel(pkg, job)
    elif "ppt/presentation.xml" in pkg.all:
        kind, text = "pptx", _slides(pkg, job)
    else:
        raise ValueError("This is not a .docx, .xlsx or .pptx file")
    return ConvertedOffice(
        file=pkg.save(),
        kind=kind,
        words=job.words,
        fonts=list(job.fonts),
        text=text,
        check=list(job.check),
        notes=job.notes,
    )
