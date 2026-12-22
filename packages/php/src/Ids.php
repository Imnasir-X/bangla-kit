<?php

declare(strict_types=1);

namespace BanglaKit;

/** Phone and national ID numbers. Format checks only: a well-formed number may not exist. */
final class Ids
{
    private static function national(string $value): ?string
    {
        $s = Data::replace('/[' . Data::SPACE . '\-().]/u', '', Numbers::toEnglishDigits($value));
        if (str_starts_with($s, '+880')) {
            $s = substr($s, 4);
        } elseif (str_starts_with($s, '00880')) {
            $s = substr($s, 5);
        } elseif (str_starts_with($s, '880') && strlen($s) === 13) {
            $s = substr($s, 3);
        }
        if (strlen($s) === 10 && $s[0] === '1') {
            $s = '0' . $s;
        }
        return preg_match('/\A01[3-9][0-9]{8}\z/', $s) ? $s : null;
    }

    /**
     * Read a Bangladeshi mobile number written in any common way. The operator is the one the prefix
     * was issued to. Numbers can move to another operator.
     *
     * @return array{national: string, e164: string, prefix: string, operator: string}
     * @throws \InvalidArgumentException when the number is not valid
     */
    public static function parsePhone(string $value): array
    {
        Data::check($value);
        $n = self::national($value);
        if ($n === null) {
            throw new \InvalidArgumentException("Not a valid Bangladeshi mobile number: \"$value\"");
        }
        $prefix = substr($n, 0, 3);
        return [
            'national' => $n,
            'e164' => '+88' . $n,
            'prefix' => $prefix,
            'operator' => Data::get('operators')[$prefix],
        ];
    }

    public static function isValidPhone(string $value): bool
    {
        return mb_check_encoding($value, 'UTF-8') && self::national($value) !== null;
    }

    /**
     * Check the format of a National ID number. Returns null if the format is wrong.
     *
     * @return array{digits: string, kind: string, birthYear?: int}|null
     */
    public static function parseNid(string|int $value): ?array
    {
        Data::check((string) $value);
        $d = Data::replace('/[' . Data::SPACE . '-]/u', '', Numbers::toEnglishDigits((string) $value));
        if (!preg_match('/\A[0-9]+\z/', $d)) {
            return null;
        }
        $year = (int) substr($d, 0, 4);
        return match (true) {
            strlen($d) === 10 => ['digits' => $d, 'kind' => 'smart'],
            strlen($d) === 13 => ['digits' => $d, 'kind' => 'old'],
            strlen($d) === 17 && $year >= 1900 && $year <= (int) date('Y') => [
                'digits' => $d,
                'kind' => 'old-with-year',
                'birthYear' => $year,
            ],
            default => null,
        };
    }

    public static function isValidNid(string|int $value): bool
    {
        return mb_check_encoding((string) $value, 'UTF-8') && self::parseNid($value) !== null;
    }
}
