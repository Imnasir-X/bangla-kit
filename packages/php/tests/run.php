<?php

/**
 * Runs the shared cases every language must pass. They are made by spec/spec.test.ts.
 * No test framework needed: php packages/php/tests/run.php
 */

declare(strict_types=1);

use BanglaKit\{Bijoy, Ids, Names, Numbers, Office, Sms};

error_reporting(E_ALL);
set_error_handler(static function (int $no, string $message, string $file, int $line): bool {
    if (!(error_reporting() & $no)) {
        return false; // silenced with @
    }
    throw new ErrorException($message, 0, $no, $file, $line);
});
spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'BanglaKit\\')) {
        require __DIR__ . '/../src/' . substr($class, strlen('BanglaKit\\')) . '.php';
    }
});

$spec = __DIR__ . '/../../../spec';
$load = static fn (string $name): array =>
    json_decode((string) file_get_contents("$spec/cases/$name.json"), true, 512, JSON_THROW_ON_ERROR);
$passed = 0;
$failed = 0;
$same = static function (string $what, mixed $got, mixed $want) use (&$passed, &$failed): void {
    // Compare as JSON with sorted keys, so the order of keys does not matter.
    $sort = static function (mixed $x) use (&$sort): mixed {
        if (!is_array($x)) {
            return $x;
        }
        if (!array_is_list($x)) {
            ksort($x);
        }
        return array_map($sort, $x);
    };
    if ($sort($got) === $sort($want)) {
        $passed++;
        return;
    }
    if (++$failed <= 10) {
        $show = static fn (mixed $x): string => mb_substr((string) json_encode($x, JSON_UNESCAPED_UNICODE), 0, 600);
        echo "FAIL $what\n  got  {$show($got)}\n  want {$show($want)}\n";
    }
};

$functions = [
    'toBanglaDigits' => Numbers::toBanglaDigits(...),
    'toEnglishDigits' => Numbers::toEnglishDigits(...),
    'toWords' => Numbers::toWords(...),
    'toTaka' => Numbers::toTaka(...),
    'formatLakh' => Numbers::formatLakh(...),
    'parsePhone' => Ids::parsePhone(...),
    'parseNid' => Ids::parseNid(...),
    'smsInfo' => Sms::info(...),
    'optimizeSms' => Sms::optimize(...),
    'matchNames' => Names::match(...),
    'nameKeys' => Names::keys(...),
    'bijoyToUnicode' => Bijoy::toUnicode(...),
    'unicodeToBijoy' => Bijoy::fromUnicode(...),
    'isBijoyFont' => Office::isBijoyFont(...),
];
foreach (glob("$spec/cases/*.json") ?: [] as $path) {
    $name = basename($path, '.json');
    if ($name === 'office') {
        continue;
    }
    foreach ($load($name) as $case) {
        $what = $name . ' ' . json_encode($case['args'], JSON_UNESCAPED_UNICODE);
        try {
            $got = ['want' => $functions[$name](...$case['args'])];
        } catch (InvalidArgumentException | TypeError $e) {
            $got = ['error' => true];
        }
        $same($what, $got, isset($case['error']) ? ['error' => true] : ['want' => $case['want']]);
    }
}

$parts = static function (string $file): array {
    $path = (string) tempnam(sys_get_temp_dir(), 'test');
    file_put_contents($path, $file);
    $zip = new ZipArchive();
    $zip->open($path);
    $out = [];
    for ($i = 0; $i < $zip->numFiles; $i++) {
        $out[(string) $zip->getNameIndex($i)] = $zip->getFromIndex($i);
    }
    $zip->close();
    unlink($path);
    return $out;
};
$office = static function (string $what, string $file, array $opts, array $want) use ($same, $parts): void {
    $got = Office::convert($file, $opts);
    $before = $parts($file);
    $after = $parts($got['file']);
    $notes = [];
    foreach ($want['notes'] as $n) {
        $notes[$n['code']] = $n['count'];
    }
    foreach (['kind', 'words', 'fonts', 'text', 'check'] as $key) {
        $same("$what $key", $got[$key], $want[$key]);
    }
    $same("$what notes", $got['notes'], $notes);
    $same("$what parts", array_keys($after), array_keys($before));
    foreach ($after as $name => $data) {
        $same("$what $name", $data, $want['changed'][$name] ?? $before[$name]);
    }
};
$cases = $load('office');
foreach ($cases['files'] as $f) {
    $office($f['file'], (string) file_get_contents("$spec/files/{$f['file']}"), [], $f['want']);
}
foreach ($cases['packages'] as $i => $p) {
    $path = (string) tempnam(sys_get_temp_dir(), 'test');
    $zip = new ZipArchive();
    $zip->open($path, ZipArchive::OVERWRITE);
    foreach ($p['parts'] as $name => $xml) {
        $zip->addFromString($name, $xml);
    }
    $zip->close();
    $data = (string) file_get_contents($path);
    unlink($path);
    $office("package $i", $data, $p['opts'], $p['want']);
}
foreach (['', 'not a zip', "\xD0\xCF\x11\xE0"] as $bad) {
    try {
        Office::convert($bad);
        $same('bad file', 'accepted', 'refused');
    } catch (InvalidArgumentException) {
        $passed++;
    }
}
// Damage one byte in 300 places: every result is a file or a clear refusal.
$good = (string) file_get_contents("$spec/files/in.docx");
for ($i = 0; $i < strlen($good); $i += intdiv(strlen($good), 300)) {
    $bad = $good;
    $bad[$i] = chr(ord($bad[$i]) ^ 0x55);
    try {
        Office::convert($bad);
    } catch (InvalidArgumentException) {
    }
    $passed++;
}

echo "$passed passed, $failed failed\n";
exit($failed === 0 ? 0 : 1);
