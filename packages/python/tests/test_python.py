"""What the shared cases cannot check: the README, Python types and damaged files."""

import doctest
import unittest
from decimal import Decimal
from pathlib import Path

import bangla_kit as kit

ROOT = Path(__file__).resolve().parents[1]


class PythonOnly(unittest.TestCase):
    def test_readme(self):
        r = doctest.testfile(str(ROOT / "README.md"), module_relative=False, encoding="utf-8")
        self.assertGreater(r.attempted, 15)
        self.assertEqual(r.failed, 0)

    def test_number_types(self):
        for value in (1250.5, "1250.50", Decimal("1250.5"), "১,২৫০.৫০"):
            self.assertEqual(kit.format_lakh(value, fraction_digits=2), "1,250.50")
        for value in (True, None, float("nan"), Decimal("Infinity"), "1e5", ""):
            with self.assertRaises((ValueError, TypeError)):
                kit.to_words(value)

    def test_damaged_files(self):
        good = (ROOT / "../../spec/files/in.docx").resolve().read_bytes()
        for bad in (b"", b"no", good[: len(good) // 2], b"\xd0\xcf\x11\xe0"):
            with self.assertRaises(ValueError):
                kit.convert_office(bad)
        with self.assertRaises(TypeError):
            kit.convert_office("in.docx")
        for i in range(0, len(good), len(good) // 100):
            bad = bytearray(good)
            bad[i] ^= 0x55
            try:
                kit.convert_office(bytes(bad))
            except ValueError:
                pass


if __name__ == "__main__":
    unittest.main()
