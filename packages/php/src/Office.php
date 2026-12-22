<?php

declare(strict_types=1);

namespace BanglaKit;

/**
 * Convert Bijoy text in Word, Excel and PowerPoint files to Unicode. Needs the zip extension.
 *
 * This follows packages/core/src/office.ts.
 */
final class Office
{
    private const MAX_PART = 256 * 1024 * 1024;
    private const LEFTOVER = '/[A-Za-z\x{80}-\x{24F}\x{2C6}\x{2DC}\x{2020}-\x{2022}\x{2030}-\x{203A}\x{20AC}\x{2122}\x{FFFD}]/u';
    private const BANGLA = '/[\x{980}-\x{9FF}]/u';
    private const W = [
        'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
        'http://purl.oclc.org/ooxml/wordprocessingml/main',
    ];
    private const A = [
        'http://schemas.openxmlformats.org/drawingml/2006/main',
        'http://purl.oclc.org/ooxml/drawingml/main',
    ];
    private const S = [
        'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
        'http://purl.oclc.org/ooxml/spreadsheetml/main',
    ];
    private const RPR_ORDER = 'rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss '
        . 'imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect '
        . 'bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath rPrChange';

    private int $words = 0;
    /** @var array<string, string> */
    private array $fonts = [];
    /** @var array<string, string> */
    private array $check = [];
    /** @var array<string, int> */
    private array $notes = [];
    /** @var array<string, true> */
    private array $extra = [];
    /** @var array<string, Xml> */
    private array $docs = [];
    /** @var array<string, true> */
    private array $changed = [];
    /** @var list<string> */
    private array $names = [];
    /** The prefix of the main namespace in the file being read. */
    private string $p = '';

    /** @param list<string> $bijoyFonts */
    private function __construct(private \ZipArchive $zip, private string $font, array $bijoyFonts)
    {
        foreach ($bijoyFonts as $f) {
            $this->extra[strtolower(Data::trim($f))] = true;
        }
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $this->names[] = (string) $zip->getNameIndex($i);
        }
    }

    /** SutonnyMJ, SulekhaMJ and the other *MJ fonts hold Bijoy text. *OMJ fonts are Unicode. */
    public static function isBijoyFont(string $name): bool
    {
        $n = strtolower(Data::trim($name));
        return str_ends_with($n, 'mj') && !str_ends_with($n, 'omj');
    }

    /**
     * Convert the Bijoy text in a .docx, .xlsx or .pptx file to Unicode. Give and get file contents,
     * not paths: convert(file_get_contents('old.docx')).
     *
     * Only text set in a Bijoy font changes, so English in Arial stays English. BETA: compare the
     * result with the original before you replace it. Save old .doc, .xls and .ppt files as the new
     * type first.
     *
     * @param array{font?: string, bijoyFonts?: list<string>} $options font: the font for converted
     *        text (Nirmala UI). bijoyFonts: more fonts to treat as Bijoy, besides names ending in MJ
     * @return array{file: string, kind: string, words: int, fonts: list<string>, text: string,
     *     check: list<string>, notes: array<string, int>} words: how many words changed. check: words
     *     that may not have converted fully. notes: numbers, list-numbers, formula-text or symbols,
     *     which a person should look at, with a count
     */
    public static function convert(string $file, array $options = []): array
    {
        if (!class_exists(\ZipArchive::class)) {
            throw new \RuntimeException('Office files need the PHP zip extension');
        }
        if (str_starts_with($file, "\xD0\xCF")) {
            throw new \InvalidArgumentException('This is an old .doc, .xls or .ppt file, or it has a password. Save it as .docx, .xlsx or .pptx first');
        }
        $path = tempnam(sys_get_temp_dir(), 'bangla-kit');
        if ($path === false || file_put_contents($path, $file) !== strlen($file)) {
            throw new \RuntimeException('Could not write a temporary file');
        }
        $zip = new \ZipArchive();
        try {
            if ($file === '' || @$zip->open($path) !== true) {
                throw new \InvalidArgumentException('This is not an Office file, or it is damaged');
            }
            $job = new self($zip, $options['font'] ?? 'Nirmala UI', $options['bijoyFonts'] ?? []);
            [$kind, $text] = match (true) {
                in_array('word/document.xml', $job->names, true) => ['docx', $job->word()],
                in_array('xl/workbook.xml', $job->names, true) => ['xlsx', $job->excel()],
                in_array('ppt/presentation.xml', $job->names, true) => ['pptx', $job->slides()],
                default => throw new \InvalidArgumentException('This is not a .docx, .xlsx or .pptx file'),
            };
            foreach (array_keys($job->changed) as $name) {
                if (!$zip->addFromString($name, $job->docs[$name]->write())) {
                    throw new \RuntimeException('Could not write the new file');
                }
            }
            if (!@$zip->close()) {
                throw new \InvalidArgumentException('This is not an Office file, or it is damaged');
            }
            return [
                'file' => (string) file_get_contents($path),
                'kind' => $kind,
                'words' => $job->words,
                'fonts' => array_values($job->fonts),
                'text' => $text,
                'check' => array_values($job->check),
                'notes' => $job->notes,
            ];
        } finally {
            @unlink($path);
        }
    }

    // ---------- shared ----------

    private function isBijoy(?string $name): bool
    {
        return $name !== null && (self::isBijoyFont($name) || isset($this->extra[strtolower(Data::trim($name))]));
    }

    private function note(string $code): void
    {
        $this->notes[$code] = ($this->notes[$code] ?? 0) + 1;
    }

    private static function hasBangla(string $text): bool
    {
        return preg_match(self::BANGLA, $text) === 1;
    }

    /** @return list<string> */
    private function match(string $pattern): array
    {
        return array_values(array_filter($this->names, static fn (string $n): bool => preg_match($pattern, $n) === 1));
    }

    private function xml(string $name): ?Xml
    {
        if (isset($this->docs[$name])) {
            return $this->docs[$name];
        }
        $stat = $this->zip->statName($name);
        if ($stat === false) {
            return null;
        }
        if ($stat['encryption_method'] !== 0) {
            throw new \InvalidArgumentException('This file is password protected');
        }
        if ($stat['size'] > self::MAX_PART) {
            throw new \InvalidArgumentException('This file is too large to convert');
        }
        $data = $stat['size'] === 0 ? '' : @$this->zip->getFromName($name, self::MAX_PART);
        if ($data === false) {
            throw new \InvalidArgumentException('This is not an Office file, or it is damaged');
        }
        return $this->docs[$name] = Xml::parse($data);
    }

    private function must(string $name): Xml
    {
        return $this->xml($name) ?? throw new \InvalidArgumentException('This is not an Office file, or it is damaged');
    }

    /**
     * Convert pieces of one text. A split word is converted whole, into its first piece.
     *
     * @param list<string> $pieces
     * @return list<string>
     */
    private function convertPieces(array $pieces): array
    {
        $starts = [];
        $n = 0;
        foreach ($pieces as $p) {
            $starts[] = $n;
            $n += strlen($p);
        }
        $out = array_fill(0, count($pieces), '');
        $k = 0;
        $at = 0;
        $space = Data::SPACE;
        preg_match_all("/[$space]+|[^$space]+/u", implode('', $pieces), $m);
        foreach ($m[0] as $word) {
            while ($k + 1 < count($starts) && $starts[$k + 1] <= $at) {
                $k++;
            }
            $at += strlen($word);
            if (!preg_match("/\\A[$space]/u", $word)) {
                $new = Bijoy::toUnicode($word);
                if ($new !== $word) {
                    $this->words++;
                }
                if (count($this->check) < 200 && preg_match(self::LEFTOVER, $new)) {
                    $this->check["=$new"] = $new;
                }
                $word = $new;
            }
            $out[$k] .= $word;
        }
        return $out;
    }

    private function one(string $text): string
    {
        return $this->convertPieces([$text])[0];
    }

    /** @param list<Xml> $group */
    private function flush(array &$group, bool $preserve = true): void
    {
        if ($group === []) {
            return;
        }
        $texts = $this->convertPieces(array_map(static fn (Xml $g): string => $g->text(), $group));
        foreach ($group as $i => $el) {
            $el->setText($texts[$i], $preserve);
        }
        $group = [];
    }

    /** @param list<Xml|string> $parts */
    private static function join(array $parts): string
    {
        return implode('', array_map(static fn (Xml|string $t): string => is_string($t) ? $t : $t->text(), $parts));
    }

    // ---------- Word ----------

    private function putInOrder(Xml $rpr, string $name): Xml
    {
        $w = $this->p;
        $old = $rpr->find($w . $name);
        if ($old !== null) {
            return $old;
        }
        $order = explode(' ', self::RPR_ORDER);
        $later = array_slice($order, (int) array_search($name, $order, true) + 1);
        $el = new Xml($w . $name, $rpr);
        $rpr->insertBefore($el, ...array_map(static fn (string $n): string => $w . $n, $later));
        return $el;
    }

    private function fontOf(?Xml $fonts): ?string
    {
        return $fonts?->get($this->p . 'ascii') ?? $fonts?->get($this->p . 'hAnsi');
    }

    private function setWordFont(Xml $fonts): void
    {
        foreach (['asciiTheme', 'hAnsiTheme', 'cstheme', 'hint'] as $a) {
            $fonts->set($this->p . $a, null);
        }
        foreach (['ascii', 'hAnsi', 'cs'] as $a) {
            $fonts->set($this->p . $a, $this->font);
        }
    }

    /**
     * Finds a run property as Word does: run, character style, paragraph style, defaults.
     *
     * @return \Closure(Xml, string): ?Xml
     */
    private function resolver(?Xml $styles): \Closure
    {
        $w = $this->p;
        $byId = [];
        $base = null;
        foreach ($styles?->all($w . 'style') ?? [] as $s) {
            $byId[$s->get($w . 'styleId') ?? ''] = $s;
            if (in_array($s->get($w . 'default'), ['1', 'true'], true) && $s->get($w . 'type') === 'paragraph') {
                $base = $s;
            }
        }
        $defaults = ($styles?->all($w . 'rPrDefault')[0] ?? null)?->find($w . 'rPr');
        $chain = static function (?Xml $s) use ($byId, $w): array {
            $out = [];
            while ($s !== null && !in_array($s, $out, true)) {
                $out[] = $s;
                $s = $byId[$s->find($w . 'basedOn')?->get($w . 'val') ?? ''] ?? null;
            }
            return $out;
        };
        return static function (Xml $run, string $name) use ($w, $byId, $base, $defaults, $chain): ?Xml {
            $own = $run->find($w . 'rPr');
            $ppr = $run->ancestor($w . 'p')?->find($w . 'pPr');
            $places = [$own];
            $char = $byId[$own?->find($w . 'rStyle')?->get($w . 'val') ?? ''] ?? null;
            $para = $byId[$ppr?->find($w . 'pStyle')?->get($w . 'val') ?? ''] ?? $base;
            foreach ([...$chain($char), ...$chain($para)] as $s) {
                $places[] = $s->find($w . 'rPr');
            }
            $places[] = $defaults;
            foreach ($places as $rpr) {
                $hit = $rpr?->find($w . $name);
                if ($hit === null) {
                    continue;
                }
                if ($name !== 'rFonts') {
                    return $hit;
                }
                foreach (['ascii', 'hAnsi', 'asciiTheme', 'hAnsiTheme'] as $a) {
                    if (isset($hit->attrs[$w . $a])) {
                        return $hit;
                    }
                }
            }
            return null;
        };
    }

    private function restyle(Xml $run, \Closure $prop): void
    {
        // Word reads size, bold and italic for Bangla from the "complex script" twins.
        $w = $this->p;
        $twins = [];
        foreach (['b', 'i', 'sz'] as $n) {
            $source = $prop($run, $n);
            if ($source !== null) {
                $twins[$n] = $source->get($w . 'val');
            }
        }
        $rpr = $run->find($w . 'rPr');
        if ($rpr === null) {
            $rpr = new Xml($w . 'rPr', $run);
            array_unshift($run->kids, $rpr);
        }
        $this->setWordFont($this->putInOrder($rpr, 'rFonts'));
        foreach ($twins as $n => $value) {
            $this->putInOrder($rpr, $n . 'Cs')->set($w . 'val', $value);
        }
    }

    private static function symbol(?string $code): ?string
    {
        if ($code === null || !preg_match('/\A[0-9A-Fa-f]{1,6}\z/', $code)) {
            return null;
        }
        $n = (int) hexdec($code);
        $n = $n >= 0xF000 && $n <= 0xF0FF ? $n - 0xF000 : $n;
        return $n >= 0x20 && $n <= 0xFF ? strtr((string) mb_chr($n, 'UTF-8'), Bijoy::cp1252()) : null;
    }

    private function word(): string
    {
        $w = $this->p = $this->must('word/document.xml')->prefixFor(self::W)
            ?? throw new \InvalidArgumentException('This Word file cannot be read');
        $prop = $this->resolver($this->xml('word/styles.xml'));
        $text = '';
        foreach ($this->match('~^word/(document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$~D') as $name) {
            [$changed, $words] = $this->wordPart($this->must($name), $prop);
            if ($changed) {
                $this->changed[$name] = true;
            }
            if ($name === 'word/document.xml') {
                $text = $words;
            }
        }
        // The styles still name the old font. Change them last, because the runs above read them.
        foreach (['word/styles.xml', 'word/numbering.xml'] as $name) {
            foreach ($this->xml($name)?->all($w . 'rFonts') ?? [] as $fonts) {
                $font = $this->fontOf($fonts);
                if ($font === null || !$this->isBijoy($font)) {
                    continue;
                }
                $this->fonts["=$font"] = $font;
                $this->setWordFont($fonts);
                $this->changed[$name] = true;
                $label = $fonts->ancestor($w . 'lvl')?->find($w . 'lvlText');
                if ($label === null) {
                    continue;
                }
                $old = $label->get($w . 'val') ?? '';
                $label->set($w . 'val', Data::swap(
                    '/%[0-9]|[^%]+|%/',
                    fn (array $m): string => $m[0][0] === '%' ? $m[0] : $this->one($m[0]),
                    $old,
                ));
                if (preg_match('/%[0-9]/', $old)) {
                    $this->note('list-numbers');
                }
            }
        }
        return $text;
    }

    /** @return array{bool, string} */
    private function wordPart(Xml $doc, \Closure $prop): array
    {
        $w = $this->p;
        $text = [];
        $changed = false;
        $group = [];
        $paragraph = $revision = null;
        $isText = [$w . 't', $w . 'delText'];
        foreach ($doc->all($w . 'r') as $run) {
            $p = $run->ancestor($w . 'p');
            // A tracked deletion and the insertion beside it are two texts, not one word.
            $change = $run->ancestor($w . 'del') ?? $run->ancestor($w . 'ins');
            if ($change !== $revision) {
                $this->flush($group);
            }
            $revision = $change;
            if ($p !== $paragraph) {
                $this->flush($group);
                if ($paragraph !== null) {
                    $text[] = "\n";
                }
                $paragraph = $p;
            }
            foreach ($run->children($w . 'sym') as $sym) {
                if (!$this->isBijoy($sym->get($w . 'font'))) {
                    continue;
                }
                $ch = self::symbol($sym->get($w . 'char'));
                if ($ch === null) {
                    $this->note('symbols');
                    continue;
                }
                $t = new Xml($w . 't', $run);
                $t->setText($ch);
                $run->kids[(int) array_search($sym, $run->kids, true)] = $t;
            }
            $font = $this->fontOf($prop($run, 'rFonts'));
            $plain = self::join($run->children(...$isText));
            $bijoy = $font !== null && $this->isBijoy($font) && !self::hasBangla($plain);
            if ($bijoy && $plain !== '') {
                $this->fonts["=$font"] = $font;
                $this->restyle($run, $prop);
                $changed = true;
            }
            foreach ($run->children() as $c) {
                if (in_array($c->tag, $isText, true)) {
                    if ($bijoy) {
                        $group[] = $c;
                    } elseif ($c->text() !== '') {
                        $this->flush($group);
                    }
                    if ($c->tag === $w . 't') {
                        $text[] = $c;
                    }
                } elseif ($c->tag !== $w . 'rPr' && $c->tag !== $w . 'lastRenderedPageBreak') {
                    $this->flush($group);
                    $text[] = [$w . 'tab' => "\t", $w . 'br' => "\n"][$c->tag] ?? '';
                }
            }
        }
        $this->flush($group);
        return [$changed, self::join($text)];
    }

    // ---------- shapes and text boxes in Excel and PowerPoint ----------

    /** Returns the text when something changed. */
    private function drawing(Xml $doc, ?string $themeFont): ?string
    {
        $a = $doc->prefixFor(self::A) ?? 'a:';
        $text = [];
        $changed = false;
        foreach ($doc->all($a . 'p') as $p) {
            $group = [];
            $line = [];
            foreach ($p->children() as $r) {
                if ($r->tag !== $a . 'r' && $r->tag !== $a . 'fld') {
                    if ($r->tag === $a . 'br') {
                        $this->flush($group, false);
                        $line[] = "\n";
                    }
                    continue;
                }
                $t = $r->find($a . 't');
                if ($t === null) {
                    continue;
                }
                $line[] = $t;
                $rpr = $r->find($a . 'rPr');
                $level = (int) ($p->find($a . 'pPr')?->get('lvl') ?? 0) + 1;
                $font = $rpr?->find($a . 'latin')?->get('typeface')
                    ?? $p->parent?->find($a . 'lstStyle', "{$a}lvl{$level}pPr", $a . 'defRPr', $a . 'latin')?->get('typeface');
                if ($font === null || str_starts_with($font, '+mn')) {
                    $font = $themeFont;
                }
                $plain = $t->text();
                if ($font === null || !$this->isBijoy($font) || self::hasBangla($plain)) {
                    if ($plain !== '') {
                        $this->flush($group, false);
                    }
                    continue;
                }
                if ($plain === '') {
                    continue;
                }
                $group[] = $t;
                $this->fonts["=$font"] = $font;
                $changed = true;
                if ($rpr === null) {
                    $rpr = new Xml($a . 'rPr', $r);
                    array_unshift($r->kids, $rpr);
                }
                foreach (['latin', 'cs'] as $tag) {
                    $el = $rpr->find($a . $tag);
                    if ($el === null) {
                        $el = new Xml($a . $tag, $rpr);
                        $after = ['sym', 'hlinkClick', 'hlinkMouseOver', 'rtl', 'extLst'];
                        if ($tag === 'latin') {
                            array_push($after, 'ea', 'cs');
                        }
                        $rpr->insertBefore($el, ...array_map(static fn (string $n): string => $a . $n, $after));
                    }
                    $el->attrs = [];
                    $el->set('typeface', $this->font);
                }
            }
            $this->flush($group, false);
            $text[] = self::join($line);
        }
        foreach ($doc->all($a . 'latin', $a . 'cs') as $el) {
            if ($this->isBijoy($el->get('typeface'))) {
                $el->attrs = [];
                $el->set('typeface', $this->font);
                $changed = true;
            }
        }
        return $changed ? implode("\n", $text) : null;
    }

    private function slides(): string
    {
        $minor = $this->xml('ppt/theme/theme1.xml')?->all('a:minorFont')[0] ?? null;
        $themeFont = $minor?->find('a:latin')?->get('typeface');
        $names = $this->match('~^ppt/(slides|notesSlides|slideLayouts|slideMasters|charts|diagrams)/[^/]+\.xml$~D');
        $number = static fn (string $n): int => preg_match('/(\d+)\.xml$/D', $n, $m) ? (int) $m[1] : 0;
        usort($names, static fn (string $x, string $y): int => $number($x) <=> $number($y));
        $text = [];
        foreach ($names as $name) {
            $out = $this->drawing($this->must($name), $themeFont);
            if ($out === null) {
                continue;
            }
            $this->changed[$name] = true;
            if (str_starts_with($name, 'ppt/slides/')) {
                $text[] = $out;
            }
        }
        return implode("\n\n", $text);
    }

    // ---------- Excel ----------

    /**
     * The text elements of a shared or inline string: directly inside it, or in its runs.
     *
     * @return list<array{Xml, ?Xml}> text element, and the run it is in
     */
    private function stringParts(Xml $si): array
    {
        $s = $this->p;
        $out = [];
        foreach ($si->children($s . 't', $s . 'r') as $k) {
            $t = $k->tag === $s . 't' ? $k : $k->find($s . 't');
            if ($t !== null) {
                $out[] = [$t, $t === $k ? null : $k];
            }
        }
        return $out;
    }

    private function convertString(Xml $si, ?string $font): bool
    {
        $s = $this->p;
        $group = [];
        $changed = false;
        foreach ($this->stringParts($si) as [$t, $run]) {
            $own = $run?->find($s . 'rPr', $s . 'rFont');
            $name = $own !== null ? $own->get('val') : $font;
            $plain = $t->text();
            if ($name !== null && $plain !== '' && $this->isBijoy($name) && !self::hasBangla($plain)) {
                $this->fonts["=$name"] = $name;
                $group[] = $t;
                $changed = true;
            } elseif ($plain !== '') {
                $this->flush($group);
            }
            if ($own !== null && $this->isBijoy($name)) {
                $own->set('val', $this->font);
                $changed = true;
            }
        }
        $this->flush($group);
        return $changed;
    }

    private function plainText(Xml $si): string
    {
        return self::join(array_column($this->stringParts($si), 0));
    }

    private function excel(): string
    {
        $styles = $this->xml('xl/styles.xml');
        $s = $this->p = $styles?->prefixFor(self::S)
            ?? throw new \InvalidArgumentException('This Excel file cannot be read');
        $names = array_map(
            static fn (Xml $f): ?string => $f->find($s . 'name')?->get('val'),
            $styles->find($s . 'styleSheet', $s . 'fonts')?->children($s . 'font') ?? [],
        );
        $cellFont = array_map(
            static fn (Xml $x): ?string => $names[(int) ($x->get('fontId') ?? 0)] ?? null,
            $styles->find($s . 'styleSheet', $s . 'cellXfs')?->children($s . 'xf') ?? [],
        );
        $fontOf = static fn (Xml $c): ?string => $cellFont[(int) ($c->get('s') ?? 0)] ?? null;

        $sheets = [];
        foreach ($this->match('~^xl/worksheets/[^/]+\.xml$~D') as $name) {
            $sheets[$name] = $this->must($name)->all($s . 'c');
        }
        $shared = 'xl/sharedStrings.xml';
        $sst = $this->xml($shared)?->find($s . 'sst');
        $items = $sst?->children($s . 'si') ?? [];

        // One shared string can be used by a Bijoy cell and by an English one. Those need two versions.
        $bijoyUse = [];
        $otherUse = [];
        foreach ($sheets as $cells) {
            foreach ($cells as $c) {
                if ($c->get('t') === 's') {
                    $i = (int) $c->find($s . 'v')?->text();
                    $font = $fontOf($c);
                    if ($font !== null && $this->isBijoy($font)) {
                        $bijoyUse[$i] = $font;
                    } else {
                        $otherUse[$i] = true;
                    }
                }
            }
        }
        $moved = [];
        foreach ($items as $i => $si) {
            $font = $bijoyUse[$i] ?? null;
            $other = isset($otherUse[$i]) || $font === null;
            if ($sst !== null && $font !== null && $other) {
                $copy = $si->copyTo($sst);
                if ($this->convertString($copy, $font)) {
                    $sst->kids[] = $copy;
                    $moved[$i] = count($items);
                    $items[] = $copy;
                    $this->changed[$shared] = true;
                }
            }
            if ($this->convertString($si, $other ? null : $font)) {
                $this->changed[$shared] = true;
            }
        }
        if ($moved !== [] && isset($sst->attrs['uniqueCount'])) {
            $sst->set('uniqueCount', (string) count($items));
        }

        $text = [];
        $quoted = 0;
        $columns = [];
        foreach ($sheets as $name => $cells) {
            $byRef = [];
            $row = null;
            $line = [];
            foreach ($cells as $c) {
                if ($c->parent !== $row) {
                    if ($row !== null) {
                        $text[] = implode("\t", $line);
                    }
                    $row = $c->parent;
                    $line = [];
                }
                $font = $fontOf($c);
                $bijoy = $this->isBijoy($font);
                $kind = $c->get('t') ?? 'n';
                $v = $c->find($s . 'v');
                $shown = $v?->text() ?? '';
                if ($kind === 's' && $v !== null) {
                    $i = (int) $shown;
                    if ($bijoy && isset($moved[$i])) {
                        $i = $moved[$i];
                        $v->kids = [(string) $i];
                        $this->changed[$name] = true;
                    }
                    $shown = isset($items[$i]) ? $this->plainText($items[$i]) : '';
                    if ($bijoy) {
                        $byRef[$c->get('r') ?? ''] = $shown;
                    }
                } elseif ($kind === 'inlineStr') {
                    $inline = $c->find($s . 'is');
                    if ($inline !== null && $this->convertString($inline, $font)) {
                        $this->changed[$name] = true;
                    }
                    $shown = $inline !== null ? $this->plainText($inline) : '';
                    if ($bijoy) {
                        $byRef[$c->get('r') ?? ''] = $shown;
                    }
                } elseif ($kind === 'str' && $v !== null && $bijoy && !self::hasBangla($shown)) {
                    $shown = $this->one($shown); // the last result of a formula
                    $v->setText($shown, false);
                    $this->changed[$name] = true;
                } elseif ($kind === 'n' && $v !== null && $bijoy) {
                    $this->fonts["=$font"] = (string) $font;
                    $this->note('numbers');
                }
                $formula = $c->find($s . 'f')?->text() ?? '';
                if (preg_match('/"[^"]*[^' . Data::SPACE . '"0-9][^"]*"/u', $formula)) {
                    $quoted++;
                }
                $line[] = $shown;
            }
            if ($row !== null) {
                $text[] = implode("\t", $line);
            }

            $doc = $this->must($name);
            $parts = [];
            foreach (['Header', 'Footer'] as $end) {
                array_push($parts, "{$s}odd$end", "{$s}even$end", "{$s}first$end");
            }
            foreach ($doc->all(...$parts) as $hf) {
                $old = $hf->text();
                $new = $this->headerFooter($old);
                if ($new !== $old) {
                    $hf->setText($new, false);
                    $this->changed[$name] = true;
                }
            }

            // Excel refuses a table whose column names differ from its header cells.
            $rels = $this->xml((string) preg_replace('~([^/]+)$~D', '_rels/$1.rels', $name));
            foreach ($rels?->all('Relationship') ?? [] as $rel) {
                if (!str_ends_with($rel->get('Type') ?? '', '/table')) {
                    continue;
                }
                $path = (string) preg_replace(['~^\.\./~', '~^/~'], ['xl/', ''], $rel->get('Target') ?? '');
                $table = $this->xml($path)?->find($s . 'table');
                if (
                    $table === null || $table->get('headerRowCount') === '0'
                    || !preg_match('/\A([A-Z]+)(\d+)/', $table->get('ref') ?? '', $at)
                ) {
                    continue;
                }
                $first = self::columnNumber($at[1]);
                foreach ($table->find($s . 'tableColumns')?->children($s . 'tableColumn') ?? [] as $i => $col) {
                    $now = $byRef[self::columnName($first + $i) . $at[2]] ?? null;
                    $old = $col->get('name');
                    if ($now === null || $old === null || $now === $old) {
                        continue;
                    }
                    $col->set('name', $now);
                    $columns[] = ["[$old]", "[$now]"];
                    $this->changed[$path] = true;
                }
            }
        }
        if ($quoted > 0 && $this->fonts !== []) {
            $this->notes['formula-text'] = $quoted;
        }
        if ($columns !== []) {
            foreach (array_keys($sheets) as $name) {
                foreach ($this->must($name)->all($s . 'f') as $f) {
                    $new = $old = $f->text();
                    foreach ($columns as [$from, $to]) {
                        $new = str_replace($from, $to, $new);
                    }
                    if ($new !== $old) {
                        $f->setText($new, false);
                        $this->changed[$name] = true;
                    }
                }
            }
        }

        foreach ($this->match('~^xl/comments/?[^/]*\.xml$~D') as $name) {
            foreach ($this->must($name)->all($s . 'text') as $t) {
                if ($this->convertString($t, null)) {
                    $this->changed[$name] = true;
                }
            }
        }
        foreach ($this->match('~^xl/(drawings|charts)/[^/]+\.xml$~D') as $name) {
            $out = $this->drawing($this->must($name), null);
            if ($out !== null) {
                $this->changed[$name] = true;
                $text[] = $out;
            }
        }
        foreach ($styles->all($s . 'name') as $n) {
            if ($this->isBijoy($n->get('val'))) {
                $n->set('val', $this->font);
                $this->changed['xl/styles.xml'] = true;
            }
        }
        return implode("\n", $text);
    }

    /** &"SutonnyMJ,Regular"Avwg sets the font for the text after it, up to the next section. */
    private function headerFooter(string $code): string
    {
        $font = null;
        return Data::swap('/&"([^",]*)([^"]*)"|&[LCR]|&[0-9]+|&K[0-9A-F]{6}|&.|[^&]+/u', function (array $m) use (&$font): string {
            if ($m[1] !== null) {
                $font = $m[1];
                if (!$this->isBijoy($font)) {
                    return $m[0];
                }
                $this->fonts["=$font"] = $font;
                return "&\"{$this->font}{$m[2]}\"";
            }
            if (in_array($m[0], ['&L', '&C', '&R'], true)) {
                $font = null;
            }
            return $m[0][0] === '&' || !$this->isBijoy($font) || self::hasBangla($m[0]) ? $m[0] : $this->one($m[0]);
        }, $code);
    }

    private static function columnNumber(string $name): int
    {
        $n = 0;
        foreach (str_split($name) as $c) {
            $n = $n * 26 + ord($c) - 64;
        }
        return $n;
    }

    private static function columnName(int $n): string
    {
        $out = '';
        while ($n > 0) {
            $out = chr(65 + ($n - 1) % 26) . $out;
            $n = intdiv($n - 1, 26);
        }
        return $out;
    }
}
