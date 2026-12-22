"""The cases every language must pass. They are made by spec/spec.test.ts."""

import dataclasses
import io
import json
import re
import unittest
import zipfile
from pathlib import Path

import bangla_kit as kit

SPEC = Path(__file__).resolve().parents[3] / "spec"


def snake(s):
    return re.sub("(?<=[a-z])([A-Z])", r"_\1", s).lower()


def camel(s):
    return re.sub("_([a-z])", lambda m: m[1].upper(), s)


def plain(x):
    """A result in the shape of the shared cases."""
    if isinstance(x, kit.SmsChange):
        return {"code": x.code, "from": x.before, "to": x.after, "count": x.count}
    if hasattr(x, "_asdict"):
        x = x._asdict()
    elif dataclasses.is_dataclass(x):
        x = {f.name: getattr(x, f.name) for f in dataclasses.fields(x)}
    if isinstance(x, dict):
        return {camel(k): plain(v) for k, v in x.items() if v is not None}
    if isinstance(x, list):
        return [plain(v) for v in x]
    return x


def options(x):
    out = {snake(k): v for k, v in x.items()}
    if "limits" in out:
        out["limits"] = {k: (v["single"], v["multi"]) for k, v in out["limits"].items()}
    return out


class SharedCases(unittest.TestCase):
    maxDiff = None

    def check(self, name):
        cases = json.loads((SPEC / "cases" / f"{name}.json").read_text(encoding="utf-8"))
        self.assertGreater(len(cases), 0)
        fn = getattr(kit, snake(name))
        for case in cases:
            args = [a for a in case["args"] if not isinstance(a, dict)]
            opts = options(next((a for a in case["args"] if isinstance(a, dict)), {}))
            with self.subTest(args=case["args"]):
                if "error" in case:
                    with self.assertRaises((ValueError, TypeError)):
                        fn(*args, **opts)
                else:
                    self.assertEqual(plain(fn(*args, **opts)), case["want"])

    def check_office(self, data, opts, want):
        r = kit.convert_office(data, **options(opts))
        for key in ("kind", "words", "fonts", "text", "check"):
            self.assertEqual(getattr(r, key), want[key], key)
        self.assertEqual(r.notes, {n["code"]: n["count"] for n in want["notes"]})
        before, after = zipfile.ZipFile(io.BytesIO(data)), zipfile.ZipFile(io.BytesIO(r.file))
        self.assertEqual(before.namelist(), after.namelist())
        for name in after.namelist():
            new = after.read(name)
            if name in want["changed"]:
                self.assertEqual(new.decode("utf-8"), want["changed"][name], name)
            else:
                self.assertEqual(new, before.read(name), name)

    def test_office_files(self):
        spec = json.loads((SPEC / "cases" / "office.json").read_text(encoding="utf-8"))
        for f in spec["files"]:
            with self.subTest(file=f["file"]):
                self.check_office((SPEC / "files" / f["file"]).read_bytes(), {}, f["want"])
        for i, p in enumerate(spec["packages"]):
            out = io.BytesIO()
            with zipfile.ZipFile(out, "w") as z:
                for name, xml in p["parts"].items():
                    z.writestr(name, xml)
            with self.subTest(package=i):
                self.check_office(out.getvalue(), p["opts"], p["want"])


for path in sorted((SPEC / "cases").glob("*.json")):
    if path.stem != "office":
        setattr(SharedCases, f"test_{snake(path.stem)}", lambda self, n=path.stem: self.check(n))

if __name__ == "__main__":
    unittest.main()
