<?php

declare(strict_types=1);

namespace BanglaKit;

/** Count SMS parts and cost, and make a message cheaper without changing its words. */
final class Sms
{
    private const LIMITS = [
        'GSM-7' => ['single' => 160, 'multi' => 153],
        'UCS-2' => ['single' => 70, 'multi' => 67],
    ];

    /** @var array{basic: array<string, int>, extended: array<string, int>}|null */
    private static ?array $gsm = null;

    /** @return array{basic: array<string, int>, extended: array<string, int>} */
    private static function gsm(): array
    {
        $t = Data::get('sms');
        // Array keys such as "1" become integers, but lookups with "1" still find them.
        return self::$gsm ??= [
            'basic' => array_flip(mb_str_split($t['basic'], 1, 'UTF-8')),
            'extended' => array_flip(mb_str_split($t['extended'], 1, 'UTF-8')),
        ];
    }

    /** price times count, in taka with two decimals, rounded half away from zero, exact at any size. */
    private static function cost(string|int|float $price, int $count): string
    {
        [$negative, $whole, $fraction] = Numbers::parse($price);
        $digits = strrev($whole . $fraction);
        $out = '';
        $carry = 0;
        for ($i = 0; $i < strlen($digits) || $carry > 0; $i++) {
            $carry += ($i < strlen($digits) ? (int) $digits[$i] : 0) * $count;
            $out .= (string) ($carry % 10);
            $carry = intdiv($carry, 10);
        }
        $out = str_pad(strrev($out), strlen($fraction) + 1, '0', STR_PAD_LEFT);
        $point = strlen($out) - strlen($fraction);
        $money = Numbers::formatLakh(substr($out, 0, $point) . '.' . substr($out, $point) . '0', ['fractionDigits' => 2]);
        $money = str_replace(',', '', $money);
        return ($negative && trim($money, '0.') !== '' ? '-' : '') . $money;
    }

    /**
     * Count the SMS a message needs, and what it costs. Bangla text gets 70 characters in one SMS,
     * English in the GSM alphabet gets 160.
     *
     * @param array{encoding?: string, costPerSegment?: string|int|float, recipients?: int,
     *     limits?: array<string, array{single: int, multi: int}>, parts?: bool} $options
     * @return array{encoding: string, characters: int, units: int, segments: int, perSegment: int,
     *     remaining: int, nonGsmChars: list<string>, cost?: string, parts?: list<string>}
     */
    public static function info(string $text, array $options = []): array
    {
        $mode = $options['encoding'] ?? 'auto';
        if (!in_array($mode, ['auto', 'gsm7', 'ucs2'], true)) {
            throw new \InvalidArgumentException("Unknown encoding \"$mode\", use auto, gsm7 or ucs2");
        }
        $recipients = $options['recipients'] ?? 1;
        if ($recipients < 1) {
            throw new \InvalidArgumentException('recipients must be a whole number of 1 or more');
        }
        ['basic' => $basic, 'extended' => $extended] = self::gsm();
        $chars = Data::chars($text);
        $other = [];
        foreach ($chars as $c) {
            if (!isset($basic[$c]) && !isset($extended[$c]) && !in_array($c, $other, true)) {
                $other[] = $c;
            }
        }
        if ($mode === 'gsm7' && $other !== []) {
            throw new \InvalidArgumentException("\"$other[0]\" is not in the GSM-7 alphabet");
        }
        $gsm = $mode === 'gsm7' || ($mode === 'auto' && $other === []);
        $encoding = $gsm ? 'GSM-7' : 'UCS-2';
        $limits = ($options['limits'][$encoding] ?? []) + self::LIMITS[$encoding];
        if ($limits['single'] < 1 || $limits['multi'] < 2) {
            throw new \InvalidArgumentException('limits need whole numbers: single 1 or more, multi 2 or more');
        }
        $width = static fn (string $c): int => $gsm
            ? (isset($extended[$c]) ? 2 : 1)
            : (strlen($c) === 4 ? 2 : 1);

        $units = array_sum(array_map($width, $chars));
        $parts = $chars === [] ? [] : [$text];
        $last = $units;
        if ($units > $limits['single']) {
            $parts = [];
            $current = '';
            $last = 0;
            foreach ($chars as $c) {
                if ($last + $width($c) > $limits['multi']) {
                    $parts[] = $current;
                    $current = '';
                    $last = 0;
                }
                $current .= $c;
                $last += $width($c);
            }
            $parts[] = $current;
        }
        $split = count($parts) > 1;
        $per = $limits[$split ? 'multi' : 'single'];
        $info = [
            'encoding' => $encoding,
            'characters' => count($chars),
            'units' => $units,
            'segments' => count($parts),
            'perSegment' => $per,
            'remaining' => $per - $last,
            'nonGsmChars' => $gsm ? [] : $other,
        ];
        if (isset($options['costPerSegment'])) {
            $info['cost'] = self::cost($options['costPerSegment'], count($parts) * $recipients);
        }
        if ($options['parts'] ?? false) {
            $info['parts'] = $parts;
        }
        return $info;
    }

    /**
     * Make a message cheaper to send without changing what it says. Curly quotes, long dashes and ৳
     * force a whole English message to the 70 character limit. They are replaced when that saves
     * money. Words, numbers and Bangla text never change.
     *
     * @param array{costPerSegment?: string|int|float|array<string, string|int|float>, recipients?: int,
     *     limits?: array<string, array{single: int, multi: int}>} $options
     * @return array{before: array<string, mixed>, text: string, after: array<string, mixed>,
     *     changes: list<array{code: string, from: string, to: string, count: int}>,
     *     savedSegments: int, unitsToNextSaving: int, blockers: list<string>}
     */
    public static function optimize(string $text, array $options = []): array
    {
        $prices = $options['costPerSegment'] ?? null;
        unset($options['costPerSegment']);
        $measure = static function (string $t) use ($prices, $options): array {
            $info = self::info($t, $options);
            $price = is_array($prices) ? ($prices[$info['encoding']] ?? null) : $prices;
            return $price === null ? $info : self::info($t, $options + ['costPerSegment' => $price]);
        };
        $before = $measure($text);

        $changes = [];
        $note = static function (string $code, string $from, string $to) use (&$changes): void {
            $changes[$code . $from] ??= ['code' => $code, 'from' => $from, 'to' => $to, 'count' => 0];
            $changes[$code . $from]['count']++;
        };
        ['basic' => $basic, 'extended' => $extended] = self::gsm();
        ['plain' => $plain, 'hidden' => $hiddenText, 'compact' => $compact] = Data::get('sms');
        $hidden = array_flip(mb_str_split($hiddenText, 1, 'UTF-8'));
        $isGsm = static fn (string $c): bool => isset($basic[$c]) || isset($extended[$c]);
        $chars = Data::chars($text);
        $blockers = [];
        foreach ($chars as $c) {
            if (!isset($hidden[$c]) && !$isGsm($c) && !isset($plain[$c]) && $c !== '৳' && !in_array($c, $blockers, true)) {
                $blockers[] = $c;
            }
        }
        $out = '';
        foreach ($chars as $i => $c) {
            $before1 = $i > 0 ? $chars[$i - 1] : '';
            $pair = $before1 . $c;
            if ($i > 0 && isset($compact[$pair])) {
                $note('compact', $pair, $compact[$pair]);
                $out = substr($out, 0, -strlen($before1)) . $compact[$pair];
            } elseif (isset($hidden[$c])) {
                $note('hidden', $c, '');
            } elseif ($blockers === [] && $c === '৳') {
                $note('taka', $c, 'Tk');
                $out .= preg_match('/\A[A-Za-z0-9]\z/', $before1) ? ' ' : '';
                $out .= ($chars[$i + 1] ?? '') === ' ' ? 'Tk' : 'Tk ';
            } elseif ($blockers === [] && !$isGsm($c) && isset($plain[$c])) {
                $note('plain', $c, $plain[$c]);
                $out .= $plain[$c];
            } else {
                $out .= $c;
            }
        }
        $space = '[' . Data::SPACE . ']+';
        $tidy = [
            '/[ \t]+(?=\r?\n|\z)/' => '',
            "/\\A$space/u" => '',
            '/ {2,}/' => ' ',
            '/(?:\r?\n){3,}/' => "\n\n",
            "/$space\\z/u" => '',
        ];
        foreach ($tidy as $pattern => $new) {
            $out = Data::swap($pattern, static function (array $m) use ($note, $new): string {
                $note('space', $m[0], $new);
                return $new;
            }, $out);
        }

        $after = $measure($out);
        $paisa = static fn (string $cost): string => str_pad(str_replace('.', '', $cost), 40, '0', STR_PAD_LEFT);
        $cheaper = isset($before['cost'], $after['cost'])
            ? strcmp($paisa($after['cost']), $paisa($before['cost'])) < 0
            : $after['segments'] < $before['segments'];
        if (!$cheaper) {
            [$out, $after, $changes] = [$text, $before, []];
        }
        $cut = 0;
        if ($after['segments'] === 2) {
            $limits = ($options['limits'][$after['encoding']] ?? []) + self::LIMITS[$after['encoding']];
            $cut = $after['units'] - $limits['single'];
        } elseif ($after['segments'] > 2) {
            $cut = $after['perSegment'] - $after['remaining'];
        }
        $bangla = array_filter($blockers, static fn (string $c): bool => $c >= "\u{0985}" && $c <= "\u{09B9}");
        return [
            'before' => $before,
            'text' => $out,
            'after' => $after,
            'changes' => array_values($changes),
            'savedSegments' => $before['segments'] - $after['segments'],
            'unitsToNextSaving' => $cut,
            'blockers' => $after['encoding'] === 'UCS-2' && $bangla === [] ? $blockers : [],
        ];
    }
}
