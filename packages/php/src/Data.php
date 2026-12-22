<?php

declare(strict_types=1);

namespace BanglaKit;

/**
 * The tables shared with the TypeScript, Python and Java packages, and a few text helpers.
 *
 * @internal
 */
final class Data
{
    /** What JavaScript calls white space, for use inside a character class. */
    public const SPACE = '\t\n\x{0B}\f\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}';

    /** @var array<string, mixed>|null */
    private static ?array $data = null;

    /** @return array<mixed> */
    public static function get(string $part): array
    {
        if (self::$data === null) {
            $json = file_get_contents(__DIR__ . '/../data/data.json');
            self::$data = json_decode((string) $json, true, 512, JSON_THROW_ON_ERROR);
        }
        return self::$data[$part];
    }

    /** @return list<string> */
    public static function chars(string $text): array
    {
        self::check($text);
        return $text === '' ? [] : mb_str_split($text, 1, 'UTF-8');
    }

    public static function check(string $text): void
    {
        if (!mb_check_encoding($text, 'UTF-8')) {
            throw new \InvalidArgumentException('The text is not valid UTF-8');
        }
    }

    public static function trim(string $text): string
    {
        return self::replace('/\A[' . self::SPACE . ']+|[' . self::SPACE . ']+\z/u', '', $text);
    }

    public static function replace(string $pattern, string $with, string $text): string
    {
        $out = preg_replace($pattern, $with, $text);
        if ($out === null) {
            throw new \RuntimeException('Text could not be read: ' . preg_last_error_msg());
        }
        return $out;
    }

    /** @param callable(array<int, string|null>): string $fn */
    public static function swap(string $pattern, callable $fn, string $text): string
    {
        $out = preg_replace_callback($pattern, $fn, $text, -1, $count, PREG_UNMATCHED_AS_NULL);
        if ($out === null) {
            throw new \RuntimeException('Text could not be read: ' . preg_last_error_msg());
        }
        return $out;
    }

    /** Length in UTF-16 units, which is how SMS and the other packages count. */
    public static function utf16Length(string $text): int
    {
        return intdiv(strlen(mb_convert_encoding($text, 'UTF-16LE', 'UTF-8')), 2);
    }

    /** NFC. Without the intl extension it handles Bangla letters, which is what matters here. */
    public static function nfc(string $text): string
    {
        if (class_exists(\Normalizer::class)) {
            $out = \Normalizer::normalize($text, \Normalizer::FORM_C);
            if ($out !== false) {
                return $out;
            }
        }
        return strtr($text, [
            "\u{09DC}" => "\u{09A1}\u{09BC}",
            "\u{09DD}" => "\u{09A2}\u{09BC}",
            "\u{09DF}" => "\u{09AF}\u{09BC}",
            "\u{09C7}\u{09BE}" => "\u{09CB}",
            "\u{09C7}\u{09D7}" => "\u{09CC}",
            "\u{09CD}\u{09BC}" => "\u{09BC}\u{09CD}",
        ]);
    }
}
