<?php

declare(strict_types=1);

namespace BanglaKit;

/**
 * Compare names of people across Bangla and English letters.
 *
 * This follows packages/core/src/names.ts step by step, so every language gives the same score.
 * Change that file first, then this one: the shared cases in spec/cases check both.
 *
 * @phpstan-type Word array{text: string, sound: string, cls: string, weight: int, initial: string}
 * @phpstan-type Pair array{i: int, ni: int, j: int, nj: int, score: int, code: string}
 */
final class Names
{
    private const HASANTA = "\u{09CD}";
    private const NUKTA = "\u{09BC}";
    private const MAX_LENGTH = 300;
    private const MAX_WORDS = 12;
    /** Words below this are not paired at all. */
    private const KEEP = 62;
    /** Joined words below this are not paired. */
    private const JOIN = 85;
    /** Words from this up count as spellings of one name. */
    private const SAME = 87;
    private const SEEN_LIMIT = 20000;

    /** @var array<string, mixed> */
    private static array $t = [];
    /** @var array<string, array{string, int}> */
    private static array $classes = [];
    /** @var array<string, int> */
    private static array $titles = [];
    /** @var array<string, int> */
    private static array $late = [];
    /** @var array<string, int> */
    private static array $sets = [];
    /** @var array<string, list<Word>> */
    private static array $seen = [];

    private static function load(): void
    {
        if (self::$t !== []) {
            return;
        }
        self::$t = Data::get('names');
        foreach (self::$t['classes'] as $c) {
            foreach ($c['forms'] as $form) {
                self::$classes[self::clean($form)] = [$c['id'], $c['weight']];
            }
        }
        self::$titles = array_flip(array_map(self::clean(...), self::$t['titles']));
        self::$late = array_flip(array_map(self::clean(...), self::$t['late']));
        self::$sets = array_flip(self::$t['initialSets']);
    }

    private static function isBn(string $c): bool
    {
        return $c >= "\u{0980}" && $c <= "\u{09FF}";
    }

    private static function isVowel(string $c): bool
    {
        return $c !== '' && str_contains('aeiou*+', $c);
    }

    /** One spelling per letter, lower case, without marks that do not change a name. */
    private static function clean(string $input): string
    {
        $out = '';
        $s = Data::chars(mb_strtolower($input, 'UTF-8'));
        for ($i = 0; $i < count($s); $i++) {
            $c = $s[$i];
            $next = $s[$i + 1] ?? '';
            if ($c === "\u{09DC}") {
                $out .= 'ড' . self::NUKTA;
            } elseif ($c === "\u{09DD}") {
                $out .= 'ঢ' . self::NUKTA;
            } elseif ($c === "\u{09DF}") {
                $out .= 'য' . self::NUKTA;
            } elseif ($c === "\u{09C7}" && $next === "\u{09BE}") {
                $out .= "\u{09CB}";
                $i++;
            } elseif ($c === "\u{09C7}" && $next === "\u{09D7}") {
                $out .= "\u{09CC}";
                $i++;
            } elseif ($c === "\u{0985}" && $next === "\u{09BE}") {
                $out .= 'আ';
                $i++;
            } elseif ($c === "\u{0981}") {
                continue;
            } elseif ($c === ':' && $i > 0 && self::isBn($s[$i - 1])) {
                $out .= "\u{0983}";
            } elseif (($c >= 'a' && $c <= 'z') || (self::isBn($c) && !($c >= "\u{09E4}" && $c <= "\u{09EF}"))) {
                $out .= $c;
            } elseif (isset(self::$t['accents'][$c])) {
                $out .= self::$t['accents'][$c];
            } elseif (
                in_array($c, ["'", "\u{2019}", "\u{2018}", '`', "\u{2060}", "\u{FEFF}", "\u{00AD}"], true)
                || ($c >= "\u{0300}" && $c <= "\u{036F}")
                || ($c >= "\u{200B}" && $c <= "\u{200F}")
            ) {
                continue;
            } else {
                $out .= ' ';
            }
        }
        return $out;
    }

    /** এ কে এম, একেএম and এ.কে.এম. all become "akm". */
    private static function letterNames(string $word): string
    {
        $out = '';
        $i = 0;
        while ($i < strlen($word)) {
            $hit = '';
            foreach (self::$t['letterNames'] as $name => $_) {
                if (strlen($name) > strlen($hit) && substr_compare($word, $name, $i, strlen($name)) === 0) {
                    $hit = $name;
                }
            }
            if ($hit === '') {
                return '';
            }
            $out .= self::$t['letterNames'][$hit];
            $i += strlen($hit);
        }
        return $out;
    }

    private static function isConsonant(string $c): bool
    {
        return ($c >= "\u{0995}" && $c <= "\u{09B9}") || in_array($c, ["\u{09CE}", "\u{09F0}", "\u{09F1}"], true);
    }

    /** @param list<string> $w */
    private static function bnSound(array $w): string
    {
        $sounds = self::$t['bnSounds'];
        $n = count($w);
        $out = '';
        for ($i = 0; $i < $n; $i++) {
            $c = $w[$i];
            $start = $out === '';
            if (self::isConsonant($c)) {
                $prev = $i - 1;
                $letter = $c;
                if (($w[$i + 1] ?? '') === self::NUKTA) {
                    $letter .= self::NUKTA;
                    $i++;
                }
                $joined = ($w[$prev] ?? '') === self::HASANTA;
                $next = $w[$i + 1] ?? '';
                $before = $joined ? ($w[$prev - 1] ?? '') : '';
                if ($joined && $letter === 'য' && $before !== 'র') {
                    $out .= 'Y';
                } elseif ($joined && $letter === 'ব' && !in_array($before, ['ব', 'ম', 'র'], true)) {
                    $out .= 'W';
                } elseif ($joined && $letter === 'ষ' && str_ends_with($out, 'K')) {
                    // ক্ষ is a kh sound
                } elseif ($joined && $letter === 'গ' && str_ends_with($out, 'X')) {
                    // ঙ্গ is a plain ng
                } elseif ($joined && $letter === 'ঞ' && str_ends_with($out, 'J')) {
                    $out = substr($out, 0, -1) . 'GY';
                } elseif ($letter === 'য' . self::NUKTA) {
                    $glide = $next >= "\u{09BE}" && $next <= "\u{09CC}";
                    if ($glide && in_array($w[$i - 2] ?? '', ["\u{09CB}", 'ও', 'উ'], true)) {
                        $out = substr($out, 0, -1) . '*W';
                        continue;
                    }
                    if (!$glide) {
                        $out .= $next === '' || self::isConsonant($next) ? 'i' : 'Y';
                        continue;
                    }
                    $out .= 'Y';
                } else {
                    $out .= $sounds[$letter] ?? $sounds[$c] ?? '';
                }
                if (self::isConsonant($next) || $next === "\u{0982}" || $next === "\u{0983}") {
                    $out .= '*';
                } elseif ($next === '' && $joined) {
                    $out .= '*';
                } elseif ($next === '' && self::isConsonant($w[$prev] ?? '')) {
                    $out .= ($w[$prev - 1] ?? '') === self::HASANTA ? '*' : '+';
                } elseif ($next >= "\u{0985}" && $next <= "\u{0994}") {
                    $out .= '*';
                }
                continue;
            }
            $n1 = $w[$i + 1] ?? '';
            $n2 = $w[$i + 2] ?? '';
            if ($c === 'ই' && $start && $n1 === 'উ') {
                $out .= 'Yu';
                $i++;
            } elseif ($c === 'ই' && $start && $n1 === 'য' && $n2 === self::NUKTA) {
                $out .= 'Y';
                $i += 2;
            } elseif ($c === 'ও' && $start && $n1 === 'য' && $n2 === self::NUKTA) {
                $out .= 'W';
                $i += 2;
            } elseif (($c === 'অ' || $c === 'এ') && $n1 === self::HASANTA && $n2 === 'য') {
                $out .= 'a';
                $i += ($w[$i + 3] ?? '') === "\u{09BE}" ? 3 : 2;
            } else {
                $out .= $sounds[$c] ?? '';
            }
        }
        return $out;
    }

    private static function latinSound(string $w): string
    {
        $out = '';
        $i = 0;
        $vowel = static fn (int $k): bool => $k < strlen($w) && str_contains('aeiou', $w[$k]);
        $two = substr($w, 0, 2);
        if (in_array($two, ['eu', 'iu', 'yu'], true)) {
            $out = 'Yu';
            $i = 2;
        } elseif ($two === 'ea' || $two === 'ia') {
            $out = 'Ya';
            $i = 2;
        }
        while ($i < strlen($w)) {
            $c = $w[$i];
            $next = $w[$i + 1] ?? '';
            if ($c === 'y' && !$vowel($i + 1)) {
                $out .= 'i';
                $i++;
            } elseif ($c === 'w' && !$vowel($i + 1) && $i > 0 && ($w[$i - 1] === 'o' || $w[$i - 1] === 'a')) {
                $out = substr($out, 0, -1) . 'ou';
                $i++;
            } elseif ($c === 'a' && $next === 'u' && !$vowel($i + 2)) {
                $rest = substr($w, $i + 2);
                $out .= $rest === 'l' || $rest === 'r' || str_starts_with($rest, 'dd') ? 'au' : 'ou';
                $i += 2;
            } elseif ($c === 'c' && in_array($next, ['e', 'i', 'y'], true)) {
                $out .= 'S';
                $i++;
            } else {
                foreach (self::$t['latinSounds'] as [$from, $to]) {
                    if (substr_compare($w, $from, $i, strlen($from)) === 0) {
                        $out .= $to;
                        $i += strlen($from);
                        break;
                    }
                }
            }
        }
        return $out;
    }

    /** Doubled sounds count once. */
    private static function squeeze(string $s): string
    {
        $out = '';
        for ($i = 0; $i < strlen($s); $i++) {
            $c = $s[$i];
            $last = $out === '' ? '' : $out[-1];
            if ($c === $last || ($c === 'Q' && $last === 'C') || ($c === 'G' && $last === 'X')) {
                continue;
            }
            if ($last === '*' && str_contains('DFR', $c) && strlen($out) > 1 && $out[-2] === $c) {
                $out = substr($out, 0, -1);
                continue;
            }
            $out .= $c;
        }
        return $out;
    }

    private static function soundOf(string $text): string
    {
        $out = '';
        preg_match_all('/[\x{0980}-\x{09FF}]+|[^\x{0980}-\x{09FF}]+/u', $text, $m);
        foreach ($m[0] as $run) {
            $chars = Data::chars($run);
            $out .= self::isBn($chars[0]) ? self::bnSound($chars) : self::latinSound($run);
        }
        return self::squeeze($out);
    }

    /** The initials in a word: এ, একেএম, A, AKM, SM. Empty when it is an ordinary word. */
    private static function initialsOf(string $text): string
    {
        $chars = Data::chars($text);
        if (self::isBn($chars[0])) {
            $letters = self::letterNames($text);
            if ($letters === '' && count($chars) === 1) {
                return $text;
            }
            return strlen($letters) !== 2 || $chars[0] === 'এ' ? $letters : '';
        }
        if (count($chars) === 1 || isset(self::$sets[$text])) {
            return $text;
        }
        return count($chars) > 4 || preg_match('/[aeiouy]/', $text) ? '' : $text;
    }

    /** @return list<Word> */
    private static function wordsOf(string $text): array
    {
        if (!isset(self::$seen[$text])) {
            if (count(self::$seen) >= self::SEEN_LIMIT) {
                self::$seen = [];
            }
            self::$seen[$text] = self::readWord($text);
        }
        return self::$seen[$text];
    }

    /** @return Word */
    private static function initialWord(string $text, string $letter): array
    {
        $sound = self::soundOf($letter);
        return ['text' => $text, 'sound' => $sound, 'cls' => '', 'weight' => 20, 'initial' => substr($sound, 0, 1)];
    }

    /** @return list<Word> */
    private static function readWord(string $text): array
    {
        [$cls, $weight] = self::$classes[$text] ?? ['', 100];
        if ($cls === '') {
            $letters = Data::chars(self::initialsOf($text));
            if (count($letters) === 1) {
                return [self::initialWord($text, $letters[0])];
            }
            if ($letters !== []) {
                return array_map(static fn (string $l): array => self::initialWord($l, $l), $letters);
            }
        }
        return [['text' => $text, 'sound' => self::soundOf($text), 'cls' => $cls, 'weight' => $weight, 'initial' => '']];
    }

    /** @return array{list<Word>, bool} */
    private static function parse(string $input): array
    {
        self::load();
        if (Data::utf16Length($input) > self::MAX_LENGTH) {
            throw new \InvalidArgumentException('A name can have at most ' . self::MAX_LENGTH . ' characters');
        }
        $late = false;
        $words = [];
        foreach (explode(' ', self::clean($input)) as $part) {
            if ($part === '' || isset(self::$titles[$part])) {
                continue;
            }
            if (isset(self::$late[$part])) {
                $late = true;
                continue;
            }
            $cut = strpos($part, "\u{0983}");
            if ($cut !== false && $cut > 0 && $cut + 3 < strlen($part)) {
                $head = substr($part, 0, $cut + 3);
                if (isset(self::$titles[$head])) {
                    $part = substr($part, $cut + 3);
                } elseif (isset(self::$classes[$head])) {
                    array_push($words, ...self::wordsOf($head));
                    $part = substr($part, $cut + 3);
                }
            }
            foreach (self::wordsOf($part) as $word) {
                if ($word['sound'] !== '') {
                    $words[] = $word;
                }
            }
        }
        return [array_slice($words, 0, self::MAX_WORDS), $late];
    }

    /** Cost of a sound that only one side has. */
    private static function gap(string $s, int $i): int
    {
        $c = $s[$i];
        $last = $i === strlen($s) - 1;
        if ($c === '*' || $c === '+') {
            return 0;
        }
        // Karim and Karima are two people: a final a is not a spelling choice.
        if ($last && $c === 'a' && $i > 0 && !self::isVowel($s[$i - 1])) {
            return 150;
        }
        if (self::isVowel($c)) {
            return $last ? 25 : 30;
        }
        return match ($c) {
            'H' => self::isVowel($s[$i + 1] ?? '') ? 30 : 10,
            'Y' => 15,
            'W' => 25,
            default => $i === 0 ? 180 : 100,
        };
    }

    private static function cost(string $x, string $y): ?int
    {
        return self::$t['soundCosts'][strcmp($x, $y) < 0 ? $x . $y : $y . $x] ?? null;
    }

    private static function change(string $x, string $y, bool $first): int
    {
        if ($x === $y) {
            return 0;
        }
        $c = self::cost($x, $y) ?? (self::isVowel($x) !== self::isVowel($y) ? 160 : 100);
        return $first && $c >= 40 && !self::isVowel($x) ? $c * 2 : $c;
    }

    private static function size(string $s): int
    {
        $n = 0;
        foreach (str_split($s) as $c) {
            $n += match (true) {
                $c === '*' || $c === '+' => 10,
                self::isVowel($c) => 40,
                $c === 'H' || $c === 'Y' || $c === 'W' => 60,
                default => 100,
            };
        }
        return $n;
    }

    /** 0 to 100 for two sound codes. It stops with 0 as soon as the score cannot reach $least. */
    private static function soundScore(string $a, string $b, int $least): int
    {
        if ($a === $b) {
            return 100;
        }
        if ($a === '' || $b === '') {
            return 0;
        }
        $size = max(self::size($a), self::size($b));
        $gaps = [];
        $row = [0];
        for ($j = 0; $j < strlen($b); $j++) {
            $gaps[$j] = self::gap($b, $j);
            $row[] = $row[$j] + $gaps[$j];
        }
        for ($i = 0; $i < strlen($a); $i++) {
            $g = self::gap($a, $i);
            $next = [$row[0] + $g];
            foreach ($gaps as $j => $h) {
                $next[] = min(
                    $row[$j] + self::change($a[$i], $b[$j], $i === 0 && $j === 0),
                    $row[$j + 1] + $g,
                    $next[$j] + $h,
                );
            }
            if (min($next) * 160 >= (101 - $least) * $size) {
                return 0;
            }
            $row = $next;
        }
        $score = 100 - intdiv($row[strlen($b)] * 160, $size);
        return $score < $least ? 0 : $score;
    }

    /**
     * @param Word $a
     * @param Word $b
     * @return array{int, string}
     */
    private static function wordScore(array $a, array $b, bool $turned): array
    {
        if ($a['text'] === $b['text']) {
            return [100, 'same'];
        }
        $ca = $a['cls'];
        $cb = $b['cls'];
        if ($ca !== '' && $ca === $cb) {
            return [100, 'spelling'];
        }
        if (($ca === 'md' && $cb === 'mst') || ($ca === 'mst' && $cb === 'md')) {
            return [0, 'similar'];
        }
        if ($a['initial'] !== '' || $b['initial'] !== '') {
            $x = $a['initial'] !== '' ? $a['initial'] : $a['sound'][0];
            $y = $b['initial'] !== '' ? $b['initial'] : $b['sound'][0];
            if ($a['initial'] !== '' && $b['initial'] !== '') {
                return [$x === $y ? 100 : 0, 'spelling'];
            }
            if ($turned) {
                return [0, 'initial'];
            }
            $cost = $x === $y ? 0 : (self::cost($x, $y) ?? 100);
            return [$cost <= 20 ? 90 : 0, 'initial'];
        }
        // Two words from different known lists are different names, however close they sound.
        if ($ca !== '' && $cb !== '') {
            return [0, 'similar'];
        }
        $score = self::soundScore($a['sound'], $b['sound'], self::KEEP);
        return [$score, $score >= self::SAME ? 'spelling' : 'similar'];
    }

    /** @param list<Word> $words */
    private static function weight(array $words, int $from, int $n): int
    {
        return array_sum(array_column(array_slice($words, $from, $n), 'weight'));
    }

    /** @param list<Word> $words */
    private static function text(array $words, int $from, int $n): string
    {
        return implode(' ', array_column(array_slice($words, $from, $n), 'text'));
    }

    /** @param list<Word> $words */
    private static function joinSound(array $words): string
    {
        return self::squeeze(implode('', array_column($words, 'sound')));
    }

    /**
     * @param list<Word> $words
     * @param Word $one
     */
    private static function joinScore(array $words, array $one): int
    {
        if ($one['initial'] !== '' || implode('', array_column($words, 'initial')) !== '') {
            return 0;
        }
        $sound = self::joinSound($words);
        // Far apart in length means far apart in sound. This check saves most of the work.
        return abs(strlen($sound) - strlen($one['sound'])) > 4 ? 0 : self::soundScore($sound, $one['sound'], self::JOIN);
    }

    /**
     * The best way to pair the words of two names, keeping their order.
     *
     * @param list<Word> $a
     * @param list<Word> $b
     * @return array{int, list<Pair>}
     */
    private static function align(array $a, array $b, string $moved = ''): array
    {
        // $moved names the side whose first word came from the end: it has no neighbour to join.
        $lowA = $moved === 'a' ? 1 : 0;
        $lowB = $moved === 'b' ? 1 : 0;
        $best = [];
        for ($i = 0; $i <= count($a); $i++) {
            for ($j = 0; $j <= count($b); $j++) {
                $cell = null;
                $take = static function (int $ni, int $nj, int $score, string $code) use (&$cell, &$best, $a, $b, $i, $j): void {
                    $gain = $best[$i - $ni][$j - $nj][0];
                    $pair = null;
                    if ($code !== '') {
                        $gain += (self::weight($a, $i - $ni, $ni) + self::weight($b, $j - $nj, $nj)) * $score;
                        $pair = ['i' => $i - $ni, 'ni' => $ni, 'j' => $j - $nj, 'nj' => $nj, 'score' => $score, 'code' => $code];
                    }
                    if ($cell === null || $gain > $cell[0]) {
                        $cell = [$gain, $pair, $i - $ni, $j - $nj];
                    }
                };
                if ($i > 0 && $j > 0) {
                    [$score, $code] = self::wordScore($a[$i - 1], $b[$j - 1], $moved !== '');
                    if ($score >= self::KEEP) {
                        $take(1, 1, $score, $code);
                    }
                }
                // Two or three words on one side against one on the other: নুর উদ্দিন and Nuruddin.
                for ($n = 2; $n <= 3; $n++) {
                    if ($i >= $n + $lowA && $j >= 1) {
                        $score = self::joinScore(array_slice($a, $i - $n, $n), $b[$j - 1]);
                        if ($score >= self::JOIN) {
                            $take($n, 1, $score, 'joined');
                        }
                    }
                    if ($j >= $n + $lowB && $i >= 1) {
                        $score = self::joinScore(array_slice($b, $j - $n, $n), $a[$i - 1]);
                        if ($score >= self::JOIN) {
                            $take(1, $n, $score, 'joined');
                        }
                    }
                }
                if ($i > 0) {
                    $take(1, 0, 0, '');
                }
                if ($j > 0) {
                    $take(0, 1, 0, '');
                }
                $best[$i][$j] = $cell ?? [0, null, 0, 0];
            }
        }
        $pairs = [];
        $i = count($a);
        $j = count($b);
        $gain = $best[$i][$j][0];
        while ($i > 0 || $j > 0) {
            [, $pair, $i, $j] = $best[$i][$j];
            if ($pair !== null) {
                array_unshift($pairs, $pair);
            }
        }
        return [$gain, $pairs];
    }

    /**
     * Compare two names of people, in Bangla or English letters, and say why.
     *
     * The score ranks pairs. It is not a probability, and two people can share a name. Use it to
     * sort records for a person to check, together with a date of birth or an ID number. Do not use
     * it alone to accept or refuse anyone.
     *
     * @param array{match?: int, review?: int} $options lowest score for a match (88) and a review (70)
     * @return array{score: int, verdict: string,
     *     reasons: list<array{code: string, a: string, b: string, score: int}>}
     *     verdict is "match", "review" or "different"
     */
    public static function match(string $a, string $b, array $options = []): array
    {
        $match = $options['match'] ?? 88;
        $review = $options['review'] ?? 70;
        if (!(0 <= $review && $review <= $match && $match <= 100)) {
            throw new \InvalidArgumentException('Thresholds need 0 <= review <= match <= 100');
        }
        [$left, $lateA] = self::parse($a);
        [$right, $lateB] = self::parse($b);
        $reasons = [];
        $reason = static function (string $code, string $x, string $y, int $score = 0) use (&$reasons): void {
            $reasons[] = ['code' => $code, 'a' => $x, 'b' => $y, 'score' => $score];
        };
        if ($lateA !== $lateB) {
            $reason('late', $lateA ? Data::trim($a) : '', $lateB ? Data::trim($b) : '');
        }
        if ($left === [] || $right === []) {
            return ['score' => 0, 'verdict' => 'different', 'reasons' => $reasons];
        }

        $total = self::weight($left, 0, count($left)) + self::weight($right, 0, count($right));
        [$gain, $pairs] = self::align($left, $right);
        $turned = false;
        // Rahman, Abdur: try moving the last word to the front, on either side.
        if (
            array_sum(array_column($pairs, 'ni')) < count($left)
            && array_sum(array_column($pairs, 'nj')) < count($right)
        ) {
            $turn = static fn (array $w): array => [...array_slice($w, -1), ...array_slice($w, 0, -1)];
            foreach ([[$turn($left), $right, 'a'], [$left, $turn($right), 'b']] as [$x, $y, $moved]) {
                [$g, $p] = self::align($x, $y, $moved);
                if ($g - $total * 5 > $gain) {
                    [$gain, $pairs, $left, $right, $turned] = [$g - $total * 5, $p, $x, $y, true];
                }
            }
        }
        $score = intdiv(max(0, $gain), $total);

        $onlyA = $left;
        $onlyB = $right;
        foreach ($pairs as $p) {
            for ($k = 0; $k < $p['ni']; $k++) {
                unset($onlyA[$p['i'] + $k]);
            }
            for ($k = 0; $k < $p['nj']; $k++) {
                unset($onlyB[$p['j'] + $k]);
            }
            if ($p['code'] !== 'same') {
                $reason($p['code'], self::text($left, $p['i'], $p['ni']), self::text($right, $p['j'], $p['nj']), $p['score']);
            }
        }
        foreach ($onlyA as $w) {
            $reason('missing', $w['text'], '');
        }
        foreach ($onlyB as $w) {
            $reason('missing', '', $w['text']);
        }
        if ($turned) {
            $reason('order', '', '');
        }
        $has = static function (array $words, string $cls): ?string {
            foreach ($words as $w) {
                if ($w['cls'] === $cls) {
                    return $w['text'];
                }
            }
            return null;
        };
        foreach ([['md', 'mst'], ['mst', 'md']] as [$p, $q]) {
            $x = $has($onlyA, $p);
            $y = $has($onlyB, $q);
            if ($x !== null && $y !== null) {
                $reason('prefix-conflict', $x, $y);
                $score = min($score, $match - 1);
            }
        }
        $score = max(0, $score);
        $verdict = $score < $review ? 'different' : 'review';
        if ($score >= $match && self::certain($left, $right, $pairs, [...$onlyA, ...$onlyB])) {
            $verdict = 'match';
        }
        return ['score' => $score, 'verdict' => $verdict, 'reasons' => $reasons];
    }

    /**
     * A high score is not enough when a surname is on one side only, or when an initial stands for
     * the word that tells people apart: A. Naser may be Abu, Arif or Akbar.
     *
     * @param list<Word> $left
     * @param list<Word> $right
     * @param list<Pair> $pairs
     * @param list<Word> $lone
     */
    private static function certain(array $left, array $right, array $pairs, array $lone): bool
    {
        foreach ($lone as $w) {
            if ($w['weight'] >= 50) {
                return false;
            }
        }
        $evidence = 0;
        foreach ($pairs as $p) {
            $w = max(self::weight($left, $p['i'], $p['ni']), self::weight($right, $p['j'], $p['nj']));
            if ($w >= 50 && ($p['code'] === 'initial' || $p['score'] < self::SAME)) {
                return false;
            }
            if ($p['code'] !== 'initial' && $w > 20) {
                $evidence += $w;
            }
        }
        return $evidence >= 70;
    }

    /**
     * Keys for finding candidate pairs in a large list. Index each record under its keys, then run
     * match() only on records that share one. Works across Bangla and English.
     *
     * @return list<string>
     */
    public static function keys(string $name): array
    {
        [$words] = self::parse($name);
        $keys = [];
        $add = static function (string $sound) use (&$keys): void {
            $out = '';
            foreach (str_split($sound) as $c) {
                if (self::isVowel($c) || str_contains('HYW', $c)) {
                    continue;
                }
                $k = self::$t['coarse'][$c] ?? $c;
                if ($out === '' || $out[-1] !== $k) {
                    $out .= $k;
                }
            }
            $keys[] = $out === '' ? '~' . str_replace(['*', '+'], '', self::squeeze($sound)) : $out;
        };
        $real = array_values(array_filter($words, static fn (array $w): bool => $w['initial'] === ''));
        $rare = array_filter($real, static fn (array $w): bool => $w['weight'] >= 90);
        foreach ($rare as $w) {
            $add($w['sound']);
        }
        for ($k = 0; $k + 1 < count($real); $k++) {
            if ($real[$k]['weight'] > 20 && $real[$k + 1]['weight'] > 20) {
                $add(self::joinSound([$real[$k], $real[$k + 1]]));
            }
        }
        if ($rare === []) {
            foreach ($real as $w) {
                if ($w['weight'] > 20 || count($real) === 1) {
                    $keys[] = $w['cls'];
                }
            }
        }
        $keys = array_values(array_unique($keys));
        sort($keys, SORT_STRING);
        return $keys;
    }
}
