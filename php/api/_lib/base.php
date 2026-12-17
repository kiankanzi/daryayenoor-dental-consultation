<?php
// The small pieces everything else uses: JSON that reads and writes exactly like the JavaScript
// version, moments in time, the clinic's clock, the Persian calendar, Persian digits and text.
//
// The clinic's data is kept as JSON. It is read here into PHP objects (not arrays), so that an
// empty object stays {} and an empty list stays [] when it is written back, and a value that is
// absent stays absent: the JavaScript server leaves out a field that has no value, and so does this.

declare(strict_types=1);

/** A refusal by the clinic's rules, meant for the person using the app; its message is shown as it is. */
final class ApiError extends Exception
{
}

/* ---- JSON ---- */

function json_read(string $json): mixed
{
    return json_decode($json, false, 512, JSON_THROW_ON_ERROR | JSON_BIGINT_AS_STRING);
}

function json_write(mixed $value): string
{
    return json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
}

/** A fresh, empty JSON object. */
function obj(array $fields = []): stdClass
{
    $o = new stdClass();
    foreach ($fields as $k => $v) {
        if ($v !== null) $o->$k = $v;
    }
    return $o;
}

/** Set a field, or remove it when the value is null (as JavaScript leaves out what is undefined). */
function put(object $o, string $key, mixed $value): void
{
    if ($value === null) unset($o->$key);
    else $o->$key = $value;
}

/** A field's value, or null when it is not there. */
function get(?object $o, string $key): mixed
{
    return $o !== null && property_exists($o, $key) ? $o->$key : null;
}

/** A shallow copy of an object, with some fields changed (null removes a field). */
function with(object $o, array $changes = []): stdClass
{
    $copy = clone $o;
    foreach ($changes as $k => $v) put($copy, $k, $v);
    return $copy;
}

/** A deep copy, so that changing it does not change the original. */
function copy_deep(mixed $value): mixed
{
    return json_read(json_write($value));
}

/** JavaScript's idea of "has a value" for a field: present, and not null, false, 0 or "". */
function truthy(mixed $v): bool
{
    return !($v === null || $v === false || $v === 0 || $v === 0.0 || $v === '' || (is_float($v) && is_nan($v)));
}

/* ---- lists ---- */

function find(array $list, callable $test): mixed
{
    foreach ($list as $item) if ($test($item)) return $item;
    return null;
}

function some(array $list, callable $test): bool
{
    foreach ($list as $item) if ($test($item)) return true;
    return false;
}

function every(array $list, callable $test): bool
{
    foreach ($list as $item) if (!$test($item)) return false;
    return true;
}

/** Keep the items that pass, as a list (keys 0, 1, 2…). */
function keep(array $list, callable $test): array
{
    return array_values(array_filter($list, $test));
}

function each_to(array $list, callable $map): array
{
    return array_values(array_map($map, $list));
}

/** The values without repeats, in the order they first appear. */
function unique(array $list): array
{
    $out = [];
    foreach ($list as $v) if (!in_array($v, $out, true)) $out[] = $v;
    return $out;
}

/** A stable sort (equal items keep their order), as JavaScript's sort is. */
function sorted(array $list, callable $compare): array
{
    $list = array_values($list);
    $indexed = [];
    foreach ($list as $i => $v) $indexed[] = [$i, $v];
    usort($indexed, function ($a, $b) use ($compare) {
        $c = $compare($a[1], $b[1]);
        return $c <=> 0 ?: $a[0] <=> $b[0];
    });
    return array_map(fn($p) => $p[1], $indexed);
}

/** Compare two pieces of text the way the JavaScript version does for times and ids (code unit order). */
function cmp(?string $a, ?string $b): int
{
    return strcmp($a ?? '', $b ?? '') <=> 0;
}

/* ---- text ---- */

/** Trim as JavaScript's String.prototype.trim does: ordinary and Unicode spaces, not just ASCII ones. */
function trim_js(mixed $s): string
{
    if (!is_string($s)) throw new TypeError('not a string');
    return preg_replace('/^[\s\x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]+|[\s\x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]+$/u', '', $s) ?? $s;
}

/** Length as JavaScript counts it (UTF-16 code units), so the limits are the same in both servers. */
function length_js(string $s): int
{
    return intdiv(strlen((string) mb_convert_encoding($s, 'UTF-16LE', 'UTF-8')), 2);
}

/** The first `$n` characters, counted as JavaScript counts them. */
function slice_js(string $s, int $n): string
{
    $u16 = (string) mb_convert_encoding($s, 'UTF-16LE', 'UTF-8');
    if (strlen($u16) <= $n * 2) return $s;
    return (string) mb_convert_encoding(substr($u16, 0, $n * 2), 'UTF-8', 'UTF-16LE');
}

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

/** Latin digits to Persian digits. */
function to_fa(string|int|float $value): string
{
    return strtr((string) $value, ['0' => '۰', '1' => '۱', '2' => '۲', '3' => '۳', '4' => '۴', '5' => '۵', '6' => '۶', '7' => '۷', '8' => '۸', '9' => '۹']);
}

/** Persian and Arabic digits to Latin digits. */
function to_en(string $value): string
{
    $map = [];
    foreach (FA_DIGITS as $i => $d) $map[$d] = (string) $i;
    foreach (['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'] as $i => $d) $map[$d] = (string) $i;
    return strtr($value, $map);
}

/** An Iranian mobile number in any common spelling, as 09xxxxxxxxx; null when it is not one. */
function normalize_mobile(mixed $input): ?string
{
    if (!is_string($input)) return null;
    $v = preg_replace('/[\s\-()]/u', '', to_en($input)) ?? '';
    if (str_starts_with($v, '+98')) $v = '0' . substr($v, 3);
    elseif (str_starts_with($v, '0098')) $v = '0' . substr($v, 4);
    elseif (str_starts_with($v, '98') && strlen($v) === 12) $v = '0' . substr($v, 2);
    elseif (str_starts_with($v, '9') && strlen($v) === 10) $v = '0' . $v;
    return preg_match('/^09\d{9}$/', $v) ? $v : null;
}

/** «۲٬۵۰۰٬۰۰۰ تومان» */
function format_toman(int|float $amount): string
{
    return str_replace(',', '٬', to_fa(number_format($amount, 0, '.', ','))) . ' تومان';
}

/* ---- moments ---- */

/** Milliseconds since 1970, as JavaScript's Date.now(). */
function now_ms(): int
{
    return (int) floor(microtime(true) * 1000);
}

/** A moment written the way JavaScript's toISOString() writes it: 2026-12-17T10:06:11.123Z */
function iso(int $ms): string
{
    $seconds = intdiv($ms, 1000);
    $rest = $ms % 1000;
    if ($rest < 0) {
        $rest += 1000;
        $seconds -= 1;
    }
    return gmdate('Y-m-d\TH:i:s', $seconds) . sprintf('.%03dZ', $rest);
}

function now_iso(): string
{
    return iso(now_ms());
}

/**
 * A moment from text, in milliseconds; null when the text is not a moment (where JavaScript's
 * Date would be NaN). Only the ISO forms the app itself writes are taken: a day (as midnight UTC),
 * or a day and time, with Z or an offset (without one, the server's clock, which is UTC).
 */
function ms(mixed $text): ?int
{
    if (!is_string($text)) return null;
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:\d{2})?)?$/', $text, $m)) return null;
    [$y, $mo, $d] = [(int) $m[1], (int) $m[2], (int) $m[3]];
    if ($mo < 1 || $mo > 12 || $d < 1 || $d > 31) return null;
    $h = (int) ($m[4] ?? 0);
    $mi = (int) ($m[5] ?? 0);
    $s = (int) ($m[6] ?? 0);
    if ($h > 24 || $mi > 59 || $s > 59 || ($h === 24 && ($mi || $s))) return null;
    // JavaScript rolls a day past the month's end over; it does not, for ISO text: it is invalid
    if (!checkdate($mo, $d, $y)) return null;
    $frac = isset($m[7]) && $m[7] !== '' ? (int) substr(str_pad($m[7], 3, '0'), 0, 3) : 0;
    $zone = $m[8] ?? '';
    $offset = 0;
    if ($zone !== '' && $zone !== 'Z') {
        $sign = $zone[0] === '-' ? -1 : 1;
        $offset = $sign * ((int) substr($zone, 1, 2) * 60 + (int) substr($zone, 4, 2));
    }
    $seconds = gmmktime($h, $mi, $s, $mo, $d, $y);
    if ($seconds === false) return null;
    return ($seconds - $offset * 60) * 1000 + $frac;
}

/* ---- the clinic's clock: Iran Standard Time, UTC+3:30 all year ---- */

const CLINIC_OFFSET_MS = 210 * 60_000;

/** The moment a day (yyyy-mm-dd) and time (HH:MM) on the clinic's clock refer to. */
function clinic_time(string $day, string $time = '00:00'): ?int
{
    return ms("{$day}T{$time}:00+03:30");
}

/** 0 = Sunday … 6 = Saturday, on the clinic's clock. */
function clinic_weekday(int $ms): int
{
    return (int) gmdate('w', intdiv($ms + CLINIC_OFFSET_MS, 1000));
}

/** The calendar day of a moment on the clinic's clock, as yyyy-mm-dd. */
function iso_day(int $ms): string
{
    return gmdate('Y-m-d', intdiv($ms + CLINIC_OFFSET_MS, 1000));
}

/* ---- the Persian (Jalali) calendar: the same algorithm as the jalaali-js library the pages use ---- */

const JALALI_BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
const JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const WEEKDAYS = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];

function jdiv(int $a, int $b): int
{
    return intdiv($a, $b);
}

function jmod(int $a, int $b): int
{
    return $a - intdiv($a, $b) * $b;
}

/** @return array{gy:int,march:int,jump:int,n:int} */
function jal_cal_core(int $jy): array
{
    $gy = $jy + 621;
    $leapJ = -14;
    $jp = JALALI_BREAKS[0];
    $jm = 0;
    $jump = 0;
    for ($i = 1; $i < count(JALALI_BREAKS); $i++) {
        $jm = JALALI_BREAKS[$i];
        $jump = $jm - $jp;
        if ($jy < $jm) break;
        $leapJ = $leapJ + jdiv($jump, 33) * 8 + jdiv(jmod($jump, 33), 4);
        $jp = $jm;
    }
    $n = $jy - $jp;
    $leapJ = $leapJ + jdiv($n, 33) * 8 + jdiv(jmod($n, 33) + 3, 4);
    if (jmod($jump, 33) === 4 && $jump - $n === 4) $leapJ += 1;
    $leapG = jdiv($gy, 4) - jdiv((jdiv($gy, 100) + 1) * 3, 4) - 150;
    return ['gy' => $gy, 'march' => 20 + $leapJ - $leapG, 'jump' => $jump, 'n' => $n];
}

function jal_leap_from_cycle(int $jump, int $n): int
{
    $adjusted = $n;
    if ($jump - $n < 6) $adjusted = $n - $jump + jdiv($jump + 4, 33) * 33;
    $leap = jmod(jmod($adjusted + 1, 33) - 1, 4);
    return $leap === -1 ? 4 : $leap;
}

function g2d(int $gy, int $gm, int $gd): int
{
    $d = jdiv(($gy + jdiv($gm - 8, 6) + 100100) * 1461, 4) + jdiv(153 * jmod($gm + 9, 12) + 2, 5) + $gd - 34840408;
    return $d - jdiv(jdiv($gy + 100100 + jdiv($gm - 8, 6), 100) * 3, 4) + 752;
}

/** @return array{gy:int,gm:int,gd:int} */
function d2g(int $jdn): array
{
    $j = 4 * $jdn + 139361631;
    $j = $j + jdiv(jdiv(4 * $jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    $i = jdiv(jmod($j, 1461), 4) * 5 + 308;
    $gd = jdiv(jmod($i, 153), 5) + 1;
    $gm = jmod(jdiv($i, 153), 12) + 1;
    $gy = jdiv($j, 1461) - 100100 + jdiv(8 - $gm, 6);
    return ['gy' => $gy, 'gm' => $gm, 'gd' => $gd];
}

/** @return array{jy:int,jm:int,jd:int} */
function d2j(int $jdn): array
{
    $gy = d2g($jdn)['gy'];
    $jy = min($gy - 621, JALALI_BREAKS[count(JALALI_BREAKS) - 1] - 1);
    $core = jal_cal_core($jy);
    $leap = jal_leap_from_cycle($core['jump'], $core['n']);
    $k = $jdn - g2d($core['gy'], 3, $core['march']);
    if ($k >= 0) {
        if ($k <= 185) return ['jy' => $jy, 'jm' => 1 + jdiv($k, 31), 'jd' => jmod($k, 31) + 1];
        $k -= 186;
    } else {
        $jy -= 1;
        $k += 179;
        if ($leap === 1) $k += 1;
    }
    return ['jy' => $jy, 'jm' => 7 + jdiv($k, 30), 'jd' => jmod($k, 30) + 1];
}

/** The Jalali date of a moment, on the clinic's clock. @return array{jy:int,jm:int,jd:int} */
function jalali_parts(int $ms): array
{
    $c = intdiv($ms + CLINIC_OFFSET_MS, 1000);
    return d2j(g2d((int) gmdate('Y', $c), (int) gmdate('n', $c), (int) gmdate('j', $c)));
}

function current_jalali_year(): int
{
    return jalali_parts(now_ms())['jy'];
}

function age_from_birth_year(int $jy): int
{
    return max(0, current_jalali_year() - $jy);
}

/** «۱۰:۳۰» on the clinic's clock */
function format_time(string $iso): string
{
    return to_fa(gmdate('H:i', intdiv((int) ms($iso) + CLINIC_OFFSET_MS, 1000)));
}

/** «شنبه ۲۲ آذر» */
function format_day(string $iso): string
{
    $at = (int) ms($iso);
    $j = jalali_parts($at);
    return WEEKDAYS[clinic_weekday($at)] . ' ' . to_fa($j['jd']) . ' ' . JALALI_MONTHS[$j['jm'] - 1];
}

/** «شنبه ۲۲ آذر، ساعت ۱۰:۳۰» */
function format_date_time(string $iso): string
{
    return format_day($iso) . '، ساعت ' . format_time($iso);
}

/** A new random id, as crypto.randomUUID() makes them. */
function new_id(): string
{
    $b = random_bytes(16);
    $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
    $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
    $h = bin2hex($b);
    return substr($h, 0, 8) . '-' . substr($h, 8, 4) . '-' . substr($h, 12, 4) . '-' . substr($h, 16, 4) . '-' . substr($h, 20);
}
