<?php

declare(strict_types=1);

namespace BanglaKit;

/**
 * One element of a small XML tree for Office files. It keeps everything it does not understand
 * exactly as it was, and never fetches an entity. Attribute values and text stay escaped.
 *
 * @internal
 */
final class Xml
{
    private const TAG = '/\G<([^\s\/>!?]+)((?:\s+[^\s=\/>]+\s*=\s*(?:"[^"]*"|\'[^\']*\'))*+)\s*(\/?)>/';
    private const ATTR = '/([^\s=]+)\s*=\s*(?:"([^"]*)"|\'([^\']*)\')/';

    /** @var array<string, string> */
    public array $attrs = [];
    /** @var list<Xml|string> */
    public array $kids = [];

    public function __construct(public string $tag, public ?Xml $parent)
    {
    }

    public static function parse(string $xml): self
    {
        $damaged = new \InvalidArgumentException('This file is damaged: its XML cannot be read');
        $xml = str_starts_with($xml, "\u{FEFF}") ? substr($xml, 3) : $xml;
        if (!mb_check_encoding($xml, 'UTF-8')) {
            throw $damaged;
        }
        $root = $at = new self('', null);
        $i = 0;
        $size = strlen($xml);
        while ($i < $size) {
            $open = strpos($xml, '<', $i);
            $open = $open === false ? $size : $open;
            if ($open > $i) {
                $at->kids[] = substr($xml, $i, $open - $i);
                $i = $open;
                continue;
            }
            $mark = match (true) {
                substr_compare($xml, '<!--', $i, 4) === 0 => '-->',
                substr_compare($xml, '<![CDATA[', $i, 9) === 0 => ']]>',
                substr_compare($xml, '<?', $i, 2) === 0 => '?>',
                default => '',
            };
            $close = $mark === '' && ($xml[$i + 1] ?? '') === '/';
            if ($mark !== '' || $close) {
                $end = strpos($xml, $close ? '>' : $mark, $i);
                if ($end === false) {
                    throw $damaged;
                }
                $end += $close ? 1 : strlen($mark);
                if (!$close) {
                    $at->kids[] = substr($xml, $i, $end - $i);
                } elseif ($at->parent === null || trim(substr($xml, $i + 2, $end - $i - 3)) !== $at->tag) {
                    throw $damaged;
                } else {
                    $at = $at->parent;
                }
                $i = $end;
                continue;
            }
            if (!preg_match(self::TAG, $xml, $m, 0, $i)) {
                throw $damaged; // also refuses <!DOCTYPE, which Office files never have
            }
            $el = new self($m[1], $at);
            preg_match_all(self::ATTR, $m[2], $attrs, PREG_SET_ORDER | PREG_UNMATCHED_AS_NULL);
            foreach ($attrs as $a) {
                $el->attrs[(string) $a[1]] = $a[2] ?? str_replace('"', '&quot;', (string) $a[3]);
            }
            $at->kids[] = $el;
            if ($m[3] === '') {
                $at = $el;
            }
            $i += strlen($m[0]);
        }
        if ($at !== $root) {
            throw $damaged;
        }
        return $root;
    }

    public function write(): string
    {
        $out = '';
        foreach ($this->kids as $k) {
            if (is_string($k)) {
                $out .= $k;
                continue;
            }
            $out .= '<' . $k->tag;
            foreach ($k->attrs as $n => $v) {
                $out .= " $n=\"$v\"";
            }
            $out .= $k->kids === [] ? '/>' : '>' . $k->write() . "</$k->tag>";
        }
        return $out;
    }

    public static function escape(string $s): string
    {
        return strtr($s, ['&' => '&amp;', '<' => '&lt;', '>' => '&gt;', '"' => '&quot;']);
    }

    public static function unescape(string $s): string
    {
        if (!str_contains($s, '&')) {
            return $s;
        }
        $named = ['lt' => '<', 'gt' => '>', 'amp' => '&', 'quot' => '"', 'apos' => "'"];
        return Data::swap('/&(?:#[xX]([0-9a-fA-F]+)|#([0-9]+)|([A-Za-z0-9_]+));/', static function (array $m) use ($named): string {
            if ($m[3] !== null) {
                return $named[$m[3]] ?? $m[0];
            }
            $code = $m[1] !== null ? hexdec($m[1]) : (float) $m[2];
            $c = $code <= 0x10FFFF ? mb_chr((int) $code, 'UTF-8') : false;
            return $c === false ? $m[0] : $c;
        }, $s);
    }

    public function get(string $name): ?string
    {
        return isset($this->attrs[$name]) ? self::unescape($this->attrs[$name]) : null;
    }

    public function set(string $name, ?string $value): void
    {
        if ($value === null) {
            unset($this->attrs[$name]);
        } else {
            $this->attrs[$name] = self::escape($value);
        }
    }

    public function text(): string
    {
        $out = '';
        foreach ($this->kids as $k) {
            if ($k instanceof self) {
                $out .= $k->text();
            } elseif (str_starts_with($k, '<![CDATA[')) {
                $out .= substr($k, 9, -3);
            } elseif ($k[0] !== '<') {
                $out .= self::unescape($k);
            }
        }
        return $out;
    }

    public function setText(string $text, bool $preserve = true): void
    {
        $this->kids = $text === '' ? [] : [self::escape($text)];
        $this->set('xml:space', $preserve ? 'preserve' : null);
    }

    /** @return list<Xml> */
    public function children(string ...$tags): array
    {
        $out = [];
        foreach ($this->kids as $k) {
            if ($k instanceof self && ($tags === [] || in_array($k->tag, $tags, true))) {
                $out[] = $k;
            }
        }
        return $out;
    }

    /** The first child along a path of tags. */
    public function find(string ...$path): ?self
    {
        $el = $this;
        foreach ($path as $tag) {
            $el = $el->children($tag)[0] ?? null;
            if ($el === null) {
                return null;
            }
        }
        return $el;
    }

    /**
     * Every element with one of these tags, in document order.
     *
     * @return list<Xml>
     */
    public function all(string ...$tags): array
    {
        $out = [];
        foreach ($this->kids as $k) {
            if ($k instanceof self) {
                if (in_array($k->tag, $tags, true)) {
                    $out[] = $k;
                }
                array_push($out, ...$k->all(...$tags));
            }
        }
        return $out;
    }

    public function ancestor(string $tag): ?self
    {
        $p = $this->parent;
        while ($p !== null && $p->tag !== $tag) {
            $p = $p->parent;
        }
        return $p;
    }

    /** Put a child before the first child with one of these tags, or at the end. */
    public function insertBefore(self $el, string ...$tags): void
    {
        $at = count($this->kids);
        foreach ($this->kids as $i => $k) {
            if ($k instanceof self && in_array($k->tag, $tags, true)) {
                $at = $i;
                break;
            }
        }
        array_splice($this->kids, $at, 0, [$el]);
    }

    public function copyTo(self $parent): self
    {
        $out = new self($this->tag, $parent);
        $out->attrs = $this->attrs;
        foreach ($this->kids as $k) {
            $out->kids[] = $k instanceof self ? $k->copyTo($out) : $k;
        }
        return $out;
    }

    /**
     * The prefix, with its colon, that the file uses for a namespace. "" for the default one.
     *
     * @param list<string> $uris
     */
    public function prefixFor(array $uris): ?string
    {
        foreach ($this->children() as $el) {
            foreach ($el->attrs as $name => $value) {
                if (in_array($value, $uris, true)) {
                    if ($name === 'xmlns') {
                        return '';
                    }
                    if (str_starts_with($name, 'xmlns:')) {
                        return substr($name, 6) . ':';
                    }
                }
            }
        }
        return null;
    }
}
