"""Bangla and Bangladesh tools: name matching, SMS cost, Bijoy conversion, numbers and IDs.

The TypeScript, PHP and Java packages use the same data and pass the same tests.
"""

from .bijoy import bijoy_to_unicode, unicode_to_bijoy
from .ids import Nid, Phone, is_valid_nid, is_valid_phone, parse_nid, parse_phone
from .names import NameMatch, NameReason, match_names, name_keys
from .numbers import format_lakh, to_bangla_digits, to_english_digits, to_taka, to_words
from .office import ConvertedOffice, convert_office, is_bijoy_font
from .sms import SmsChange, SmsInfo, SmsPlan, optimize_sms, sms_info

__version__ = "0.3.0"
__all__ = [
    "ConvertedOffice",
    "NameMatch",
    "NameReason",
    "Nid",
    "Phone",
    "SmsChange",
    "SmsInfo",
    "SmsPlan",
    "bijoy_to_unicode",
    "convert_office",
    "format_lakh",
    "is_bijoy_font",
    "is_valid_nid",
    "is_valid_phone",
    "match_names",
    "name_keys",
    "optimize_sms",
    "parse_nid",
    "parse_phone",
    "sms_info",
    "to_bangla_digits",
    "to_english_digits",
    "to_taka",
    "to_words",
    "unicode_to_bijoy",
]
