<?php

declare(strict_types=1);

namespace BanglaKit;

/** Digits, number words, taka text and lakh/crore commas. Numbers of any length stay exact. */
final class Numbers
{
    private const BN = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

    /** Write 0-9 as ০-৯. Everything else stays. */
    public static function toBanglaDigits(string|int $value): string
    {
        return str_replace(range('0', '9'), self::BN, (string) $value);
    }

    /** Write ০-৯ as 0-9. Everything else stays. */
    public static function toEnglishDigits(string $value): string
    {
        return str_replace(self::BN, array_map('strval', range(0, 9)), $value);
    }

    /**
     * Read a number exactly. Text can have Bangla digits and commas. Pass money as text, not float.
     *
     * @internal
     * @return array{bool, string, string} negative, whole digits, fraction digits
     */
    public static function parse(string|int|float $value): array
    {
        $text = (string) $value;
        if (is_float($value)) {
            $text = json_encode($value, JSON_THROW_ON_ERROR);
        }
        $text = self::toEnglishDigits(Data::trim($text));
        // Commas only as Western (1,234,567) or lakh (12,34,567) grouping.
        if (preg_match('/\A[+-]?(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,2}(?:,[0-9]{2})+,[0-9]{3})(?:\.[0-9]+)?\z/', $text)) {
            $text = str_replace(',', '', $text);
        }
        if (!preg_match('/\A([+-])?([0-9]+)(?:\.([0-9]+))?\z/', $text, $m)) {
            throw new \InvalidArgumentException("Not a valid number: \"$value\"");
        }
        $whole = ltrim($m[2], '0');
        $whole = $whole === '' ? '0' : $whole;
        $fraction = $m[3] ?? '';
        $zero = $whole === '0' && trim($fraction, '0') === '';
        return [$m[1] === '-' && !$zero, $whole, $fraction];
    }

    /** Add one to a number written as digits. */
    private static function plusOne(string $digits): string
    {
        for ($i = strlen($digits) - 1; $i >= 0; $i--) {
            if ($digits[$i] !== '9') {
                $digits[$i] = (string) ((int) $digits[$i] + 1);
                return $digits;
            }
            $digits[$i] = '0';
        }
        return '1' . $digits;
    }

    /** @param array{hundred?: string, lakh?: string} $options */
    private static function integerWords(string $digits, array $options): string
    {
        /** @var list<string> $words */
        $words = Data::get('words');
        $digits = ltrim($digits, '0');
        if ($digits === '') {
            return $words[0];
        }
        $parts = [];
        if (strlen($digits) > 7) {
            $parts[] = self::integerWords(substr($digits, 0, -7), $options) . ' কোটি';
        }
        $rest = (int) substr($digits, -7);
        $lakh = intdiv($rest, 100000);
        $thousand = intdiv($rest, 1000) % 100;
        $hundred = intdiv($rest, 100) % 10;
        if ($lakh > 0) {
            $parts[] = $words[$lakh] . ' ' . ($options['lakh'] ?? 'লক্ষ');
        }
        if ($thousand > 0) {
            $parts[] = $words[$thousand] . ' হাজার';
        }
        if ($hundred > 0) {
            $formal = ($options['hundred'] ?? 'formal') === 'formal';
            $parts[] = $words[$hundred] . ($formal ? ' শত' : 'শো');
        }
        if ($rest % 100 > 0) {
            $parts[] = $words[$rest % 100];
        }
        return implode(' ', $parts);
    }

    /**
     * Write a number in Bangla words: toWords(1250000) is "বারো লক্ষ পঞ্চাশ হাজার".
     *
     * @param array{hundred?: string, lakh?: string, negativeWord?: string, pointWord?: string} $options
     *        hundred: "formal" (শত) or "colloquial" (শো)
     */
    public static function toWords(string|int|float $value, array $options = []): string
    {
        [$negative, $whole, $fraction] = self::parse($value);
        $out = self::integerWords($whole, $options);
        if ($fraction !== '') {
            $words = Data::get('words');
            $digits = array_map(static fn (string $d): string => $words[(int) $d], str_split($fraction));
            $out .= ' ' . ($options['pointWord'] ?? 'দশমিক') . ' ' . implode(' ', $digits);
        }
        return $negative ? ($options['negativeWord'] ?? 'ঋণাত্মক') . ' ' . $out : $out;
    }

    /**
     * Write an amount the way a cheque does. Poisha are rounded half up.
     *
     * @param array{only?: bool, hundred?: string, lakh?: string, negativeWord?: string} $options
     */
    public static function toTaka(string|int|float $value, array $options = []): string
    {
        [$negative, $taka, $fraction] = self::parse($value);
        $poisha = (int) substr($fraction . '00', 0, 2);
        if (strlen($fraction) > 2 && $fraction[2] >= '5') {
            $poisha++;
        }
        if ($poisha === 100) {
            $taka = self::plusOne($taka);
            $poisha = 0;
        }
        $parts = [];
        if ($taka !== '0' || $poisha === 0) {
            $parts[] = self::integerWords($taka, $options) . ' টাকা';
        }
        if ($poisha > 0) {
            $parts[] = self::integerWords((string) $poisha, $options) . ' পয়সা';
        }
        $out = implode(' ', $parts);
        if ($negative && ($taka !== '0' || $poisha > 0)) {
            $out = ($options['negativeWord'] ?? 'ঋণাত্মক') . ' ' . $out;
        }
        return ($options['only'] ?? true) ? $out . ' মাত্র' : $out;
    }

    /**
     * Put commas the South Asian way: formatLakh(1234567) is "12,34,567".
     *
     * @param array{digits?: string, fractionDigits?: int} $options digits: "en" or "bn"
     */
    public static function formatLakh(string|int|float $value, array $options = []): string
    {
        [$negative, $whole, $fraction] = self::parse($value);
        if (isset($options['fractionDigits'])) {
            $n = $options['fractionDigits'];
            if ($n < 0 || $n > 20) {
                throw new \InvalidArgumentException('fractionDigits must be a whole number from 0 to 20');
            }
            $padded = str_pad($fraction, $n + 1, '0');
            $scaled = $whole . substr($padded, 0, $n);
            if ($padded[$n] >= '5') {
                $scaled = self::plusOne($scaled);
            }
            $fraction = $n === 0 ? '' : substr($scaled, -$n);
            $whole = ltrim($n === 0 ? $scaled : substr($scaled, 0, -$n), '0');
            $whole = $whole === '' ? '0' : $whole;
            $negative = $negative && trim($scaled, '0') !== '';
        }
        $out = substr($whole, -3);
        $head = substr($whole, 0, -3);
        while ($head !== '') {
            $out = substr($head, -2) . ',' . $out;
            $head = substr($head, 0, -2);
        }
        $out = ($negative ? '-' : '') . $out . ($fraction === '' ? '' : '.' . $fraction);
        return ($options['digits'] ?? 'en') === 'bn' ? self::toBanglaDigits($out) : $out;
    }
}
