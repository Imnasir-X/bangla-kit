"""A small XML reader and writer for Office files.

It keeps everything it does not understand exactly as it was, and never fetches an entity.
"""

from __future__ import annotations

import re
from collections.abc import Iterator
from typing import Optional, Union

_TAG = re.compile(r"""<([^\s/>!?]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(/?)>""")
_ATTR = re.compile(r"""([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')""")
_REF = re.compile(r"&(?:#[xX]([0-9a-fA-F]+)|#([0-9]+)|([A-Za-z0-9_]+));")
_NAMED = {"lt": "<", "gt": ">", "amp": "&", "quot": '"', "apos": "'"}


class El:
    """An element. Attribute values and text stay escaped, as in the file."""

    __slots__ = ("attrs", "kids", "parent", "tag")

    def __init__(self, tag: str, parent: Optional[El]) -> None:
        self.tag = tag
        self.attrs: dict[str, str] = {}
        self.kids: list[Union[El, str]] = []
        self.parent = parent

    def get(self, name: str) -> Optional[str]:
        v = self.attrs.get(name)
        return None if v is None else unescape(v)

    def set(self, name: str, value: Optional[str]) -> None:
        if value is None:
            self.attrs.pop(name, None)
        else:
            self.attrs[name] = escape(value)

    def children(self, *tags: str) -> list[El]:
        return [k for k in self.kids if isinstance(k, El) and (not tags or k.tag in tags)]

    def child(self, tag: str) -> Optional[El]:
        return next((k for k in self.kids if isinstance(k, El) and k.tag == tag), None)

    def iter(self, *tags: str) -> Iterator[El]:
        """Every element with one of these tags, in document order."""
        stack = [iter(self.kids)]
        while stack:
            for k in stack[-1]:
                if isinstance(k, El):
                    if k.tag in tags:
                        yield k
                    stack.append(iter(k.kids))
                    break
            else:
                stack.pop()

    def ancestor(self, tag: str) -> Optional[El]:
        p = self.parent
        while p is not None and p.tag != tag:
            p = p.parent
        return p

    @property
    def text(self) -> str:
        out = []
        for k in self.kids:
            if isinstance(k, El):
                out.append(k.text)
            elif k.startswith("<![CDATA["):
                out.append(k[9:-3])
            elif not k.startswith("<"):
                out.append(unescape(k))
        return "".join(out)

    def set_text(self, value: str, preserve: bool = True) -> None:
        self.kids = [escape(value)] if value else []
        self.set("xml:space", "preserve" if preserve else None)

    def copy(self, parent: El) -> El:
        out = El(self.tag, parent)
        out.attrs = dict(self.attrs)
        out.kids = [k.copy(out) if isinstance(k, El) else k for k in self.kids]
        return out


def find(el: Optional[El], *path: str) -> Optional[El]:
    """The first child along a path of tags, or None."""
    for tag in path:
        if el is None:
            return None
        el = el.child(tag)
    return el


def attr(el: Optional[El], name: str) -> Optional[str]:
    return None if el is None else el.get(name)


def unescape(s: str) -> str:
    def one(m: re.Match[str]) -> str:
        if m[3] is not None:
            return _NAMED.get(m[3], m[0])
        n = int(m[1], 16) if m[1] else int(m[2])
        return chr(n) if n <= 0x10FFFF else m[0]

    return _REF.sub(one, s) if "&" in s else s


def escape(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def parse_xml(xml: str) -> El:
    damaged = ValueError("This file is damaged: its XML cannot be read")
    root = at = El("", None)
    i = 0
    while i < len(xml):
        start = xml.find("<", i)
        if start < 0:
            start = len(xml)
        if start > i:
            at.kids.append(xml[i:start])
            i = start
            continue
        mark = next(
            (
                end
                for begin, end in (("<!--", "-->"), ("<![CDATA[", "]]>"), ("<?", "?>"))
                if xml.startswith(begin, i)
            ),
            None,
        )
        if mark or xml.startswith("</", i):
            end = xml.find(mark or ">", i)
            if end < 0:
                raise damaged
            end += len(mark or ">")
            if mark:
                at.kids.append(xml[i:end])
            elif at.parent is None or xml[i + 2 : end - 1].strip() != at.tag:
                raise damaged
            else:
                at = at.parent
            i = end
            continue
        m = _TAG.match(xml, i)
        if not m:
            raise damaged  # also refuses <!DOCTYPE, which Office files never have
        el = El(m[1], at)
        for a in _ATTR.finditer(m[2]):
            el.attrs[a[1]] = a[2] if a[2] is not None else a[3].replace('"', "&quot;")
        at.kids.append(el)
        if not m[3]:
            at = el
        i = m.end()
    if at is not root:
        raise damaged
    return root


def write_xml(root: El) -> str:
    out: list[str] = []

    def walk(el: El) -> None:
        for k in el.kids:
            if not isinstance(k, El):
                out.append(k)
                continue
            out.append("<" + k.tag + "".join(f' {n}="{v}"' for n, v in k.attrs.items()))
            if k.kids:
                out.append(">")
                walk(k)
                out.append(f"</{k.tag}>")
            else:
                out.append("/>")

    walk(root)
    return "".join(out)


def prefix_for(root: El, uris: tuple[str, ...]) -> Optional[str]:
    """The prefix, with its colon, that the file uses for a namespace. "" for the default one."""
    for el in root.children():
        for name, value in el.attrs.items():
            if value in uris:
                if name == "xmlns":
                    return ""
                if name.startswith("xmlns:"):
                    return name[6:] + ":"
    return None
