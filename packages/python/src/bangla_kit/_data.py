"""The tables shared with the TypeScript, PHP and Java packages."""

from __future__ import annotations

import json
import re
from importlib import resources
from typing import Any

DATA: dict[str, Any] = json.loads(
    resources.files(__package__).joinpath("data.json").read_text(encoding="utf-8")
)

# What JavaScript calls white space. Python's own idea of it differs in a few characters.
SPACE = "\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"


def utf16_len(s: str) -> int:
    """Length in UTF-16 units, which is how SMS and the other packages count."""
    return len(s) + sum(1 for c in s if ord(c) > 0xFFFF)


_EDGES = re.compile(f"\\A[{SPACE}]+|[{SPACE}]+\\Z")


def trim(s: str) -> str:
    return _EDGES.sub("", s)
