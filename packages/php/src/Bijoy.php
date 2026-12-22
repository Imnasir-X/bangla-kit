<?php

declare(strict_types=1);

namespace BanglaKit;

/**
 * Bijoy (SutonnyMJ) text to Unicode and back. BETA, like the other packages.
 *
 * This follows packages/core/src/bijoy.ts and internal/clusters.ts.
 */
final class Bijoy
{
    private const HASANTA = "\u{09CD}";
    private const NUKTA = "\u{09BC}";
    private const RA = "\u{09B0}";
    private const YA = "\u{09AF}";
    private const ZWJ = "\u{200D}";
    private const ZWNJ = "\u{200C}";
    private const PRE = ["\u{09BF}", "\u{09C7}", "\u{09C8}"];
    private const POST = ["\u{09BE}", "\u{09C0}", "\u{09C1}", "\u{09C2}", "\u{09C3}", "\u{09C4}", "\u{09D7}"];
    private const SPLIT = ["\u{09CB}", "\u{09CC}"];
    private const MODS = ["\u{0981}", "\u{0982}", "\u{0983}"];
    private const RANK = ['phala' => 0, 'post' => 1, 'mod' => 2];

    /** @var array<array-key, array{string, string}> */
    private static array $decode = [];
    /** @var array<string, string> */
    private static array $encode = [];
    /** @var list<array{string, string}> */
    private static array $fixes = [];
    private static int $maxKey = 1;
    /** @var array<string, string> */
    private static array $cp1252 = [];

    private static function isConsonant(string $c): bool
    {
        return ($c >= "\u{0995}" && $c <= "\u{09A8}")
            || ($c >= "\u{09AA}" && $c <= "\u{09B0}")
            || ($c >= "\u{09B6}" && $c <= "\u{09B9}")
            || in_array($c, ["\u{09B2}", "\u{09DC}", "\u{09DD}", "\u{09DF}", "\u{09CE}"], true);
    }

    private static function isVowel(string $c): bool
    {
        return ($c >= "\u{0985}" && $c <= "\u{098C}")
            || in_array($c, ["\u{098F}", "\u{0990}", "\u{0993}", "\u{0994}", "\u{09E0}", "\u{09E1}"], true);
    }

    private static function kindOf(string $u): string
    {
        $first = mb_substr($u, 0, 1, 'UTF-8');
        return match (true) {
            $u === self::HASANTA => 'has',
            $u === self::RA . self::HASANTA => 'reph',
            in_array($u, ["\u{09CD}\u{09B0}", "\u{09CD}\u{09AF}", "\u{09CD}\u{09B0}\u{09CD}\u{09AF}"], true) => 'phala',
            in_array($u, self::PRE, true) => 'pre',
            in_array($u, self::POST, true) => 'post',
            in_array($u, self::MODS, true) => 'mod',
            self::isConsonant($first) => 'cons',
            self::isVowel($first) => 'vowel',
            default => 'other',
        };
    }

    private static function load(): void
    {
        if (self::$decode !== []) {
            return;
        }
        $data = Data::get('bijoy');
        foreach ($data['table'] as [$bijoy, $unicode, $flag]) {
            if ($flag !== 'e') {
                self::$decode[$bijoy] = [$unicode, self::kindOf($unicode)];
                self::$maxKey = max(self::$maxKey, mb_strlen($bijoy, 'UTF-8'));
            }
            if ($flag !== 'd') {
                self::$encode[$unicode] ??= $bijoy;
            }
        }
        self::$fixes = $data['fixes'];
        self::$cp1252 = self::cp1252();
    }

    /**
     * C1 controls are Windows-1252 text that was read as Latin-1.
     *
     * @internal
     * @return array<string, string>
     */
    public static function cp1252(): array
    {
        $out = [];
        $real = mb_str_split('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ', 1, 'UTF-8');
        foreach ([0x80, ...range(0x82, 0x8C), 0x8E, ...range(0x91, 0x9C), 0x9E, 0x9F] as $i => $code) {
            $out[(string) mb_chr($code, 'UTF-8')] = $real[$i];
        }
        return $out;
    }

    /**
     * Convert Bijoy text to Unicode Bangla. English letters and digits are always read as Bijoy, so
     * do not run English text through this.
     *
     * @param array{strict?: bool} $options strict: throw on text that cannot be converted
     */
    public static function toUnicode(string $text, array $options = []): string
    {
        self::load();
        Data::check($text);
        $strict = $options['strict'] ?? false;
        $chars = Data::chars(strtr($text, self::$cp1252));
        $tokens = [];
        for ($i = 0; $i < count($chars);) {
            $n = min(self::$maxKey, count($chars) - $i);
            for (; $n >= 1; $n--) {
                $hit = self::$decode[implode('', array_slice($chars, $i, $n))] ?? null;
                if ($hit !== null) {
                    $tokens[] = ['u' => $hit[0], 'kind' => $hit[1], 'at' => $i, 'moved' => false];
                    $i += $n;
                    continue 2;
                }
            }
            $tokens[] = ['u' => $chars[$i], 'kind' => 'other', 'at' => $i, 'moved' => false];
            $i++;
        }

        // Within a cluster Unicode wants phala, then vowel signs, then ঁ ং ঃ.
        for ($i = 0; $i < count($tokens); $i++) {
            $j = $i;
            while ($j < count($tokens) && isset(self::RANK[$tokens[$j]['kind']])) {
                $j++;
            }
            if ($j > $i + 1) {
                $run = array_slice($tokens, $i, $j - $i);
                usort($run, static fn (array $a, array $b): int => self::RANK[$a['kind']] <=> self::RANK[$b['kind']]);
                array_splice($tokens, $i, $j - $i, $run);
            }
            $i = max($i, $j - 1);
        }

        // ি ে ৈ are typed before the consonant but belong after it.
        for ($i = 0; $i < count($tokens);) {
            $tok = $tokens[$i];
            if ($tok['kind'] !== 'pre' || $tok['moved']) {
                $i++;
                continue;
            }
            if (($tokens[$i + 1]['kind'] ?? '') !== 'cons') {
                if ($strict) {
                    throw new \InvalidArgumentException("Vowel sign without a consonant at index {$tok['at']}");
                }
                $i++;
                continue;
            }
            $end = $i + 2;
            while (true) {
                while (($tokens[$end]['kind'] ?? '') === 'phala') {
                    $end++;
                }
                if (($tokens[$end]['kind'] ?? '') !== 'has' || ($tokens[$end + 1]['kind'] ?? '') !== 'cons') {
                    break;
                }
                $end += 2;
            }
            $tok['moved'] = true;
            array_splice($tokens, $i, $end - $i, [...array_slice($tokens, $i + 1, $end - $i - 1), $tok]);
        }

        // The reph is typed after the consonant but is written before the whole cluster.
        for ($r = 0; $r < count($tokens); $r++) {
            $tok = $tokens[$r];
            if ($tok['kind'] !== 'reph') {
                continue;
            }
            $p = $r - 1;
            while ($p >= 0 && in_array($tokens[$p]['kind'], ['mod', 'post', 'pre'], true)) {
                $p--;
            }
            while ($p >= 0 && $tokens[$p]['kind'] === 'phala') {
                $p--;
            }
            if ($p < 0 || $tokens[$p]['kind'] !== 'cons') {
                if ($strict) {
                    throw new \InvalidArgumentException("Reph without a consonant at index {$tok['at']}");
                }
                continue;
            }
            while ($p >= 2 && $tokens[$p - 1]['kind'] === 'has' && $tokens[$p - 2]['kind'] === 'cons') {
                $p -= 2;
            }
            $tok['kind'] = 'other';
            array_splice($tokens, $p, $r - $p + 1, [$tok, ...array_slice($tokens, $p, $r - $p)]);
        }

        $out = '';
        foreach ($tokens as $tok) {
            $c = $tok['u'];
            if (
                $strict && $tok['kind'] === 'other' && $c > "\u{007F}"
                && !($c >= "\u{0980}" && $c <= "\u{09FF}") && $c !== self::ZWJ && $c !== self::ZWNJ
                && !preg_match('/\A[' . Data::SPACE . ']/u', $c)
            ) {
                throw new \InvalidArgumentException("Cannot convert \"$c\" at index {$tok['at']}");
            }
            $out .= $c;
        }
        return Data::nfc($out);
    }

    /**
     * Split text into Bangla letter clusters and single other characters.
     *
     * @param list<string> $s
     * @return list<array{at: int, chars: list<string>, kind: string, reph: bool, cons: list<string>,
     *     kars: list<string>, mods: list<string>, final: bool}>
     */
    private static function clusters(array $s): array
    {
        $out = [];
        $isMod = static fn (int $k): bool => in_array($s[$k] ?? '', self::MODS, true);
        $isKar = static fn (int $k): bool => in_array($s[$k] ?? '', [...self::PRE, ...self::POST, ...self::SPLIT], true);
        for ($i = 0; $i < count($s); $i = $j) {
            $j = $i + 1;
            $one = ['at' => $i, 'chars' => [$s[$i]], 'kind' => 'other', 'reph' => false, 'cons' => [], 'kars' => [], 'mods' => [], 'final' => false];
            if (self::isVowel($s[$i])) {
                while ($isMod($j)) {
                    $j++;
                }
                $one['kind'] = 'vowel';
                $one['mods'] = array_slice($s, $i + 1, $j - $i - 1);
                $out[] = $one;
                continue;
            }
            $reph = $s[$i] === self::RA && ($s[$i + 1] ?? '') === self::HASANTA && self::isConsonant($s[$i + 2] ?? '');
            $k = $reph ? $i + 2 : $i;
            if (!self::isConsonant($s[$k])) {
                $out[] = $one;
                continue;
            }
            $one['kind'] = 'bn';
            $one['reph'] = $reph;
            while (true) {
                $letter = $s[$k++];
                if (($s[$k] ?? '') === self::NUKTA) {
                    $letter .= $s[$k++];
                }
                $one['cons'][] = $letter;
                $m = $k;
                if (($s[$m] ?? '') === self::ZWJ && ($s[$m + 1] ?? '') === self::HASANTA) {
                    $m++;
                }
                if (($s[$m] ?? '') !== self::HASANTA) {
                    break;
                }
                $m++;
                if (($s[$m] ?? '') === self::ZWNJ) {
                    $k = $m + 1;
                    $one['final'] = true;
                    break;
                }
                if (($s[$m] ?? '') === self::ZWJ) {
                    $m++;
                }
                $k = $m;
                if (!self::isConsonant($s[$k] ?? '')) {
                    $one['final'] = true;
                    break;
                }
            }
            if (!$one['final']) {
                while ($isKar($k)) {
                    $one['kars'][] = $s[$k++];
                }
                while ($isMod($k)) {
                    $one['mods'][] = $s[$k++];
                }
            }
            $j = $k;
            $one['chars'] = array_slice($s, $i, $j - $i);
            $out[] = $one;
        }
        return $out;
    }

    /**
     * Convert Unicode Bangla to Bijoy text, for print shops and old Word workflows.
     *
     * @param array{strict?: bool, latin?: string} $options latin: "keep" or "error"
     */
    public static function fromUnicode(string $text, array $options = []): string
    {
        self::load();
        Data::check($text);
        $strict = $options['strict'] ?? false;
        $latin = $options['latin'] ?? 'keep';
        if ($latin !== 'keep' && $latin !== 'error') {
            throw new \InvalidArgumentException("Unknown latin option \"$latin\"");
        }
        $g = self::$encode;
        $bad = static fn (string $what, int $at): \InvalidArgumentException =>
            new \InvalidArgumentException("Cannot convert $what at index $at");
        $fix = static function (string $s): string {
            foreach (self::$fixes as [$from, $to]) {
                $s = str_replace($from, $to, $s);
            }
            return $s;
        };
        $signs = static fn (array $mods): string => implode('', array_map(static fn (string $m): string => $g[$m], $mods));
        $out = '';
        $seg = '';
        $wordStart = true;
        foreach (self::clusters(Data::chars(Data::nfc($text))) as $c) {
            $first = $c['chars'][0];
            if ($c['kind'] === 'other') {
                $out .= $fix($seg);
                $seg = '';
                $wordStart = true;
                if ($first >= '০' && $first <= '৯') {
                    $out .= Numbers::toEnglishDigits($first);
                } elseif ($first === "\u{0965}") {
                    $out .= '||';
                } elseif ($first === self::ZWJ || $first === self::ZWNJ) {
                    continue;
                } elseif (isset($g[$first])) {
                    $out .= $g[$first];
                } elseif ($latin === 'error' && preg_match('/\A[A-Za-z]\z/', $first)) {
                    throw $bad("Latin letter \"$first\"", $c['at']);
                } elseif ($strict && $first >= "\u{0980}" && $first <= "\u{09FF}") {
                    throw $bad("\"$first\"", $c['at']);
                } else {
                    $out .= $first;
                }
                continue;
            }
            $e = $wordStart ? "\u{2020}" : "\u{2021}";
            $ai = $wordStart ? "\u{02C6}" : "\u{2030}";
            $wordStart = false;
            if ($c['kind'] === 'vowel') {
                if ($strict && !isset($g[$first])) {
                    throw $bad("\"$first\"", $c['at']);
                }
                $seg .= ($g[$first] ?? $first) . $signs($c['mods']);
                continue;
            }

            $cons = $c['cons'];
            $kars = $c['kars'];
            $body = $kars === [] ? null : ($g[implode(self::HASANTA, $cons) . $kars[0]] ?? null);
            if ($body !== null) {
                array_shift($kars);
            } else {
                $body = '';
                for ($i = 0; $i < count($cons); $i += $used) {
                    $glyph = null;
                    $used = 1;
                    if ($cons[$i] === self::RA && ($cons[$i + 1] ?? '') === self::YA && in_array(self::ZWJ, $c['chars'], true)) {
                        $glyph = $g[self::RA . self::ZWJ . self::HASANTA . self::YA] ?? null;
                        $used = 2;
                    }
                    for ($n = min(count($cons) - $i, 4); $n >= 2 && $glyph === null; $n--) {
                        $glyph = $g[implode(self::HASANTA, array_slice($cons, $i, $n))] ?? null;
                        $used = $n;
                    }
                    $join = $i > 0;
                    if ($glyph === null) {
                        $used = 1;
                        $letter = $cons[$i];
                        $phala = $join && ($letter === self::RA || $letter === self::YA);
                        $glyph = $g[$phala ? self::HASANTA . $letter : $letter] ?? null;
                        if ($glyph === null) {
                            if ($strict) {
                                throw $bad("\"$letter\"", $c['at']);
                            }
                            $glyph = $letter;
                        }
                        $join = $join && !$phala;
                    }
                    $body .= ($join ? $g[self::HASANTA] : '') . $glyph;
                }
            }
            $pre = '';
            $post = '';
            foreach ($kars as $k) {
                if (in_array($k, self::SPLIT, true)) {
                    $pre .= $e;
                    $post .= $g[$k === "\u{09CB}" ? "\u{09BE}" : "\u{09D7}"];
                } elseif ($k === "\u{09C7}") {
                    $pre .= $e;
                } elseif ($k === "\u{09C8}") {
                    $pre .= $ai;
                } elseif (in_array($k, self::PRE, true)) {
                    $pre .= $g[$k];
                } elseif ($strict && !isset($g[$k])) {
                    throw $bad("\"$k\"", $c['at']);
                } else {
                    $post .= $g[$k] ?? $k;
                }
            }
            $seg .= $pre . $body . ($c['reph'] ? $g[self::RA . self::HASANTA] : '') . $post . $signs($c['mods']);
            $seg .= $c['final'] ? $g[self::HASANTA] : '';
        }
        return $out . $fix($seg);
    }
}
