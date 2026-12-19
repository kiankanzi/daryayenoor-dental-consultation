<?php
// The clinic's rules, in PHP: who may do what, and what each action changes.
//
// This is the same rule book as src/lib/core.ts, which the pages' own demo and the Node server run.
// It works on the same document (one JSON with every person, consultation, appointment, file,
// message…), field for field, so the two servers can take turns on one database. When a rule
// changes there, it changes here too; the end-to-end tests run against both.
//
// This file holds what the actions share. The actions themselves are in actions.php.

declare(strict_types=1);

require_once __DIR__ . '/base.php';

/** Where the data and the uploaded files live for the call that is running. */
interface Backing
{
    /** The stored data as it is now, or null when nothing has been stored yet. */
    public function load(): ?stdClass;
    public function save(stdClass $db): void;
    /** Tie a finished upload to the clinic's file `$id`. */
    public function putBlob(string $id, object $file): void;
    public function deleteBlob(string $id): void;
    public function clearBlobs(): void;
    /** Forget everything. */
    public function reset(): void;
}

final class Rules
{
    public static Backing $backing;
    private static ?stdClass $data = null;

    /** The fixed lists (teeth, areas, treatments, file kinds…) and limits, exported from the TypeScript files. */
    public static function data(): stdClass
    {
        return self::$data ??= json_read((string) file_get_contents(__DIR__ . '/data.json'));
    }
}

function limit_of(string $name): int
{
    return (int) Rules::data()->limits->$name;
}

/* ---- numbers as JavaScript sees them ---- */

function is_number_js(mixed $v): bool
{
    return is_int($v) || (is_float($v) && !is_nan($v));
}

function is_finite_js(mixed $v): bool
{
    return is_int($v) || (is_float($v) && is_finite($v));
}

function is_integer_js(mixed $v): bool
{
    return is_int($v) || (is_float($v) && is_finite($v) && floor($v) === $v);
}

/** Math.round: halves go up. */
function round_js(int|float $v): int
{
    return (int) floor($v + 0.5);
}

/* ---- the fixed lists ---- */

function tooth_by_fdi(mixed $fdi): ?stdClass
{
    if (!is_integer_js($fdi)) return null;
    return find(Rules::data()->teeth, fn($t) => $t->fdi === (int) $fdi);
}

function is_area(mixed $id): bool
{
    return is_string($id) && property_exists(Rules::data()->areas, $id);
}

/** The teeth (fdi numbers) of an area, of both sets. @return int[] */
function area_teeth(string $area): array
{
    return Rules::data()->areas->$area->teeth;
}

/** Teeth in order along their arch: the right side counting down to the midline, the left side up from it. */
function arch_order(array $fdis): array
{
    $key = function (int $f): int {
        $q = intdiv($f, 10) % 4 ?: 4;
        $pos = $f % 10;
        $upper = $q === 1 || $q === 2;
        $right = $q === 1 || $q === 4;
        return ($upper ? 0 : 100) + ($right ? 50 - $pos : 50 + $pos);
    };
    return sorted($fdis, fn($a, $b) => $key($a) - $key($b));
}

function treatment_by_id(string $id): ?stdClass
{
    return find(Rules::data()->treatments, fn($t) => $t->id === $id);
}

/* ---- the document ---- */

const LOG_LIMIT = 500;
const NOTICE_LIMIT = 400;
const SMS_LIMIT = 500;
const MAX_ATTEMPTS = 5;
const DISABLED = 'این حساب غیرفعال شده است. با کلینیک تماس بگیرید.';
const CASE_CLOSED = 'این مشاوره بسته شده است. برای ادامه، آن را بازگشایی کنید.';

function empty_db(): stdClass
{
    return json_read('{"users":[],"sessionUserId":null,"otps":{},"cases":[],"appointments":[],"files":[],"payments":[],"referrals":[],"plans":[],"log":[],"messages":[],"reads":{},"notices":[],"sms":[],"surveys":[],"catalog":{"prices":{},"hidden":[],"custom":[]},"clinic":{"phone":"","address":"","licence":"","hours":""}}');
}

/** The clinic's people, so every panel can be tried before the admin panel exists. Placeholders until the real ones are entered. */
function seed_users(): array
{
    $at = '2026-01-01T08:00:00.000Z';
    $person = fn($id, $mobile, $role, $first, $last, $extra = []) => obj(['id' => $id, 'mobile' => $mobile, 'role' => $role, 'firstName' => $first, 'lastName' => $last, 'createdAt' => $at] + $extra);
    $staff = fn($id, $mobile, $role, $first, $last, $extra = []) => $person($id, $mobile, $role, $first, $last, ['profileCompletedAt' => $at] + $extra);
    $hours = fn(array $days, string $from, string $to) => array_map(fn($d) => obj(['day' => $d, 'from' => $from, 'to' => $to]), $days);
    return [
        $staff('admin-1', '09124873561', 'admin', 'نسیم', 'چرکس'),
        $staff('consultant-1', '09351962084', 'consultant', 'یگانه', 'رحمانی'),
        $staff('consultant-2', '09197305428', 'consultant', 'رها', 'ترنجی'),
        $staff('doctor-1', '09126408137', 'doctor', 'مجتبی', 'آزادبخت', ['specialty' => 'جراح دهان، فک و صورت', 'fee' => 450000, 'hours' => $hours([6, 1, 3], '15:00', '19:00')]),
        $staff('doctor-2', '09382751946', 'doctor', 'رزا', 'رضایی', ['specialty' => 'دندانپزشک عمومی', 'fee' => 300000, 'hours' => $hours([6, 0, 1, 2, 3], '10:00', '14:00')]),
        $staff('doctor-3', '09123596702', 'doctor', 'محمد', 'شفق', ['specialty' => 'متخصص دندانپزشکی ترمیمی', 'fee' => 400000, 'hours' => $hours([0, 2, 4], '16:00', '20:00')]),
        // patients are known by name and number only; they fill in the rest when they first log in
        $person('patient-1', '09125014873', 'patient', 'کیان', 'کنزی'),
        $person('patient-2', '09363829150', 'patient', 'امین', 'کنزی'),
    ];
}

function db_read(): stdClass
{
    $stored = Rules::$backing->load();
    $db = empty_db();
    if ($stored !== null) foreach (get_object_vars($stored) as $k => $v) $db->$k = $v;
    if (!some($db->users, fn($u) => $u->role !== 'patient')) {
        array_push($db->users, ...seed_users());
        db_write($db);
    }
    return $db;
}

function db_write(stdClass $db): void
{
    Rules::$backing->save($db);
}

/* ---- people ---- */

/** The specialties of the active doctors, each once, as the sign-up page offers them. */
function specialties_of(array $users): array
{
    $doctors = keep($users, fn($u) => get($u, 'role') === 'doctor' && !truthy(get($u, 'disabledAt')));
    return unique(keep(each_to($doctors, fn($d) => is_string(get($d, 'specialty')) ? trim_js(get($d, 'specialty')) : ''), fn($s) => $s !== ''));
}

function display_name(?object $u): string
{
    if ($u === null) return '';
    $name = trim_js((get($u, 'firstName') ?? '') . ' ' . (get($u, 'lastName') ?? ''));
    return get($u, 'role') === 'doctor' ? "دکتر {$name}" : $name;
}

function user_by_id(stdClass $db, mixed $id): ?stdClass
{
    return find($db->users, fn($u) => $u->id === $id);
}

function name_of(stdClass $db, mixed $id): string
{
    return display_name(user_by_id($db, $id));
}

function consultant_of(stdClass $db, string $patientId): ?string
{
    return get(user_by_id($db, $patientId), 'consultantId');
}

function me(stdClass $db): stdClass
{
    $user = user_by_id($db, $db->sessionUserId);
    if ($user === null || truthy(get($user, 'disabledAt'))) throw new ApiError('نشست شما پایان یافته است. دوباره وارد شوید.');
    return $user;
}

function is_staff(stdClass $u): bool
{
    return $u->role !== 'patient';
}

/** Add a line to the record of who did what. Call before db_write. */
function record(stdClass $db, stdClass $actor, string $text, ?string $patientId = null, ?string $kind = null): void
{
    $db->log[] = obj(['id' => new_id(), 'at' => now_iso(), 'actorId' => $actor->id, 'actor' => display_name($actor), 'role' => $actor->role, 'text' => $text, 'patientId' => $patientId, 'kind' => $kind]);
    if (count($db->log) > LOG_LIMIT) $db->log = array_slice($db->log, -LOG_LIMIT);
}

/** Patients read their own record; an account manager the patients they took on; a doctor patients with a case they are on; admins any. */
function can_access(stdClass $db, stdClass $actor, mixed $patientId): bool
{
    if (!some($db->users, fn($u) => $u->id === $patientId && $u->role === 'patient')) return false;
    if ($actor->id === $patientId) return true;
    if ($actor->role === 'admin') return true;
    if ($actor->role === 'consultant') return some($db->users, fn($u) => $u->id === $patientId && get($u, 'consultantId') === $actor->id);
    if ($actor->role === 'doctor') return some($db->cases, fn($c) => $c->patientId === $patientId && in_array($actor->id, $c->doctorIds, true));
    return false;
}

function require_access(stdClass $db, mixed $patientId, bool $write = false): stdClass
{
    $actor = me($db);
    if (!can_access($db, $actor, $patientId)) throw new ApiError('به پروندهٔ این بیمار دسترسی ندارید.');
    // in the beta, patients only view; changes are made by staff on their behalf
    if ($write && !is_staff($actor)) throw new ApiError('در این نسخه، تغییرات توسط اکانت منیجر شما ثبت می‌شود.');
    return $actor;
}

function require_coordinator(stdClass $db, mixed $patientId): stdClass
{
    $actor = require_access($db, $patientId, true);
    if ($actor->role !== 'consultant' && $actor->role !== 'admin') throw new ApiError('این کار را اکانت منیجر بیمار انجام می‌دهد.');
    return $actor;
}

function require_admin(stdClass $db): stdClass
{
    $actor = me($db);
    if ($actor->role !== 'admin') throw new ApiError('این بخش فقط برای مدیر کلینیک است.');
    return $actor;
}

function require_doctor(stdClass $db): stdClass
{
    $actor = me($db);
    if ($actor->role !== 'doctor') throw new ApiError('این بخش فقط برای پزشکان است.');
    return $actor;
}

function require_consultant(stdClass $db): stdClass
{
    $actor = me($db);
    if ($actor->role !== 'consultant' && $actor->role !== 'admin') throw new ApiError('این بخش فقط برای اکانت منیجرها است.');
    return $actor;
}

/** A staff member as others see them: the mobile number, which is also the login, stays with the admin. */
function public_staff(stdClass $u, stdClass $viewer): stdClass
{
    return $viewer->role === 'admin' || $viewer->id === $u->id ? $u : with($u, ['mobile' => '']);
}

function open_patient(stdClass $db, mixed $patientId): stdClass
{
    $patient = find($db->users, fn($u) => $u->id === $patientId && $u->role === 'patient');
    if ($patient === null) throw new ApiError('بیمار پیدا نشد.');
    if (truthy(get($patient, 'disabledAt'))) throw new ApiError('حساب این بیمار غیرفعال است.');
    return $patient;
}

function checked_name(mixed $input): array
{
    if (!is_object($input) || !is_string(get($input, 'firstName')) || !is_string(get($input, 'lastName'))) throw new ApiError('نام و نام خانوادگی را کامل وارد کنید.');
    $first = trim_js($input->firstName);
    $last = trim_js($input->lastName);
    if (length_js($first) < 2 || length_js($last) < 2) throw new ApiError('نام و نام خانوادگی را کامل وارد کنید.');
    $max = limit_of('MAX_NAME_LENGTH');
    if (length_js($first) > $max || length_js($last) > $max) throw new ApiError('نام و نام خانوادگی هر کدام حداکثر ' . to_fa($max) . ' نویسه باشد.');
    return ['firstName' => $first, 'lastName' => $last];
}

/* ---- notices and text messages ---- */

/** Where a person reads about a patient: the patient's own pages, or the patient's file in their area. */
function file_href(stdClass $user, string $patientId): string
{
    return $user->role === 'patient' ? '/cases' : "/{$user->role}/patient?id={$patientId}";
}

/** Tell people that something happened. The person who did it is not told, nor is anyone deactivated. */
function notify(stdClass $db, ?stdClass $actor, array $userIds, string $text, ?string $patientId = null, ?string $href = null): void
{
    $at = now_iso();
    foreach (unique($userIds) as $id) {
        $user = user_by_id($db, $id);
        if ($user === null || ($actor !== null && $user->id === $actor->id) || truthy(get($user, 'disabledAt'))) continue;
        $db->notices[] = obj(['id' => new_id(), 'userId' => $user->id, 'at' => $at, 'text' => $text, 'href' => $href ?? ($patientId !== null ? file_href($user, $patientId) : null)]);
    }
    if (count($db->notices) > NOTICE_LIMIT) $db->notices = array_slice($db->notices, -NOTICE_LIMIT);
}

const SMS_VALUE_MAX = 25;

function first_name_of(stdClass $u): string
{
    return trim_js(truthy(get($u, 'firstName')) ? $u->firstName : (display_name($u) ?: ''));
}

/** Queue a text message for each of these people (anyone deactivated, or without a number, is left out). */
function text_message(stdClass $db, string $kind, array $userIds, callable $params): void
{
    $at = now_iso();
    foreach (unique($userIds) as $id) {
        $user = user_by_id($db, $id);
        if ($user === null || truthy(get($user, 'disabledAt')) || !truthy(get($user, 'mobile'))) continue;
        $values = new stdClass();
        foreach ($params($user) as $k => $v) $values->$k = slice_js(trim_js($v), SMS_VALUE_MAX);
        $db->sms[] = obj(['id' => new_id(), 'at' => $at, 'kind' => $kind, 'userId' => $user->id, 'mobile' => $user->mobile, 'params' => $values, 'status' => 'waiting']);
    }
    if (count($db->sms) > SMS_LIMIT) $db->sms = array_slice($db->sms, -SMS_LIMIT);
}

/* ---- consultations ---- */

/** The doctors of a case: existing doctors, no repeats; someone newly added must be active. */
function checked_team(stdClass $db, array $doctorIds, array $already = []): array
{
    $ids = unique($doctorIds);
    foreach ($ids as $id) {
        $doctor = find($db->users, fn($u) => $u->id === $id && $u->role === 'doctor');
        if ($doctor === null) throw new ApiError('پزشکان مشاوره فقط از پزشکان کلینیک انتخاب می‌شوند.');
        if (truthy(get($doctor, 'disabledAt')) && !in_array($id, $already, true)) throw new ApiError(display_name($doctor) . ' دیگر در کلینیک فعال نیست.');
    }
    return $ids;
}

/** Teeth and areas as they are stored: real ones only, no repeats, in order. */
function clean_where(mixed $teeth, mixed $areas): array
{
    $teeth = keep(unique(is_array($teeth) ? $teeth : throw new TypeError('teeth')), fn($t) => tooth_by_fdi($t) !== null);
    $teeth = array_map('intval', $teeth);
    sort($teeth);
    return ['teeth' => $teeth, 'areas' => keep(unique(is_array($areas) ? $areas : throw new TypeError('areas')), 'is_area')];
}

function case_by_id(stdClass $db, mixed $id): ?stdClass
{
    return find($db->cases, fn($c) => $c->id === $id);
}

/* ---- appointments ---- */

function minutes_of(string $hhmm): int
{
    return (int) substr($hhmm, 0, 2) * 60 + (int) substr($hhmm, 3, 2);
}

function slot_ms(): int
{
    return limit_of('SLOT_MINUTES') * 60_000;
}

/** Where an appointment stands right now (see shared.ts). */
function appointment_phase(stdClass $a, ?int $now = null): string
{
    $now ??= now_ms();
    if ($a->status !== 'booked') return $a->status;
    $start = (int) ms($a->start);
    if ($now < $start - limit_of('CALL_OPENS_MINUTES_BEFORE') * 60_000) return 'upcoming';
    // a phone call has no room: the doctor rings the patient's own number
    if ($a->type !== 'video') return $now <= $start + slot_ms() ? 'open' : 'held';
    if ($now <= $start + limit_of('LATE_WINDOW_MINUTES') * 60_000) return 'open';
    $joined = get($a, 'joined');
    if (!truthy(get($joined, 'patient')) || !truthy(get($joined, 'doctor'))) return 'missed';
    return $now <= $start + slot_ms() ? 'open' : 'held';
}

/** Appointments still ahead or under way. */
function upcoming_of(array $appointments): array
{
    $now = now_ms();
    return keep($appointments, fn($a) => in_array(appointment_phase($a, $now), ['upcoming', 'open'], true));
}

function hhmm(int $minutes): string
{
    return sprintf('%02d:%02d', intdiv($minutes, 60), $minutes % 60);
}

/** Free slots of a doctor on one day (yyyy-mm-dd on the clinic's clock); `$ignoreId` leaves out the appointment being moved. */
function free_slots(stdClass $db, mixed $doctorId, mixed $day, ?string $ignoreId = null): array
{
    if (!is_string($day) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $day) || clinic_time($day) === null) return [];
    $doctor = find($db->users, fn($u) => $u->id === $doctorId && $u->role === 'doctor' && !truthy(get($u, 'disabledAt')));
    $weekday = clinic_weekday((int) clinic_time($day, '12:00'));
    $ranges = sorted(keep(get($doctor, 'hours') ?? [], fn($h) => $h->day === $weekday), fn($a, $b) => cmp($a->from, $b->from));
    $taken = each_to(keep($db->appointments, fn($a) => $a->doctorId === $doctorId && $a->status === 'booked' && $a->id !== $ignoreId), fn($a) => ms($a->start));
    $slot = limit_of('SLOT_MINUTES');
    $out = [];
    $now = now_ms();
    foreach ($ranges as $range) {
        for ($m = minutes_of($range->from); $m + $slot <= minutes_of($range->to); $m += $slot) {
            $time = hhmm($m);
            $start = (int) clinic_time($day, $time);
            if ($start <= $now || some($taken, fn($t) => abs($t - $start) < slot_ms())) continue;
            $out[] = obj(['start' => iso($start), 'time' => $time]);
        }
    }
    return $out;
}

/** A start time that can be booked: free for the doctor, not too far ahead, and not on top of another appointment of the patient. */
function checked_start(stdClass $db, string $patientId, string $doctorId, ?string $id, mixed $startInput): int
{
    $start = ms($startInput);
    if ($start === null) throw new ApiError('زمان نوبت را انتخاب کنید.');
    $ahead = limit_of('BOOKING_DAYS_AHEAD');
    if ($start > now_ms() + $ahead * 86_400_000) throw new ApiError('نوبت را حداکثر تا ' . to_fa($ahead) . ' روز آینده می‌توان رزرو کرد.');
    if (!some(free_slots($db, $doctorId, iso_day($start), $id), fn($s) => $s->start === iso($start))) throw new ApiError('این زمان دیگر در دسترس نیست. زمان دیگری انتخاب کنید.');
    if (some($db->appointments, fn($x) => $x->patientId === $patientId && $x->status === 'booked' && $x->id !== $id && abs(ms($x->start) - $start) < slot_ms())) throw new ApiError('بیمار در همین زمان نوبت دیگری دارد.');
    return $start;
}

/** An appointment the signed-in person may cancel or move: theirs as patient or doctor, or their patient's. @return array{0:stdClass,1:stdClass} */
function changeable_appointment(stdClass $db, mixed $id): array
{
    $a = find($db->appointments, fn($x) => $x->id === $id);
    if ($a === null) throw new ApiError('نوبت پیدا نشد.');
    $actor = require_access($db, $a->patientId);
    if ($actor->role === 'doctor' && $a->doctorId !== $actor->id) throw new ApiError('فقط نوبت‌های خودتان را می‌توانید تغییر دهید.');
    if ($a->status !== 'booked') throw new ApiError('این نوبت دیگر فعال نیست.');
    if (ms($a->start) <= now_ms()) throw new ApiError('زمان این نوبت فرا رسیده یا گذشته است و دیگر نمی‌توان آن را تغییر داد.');
    return [$a, $actor];
}

/** A doctor's days from today to the end of the booking window: working times free or booked, and booked times outside them. */
function calendar_of(stdClass $db, mixed $doctorId, stdClass $viewer, ?string $movingId = null): array
{
    $doctor = find($db->users, fn($u) => $u->id === $doctorId && $u->role === 'doctor');
    if ($doctor === null) throw new ApiError('پزشک پیدا نشد.');
    $booked = keep($db->appointments, fn($a) => $a->doctorId === $doctorId && $a->status === 'booked');
    $now = now_ms();
    $slot = limit_of('SLOT_MINUTES');
    $days = [];
    for ($i = 0; $i < limit_of('BOOKING_DAYS_AHEAD'); $i++) {
        $day = iso_day($now + $i * 86_400_000);
        $weekday = clinic_weekday((int) clinic_time($day, '12:00'));
        $ranges = truthy(get($doctor, 'disabledAt')) ? [] : keep(get($doctor, 'hours') ?? [], fn($h) => $h->day === $weekday);
        $times = [];
        foreach ($ranges as $range) for ($m = minutes_of($range->from); $m + $slot <= minutes_of($range->to); $m += $slot) $times[hhmm($m)] = true;
        $dayStart = (int) clinic_time($day);
        $onDay = keep($booked, function ($a) use ($dayStart) {
            $t = ms($a->start);
            return $t >= $dayStart && $t < $dayStart + 86_400_000;
        });
        // a booking outside the hours (the hours changed after it was made) is still shown
        foreach ($onDay as $a) $times[to_en(format_time($a->start))] = true;
        $list = array_keys($times);
        sort($list, SORT_STRING);
        $slots = [];
        foreach ($list as $time) {
            $start = (int) clinic_time($day, (string) $time);
            if ($start <= $now) continue;
            $taken = find($onDay, fn($a) => abs(ms($a->start) - $start) < slot_ms());
            if ($taken === null) {
                if ($ranges) $slots[] = obj(['start' => iso($start), 'time' => (string) $time, 'state' => 'free']);
                continue;
            }
            $seen = $viewer->role !== 'patient' && can_access($db, $viewer, $taken->patientId);
            $slots[] = obj(['start' => iso($start), 'time' => (string) $time, 'state' => $taken->id === $movingId ? 'current' : 'booked', 'patient' => $seen ? name_of($db, $taken->patientId) : null]);
        }
        $days[] = obj(['day' => $day, 'open' => count($ranges) > 0, 'slots' => $slots]);
    }
    return $days;
}

/* ---- files ---- */

function checked_file_details(stdClass $db, string $patientId, mixed $d): array
{
    $given = is_object($d) ? $d : obj(['kind' => $d]);
    $kindIn = get($given, 'kind');
    $kind = in_array($kindIn, Rules::data()->fileKinds, true) ? $kindIn : null;
    if ($kind === null) throw new ApiError('نوع فایل را انتخاب کنید.');
    $caseIn = get($given, 'caseId');
    $caseId = is_string($caseIn) && $caseIn !== '' ? $caseIn : null;
    if ($caseId !== null && !some($db->cases, fn($c) => $c->id === $caseId && $c->patientId === $patientId)) throw new ApiError('مشاورهٔ انتخاب‌شده از این بیمار نیست.');
    $typeIn = get($given, 'type');
    $type = in_array($typeIn, Rules::data()->fileTypes->$kind, true) ? $typeIn : null;
    $text = function (mixed $v, int $max, string $what): ?string {
        $t = is_string($v) ? trim_js($v) : '';
        if (length_js($t) > $max) throw new ApiError("{$what} را کوتاه‌تر بنویسید.");
        return $t !== '' ? $t : null;
    };
    $takenOn = null;
    $takenIn = get($given, 'takenOn');
    if (is_string($takenIn) && $takenIn !== '') {
        $at = preg_match('/^\d{4}-\d{2}-\d{2}$/', $takenIn) ? ms("{$takenIn}T12:00:00Z") : null;
        if ($at === null || substr(iso($at), 0, 10) !== $takenIn || $at > now_ms() + 36 * 3_600_000 || (int) gmdate('Y', intdiv($at, 1000)) < 1950) throw new ApiError('تاریخ تهیهٔ فایل درست نیست.');
        $takenOn = $takenIn;
    }
    $teethIn = get($given, 'teeth');
    $teeth = is_array($teethIn) ? unique(keep($teethIn, 'is_integer_js')) : [];
    if (some($teeth, fn($f) => tooth_by_fdi($f) === null) || count($teeth) > 32) throw new ApiError('شمارهٔ دندان درست نیست.');
    $teeth = array_map('intval', $teeth);
    sort($teeth);
    return ['kind' => $kind, 'caseId' => $caseId, 'type' => $type, 'title' => $text(get($given, 'title'), limit_of('MAX_FILE_TITLE'), 'عنوان'), 'takenOn' => $takenOn, 'teeth' => $teeth ?: null, 'note' => $text(get($given, 'note'), limit_of('MAX_FILE_NOTE'), 'توضیح')];
}

/** A finished upload, standing in for a file: name, type and size. */
function file_like(mixed $file): ?object
{
    return is_object($file) && is_string(get($file, 'name')) && is_number_js(get($file, 'size')) ? $file : null;
}

/* ---- the treatment list ---- */

function catalog_of(stdClass $db): array
{
    $builtIn = each_to(keep(Rules::data()->treatments, fn($t) => $t->id !== 'other'), fn($t) => with($t, ['custom' => false]));
    $custom = each_to($db->catalog->custom, function ($c) {
        $item = with(Rules::data()->customTreatment);
        foreach (get_object_vars($c) as $k => $v) $item->$k = $v;
        unset($item->state);
        $item->custom = true;
        return $item;
    });
    $listed = each_to(array_merge($builtIn, $custom), fn($t) => with($t, ['price' => get($db->catalog->prices, $t->id), 'active' => !in_array($t->id, $db->catalog->hidden, true)]));
    // "other" lets a doctor name a treatment that is not on the list; it has no usual price
    $listed[] = with(treatment_by_id('other'), ['custom' => false, 'active' => true]);
    return $listed;
}

/* ---- messages ---- */

function thread_key(string $patientId, string $peer): string
{
    return "{$patientId}:{$peer}";
}

function in_thread(stdClass $db, string $patientId, string $peer): array
{
    return keep($db->messages, fn($m) => $m->patientId === $patientId && $m->peer === $peer);
}

/** The conversations a patient has: with their account manager once signed up, and with each doctor they have an appointment with. */
function peers_of(stdClass $db, stdClass $patient): array
{
    $peers = [];
    if (truthy(get($patient, 'profileCompletedAt'))) $peers[] = 'consultant';
    foreach ($db->appointments as $a) if ($a->patientId === $patient->id && $a->status !== 'cancelled') $peers[] = $a->doctorId;
    foreach ($db->messages as $m) if ($m->patientId === $patient->id) $peers[] = $m->peer;
    return unique($peers);
}

/** What a person may do with a conversation (see core.ts, describeThread). */
function describe_thread(stdClass $db, stdClass $actor, stdClass $patient, string $peer): ?stdClass
{
    if (!can_access($db, $actor, $patient->id) || !in_array($peer, peers_of($db, $patient), true)) return null;
    $kind = $peer === 'consultant' ? 'consultant' : 'doctor';
    $staff = user_by_id($db, $kind === 'consultant' ? get($patient, 'consultantId') : $peer);
    $isPatient = $actor->id === $patient->id;
    $isStaffSide = $staff !== null && $actor->id === $staff->id;
    if ($actor->role === 'doctor' && !$isStaffSide) return null;
    $participant = $isPatient || $isStaffSide;
    $staffName = $staff !== null ? display_name($staff) : ($kind === 'consultant' ? 'اکانت منیجر' : 'پزشک');
    $staffRole = $kind === 'consultant' ? 'اکانت منیجر' : (truthy(get($staff, 'specialty')) ? $staff->specialty : 'پزشک');

    $waiting = $kind === 'consultant' && $staff === null;
    $closed = null;
    if ($waiting && $isPatient) $closed = truthy(get($patient, 'disabledAt')) ? 'حساب این بیمار غیرفعال است.' : null;
    elseif ($staff === null) $closed = 'هنوز اکانت منیجری برای این بیمار تعیین نشده است.';
    elseif (truthy(get($staff, 'disabledAt'))) $closed = "{$staffName} دیگر در کلینیک فعال نیست و این گفت‌وگو بسته شده است.";
    elseif (truthy(get($patient, 'disabledAt'))) $closed = 'حساب این بیمار غیرفعال است.';
    elseif ($kind === 'doctor' && !some($db->cases, fn($c) => $c->patientId === $patient->id && in_array($peer, $c->doctorIds, true))) $closed = "{$staffName} دیگر پزشک این بیمار نیست و این گفت‌وگو بسته شده است.";
    elseif ($kind === 'doctor' && !some($db->appointments, fn($a) => $a->patientId === $patient->id && $a->doctorId === $peer && $a->status !== 'cancelled')) $closed = "نوبت با {$staffName} لغو شده است. با رزرو نوبت تازه، این گفت‌وگو دوباره باز می‌شود.";
    elseif (!$participant) $closed = 'شما این گفت‌وگو را فقط می‌بینید.';

    $key = thread_key($patient->id, $peer);
    $messages = in_thread($db, $patient->id, $peer);
    $last = $messages ? $messages[count($messages) - 1] : null;
    $readAt = get($db->reads, "{$actor->id}|{$key}") ?? '';
    $t = new stdClass();
    $t->key = $key;
    $t->patientId = $patient->id;
    $t->peer = $peer;
    $t->kind = $kind;
    $t->title = $isPatient ? $staffName : ($isStaffSide ? display_name($patient) : $staffName);
    $t->subtitle = $isPatient ? ($kind === 'consultant' ? ($waiting ? 'به‌زودی تعیین می‌شود' : 'اکانت منیجر شما') : $staffRole) : ($isStaffSide ? 'بیمار' : "{$staffRole}، گفت‌وگو با " . display_name($patient));
    put($t, 'counterpartId', $isPatient ? get($staff, 'id') : ($isStaffSide ? $patient->id : null));
    $t->participant = $participant;
    $t->canWrite = $participant && $closed === null;
    put($t, 'closed', $closed);
    put($t, 'notice', $waiting && $isPatient && $closed === null ? 'هنوز اکانت منیجری برای شما تعیین نشده است. پیام خود را بنویسید؛ اکانت منیجری که شما را می‌پذیرد آن را می‌خواند.' : null);
    $t->visibleTo = $kind === 'consultant' ? 'مدیر کلینیک نیز می‌تواند این گفت‌وگو را ببیند.' : 'اکانت منیجر بیمار و مدیر کلینیک نیز می‌توانند این گفت‌وگو را ببینند.';
    if ($last !== null) $t->last = obj(['text' => $last->text !== '' ? $last->text : 'فایل پیوست', 'at' => $last->at, 'mine' => $last->senderId === $actor->id]);
    $t->unread = $participant ? count(keep($messages, fn($m) => $m->senderId !== $actor->id && strcmp($m->at, $readAt) > 0)) : 0;
    return $t;
}

function threads_for(stdClass $db, stdClass $actor, ?string $patientId = null): array
{
    if ($actor->role === 'patient') $patients = [$actor];
    elseif ($patientId !== null) $patients = keep($db->users, fn($u) => $u->id === $patientId && $u->role === 'patient');
    elseif ($actor->role === 'admin') $patients = [];
    else $patients = keep($db->users, fn($u) => $u->role === 'patient' && can_access($db, $actor, $u->id));
    $threads = [];
    foreach ($patients as $p) foreach (peers_of($db, $p) as $peer) {
        $t = describe_thread($db, $actor, $p, $peer);
        if ($t !== null) $threads[] = $t;
    }
    // across all patients a staff member sees only their own conversations; the rest are reached from a patient's file
    $shown = $patientId !== null || $actor->role === 'patient' ? $threads : keep($threads, fn($t) => $t->participant);
    $collator = class_exists('Collator') ? new Collator('fa') : null;
    // a person's own conversations come first, then the most recent
    return sorted($shown, fn($a, $b) => ((int) $b->participant - (int) $a->participant)
        ?: (strcmp(get(get($b, 'last'), 'at') ?? '', get(get($a, 'last'), 'at') ?? '') <=> 0)
        ?: ($collator ? $collator->compare($a->title, $b->title) : strcmp($a->title, $b->title)));
}

function open_thread(stdClass $db, mixed $patientId, mixed $peer): array
{
    $actor = me($db);
    $patient = find($db->users, fn($u) => $u->id === $patientId && $u->role === 'patient');
    $thread = $patient !== null && is_string($peer) ? describe_thread($db, $actor, $patient, $peer) : null;
    if ($thread === null) throw new ApiError('این گفت‌وگو در دسترس شما نیست.');
    return [$actor, $thread];
}

/* ---- surveys ---- */

/** A closed consultation gets its survey, once. */
function open_survey(stdClass $db, stdClass $c, ?stdClass $actor): void
{
    if (some($db->surveys, fn($s) => $s->caseId === $c->id)) return;
    $survey = obj(['id' => new_id(), 'caseId' => $c->id, 'patientId' => $c->patientId, 'createdAt' => now_iso(), 'doctorId' => get($c, 'leadDoctorId') ?? ($c->doctorIds[0] ?? null), 'consultantId' => consultant_of($db, $c->patientId)]);
    $db->surveys[] = $survey;
    notify($db, $actor, [$c->patientId], "مشاورهٔ «{$c->title}» به پایان رسید. لطفاً در نظرسنجی کوتاه آن شرکت کنید؛ نظر شما به بهتر شدن خدمات کلینیک کمک می‌کند.", null, "/survey?id={$survey->id}");
    text_message($db, 'survey', [$c->patientId], fn($u) => ['NAME' => first_name_of($u)]);
}

function survey_view(stdClass $db, stdClass $s): stdClass
{
    return with($s, [
        'caseTitle' => get(case_by_id($db, $s->caseId), 'title') ?? '',
        'patientName' => name_of($db, $s->patientId),
        'doctorName' => name_of($db, get($s, 'doctorId')),
        'consultantName' => name_of($db, get($s, 'consultantId')),
    ]);
}
