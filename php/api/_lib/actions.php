<?php
// The actions of the clinic's rules: one function for each function of src/lib/core.ts that the
// pages (or the server itself) can ask for, under the same name with "act_" in front. Each one
// reads the document, checks who is asking, changes what it changes, and saves.

declare(strict_types=1);

require_once __DIR__ . '/rules.php';

/* ---------------- login and profile ---------------- */

function act_requestOtp(mixed $mobileInput = null): stdClass
{
    $mobile = normalize_mobile($mobileInput);
    if ($mobile === null) throw new ApiError('شماره موبایل را به شکل ۰۹۱۲۳۴۵۶۷۸۹ وارد کنید.');
    $db = db_read();
    if (some($db->users, fn($u) => $u->mobile === $mobile && truthy(get($u, 'disabledAt')))) throw new ApiError(DISABLED);
    $now = now_ms();
    $resend = limit_of('OTP_RESEND_SECONDS');
    foreach (get_object_vars($db->otps) as $key => $otp) if ($otp->expiresAt + $resend * 1000 < $now) unset($db->otps->$key);
    $last = get($db->otps, $mobile);
    if ($last !== null && $now - $last->sentAt < $resend * 1000) {
        $wait = (int) ceil(($resend * 1000 - ($now - $last->sentAt)) / 1000);
        throw new ApiError("برای دریافت کد جدید {$wait} ثانیهٔ دیگر تلاش کنید.");
    }
    $code = '';
    for ($i = 0; $i < limit_of('OTP_LENGTH'); $i++) $code .= (string) random_int(0, 9);
    $db->otps->$mobile = obj(['code' => $code, 'sentAt' => $now, 'expiresAt' => $now + limit_of('OTP_TTL_SECONDS') * 1000, 'attempts' => 0]);
    db_write($db);
    return obj(['mobile' => $mobile, 'demoCode' => $code, 'resendIn' => $resend]);
}

function act_verifyOtp(mixed $mobileInput = null, mixed $codeInput = null): stdClass
{
    $db = db_read();
    $code = trim_js(to_en(is_string($codeInput) ? $codeInput : throw new TypeError('code')));
    $mobile = normalize_mobile($mobileInput) ?? '';
    $otp = $mobile !== '' ? get($db->otps, $mobile) : null;
    if ($otp === null) throw new ApiError('ابتدا کد تأیید دریافت کنید.');
    if (now_ms() > $otp->expiresAt) throw new ApiError('این کد منقضی شده است. کد جدید دریافت کنید.');
    if ($otp->attempts >= MAX_ATTEMPTS) throw new ApiError('تعداد تلاش‌ها بیش از حد مجاز شد. کد جدید دریافت کنید.');
    if ($otp->code !== $code) {
        $otp->attempts++;
        db_write($db);
        throw new ApiError('کد واردشده درست نیست.');
    }
    $user = find($db->users, fn($u) => $u->mobile === $mobile);
    if ($user !== null && truthy(get($user, 'disabledAt'))) throw new ApiError(DISABLED);
    if ($user === null) {
        $user = obj(['id' => new_id(), 'mobile' => $mobile, 'role' => 'patient', 'createdAt' => now_iso()]);
        $db->users[] = $user;
    }
    unset($db->otps->$mobile);
    $db->sessionUserId = $user->id;
    db_write($db);
    return $user;
}

function act_getCurrentUser(): ?stdClass
{
    $db = db_read();
    return find($db->users, fn($u) => $u->id === $db->sessionUserId && !truthy(get($u, 'disabledAt')));
}

function act_completeProfile(mixed $input = null): stdClass
{
    $db = db_read();
    $user = me($db);
    if ($user->role !== 'patient') throw new ApiError('مشخصات کارکنان را مدیر کلینیک تغییر می‌دهد.');
    if (truthy(get($user, 'profileCompletedAt'))) throw new ApiError('مشخصات شما قبلاً ثبت شده است. برای تغییر آن با اکانت منیجر خود تماس بگیرید.');
    $thisYear = current_jalali_year();
    $year = get($input, 'birthYear');
    if (!is_integer_js($year) || $year > $thisYear || $year < $thisYear - 110) throw new ApiError('سال تولد را درست وارد کنید.');
    $gender = get($input, 'gender');
    if ($gender !== 'female' && $gender !== 'male') throw new ApiError('جنسیت را انتخاب کنید.');
    $name = checked_name($input);
    // the patient asks for a kind of doctor, never a named one
    $asked = get($input, 'preferredSpecialty');
    $wanted = is_string($asked) && trim_js($asked) !== '' ? trim_js($asked) : null;
    if ($wanted !== null && !in_array($wanted, specialties_of($db->users), true)) throw new ApiError('این تخصص در حال حاضر در دسترس نیست. تخصص دیگری را انتخاب کنید یا «مطمئن نیستم» را بزنید.');
    $now = now_iso();
    $user->firstName = $name['firstName'];
    $user->lastName = $name['lastName'];
    $user->birthYear = (int) $year;
    $user->gender = $gender;
    put($user, 'preferredSpecialty', $wanted);
    $user->profileCompletedAt = $now;
    $user->queuedAt = get($user, 'queuedAt') ?? $now;
    record($db, $user, $wanted !== null ? "ثبت‌نام خود را کامل کرد و مشاوره با «{$wanted}» را ترجیح داد" : 'ثبت‌نام خود را کامل کرد و وارد صف انتظار شد', $user->id);
    // every account manager hears of a new patient waiting to be taken on
    text_message($db, 'queue', each_to(keep($db->users, fn($u) => $u->role === 'consultant'), fn($u) => $u->id), fn() => ['PATIENT' => display_name($user)]);
    db_write($db);
    return $user;
}

function act_logout(): ?stdClass
{
    $db = db_read();
    $db->sessionUserId = null;
    db_write($db);
    return null;
}

/** Demo only: the clinic's sample people. (The server answers this itself once SMS is on.) */
function act_listDemoAccounts(): array
{
    $ids = each_to(seed_users(), fn($u) => $u->id);
    return each_to(keep(db_read()->users, fn($u) => in_array($u->id, $ids, true)), fn($u) => obj(['id' => $u->id, 'mobile' => $u->mobile, 'role' => $u->role, 'firstName' => get($u, 'firstName'), 'lastName' => get($u, 'lastName'), 'specialty' => get($u, 'specialty')]));
}

/** Forget the clinic's test data; only an admin, and only while codes are shown on the screen. */
function act_resetDemo(): ?stdClass
{
    require_admin(db_read());
    Rules::$backing->reset();
    return null;
}

/** Server only: take back a login code that could not be sent. */
function act_cancelOtp(mixed $mobile = null): ?stdClass
{
    $db = db_read();
    if (!is_string($mobile) || get($db->otps, $mobile) === null) return null;
    unset($db->otps->$mobile);
    db_write($db);
    return null;
}

/** Server only: the moment codes start going out by SMS; the real data starts with the admins of ADMIN_MOBILE. */
function act_startLive(array $ownerMobiles = []): ?stdClass
{
    $stored = Rules::$backing->load();
    if ($stored !== null && get($stored, 'live') === true) return null;
    Rules::$backing->clearBlobs();
    $now = now_iso();
    $owners = each_to($ownerMobiles, fn($mobile) => obj(['id' => new_id(), 'mobile' => $mobile, 'role' => 'admin', 'firstName' => 'مدیر', 'lastName' => 'کلینیک', 'createdAt' => $now, 'profileCompletedAt' => $now]));
    $db = empty_db();
    $db->users = $owners;
    $db->live = true;
    record($db, $owners[0], 'کلینیک با ورود پیامکی آغاز به کار کرد؛ داده‌های آزمایشی پاک شد');
    db_write($db);
    return null;
}

/** Server only: each number of ADMIN_MOBILE is always an active admin. */
function act_ensureOwner(string $mobile = ''): ?stdClass
{
    $db = db_read();
    $user = find($db->users, fn($u) => $u->mobile === $mobile);
    if ($user !== null && $user->role === 'admin' && !truthy(get($user, 'disabledAt'))) return null;
    $now = now_iso();
    if ($user === null) {
        $user = obj(['id' => new_id(), 'mobile' => $mobile, 'role' => 'admin', 'firstName' => 'مدیر', 'lastName' => 'کلینیک', 'createdAt' => $now, 'profileCompletedAt' => $now]);
        $db->users[] = $user;
    } else {
        $user->role = 'admin';
        unset($user->disabledAt);
        $user->profileCompletedAt = get($user, 'profileCompletedAt') ?? $now;
        $user->firstName = truthy(get($user, 'firstName')) ? $user->firstName : 'مدیر';
        $user->lastName = truthy(get($user, 'lastName')) ? $user->lastName : 'کلینیک';
    }
    record($db, $user, 'به‌عنوان مدیر کلینیک (شمارهٔ ثبت‌شده در تنظیمات سرور) شناخته شد');
    db_write($db);
    return null;
}

/* ---------------- people ---------------- */

function act_getPerson(mixed $id = null): ?stdClass
{
    $db = db_read();
    $actor = me($db);
    $u = user_by_id($db, $id);
    if ($u === null) return null;
    // staff are visible to everyone signed in; patients only to people with access
    if ($u->role === 'patient' && !can_access($db, $actor, $u->id)) return null;
    return $u->role === 'patient' ? $u : public_staff($u, $actor);
}

function act_listDoctors(): array
{
    $db = db_read();
    $actor = me($db);
    return each_to(keep($db->users, fn($u) => $u->role === 'doctor'), fn($u) => public_staff($u, $actor));
}

/* ---------------- the account manager's queue ---------------- */

function in_queue(stdClass $db): array
{
    $waiting = keep($db->users, fn($u) => $u->role === 'patient' && truthy(get($u, 'profileCompletedAt')) && !truthy(get($u, 'consultantId')) && !truthy(get($u, 'disabledAt')));
    $waiting = sorted($waiting, fn($a, $b) => cmp(get($a, 'queuedAt'), get($b, 'queuedAt')));
    return each_to($waiting, fn($u) => with($u, ['waitingMessages' => count(keep($db->messages, fn($m) => $m->patientId === $u->id && $m->peer === 'consultant'))]));
}

function act_listQueue(): array
{
    $db = db_read();
    require_consultant($db);
    return in_queue($db);
}

function act_claimPatient(mixed $patientId = null): stdClass
{
    $db = db_read();
    $actor = me($db);
    if ($actor->role !== 'consultant') throw new ApiError('بیمار را اکانت منیجر از صف انتظار می‌پذیرد. مدیر می‌تواند بیمار را به یک اکانت منیجر واگذار کند.');
    $patient = find($db->users, fn($u) => $u->id === $patientId && $u->role === 'patient');
    if ($patient === null || truthy(get($patient, 'disabledAt')) || !truthy(get($patient, 'profileCompletedAt'))) throw new ApiError('این بیمار در صف انتظار نیست.');
    if (get($patient, 'consultantId') === $actor->id) return $patient;
    if (truthy(get($patient, 'consultantId'))) throw new ApiError('این بیمار را اکانت منیجر دیگری پذیرفته است.');
    $patient->consultantId = $actor->id;
    $patient->claimedAt = now_iso();
    record($db, $actor, 'بیمار را از صف انتظار پذیرفت', $patient->id);
    notify($db, $actor, [$patient->id], display_name($actor) . ' اکانت منیجر شما شد و به‌زودی با شما تماس می‌گیرد.', null, '/messages');
    text_message($db, 'claimed', [$patient->id], fn($u) => ['NAME' => first_name_of($u), 'MANAGER' => display_name($actor)]);
    db_write($db);
    return $patient;
}

function act_confirmContact(mixed $patientId = null): stdClass
{
    $db = db_read();
    $actor = require_coordinator($db, $patientId);
    $patient = open_patient($db, $patientId);
    if (truthy(get($patient, 'contactedAt'))) return $patient;
    $patient->contactedAt = now_iso();
    record($db, $actor, 'تماس با بیمار را ثبت کرد', $patient->id);
    notify($db, $actor, [$patient->id], 'اکانت منیجر با شما تماس گرفت و دسترسی کامل به پنل شما فعال شد.', null, '/home');
    text_message($db, 'unlocked', [$patient->id], fn($u) => ['NAME' => first_name_of($u)]);
    db_write($db);
    return $patient;
}

function act_listMyPatients(): array
{
    $db = db_read();
    $actor = require_consultant($db);
    $mine = keep($db->users, fn($u) => $u->role === 'patient' && ($actor->role === 'admin' ? truthy(get($u, 'consultantId')) : get($u, 'consultantId') === $actor->id));
    return sorted($mine, fn($a, $b) => cmp(get($b, 'claimedAt'), get($a, 'claimedAt')));
}

function act_getPatient(mixed $patientId = null): stdClass
{
    $db = db_read();
    require_access($db, $patientId);
    $patient = find($db->users, fn($u) => $u->id === $patientId && $u->role === 'patient');
    if ($patient === null) throw new ApiError('بیمار پیدا نشد.');
    return $patient;
}

/* ---------------- tooth chart ---------------- */

/** Everything drawn on the patient's teeth, made from problems, findings and submitted plans. */
function act_getToothMarks(mixed $patientId = null): array
{
    $db = db_read();
    require_access($db, $patientId);
    // teeth pointed at are marked themselves; the teeth of a named area are marked as part of it
    $spread = function (array $teeth, array $areas): array {
        $out = [];
        foreach ($teeth as $fdi) $out[$fdi] ??= null;
        foreach (keep($areas, 'is_area') as $a) foreach (area_teeth($a) as $fdi) if (!array_key_exists($fdi, $out)) $out[$fdi] = $a;
        return array_map(fn($fdi) => [$fdi, $out[$fdi]], array_keys($out));
    };
    $marks = [];
    foreach (keep($db->cases, fn($x) => $x->patientId === $patientId) as $c) {
        foreach ($c->problems as $p) {
            $note = implode(': ', array_filter([implode('، ', $p->tags), $p->text], fn($s) => $s !== '')) ?: null;
            // bleeding gums, as the patient describes them, are shown on the gum
            $state = in_array('خون‌ریزی لثه', $p->tags, true) ? 'gum_bleeding' : 'complaint';
            foreach ($spread($p->teeth, $p->areas) as [$fdi, $area]) $marks[] = obj(['id' => "{$p->id}-{$fdi}", 'source' => $p->id, 'fdi' => $fdi, 'area' => $area, 'state' => $state, 'layer' => 'reported', 'note' => $note, 'caseId' => $c->id, 'date' => $c->createdAt, 'until' => get(get($c, 'diagnosis'), 'submittedAt'), 'by' => $c->createdBy]);
        }
        $diagnosis = get($c, 'diagnosis');
        foreach (get($diagnosis, 'findings') ?? [] as $f) {
            foreach ($spread($f->teeth, $f->areas) as [$fdi, $area]) $marks[] = obj(['id' => "{$f->id}-{$fdi}", 'source' => $f->id, 'fdi' => $fdi, 'area' => $area, 'state' => $f->state, 'layer' => 'existing', 'note' => get($f, 'note'), 'caseId' => $c->id, 'date' => $f->addedAt, 'until' => get($f, 'removedAt'), 'by' => name_of($db, $diagnosis->doctorId)]);
        }
    }
    foreach (keep($db->plans, fn($x) => $x->patientId === $patientId && truthy(get($x, 'submittedAt'))) as $p) {
        foreach ($p->items as $i) {
            $t = treatment_by_id($i->treatment);
            if ($t === null || !truthy(get($t, 'state'))) continue;
            // only a fixed brace shows on the teeth; aligners and plates do not
            $appliance = get(get($i, 'options'), 'appliance');
            if ($i->treatment === 'orthodontic' && truthy($appliance) && $appliance !== 'fixed') continue;
            $teeth = get($i, 'teeth') ?? (truthy(get($i, 'fdi')) ? [$i->fdi] : []);
            $spots = [];
            if ($t->where === 'arch' || $t->where === 'areas') {
                // a cleaning or gum treatment with no area named is for the whole mouth
                $areas = $t->where === 'arch' ? (get($i, 'arches') ?? []) : (get($i, 'areas') ? $i->areas : ['all']);
                foreach ($areas as $a) foreach ($spread([], [$a]) as [$fdi, $area]) $spots[] = [$fdi, $area, $t->state];
            } else {
                foreach ($teeth as $fdi) $spots[] = [$fdi, null, in_array($fdi, get($i, 'pontics') ?? [], true) ? 'bridge_pontic' : $t->state];
            }
            $from = truthy(get($i, 'addedAt')) && strcmp($i->addedAt, $p->submittedAt) > 0 ? $i->addedAt : $p->submittedAt;
            foreach ($spots as [$fdi, $area, $state]) {
                $base = ['source' => "plan-{$i->id}", 'fdi' => $fdi, 'area' => $area, 'state' => $state, 'surfaces' => count($teeth) === 1 ? get($i, 'surfaces') : null, 'note' => get($i, 'note'), 'caseId' => $p->caseId, 'by' => name_of($db, $p->doctorId)];
                $marks[] = obj($base + ['id' => "plan-{$i->id}-{$fdi}-p", 'layer' => 'proposed', 'date' => $from, 'until' => get($i, 'completedAt')]);
                if (truthy(get($i, 'completedAt'))) $marks[] = obj($base + ['id' => "plan-{$i->id}-{$fdi}-c", 'layer' => 'completed', 'date' => $i->completedAt]);
            }
        }
    }
    return $marks;
}

/* ---------------- consultations ---------------- */

function act_listCases(mixed $patientId = null): array
{
    $db = db_read();
    require_access($db, $patientId);
    return sorted(keep($db->cases, fn($c) => $c->patientId === $patientId), fn($a, $b) => cmp($b->createdAt, $a->createdAt));
}

function act_createCase(mixed $patientId = null, mixed $input = null): stdClass
{
    $db = db_read();
    $actor = require_coordinator($db, $patientId);
    $patient = open_patient($db, $patientId);
    if (!truthy(get($patient, 'contactedAt'))) throw new ApiError('پیش از ثبت مشاوره، تماس با بیمار را ثبت کنید.');
    $team = checked_team($db, [get($input, 'doctorId')]);
    $doctorId = $team[0] ?? null;
    if (!truthy($doctorId)) throw new ApiError('پزشک مشاوره را انتخاب کنید.');
    $problems = [];
    foreach ($input->problems as $p) {
        $where = clean_where($p->teeth, $p->areas);
        $tags = unique($p->tags);
        $text = trim_js($p->text);
        if ($text === '' && !$tags && !$where['teeth'] && !$where['areas']) continue;
        $duration = get($p, 'duration');
        $problems[] = obj(['id' => new_id(), 'tags' => $tags, 'text' => $text, 'duration' => truthy($duration) ? $duration : null, 'severity' => get($p, 'severity'), 'teeth' => $where['teeth'], 'areas' => $where['areas'], 'unsure' => !$where['teeth'] && !$where['areas']]);
    }
    $goal = $input->goal;
    if (!$problems && get($goal, 'fullCheckup') !== true) throw new ApiError('دست‌کم یک مشکل بیمار را بنویسید، یا معاینهٔ کامل را انتخاب کنید.');
    $number = count(keep($db->cases, fn($x) => $x->patientId === $patientId)) + 1;
    $title = trim_js($input->title);
    if ($title === '') $title = $problems[0]->tags[0] ?? '';
    if ($title === '') $title = !$problems ? 'معاینهٔ کامل' : 'مشاورهٔ ' . to_fa($number);
    $goalText = get($goal, 'text');
    $created = obj([
        'id' => new_id(),
        'patientId' => $patientId,
        'title' => $title,
        'problems' => $problems,
        'goal' => obj(['fullCheckup' => get($goal, 'fullCheckup') === true, 'text' => trim_js($goalText === null ? '' : (is_string($goalText) ? $goalText : json_write($goalText)))]),
        'doctorIds' => [$doctorId],
        'leadDoctorId' => $doctorId,
        'createdAt' => now_iso(),
        'createdBy' => display_name($actor),
    ]);
    $db->cases[] = $created;
    record($db, $actor, "مشاورهٔ «{$created->title}» را باز کرد", $patientId);
    notify($db, $actor, [$patientId], "مشاورهٔ «{$created->title}» برای شما باز شد.", $patientId);
    notify($db, $actor, [$doctorId], "مشاورهٔ «{$created->title}» (" . display_name($patient) . ') به شما سپرده شد.', $patientId);
    text_message($db, 'new-patient', [$doctorId], fn() => ['PATIENT' => display_name($patient)]);
    db_write($db);
    return $created;
}

function act_setCaseTeam(mixed $caseId = null, mixed $doctorIds = null, mixed $leadDoctorId = null): stdClass
{
    $db = db_read();
    $found = case_by_id($db, $caseId);
    if ($found === null) throw new ApiError('مشاوره پیدا نشد.');
    $actor = require_coordinator($db, $found->patientId);
    if (truthy(get($found, 'closedAt'))) throw new ApiError(CASE_CLOSED);
    $team = checked_team($db, is_array($doctorIds) ? $doctorIds : throw new TypeError('doctorIds'), $found->doctorIds);
    if (!$team) throw new ApiError('هر مشاوره یک پزشک اصلی دارد.');
    $now = now_ms();
    $booked = each_to(keep($db->appointments, fn($a) => $a->caseId === $caseId && $a->status === 'booked' && ms($a->start) > $now), fn($a) => $a->doctorId);
    if (some($booked, fn($id) => !in_array($id, $team, true))) throw new ApiError('پزشکی که نوبت فعال دارد را نمی‌توان از مشاوره حذف کرد. ابتدا نوبت را لغو کنید.');
    $currentLead = get($found, 'leadDoctorId');
    $lead = in_array($leadDoctorId ?? '', $team, true) ? $leadDoctorId : (in_array($currentLead ?? '', $team, true) ? $currentLead : $team[0]);
    $added = keep($team, fn($id) => !in_array($id, $found->doctorIds, true));
    $newLead = $lead !== $currentLead;
    $found->doctorIds = array_merge([$lead], keep($team, fn($id) => $id !== $lead));
    $found->leadDoctorId = $lead;
    $patientName = name_of($db, $found->patientId);
    record($db, $actor, "پزشکان مشاورهٔ «{$found->title}» را تغییر داد", $found->patientId);
    notify($db, $actor, keep($added, fn($id) => $id !== $lead), "به‌عنوان پزشک مشاور به مشاورهٔ «{$found->title}» ({$patientName}) اضافه شدید.", $found->patientId);
    if ($newLead) notify($db, $actor, [$lead], "پزشک اصلی مشاورهٔ «{$found->title}» ({$patientName}) شدید.", $found->patientId);
    text_message($db, 'new-patient', $added, fn() => ['PATIENT' => $patientName]);
    db_write($db);
    return $found;
}

function act_saveDiagnosis(mixed $caseId = null, mixed $input = null): stdClass
{
    $db = db_read();
    $actor = require_doctor($db);
    $c = case_by_id($db, $caseId);
    if ($c === null || !in_array($actor->id, $c->doctorIds, true)) throw new ApiError('مشاوره پیدا نشد.');
    if (get($c, 'leadDoctorId') !== $actor->id) throw new ApiError('تشخیص را پزشک اصلی مشاوره ثبت می‌کند.');
    if (truthy(get($c, 'closedAt'))) throw new ApiError(CASE_CLOSED);
    $summary = trim_js($input->summary);
    $now = now_iso();
    $before = get(get($c, 'diagnosis'), 'findings') ?? [];
    $kept = [];
    $current = [];
    foreach ($input->findings as $i => $f) {
        $state = get($f, 'state');
        if (!is_string($state) || !in_array($state, Rules::data()->states, true) || $state === 'complaint' || $state === 'gum_treatment') throw new ApiError('نوع یافتهٔ ' . to_fa($i + 1) . ' را انتخاب کنید.');
        $where = clean_where($f->teeth, $f->areas);
        if (!$where['teeth'] && !$where['areas']) throw new ApiError('برای یافتهٔ ' . to_fa($i + 1) . ' دندان یا ناحیه را مشخص کنید.');
        $noteIn = get($f, 'note');
        $note = is_string($noteIn) && trim_js($noteIn) !== '' ? trim_js($noteIn) : null;
        $fid = get($f, 'id');
        $old = find($before, fn($x) => $x->id === $fid && !truthy(get($x, 'removedAt')));
        if ($old !== null && $old->state === $state && $old->teeth === $where['teeth'] && $old->areas === $where['areas']) {
            $kept[] = $old->id;
            $current[] = with($old, ['note' => $note]);
            continue;
        }
        $current[] = obj(['id' => new_id(), 'state' => $state, 'teeth' => $where['teeth'], 'areas' => $where['areas'], 'note' => $note, 'addedAt' => $now]);
    }
    if ($summary === '' && !$current) throw new ApiError('خلاصهٔ تشخیص را بنویسید یا دست‌کم یک یافته ثبت کنید.');
    $ended = each_to(keep($before, fn($x) => !in_array($x->id, $kept, true)), fn($x) => with($x, ['removedAt' => get($x, 'removedAt') ?? $now]));
    $noPlan = get($input, 'noPlan') === true;
    if ($noPlan) {
        // a consultation can only end with its diagnosis if nothing is planned or booked for it
        if (some($db->plans, fn($p) => $p->caseId === $c->id && count($p->items) > 0)) throw new ApiError('این مشاوره طرح درمان دارد. اگر درمانی لازم نیست، ابتدا درمان‌های آن را از بخش «طرح درمان» حذف کنید.');
        $nowMs = now_ms();
        if (some($db->appointments, fn($a) => $a->caseId === $c->id && $a->status === 'booked' && ms($a->start) > $nowMs)) throw new ApiError('این مشاوره نوبتی در پیش دارد. برای پایان مشاوره با همین تشخیص، ابتدا آن نوبت را لغو کنید.');
    }
    $first = get($c, 'diagnosis') === null;
    $c->diagnosis = obj(['doctorId' => $actor->id, 'summary' => $summary, 'findings' => array_merge($current, $ended), 'noPlan' => $noPlan ? true : null, 'submittedAt' => get(get($c, 'diagnosis'), 'submittedAt') ?? $now, 'updatedAt' => $now]);
    if ($first) text_message($db, 'result', [$c->patientId], fn($u) => ['NAME' => first_name_of($u), 'KIND' => 'تشخیص']);
    $patientName = name_of($db, $c->patientId);
    if ($noPlan) {
        $c->closedAt = $now;
        record($db, $actor, "تشخیص مشاورهٔ «{$c->title}» را ثبت کرد؛ طرح درمانی لازم نبود و مشاوره بسته شد", $c->patientId);
        notify($db, $actor, array_merge([$c->patientId, consultant_of($db, $c->patientId)], $c->doctorIds), "مشاورهٔ «{$c->title}» ({$patientName}) با تشخیص " . display_name($actor) . ' به پایان رسید؛ طرح درمانی لازم نبود.', $c->patientId);
        open_survey($db, $c, $actor);
    } else {
        record($db, $actor, $first ? "تشخیص مشاورهٔ «{$c->title}» را ثبت کرد" : "تشخیص مشاورهٔ «{$c->title}» را به‌روز کرد", $c->patientId);
        notify($db, $actor, [$c->patientId, consultant_of($db, $c->patientId)], display_name($actor) . " تشخیص مشاورهٔ «{$c->title}» ({$patientName}) را " . ($first ? 'ثبت' : 'به‌روز') . ' کرد.', $c->patientId);
    }
    db_write($db);
    return $c;
}

function act_setCaseClosed(mixed $caseId = null, mixed $closed = null): stdClass
{
    $db = db_read();
    $found = case_by_id($db, $caseId);
    if ($found === null) throw new ApiError('مشاوره پیدا نشد.');
    $actor = require_coordinator($db, $found->patientId);
    $isClosed = truthy(get($found, 'closedAt'));
    if ($closed === $isClosed) return $found;
    $now = now_ms();
    if (truthy($closed) && some($db->appointments, fn($a) => $a->caseId === $caseId && $a->status === 'booked' && ms($a->start) > $now)) throw new ApiError('این مشاوره نوبت رزروشده دارد. ابتدا نوبت را لغو کنید یا تا پایان آن صبر کنید.');
    put($found, 'closedAt', truthy($closed) ? now_iso() : null);
    $patientName = name_of($db, $found->patientId);
    record($db, $actor, truthy($closed) ? "مشاورهٔ «{$found->title}» را بست" : "مشاورهٔ «{$found->title}» را بازگشایی کرد", $found->patientId);
    notify($db, $actor, array_merge([$found->patientId], $found->doctorIds), truthy($closed) ? "مشاورهٔ «{$found->title}» ({$patientName}) بسته شد." : "مشاورهٔ «{$found->title}» ({$patientName}) بازگشایی شد.", $found->patientId);
    if (truthy($closed)) open_survey($db, $found, $actor);
    db_write($db);
    return $found;
}

/* ---------------- appointments ---------------- */

function act_getAvailableSlots(mixed $doctorId = null, mixed $day = null): array
{
    $db = db_read();
    me($db);
    return free_slots($db, $doctorId, $day);
}

function act_bookAppointment(mixed $input = null): stdClass
{
    $db = db_read();
    $found = case_by_id($db, get($input, 'caseId'));
    if ($found === null) throw new ApiError('مشاوره پیدا نشد.');
    $actor = require_coordinator($db, $found->patientId);
    $patient = open_patient($db, $found->patientId);
    if (truthy(get($found, 'closedAt'))) throw new ApiError(CASE_CLOSED);
    $doctorId = get($input, 'doctorId');
    if (!in_array($doctorId, $found->doctorIds, true)) throw new ApiError('ابتدا این پزشک را به مشاوره اضافه کنید.');
    $type = get($input, 'type');
    if ($type !== 'video' && $type !== 'voice') throw new ApiError('نوع تماس را انتخاب کنید.');
    if ($type === 'video' && !truthy(get($db->clinic, 'videoCalls'))) throw new ApiError(NO_VIDEO);
    $start = checked_start($db, $found->patientId, $doctorId, null, get($input, 'start'));
    $doctor = user_by_id($db, $doctorId);
    $appointment = obj([
        'id' => new_id(),
        'caseId' => $found->id,
        'patientId' => $found->patientId,
        'doctorId' => $doctorId,
        'start' => iso($start),
        'type' => $type,
        'status' => 'booked',
        'fee' => get($doctor, 'fee') ?? 0,
        'createdAt' => now_iso(),
        'createdBy' => display_name($actor),
    ]);
    $db->appointments[] = $appointment;
    record($db, $actor, 'برای ' . format_date_time($appointment->start) . ' با ' . display_name($doctor) . ' نوبت رزرو کرد', $found->patientId);
    notify($db, $actor, [$found->patientId, $doctor->id, get($patient, 'consultantId')], 'نوبت ' . display_name($patient) . ' با ' . display_name($doctor) . ' برای ' . format_date_time($appointment->start) . ' رزرو شد.', $found->patientId);
    $when = ['DATE' => format_day($appointment->start), 'TIME' => format_time($appointment->start)];
    text_message($db, 'booked-patient', [$patient->id], fn($u) => ['NAME' => first_name_of($u), 'DOCTOR' => display_name($doctor)] + $when);
    text_message($db, 'booked-doctor', [$doctor->id], fn() => ['PATIENT' => display_name($patient)] + $when);
    db_write($db);
    return $appointment;
}

function act_rescheduleAppointment(mixed $id = null, mixed $startInput = null): stdClass
{
    $db = db_read();
    [$a, $actor] = changeable_appointment($db, $id);
    $start = iso(checked_start($db, $a->patientId, $a->doctorId, $a->id, $startInput));
    if ($start === $a->start) return $a;
    $before = $a->start;
    $a->start = $start;
    $a->rescheduledAt = now_iso();
    $a->rescheduledBy = display_name($actor);
    unset($a->joined, $a->remindedAt);
    record($db, $actor, 'نوبت ' . format_date_time($before) . ' را به ' . format_date_time($start) . ' منتقل کرد', $a->patientId);
    notify($db, $actor, [$a->patientId, $a->doctorId, consultant_of($db, $a->patientId)], 'نوبت ' . name_of($db, $a->patientId) . ' با ' . name_of($db, $a->doctorId) . ' از ' . format_date_time($before) . ' به ' . format_date_time($start) . ' منتقل شد.', $a->patientId);
    db_write($db);
    return $a;
}

function act_getRescheduleSlots(mixed $id = null, mixed $day = null): array
{
    $db = db_read();
    [$a] = changeable_appointment($db, $id);
    return free_slots($db, $a->doctorId, $day, $a->id);
}

function act_getDoctorCalendar(mixed $doctorId = null): array
{
    $db = db_read();
    $actor = me($db);
    if ($actor->role === 'patient') throw new ApiError('نوبت را اکانت منیجر رزرو می‌کند.');
    if ($actor->role === 'doctor' && $actor->id !== $doctorId) throw new ApiError('فقط تقویم خودتان را می‌بینید.');
    return calendar_of($db, $doctorId, $actor);
}

function act_getRescheduleCalendar(mixed $id = null): array
{
    $db = db_read();
    [$a, $actor] = changeable_appointment($db, $id);
    return calendar_of($db, $a->doctorId, $actor, $a->id);
}

function act_cancelAppointment(mixed $id = null): ?stdClass
{
    $db = db_read();
    [$a, $actor] = changeable_appointment($db, $id);
    $a->status = 'cancelled';
    $a->cancelledBy = display_name($actor);
    record($db, $actor, 'نوبت ' . format_date_time($a->start) . ' را لغو کرد', $a->patientId);
    notify($db, $actor, [$a->patientId, $a->doctorId, consultant_of($db, $a->patientId)], 'نوبت ' . name_of($db, $a->patientId) . ' با ' . name_of($db, $a->doctorId) . ' در ' . format_date_time($a->start) . ' لغو شد.', $a->patientId);
    db_write($db);
    return null;
}

/** Enter the call room of an appointment as its patient or doctor; `demo` is a look before it opens and records nothing. */
function act_joinCall(mixed $id = null, mixed $options = null): stdClass
{
    $db = db_read();
    $actor = me($db);
    $a = find($db->appointments, fn($x) => $x->id === $id && ($x->patientId === $actor->id || $x->doctorId === $actor->id));
    if ($a === null) throw new ApiError('این نوبت برای شما نیست.');
    if ($a->status === 'cancelled') throw new ApiError('این نوبت لغو شده است.');
    if ($a->type !== 'video') throw new ApiError(PHONE_CALL);
    $side = $a->patientId === $actor->id ? 'patient' : 'doctor';
    $joined = get($a, 'joined');
    if ($a->status === 'booked') {
        $phase = appointment_phase($a);
        if ($phase === 'upcoming') {
            if (get($options, 'demo') !== true) throw new ApiError('اتاق تماس ' . to_fa(limit_of('CALL_OPENS_MINUTES_BEFORE')) . ' دقیقه پیش از زمان نوبت باز می‌شود.');
            return $a;
        } elseif ($phase !== 'open' && !truthy(get($joined, $side))) {
            throw new ApiError('مهلت ' . to_fa(limit_of('LATE_WINDOW_MINUTES')) . ' دقیقه‌ای ورود به این تماس گذشته است.');
        }
    }
    if (!truthy(get($joined, $side)) && $a->status === 'booked') {
        $next = $joined !== null ? clone $joined : new stdClass();
        $next->$side = now_iso();
        $a->joined = $next;
        record($db, $actor, 'وارد اتاق تماس نوبت ' . format_date_time($a->start) . ' شد', $a->patientId);
        notify($db, $actor, [$side === 'patient' ? $a->doctorId : $a->patientId], display_name($actor) . ' وارد اتاق تماس شد و منتظر شماست.', null, "/call?id={$a->id}");
        db_write($db);
    }
    return $a;
}

function act_getCall(mixed $id = null): stdClass
{
    $db = db_read();
    $actor = me($db);
    $a = find($db->appointments, fn($x) => $x->id === $id && ($x->patientId === $actor->id || $x->doctorId === $actor->id));
    if ($a === null) throw new ApiError('این نوبت برای شما نیست.');
    $side = $a->patientId === $actor->id ? 'patient' : 'doctor';
    $other = user_by_id($db, $side === 'patient' ? $a->doctorId : $a->patientId);
    return obj(['appointment' => $a, 'other' => display_name($other), 'otherRole' => $side === 'patient' ? (truthy(get($other, 'specialty')) ? $other->specialty : 'پزشک') : 'بیمار', 'side' => $side]);
}

function act_listAppointments(mixed $patientId = null): array
{
    $db = db_read();
    require_access($db, $patientId);
    return sorted(keep($db->appointments, fn($a) => $a->patientId === $patientId), fn($a, $b) => cmp($a->start, $b->start));
}

function act_listMyAppointments(): array
{
    $db = db_read();
    $actor = require_consultant($db);
    $mine = each_to(keep($db->users, fn($u) => $actor->role === 'admin' || get($u, 'consultantId') === $actor->id), fn($u) => $u->id);
    return sorted(keep($db->appointments, fn($a) => in_array($a->patientId, $mine, true)), fn($a, $b) => cmp($a->start, $b->start));
}

/* ---------------- files ---------------- */

function act_listFiles(mixed $patientId = null): array
{
    $db = db_read();
    require_access($db, $patientId);
    return sorted(keep($db->files, fn($f) => $f->patientId === $patientId), fn($a, $b) => cmp($b->uploadedAt, $a->uploadedAt));
}

function too_big(object $file): ?string
{
    $max = limit_of('MAX_FILE_BYTES');
    if ($file->size > $max) return "حجم «{$file->name}» بیشتر از " . to_fa(intdiv($max, 1024 * 1024)) . ' مگابایت است.';
    if ($file->size === 0) return "فایل «{$file->name}» خالی است.";
    return null;
}

function act_uploadFile(mixed $patientId = null, mixed $file = null, mixed $details = null): stdClass
{
    $db = db_read();
    $actor = require_access($db, $patientId, true);
    $file = file_like($file) ?? throw new ApiError('بارگذاری فایل کامل نشد. دوباره تلاش کنید.');
    if (($why = too_big($file)) !== null) throw new ApiError($why);
    $d = checked_file_details($db, $patientId, $details);
    $meta = obj(['id' => new_id(), 'patientId' => $patientId, 'name' => $file->name, 'mime' => truthy(get($file, 'type')) ? $file->type : 'application/octet-stream', 'size' => $file->size] + $d + ['uploadedAt' => now_iso(), 'uploadedBy' => display_name($actor), 'uploadedById' => $actor->id]);
    try {
        Rules::$backing->putBlob($meta->id, $file);
    } catch (ApiError $e) {
        throw $e;
    } catch (Throwable) {
        throw new ApiError('ذخیرهٔ فایل انجام نشد. دوباره تلاش کنید.');
    }
    // read again: other writes may have happened while the file was being stored
    $fresh = db_read();
    $fresh->files[] = $meta;
    record($fresh, $actor, "فایل «{$meta->name}» را بارگذاری کرد", $patientId);
    db_write($fresh);
    return $meta;
}

function act_updateFileDetails(mixed $fileId = null, mixed $details = null): stdClass
{
    $db = db_read();
    $meta = find($db->files, fn($f) => $f->id === $fileId);
    if ($meta === null) throw new ApiError('فایل پیدا نشد.');
    $actor = require_access($db, $meta->patientId, true);
    if ($actor->role === 'doctor' && get($meta, 'uploadedById') !== $actor->id) throw new ApiError('جزئیات فایل‌هایی را که دیگران بارگذاری کرده‌اند، اکانت منیجر ویرایش می‌کند.');
    $next = checked_file_details($db, $meta->patientId, $details);
    foreach (['caseId', 'type', 'title', 'takenOn', 'teeth', 'note'] as $key) unset($meta->$key);
    foreach ($next as $k => $v) put($meta, $k, $v);
    record($db, $actor, 'جزئیات فایل «' . (get($meta, 'title') ?? $meta->name) . '» را ویرایش کرد', $meta->patientId);
    db_write($db);
    return $meta;
}

function act_getFileMeta(mixed $fileId = null): ?stdClass
{
    $db = db_read();
    $meta = find($db->files, fn($f) => $f->id === $fileId);
    if ($meta === null) return null;
    require_access($db, $meta->patientId);
    return $meta;
}

function act_deleteFile(mixed $fileId = null): ?stdClass
{
    $db = db_read();
    $meta = find($db->files, fn($f) => $f->id === $fileId);
    if ($meta === null) return null;
    $actor = require_access($db, $meta->patientId, true);
    // a doctor removes only what they uploaded themselves
    if ($actor->role === 'doctor' && get($meta, 'uploadedById') !== $actor->id) throw new ApiError('فقط فایل‌هایی را که خودتان بارگذاری کرده‌اید می‌توانید حذف کنید.');
    $db->files = keep($db->files, fn($f) => $f->id !== $fileId);
    record($db, $actor, "فایل «{$meta->name}» را حذف کرد", $meta->patientId);
    db_write($db);
    try {
        Rules::$backing->deleteBlob($fileId);
    } catch (Throwable) {
    }
    return null;
}

/* ---------------- payments ---------------- */

function act_listPayments(mixed $patientId = null): array
{
    $db = db_read();
    // money is between the patient and the clinic's office; doctors do not see it
    if (require_access($db, $patientId)->role === 'doctor') throw new ApiError('پرداخت‌های بیمار را اکانت منیجر و مدیر کلینیک می‌بینند.');
    return sorted(keep($db->payments, fn($p) => $p->patientId === $patientId), fn($a, $b) => cmp($b->paidAt, $a->paidAt));
}

function act_addPayment(mixed $patientId = null, mixed $input = null): stdClass
{
    $db = db_read();
    $actor = require_coordinator($db, $patientId);
    $amount = get($input, 'amount');
    if (!is_finite_js($amount) || $amount <= 0) throw new ApiError('مبلغ را به تومان و بزرگ‌تر از صفر وارد کنید.');
    if (trim_js($input->description) === '') throw new ApiError('بنویسید این پرداخت بابت چیست.');
    $caseId = get($input, 'caseId');
    if (truthy($caseId) && !some($db->cases, fn($c) => $c->id === $caseId && $c->patientId === $patientId)) throw new ApiError('مشاورهٔ انتخاب‌شده از این بیمار نیست.');
    $payment = obj(['id' => new_id(), 'patientId' => $patientId, 'caseId' => $caseId, 'amount' => round_js($amount), 'description' => trim_js($input->description), 'method' => get($input, 'method'), 'paidAt' => now_iso(), 'recordedBy' => display_name($actor)]);
    $db->payments[] = $payment;
    record($db, $actor, 'پرداخت ' . format_toman($payment->amount) . " را بابت «{$payment->description}» ثبت کرد", $patientId, 'payment');
    notify($db, $actor, [$patientId], 'پرداخت ' . format_toman($payment->amount) . " بابت «{$payment->description}» در حساب شما ثبت شد.", null, '/account');
    db_write($db);
    return $payment;
}

function act_removePayment(mixed $id = null): ?stdClass
{
    $db = db_read();
    $p = find($db->payments, fn($x) => $x->id === $id);
    if ($p === null) return null;
    $actor = require_coordinator($db, $p->patientId);
    $db->payments = keep($db->payments, fn($x) => $x->id !== $id);
    record($db, $actor, 'پرداخت ' . format_toman($p->amount) . ' را از سوابق حذف کرد', $p->patientId, 'payment');
    db_write($db);
    return null;
}

/* ---------------- doctors ---------------- */

function act_listDoctorPatients(): array
{
    $db = db_read();
    $actor = require_doctor($db);
    $ids = each_to(keep($db->cases, fn($c) => in_array($actor->id, $c->doctorIds, true) && !truthy(get($c, 'closedAt'))), fn($c) => $c->patientId);
    return keep($db->users, fn($u) => in_array($u->id, $ids, true));
}

function act_listDoctorAppointments(): array
{
    $db = db_read();
    $actor = require_doctor($db);
    return sorted(keep($db->appointments, fn($a) => $a->doctorId === $actor->id), fn($a, $b) => cmp($a->start, $b->start));
}

function act_completeAppointment(mixed $id = null, mixed $summary = null): stdClass
{
    $db = db_read();
    $actor = require_doctor($db);
    $a = find($db->appointments, fn($x) => $x->id === $id && $x->doctorId === $actor->id);
    if ($a === null) throw new ApiError('نوبت پیدا نشد.');
    if ($a->status === 'cancelled') throw new ApiError('این نوبت لغو شده است.');
    if (ms($a->start) > now_ms()) throw new ApiError('نتیجهٔ مشاوره را پس از زمان نوبت می‌توانید ثبت کنید.');
    $a->status = 'completed';
    $a->completedAt = get($a, 'completedAt') ?? now_iso();
    $text = trim_js($summary);
    put($a, 'summary', $text !== '' ? $text : null);
    record($db, $actor, 'نتیجهٔ مشاورهٔ ' . format_date_time($a->start) . ' را ثبت کرد', $a->patientId);
    notify($db, $actor, [$a->patientId, consultant_of($db, $a->patientId)], display_name($actor) . ' نتیجهٔ مشاورهٔ ' . format_date_time($a->start) . ' با ' . name_of($db, $a->patientId) . ' را ثبت کرد.', $a->patientId);
    db_write($db);
    return $a;
}

function act_setMyHours(mixed $hours = null): stdClass
{
    $db = db_read();
    $actor = require_doctor($db);
    if (!is_array($hours)) throw new TypeError('hours');
    $clean = each_to($hours, fn($h) => obj(['day' => get($h, 'day'), 'from' => get($h, 'from'), 'to' => get($h, 'to')]));
    $clean = sorted($clean, fn($a, $b) => (is_number_js(get($a, 'day')) && is_number_js(get($b, 'day')) ? ($a->day <=> $b->day) : 0) ?: cmp(is_string(get($a, 'from')) ? $a->from : '', is_string(get($b, 'from')) ? $b->from : ''));
    $slot = limit_of('SLOT_MINUTES');
    foreach ($clean as $h) {
        // whole and half hours only, so that slots of different days and ranges line up
        $time = '/^([01]\d|2[0-3]):(00|30)$/';
        $from = get($h, 'from');
        $to = get($h, 'to');
        $day = get($h, 'day');
        if (!is_string($from) || !is_string($to) || !preg_match($time, $from) || !preg_match($time, $to) || !is_integer_js($day) || $day < 0 || $day > 6) throw new ApiError('ساعت کاری را با ساعت کامل یا نیم‌ساعت وارد کنید، مانند ۱۰:۰۰ یا ۱۰:۳۰.');
        if (minutes_of($to) - minutes_of($from) < $slot) throw new ApiError('پایان هر بازه باید دست‌کم ' . to_fa($slot) . ' دقیقه پس از شروع آن باشد.');
        $h->day = (int) $day;
    }
    for ($i = 1; $i < count($clean); $i++) {
        if ($clean[$i]->day === $clean[$i - 1]->day && strcmp($clean[$i]->from, $clean[$i - 1]->to) < 0) throw new ApiError('بازه‌های یک روز نباید با هم تداخل داشته باشند.');
    }
    $actor->hours = $clean;
    record($db, $actor, 'ساعات کاری خود را تغییر داد');
    db_write($db);
    return $actor;
}

/* ---------------- referrals ---------------- */

function act_listReferrals(mixed $patientId = null): array
{
    $db = db_read();
    require_access($db, $patientId);
    return sorted(keep($db->referrals, fn($r) => $r->patientId === $patientId), fn($a, $b) => cmp($b->createdAt, $a->createdAt));
}

function act_listInvitations(): array
{
    $db = db_read();
    $actor = require_doctor($db);
    // a doctor taken off the case no longer reads about its patient
    $mine = keep($db->referrals, fn($r) => $r->toDoctorId === $actor->id && some($db->cases, fn($c) => $c->id === $r->caseId && in_array($actor->id, $c->doctorIds, true)));
    $mine = sorted($mine, fn($a, $b) => ((int) truthy(get($a, 'repliedAt')) - (int) truthy(get($b, 'repliedAt'))) ?: cmp($b->createdAt, $a->createdAt));
    return each_to($mine, function ($referral) use ($db) {
        $patient = user_by_id($db, $referral->patientId);
        $c = case_by_id($db, $referral->caseId);
        $complaint = implode(' | ', array_filter(array_map(fn($p) => implode(': ', array_filter([implode('، ', $p->tags), $p->text], fn($s) => $s !== '')), get($c, 'problems') ?? []), fn($s) => $s !== ''));
        $o = new stdClass();
        $o->referral = $referral;
        $o->patientName = display_name($patient);
        $o->patientAge = truthy(get($patient, 'birthYear')) ? age_from_birth_year((int) $patient->birthYear) : null;
        $o->caseTitle = get($c, 'title') ?? '';
        $o->complaint = $complaint;
        $o->from = name_of($db, $referral->fromDoctorId);
        return $o;
    });
}

function act_createReferral(mixed $input = null): stdClass
{
    $db = db_read();
    $actor = require_doctor($db);
    $c = case_by_id($db, get($input, 'caseId'));
    if ($c === null || !in_array($actor->id, $c->doctorIds, true)) throw new ApiError('فقط پزشکان همین مشاوره می‌توانند ارجاع بدهند.');
    if (truthy(get($c, 'closedAt'))) throw new ApiError(CASE_CLOSED);
    $toId = get($input, 'toDoctorId');
    $target = find($db->users, fn($u) => $u->id === $toId && $u->role === 'doctor' && !truthy(get($u, 'disabledAt')));
    if ($target === null || $target->id === $actor->id) throw new ApiError('همکار موردنظر را انتخاب کنید.');
    $note = trim_js($input->note);
    if ($note === '') throw new ApiError('بنویسید از همکار خود چه می‌خواهید.');
    $max = limit_of('MAX_MESSAGE_LENGTH');
    if (length_js($note) > $max) throw new ApiError('متن ارجاع بلندتر از ' . to_fa($max) . ' نویسه است.');
    if (some($db->referrals, fn($r) => $r->caseId === $c->id && $r->toDoctorId === $target->id && $r->fromDoctorId === $actor->id && !truthy(get($r, 'repliedAt')))) throw new ApiError('ارجاع قبلی شما به این همکار هنوز پاسخ نگرفته است.');
    $referral = obj(['id' => new_id(), 'caseId' => $c->id, 'patientId' => $c->patientId, 'fromDoctorId' => $actor->id, 'toDoctorId' => $target->id, 'note' => $note, 'createdAt' => now_iso()]);
    $db->referrals[] = $referral;
    $joined = !in_array($target->id, $c->doctorIds, true);
    if ($joined) $c->doctorIds[] = $target->id;
    $targetName = display_name($target);
    $patientName = name_of($db, $c->patientId);
    record($db, $actor, $joined ? "مشاورهٔ «{$c->title}» را به {$targetName} ارجاع داد؛ {$targetName} به‌عنوان پزشک مشاور به این مشاوره پیوست" : "دربارهٔ مشاورهٔ «{$c->title}» از {$targetName} نظر خواست", $c->patientId);
    notify($db, $actor, [$target->id], display_name($actor) . " مشاورهٔ «{$c->title}» ({$patientName}) را به شما ارجاع داد. پروندهٔ بیمار در دسترس شماست.", null, '/doctor');
    text_message($db, 'referral', [$target->id], fn() => ['PATIENT' => $patientName, 'DOCTOR' => display_name($actor)]);
    if ($joined) notify($db, $actor, [$c->patientId, consultant_of($db, $c->patientId)], "{$targetName} به‌عنوان پزشک مشاور به مشاورهٔ «{$c->title}» ({$patientName}) اضافه شد.", $c->patientId);
    db_write($db);
    return $referral;
}

function act_replyReferral(mixed $id = null, mixed $text = null): stdClass
{
    $db = db_read();
    $actor = require_doctor($db);
    $r = find($db->referrals, fn($x) => $x->id === $id);
    if ($r === null || $r->toDoctorId !== $actor->id) throw new ApiError('پاسخ به این ارجاع با شما نیست.');
    if (truthy(get($r, 'repliedAt'))) throw new ApiError('پاسخ این ارجاع قبلاً ثبت شده است.');
    $reply = trim_js($text);
    if ($reply === '') throw new ApiError('پاسخ خود را بنویسید.');
    $max = limit_of('MAX_MESSAGE_LENGTH');
    if (length_js($reply) > $max) throw new ApiError('پاسخ بلندتر از ' . to_fa($max) . ' نویسه است.');
    $r->reply = $reply;
    $r->repliedAt = now_iso();
    record($db, $actor, 'به ارجاع ' . name_of($db, $r->fromDoctorId) . ' پاسخ داد', $r->patientId);
    notify($db, $actor, [$r->fromDoctorId, consultant_of($db, $r->patientId)], display_name($actor) . ' به ارجاع مشاورهٔ ' . name_of($db, $r->patientId) . ' پاسخ داد.', $r->patientId);
    db_write($db);
    return $r;
}

/* ---------------- treatment plans ---------------- */

function act_listPlans(mixed $patientId = null): array
{
    $db = db_read();
    $actor = require_access($db, $patientId);
    return keep($db->plans, fn($p) => $p->patientId === $patientId && (is_staff($actor) || truthy(get($p, 'submittedAt'))));
}

/** The plan of a case, for its lead doctor to change; made on first use. */
function editable_plan(stdClass $db, mixed $caseId): stdClass
{
    $actor = me($db);
    $c = case_by_id($db, $caseId);
    if ($c === null) throw new ApiError('مشاوره پیدا نشد.');
    if ($actor->role !== 'doctor' || get($c, 'leadDoctorId') !== $actor->id) throw new ApiError('طرح درمان را پزشک اصلی مشاوره می‌نویسد.');
    if (truthy(get($c, 'closedAt'))) throw new ApiError(CASE_CLOSED);
    $plan = find($db->plans, fn($p) => $p->caseId === $caseId);
    $now = now_iso();
    if ($plan === null) {
        $plan = obj(['id' => new_id(), 'caseId' => $caseId, 'patientId' => $c->patientId, 'doctorId' => $actor->id, 'summary' => '', 'items' => [], 'createdAt' => $now, 'updatedAt' => $now]);
        $db->plans[] = $plan;
    }
    $plan->doctorId = $actor->id;
    $plan->updatedAt = $now;
    return $plan;
}

/** Where and how a treatment is done, checked against what the treatment asks for. */
function plan_place(stdClass $treatment, stdClass $input): array
{
    $numbers = fn(mixed $v) => is_array($v) ? array_map('intval', unique(keep($v, 'is_integer_js'))) : [];
    $teeth = $numbers(get($input, 'teeth'));
    $fdi = get($input, 'fdi');
    if (!$teeth && is_integer_js($fdi) && truthy($fdi)) $teeth = [(int) $fdi];
    if (some($teeth, fn($f) => tooth_by_fdi($f) === null)) throw new ApiError('شمارهٔ دندان درست نیست.');
    if (count($teeth) > 32) throw new ApiError('تعداد دندان‌ها بیش از حد است.');
    $pontics = null;
    $arches = null;
    $areas = null;
    switch ($treatment->where) {
        case 'tooth':
            if (count($teeth) > 1) throw new ApiError('این درمان برای یک دندان است.');
            if ($treatment->tooth && !$teeth) throw new ApiError('دندان این درمان را مشخص کنید.');
            break;
        case 'teeth':
            if ($treatment->tooth && !$teeth) throw new ApiError('دست‌کم یک دندان را برای این درمان مشخص کنید.');
            break;
        case 'span':
            if (count($teeth) < 2) throw new ApiError('دندان اول و آخر بریج را مشخص کنید.');
            $all = array_map('tooth_by_fdi', $teeth);
            if (some($all, fn($t) => $t->dentition !== 'permanent') || count(unique(array_map(fn($t) => $t->arch, $all))) > 1) throw new ApiError('دندان‌های بریج باید دائمی و در یک فک باشند.');
            $row = arch_order($teeth);
            $line = arch_order(keep(area_teeth($all[0]->arch), fn($f) => tooth_by_fdi($f)->dentition === 'permanent'));
            $start = array_search($row[0], $line, true);
            if ($start === false) throw new ApiError('دندان‌های بریج باید کنار هم باشند.');
            foreach ($row as $i => $f) if (($line[$start + $i] ?? null) !== $f) throw new ApiError('دندان‌های بریج باید کنار هم باشند.');
            $teeth = $row;
            $pontics = keep($numbers(get($input, 'pontics')), fn($f) => in_array($f, $teeth, true));
            if (!$pontics || count($pontics) === count($teeth)) throw new ApiError('بریج دست‌کم یک دندان پایه و یک دندان جایگزین (پونتیک) دارد.');
            break;
        case 'arch':
            $given = get($input, 'arches');
            $arches = keep(Rules::data()->arches, fn($a) => is_array($given) && in_array($a, $given, true));
            if (!$arches) throw new ApiError('فک این درمان را انتخاب کنید.');
            $teeth = [];
            break;
        case 'areas':
            $given = get($input, 'areas');
            $areas = is_array($given) ? unique(keep($given, 'is_area')) : [];
            $teeth = [];
            break;
    }
    $given = get($input, 'surfaces');
    $surfaces = truthy(get($treatment, 'surfaces')) && count($teeth) === 1 && is_array($given) && some($given, fn($x) => in_array($x, Rules::data()->surfaces, true))
        ? keep(Rules::data()->surfaces, fn($x) => in_array($x, $given, true))
        : null;
    // each option takes the chosen value if it is one of its choices, and its usual one otherwise
    $chosen = get($input, 'options');
    $chosen = is_object($chosen) ? $chosen : new stdClass();
    $options = null;
    if (get($treatment, 'options')) {
        $options = new stdClass();
        foreach ($treatment->options as $o) {
            $v = get($chosen, $o->id);
            $options->{$o->id} = is_string($v) && some($o->choices, fn($c) => $c[0] === $v) ? $v : $o->choices[0][0];
        }
    }
    return ['teeth' => $teeth, 'pontics' => $pontics, 'arches' => $arches, 'areas' => $areas ?: null, 'surfaces' => $surfaces, 'options' => $options];
}

function act_addPlanItem(mixed $caseId = null, mixed $input = null): stdClass
{
    $db = db_read();
    $plan = editable_plan($db, $caseId);
    $wanted = get($input, 'treatment');
    $treatment = find(catalog_of($db), fn($t) => $t->id === $wanted && $t->active);
    if ($treatment === null) throw new ApiError('نوع درمان را انتخاب کنید.');
    $titleIn = get($input, 'title');
    $title = is_string($titleIn) ? trim_js($titleIn) : '';
    if ($title === '') $title = $treatment->id === 'other' ? '' : $treatment->label;
    if ($title === '') throw new ApiError('عنوان درمان را بنویسید.');
    $place = plan_place($treatment, $input);
    // a treatment after all: the consultation no longer ends with the diagnosis alone
    $c = case_by_id($db, $caseId);
    $diagnosis = get($c, 'diagnosis');
    if (truthy(get($diagnosis, 'noPlan'))) unset($diagnosis->noPlan);
    $price = get($input, 'price');
    if (!is_finite_js($price) || $price < 0) throw new ApiError('هزینه را به تومان وارد کنید.');
    $noteIn = get($input, 'note');
    $plan->items[] = obj([
        'id' => new_id(),
        'treatment' => $treatment->id,
        'title' => $title,
        'fdi' => $place['teeth'][0] ?? null,
        'teeth' => $place['teeth'] ?: null,
        'pontics' => $place['pontics'],
        'arches' => $place['arches'],
        'areas' => $place['areas'],
        'surfaces' => $place['surfaces'],
        'options' => $place['options'],
        'price' => round_js($price),
        'status' => 'proposed',
        'note' => is_string($noteIn) && trim_js($noteIn) !== '' ? trim_js($noteIn) : null,
        'addedAt' => now_iso(),
    ]);
    record($db, me($db), "«{$title}» را به طرح درمان افزود", $plan->patientId, truthy(get($plan, 'submittedAt')) ? null : 'plan-draft');
    db_write($db);
    return $plan;
}

function act_removePlanItem(mixed $caseId = null, mixed $itemId = null): stdClass
{
    $db = db_read();
    $plan = editable_plan($db, $caseId);
    $gone = find($plan->items, fn($i) => $i->id === $itemId);
    $plan->items = keep($plan->items, fn($i) => $i->id !== $itemId);
    if ($gone !== null) record($db, me($db), "«{$gone->title}» را از طرح درمان حذف کرد", $plan->patientId, truthy(get($plan, 'submittedAt')) ? null : 'plan-draft');
    db_write($db);
    return $plan;
}

function act_setPlanItemStatus(mixed $caseId = null, mixed $itemId = null, mixed $status = null): stdClass
{
    $db = db_read();
    $plan = editable_plan($db, $caseId);
    $item = find($plan->items, fn($i) => $i->id === $itemId);
    if ($item === null) throw new ApiError('این مورد در طرح درمان نیست.');
    if ($status !== 'proposed' && $status !== 'completed') throw new ApiError('وضعیت درمان را انتخاب کنید.');
    $item->status = $status;
    put($item, 'completedAt', $status === 'completed' ? now_iso() : null);
    record($db, me($db), $status === 'completed' ? "«{$item->title}» را انجام‌شده ثبت کرد" : "«{$item->title}» را به درمان‌های پیشنهادی برگرداند", $plan->patientId);
    db_write($db);
    return $plan;
}

function act_setPlanSummary(mixed $caseId = null, mixed $summary = null): stdClass
{
    $db = db_read();
    $plan = editable_plan($db, $caseId);
    $text = trim_js($summary);
    if ($plan->summary !== $text) record($db, me($db), 'توضیح طرح درمان را تغییر داد', $plan->patientId, truthy(get($plan, 'submittedAt')) ? null : 'plan-draft');
    $plan->summary = $text;
    db_write($db);
    return $plan;
}

function act_submitPlan(mixed $caseId = null): stdClass
{
    $db = db_read();
    $plan = editable_plan($db, $caseId);
    if (!$plan->items) throw new ApiError('دست‌کم یک درمان به طرح اضافه کنید.');
    if (!truthy(get($plan, 'submittedAt'))) {
        $actor = me($db);
        record($db, $actor, 'طرح درمان را برای بیمار ارسال کرد', $plan->patientId);
        notify($db, $actor, [$plan->patientId, consultant_of($db, $plan->patientId)], display_name($actor) . ' طرح درمان ' . name_of($db, $plan->patientId) . ' را ارسال کرد.', $plan->patientId);
        text_message($db, 'result', [$plan->patientId], fn($u) => ['NAME' => first_name_of($u), 'KIND' => 'طرح درمان']);
    }
    $plan->submittedAt = get($plan, 'submittedAt') ?? now_iso();
    db_write($db);
    return $plan;
}

/* ---------------- treatments and prices ---------------- */

function act_listTreatments(): array
{
    $db = db_read();
    me($db);
    return catalog_of($db);
}

function act_setTreatment(mixed $id = null, mixed $change = null): array
{
    $db = db_read();
    $actor = require_admin($db);
    $item = find(catalog_of($db), fn($t) => $t->id === $id && $t->id !== 'other');
    if ($item === null) throw new ApiError('این درمان در فهرست نیست.');
    if (is_object($change) && property_exists($change, 'price')) {
        $price = $change->price;
        if ($price === null) unset($db->catalog->prices->$id);
        elseif (!is_finite_js($price) || $price < 0) throw new ApiError('تعرفه را به تومان وارد کنید.');
        else $db->catalog->prices->$id = round_js($price);
        record($db, $actor, $price === null ? "تعرفهٔ «{$item->label}» را پاک کرد" : "تعرفهٔ «{$item->label}» را " . format_toman(round_js($price)) . ' تعیین کرد');
    }
    if (is_object($change) && property_exists($change, 'active')) {
        $db->catalog->hidden = keep($db->catalog->hidden, fn($x) => $x !== $id);
        if (!truthy($change->active)) $db->catalog->hidden[] = $id;
        record($db, $actor, "«{$item->label}» را " . (truthy($change->active) ? 'به فهرست درمان‌ها برگرداند' : 'از فهرست درمان‌های قابل انتخاب برداشت'));
    }
    db_write($db);
    return catalog_of($db);
}

function act_addTreatment(mixed $input = null): array
{
    $db = db_read();
    $actor = require_admin($db);
    $label = trim_js($input->label);
    if (length_js($label) < 2) throw new ApiError('نام درمان را بنویسید.');
    if (some(catalog_of($db), fn($t) => $t->label === $label)) throw new ApiError('درمانی با این نام در فهرست هست.');
    $price = get($input, 'price');
    if (is_object($input) && property_exists($input, 'price') && (!is_finite_js($price) || $price < 0)) throw new ApiError('تعرفه را به تومان وارد کنید.');
    $id = 'custom-' . new_id();
    $db->catalog->custom[] = obj(['id' => $id, 'label' => $label, 'tooth' => get($input, 'tooth')]);
    if (truthy($price)) $db->catalog->prices->$id = round_js($price);
    record($db, $actor, "درمان «{$label}» را به فهرست افزود");
    db_write($db);
    return catalog_of($db);
}

function act_removeTreatment(mixed $id = null): array
{
    $db = db_read();
    $actor = require_admin($db);
    $item = find($db->catalog->custom, fn($c) => $c->id === $id);
    if ($item === null) throw new ApiError('فقط درمان‌هایی که کلینیک اضافه کرده حذف می‌شوند.');
    $db->catalog->custom = keep($db->catalog->custom, fn($c) => $c->id !== $id);
    unset($db->catalog->prices->$id);
    $db->catalog->hidden = keep($db->catalog->hidden, fn($x) => $x !== $id);
    record($db, $actor, "درمان «{$item->label}» را از فهرست حذف کرد");
    db_write($db);
    return catalog_of($db);
}

/* ---------------- admin ---------------- */

function act_listUsers(): array
{
    $db = db_read();
    require_admin($db);
    return $db->users;
}

const ROLE_NAME = ['admin' => 'مدیر', 'consultant' => 'اکانت منیجر', 'doctor' => 'پزشک', 'patient' => 'بیمار'];

function checked_user(stdClass $db, mixed $input, string $role, ?string $selfId = null): array
{
    $name = checked_name($input);
    $mobile = normalize_mobile(get($input, 'mobile'));
    if ($mobile === null) throw new ApiError('شماره موبایل را به شکل ۰۹۱۲۳۴۵۶۷۸۹ وارد کنید.');
    if (some($db->users, fn($u) => $u->mobile === $mobile && $u->id !== $selfId)) throw new ApiError('این شماره موبایل برای شخص دیگری ثبت شده است.');
    if ($role !== 'doctor') return $name + ['mobile' => $mobile];
    $specialtyIn = get($input, 'specialty');
    $specialty = is_string($specialtyIn) ? trim_js($specialtyIn) : '';
    if ($specialty === '') throw new ApiError('تخصص پزشک را بنویسید.');
    $fee = get($input, 'fee');
    if ($fee === null || !is_finite_js($fee) || $fee < 0) throw new ApiError('هزینهٔ مشاورهٔ پزشک را به تومان وارد کنید.');
    return $name + ['mobile' => $mobile, 'specialty' => $specialty, 'fee' => round_js($fee)];
}

function act_createUser(mixed $role = null, mixed $input = null): stdClass
{
    $db = db_read();
    $actor = require_admin($db);
    if (!is_string($role) || !array_key_exists($role, ROLE_NAME)) throw new ApiError('نقش انتخاب‌شده شناخته‌شده نیست.');
    $now = now_iso();
    $user = obj(['id' => new_id(), 'role' => $role, 'createdAt' => $now] + checked_user($db, $input, $role) + ($role === 'patient' ? [] : ['profileCompletedAt' => $now]) + ($role === 'doctor' ? ['hours' => []] : []));
    $db->users[] = $user;
    record($db, $actor, display_name($user) . ' را با نقش ' . ROLE_NAME[$role] . ' اضافه کرد', $role === 'patient' ? $user->id : null);
    db_write($db);
    return $user;
}

function act_updateUser(mixed $id = null, mixed $input = null): stdClass
{
    $db = db_read();
    $actor = require_admin($db);
    $user = user_by_id($db, $id);
    if ($user === null) throw new ApiError('این شخص پیدا نشد.');
    foreach (checked_user($db, $input, $user->role, $user->id) as $k => $v) $user->$k = $v;
    record($db, $actor, 'مشخصات ' . display_name($user) . ' را ویرایش کرد', $user->role === 'patient' ? $user->id : null);
    db_write($db);
    return $user;
}

function act_setUserActive(mixed $id = null, mixed $active = null): stdClass
{
    $db = db_read();
    $actor = require_admin($db);
    $user = user_by_id($db, $id);
    if ($user === null) throw new ApiError('این شخص پیدا نشد.');
    if ($user->id === $actor->id) throw new ApiError('نمی‌توانید حساب خودتان را غیرفعال کنید.');
    if ($active === !truthy(get($user, 'disabledAt'))) return $user;
    put($user, 'disabledAt', truthy($active) ? null : now_iso());
    record($db, $actor, 'حساب ' . display_name($user) . ' را ' . (truthy($active) ? 'دوباره فعال' : 'غیرفعال') . ' کرد', $user->role === 'patient' ? $user->id : null);
    if (!truthy($active)) {
        // nobody is left waiting for someone who can no longer come
        $now = now_ms();
        $ahead = keep($db->appointments, fn($a) => $a->status === 'booked' && ms($a->start) > $now && ($a->doctorId === $user->id || $a->patientId === $user->id));
        foreach ($ahead as $a) {
            $a->status = 'cancelled';
            $a->cancelledBy = 'کلینیک';
            record($db, $actor, 'نوبت ' . format_date_time($a->start) . ' با ' . name_of($db, $a->doctorId) . ' را لغو کرد، چون حساب ' . display_name($user) . ' غیرفعال شد', $a->patientId);
            notify($db, $actor, [$a->patientId, $a->doctorId, consultant_of($db, $a->patientId)], 'نوبت ' . name_of($db, $a->patientId) . ' با ' . name_of($db, $a->doctorId) . ' در ' . format_date_time($a->start) . ' لغو شد. کلینیک برای نوبت تازه هماهنگ می‌کند.', $a->patientId);
        }
        if ($user->role === 'consultant') {
            // their patients go back to the queue for another account manager, or for the admin to hand over
            foreach (keep($db->users, fn($u) => $u->role === 'patient' && get($u, 'consultantId') === $user->id) as $patient) {
                unset($patient->consultantId, $patient->claimedAt, $patient->lateNoticeAt);
                $patient->queuedAt = now_iso();
                record($db, $actor, 'بیمار را به صف انتظار برگرداند، چون حساب ' . display_name($user) . ' غیرفعال شد', $patient->id);
                notify($db, $actor, [$patient->id], 'اکانت منیجر شما تغییر می‌کند. اکانت منیجر تازهٔ کلینیک به‌زودی با شما تماس می‌گیرد.', null, '/home');
            }
        }
    }
    db_write($db);
    return $user;
}

function act_listAllPatients(): array
{
    $db = db_read();
    require_admin($db);
    return sorted(keep($db->users, fn($u) => $u->role === 'patient'), fn($a, $b) => cmp($b->createdAt, $a->createdAt));
}

function act_assignConsultant(mixed $patientId = null, mixed $consultantId = null): stdClass
{
    $db = db_read();
    $actor = require_admin($db);
    $patient = find($db->users, fn($u) => $u->id === $patientId && $u->role === 'patient');
    if ($patient === null) throw new ApiError('بیمار پیدا نشد.');
    $consultant = find($db->users, fn($u) => $u->id === $consultantId && $u->role === 'consultant' && !truthy(get($u, 'disabledAt')));
    if ($consultant === null) throw new ApiError('یک اکانت منیجر فعال را انتخاب کنید.');
    if (get($patient, 'consultantId') === $consultant->id) return $patient;
    $before = user_by_id($db, get($patient, 'consultantId'));
    $patient->consultantId = $consultant->id;
    $patient->claimedAt = get($patient, 'claimedAt') ?? now_iso();
    // an earlier account manager's conversation comes along as history, not as unread messages
    if ($before !== null && some($db->messages, fn($m) => $m->patientId === $patient->id && $m->peer === 'consultant')) {
        $key = "{$consultant->id}|" . thread_key($patient->id, 'consultant');
        $db->reads->$key = now_iso();
    }
    notify($db, $actor, [$patient->id], display_name($consultant) . ' اکانت منیجر شما شد.', null, '/messages');
    notify($db, $actor, [$consultant->id], 'بیمار ' . display_name($patient) . ' به شما واگذار شد.', $patient->id);
    record($db, $actor, $before !== null ? 'بیمار را از ' . display_name($before) . ' به ' . display_name($consultant) . ' منتقل کرد' : 'بیمار را به ' . display_name($consultant) . ' واگذار کرد', $patient->id);
    db_write($db);
    return $patient;
}

function act_getOverview(): stdClass
{
    $db = db_read();
    require_admin($db);
    $o = new stdClass();
    $o->patients = count(keep($db->users, fn($u) => $u->role === 'patient'));
    $o->queue = in_queue($db);
    $o->openCases = count(keep($db->cases, fn($c) => !truthy(get($c, 'closedAt'))));
    $o->upcoming = sorted(upcoming_of($db->appointments), fn($a, $b) => cmp($a->start, $b->start));
    $o->submittedPlans = count(keep($db->plans, fn($p) => truthy(get($p, 'submittedAt'))));
    $o->paid = array_sum(array_map(fn($p) => $p->amount, $db->payments));
    return $o;
}

function act_listActivity(): array
{
    $db = db_read();
    require_admin($db);
    return each_to(array_reverse($db->log), fn($a) => with($a, ['patient' => truthy(get($a, 'patientId')) ? name_of($db, $a->patientId) : null]));
}

function act_getClinicInfo(): stdClass
{
    return db_read()->clinic;
}

function act_setClinicInfo(mixed $input = null): stdClass
{
    $db = db_read();
    $actor = require_admin($db);
    $video = get($db->clinic, 'videoCalls');
    $db->clinic = obj(['phone' => trim_js($input->phone), 'address' => trim_js($input->address), 'licence' => trim_js($input->licence), 'hours' => trim_js($input->hours)]);
    put($db->clinic, 'videoCalls', $video);
    record($db, $actor, 'اطلاعات تماس کلینیک را ویرایش کرد');
    db_write($db);
    return $db->clinic;
}

const NO_VIDEO = 'تماس تصویری در حال حاضر فعال نیست؛ نوبت را به‌صورت تماس تلفنی رزرو کنید.';
const PHONE_CALL = 'این نوبت تماس تلفنی است و اتاق تماس ندارد؛ پزشک در زمان نوبت با شمارهٔ موبایل بیمار تماس می‌گیرد.';

/** Video calls on or off for the whole clinic; turned off, every video call still to come becomes a voice call. */
function act_setVideoCalls(mixed $on = null): stdClass
{
    $db = db_read();
    $actor = require_admin($db);
    $want = $on === true;
    if ($want === truthy(get($db->clinic, 'videoCalls'))) return $db->clinic;
    $db->clinic->videoCalls = $want;
    if (!$want) {
        $now = now_ms();
        foreach ($db->appointments as $a) {
            // calls already over keep what they were
            if ($a->status !== 'booked' || $a->type !== 'video' || (int) ms($a->start) + limit_of('SLOT_MINUTES') * 60_000 < $now) continue;
            $a->type = 'voice';
            notify($db, $actor, [$a->patientId, $a->doctorId], 'تماس ' . name_of($db, $a->patientId) . ' با ' . name_of($db, $a->doctorId) . ' در ' . format_date_time($a->start) . ' به‌صورت تماس تلفنی انجام می‌شود؛ پزشک با شمارهٔ موبایل بیمار تماس می‌گیرد.', $a->patientId);
        }
    }
    record($db, $actor, $want ? 'تماس تصویری را فعال کرد' : 'تماس تصویری را غیرفعال کرد؛ تماس‌ها فقط تلفنی است');
    db_write($db);
    return $db->clinic;
}

/* ---------------- messages ---------------- */

function act_listThreads(mixed $patientId = null): array
{
    $db = db_read();
    return threads_for($db, me($db), is_string($patientId) ? $patientId : null);
}

function act_countUnread(): int
{
    $db = db_read();
    $actor = user_by_id($db, $db->sessionUserId);
    if ($actor === null || truthy(get($actor, 'disabledAt')) || $actor->role === 'admin') return 0;
    return array_sum(array_map(fn($t) => $t->unread, threads_for($db, $actor)));
}

function act_getThread(mixed $patientId = null, mixed $peer = null): stdClass
{
    $db = db_read();
    [$actor, $thread] = open_thread($db, $patientId, $peer);
    $messages = each_to(in_thread($db, $patientId, $peer), function ($m) use ($db, $actor, $patientId) {
        $sender = user_by_id($db, $m->senderId);
        $out = with($m, ['sender' => display_name($sender), 'senderRole' => get($sender, 'role') ?? 'patient', 'mine' => $m->senderId === $actor->id, 'fromPatient' => $m->senderId === $patientId]);
        if (truthy(get($m, 'fileId'))) $out->file = find($db->files, fn($f) => $f->id === $m->fileId);
        return $out;
    });
    return obj(['thread' => $thread, 'messages' => $messages]);
}

function act_markThreadRead(mixed $patientId = null, mixed $peer = null): ?stdClass
{
    $db = db_read();
    [$actor, $thread] = open_thread($db, $patientId, $peer);
    if (!$thread->participant || $thread->unread === 0) return null;
    $key = "{$actor->id}|{$thread->key}";
    $db->reads->$key = now_iso();
    db_write($db);
    return null;
}

function act_sendMessage(mixed $patientId = null, mixed $peer = null, mixed $input = null): stdClass
{
    $db = db_read();
    [$actor, $thread] = open_thread($db, $patientId, $peer);
    if (!$thread->canWrite) throw new ApiError(get($thread, 'closed') ?? 'در این گفت‌وگو نمی‌توانید پیام بفرستید.');
    $text = trim_js($input->text);
    $file = file_like(get($input, 'file'));
    if ($text === '' && $file === null) throw new ApiError('پیام خالی است.');
    $max = limit_of('MAX_MESSAGE_LENGTH');
    if (length_js($text) > $max) throw new ApiError('پیام بلندتر از ' . to_fa($max) . ' نویسه است. آن را کوتاه‌تر کنید یا در چند پیام بفرستید.');
    $meta = null;
    if ($file !== null) {
        if (($why = too_big($file)) !== null) throw new ApiError($why);
        $stored = array_sum(array_map(fn($f) => get($f, 'uploadedById') === $actor->id ? $f->size : 0, $db->files));
        if ($actor->role === 'patient' && $stored + $file->size > limit_of('PATIENT_FILES_BYTES')) throw new ApiError('فضای فایل‌های شما پر شده است. برای فرستادن فایل بیشتر با اکانت منیجر خود هماهنگ کنید.');
        $mime = truthy(get($file, 'type')) ? $file->type : 'application/octet-stream';
        $meta = obj(['id' => new_id(), 'patientId' => $patientId, 'name' => $file->name, 'mime' => $mime, 'size' => $file->size, 'kind' => str_starts_with($mime, 'image/') ? 'photo' : 'document', 'uploadedAt' => now_iso(), 'uploadedBy' => display_name($actor), 'uploadedById' => $actor->id]);
        try {
            Rules::$backing->putBlob($meta->id, $file);
        } catch (Throwable) {
            throw new ApiError('ذخیرهٔ فایل انجام نشد. دوباره تلاش کنید.');
        }
    }
    // read again: other writes may have happened while the file was being stored
    $fresh = db_read();
    $message = obj(['id' => new_id(), 'patientId' => $patientId, 'peer' => $peer, 'senderId' => $actor->id, 'text' => $text, 'fileId' => get($meta, 'id'), 'at' => now_iso()]);
    $fresh->messages[] = $message;
    $key = "{$actor->id}|{$thread->key}";
    $fresh->reads->$key = $message->at;
    if ($meta !== null) {
        $fresh->files[] = $meta;
        record($fresh, $actor, "فایل «{$meta->name}» را در گفت‌وگو فرستاد", $patientId);
    }
    db_write($fresh);
    return $message;
}

/* ---------------- notices and the timeline ---------------- */

function act_listNotices(): array
{
    $db = db_read();
    $actor = me($db);
    $mine = sorted(keep($db->notices, fn($n) => $n->userId === $actor->id), fn($a, $b) => cmp($b->at, $a->at));
    return array_slice($mine, 0, 40);
}

function act_countUnreadNotices(): int
{
    $db = db_read();
    $actor = user_by_id($db, $db->sessionUserId);
    return $actor !== null && !truthy(get($actor, 'disabledAt')) ? count(keep($db->notices, fn($n) => $n->userId === $actor->id && !truthy(get($n, 'readAt')))) : 0;
}

function act_markNoticesRead(): ?stdClass
{
    $db = db_read();
    $actor = me($db);
    $unread = keep($db->notices, fn($n) => $n->userId === $actor->id && !truthy(get($n, 'readAt')));
    if (!$unread) return null;
    $now = now_iso();
    foreach ($unread as $n) $n->readAt = $now;
    db_write($db);
    return null;
}

function act_listTimeline(mixed $patientId = null): array
{
    $db = db_read();
    $actor = require_access($db, $patientId);
    // money is not for doctors, and a plan not yet sent is not for the patient
    $hidden = $actor->role === 'doctor' ? 'payment' : ($actor->role === 'patient' ? 'plan-draft' : null);
    return array_reverse(keep($db->log, fn($a) => get($a, 'patientId') === $patientId && (!truthy(get($a, 'kind')) || $a->kind !== $hidden)));
}

/* ---------------- surveys ---------------- */

function act_listSurveys(): array
{
    $db = db_read();
    $actor = me($db);
    if ($actor->role !== 'patient' && $actor->role !== 'admin') throw new ApiError('نتیجهٔ نظرسنجی‌ها را مدیر کلینیک می‌بیند.');
    return array_reverse(each_to(keep($db->surveys, fn($s) => $actor->role === 'admin' || $s->patientId === $actor->id), fn($s) => survey_view($db, $s)));
}

function stars(mixed $n, string $what): int
{
    if (!is_integer_js($n) || $n < 1 || $n > 5) throw new ApiError("برای {$what} از یک تا پنج ستاره انتخاب کنید.");
    return (int) $n;
}

function act_answerSurvey(mixed $id = null, mixed $input = null): stdClass
{
    $db = db_read();
    $actor = me($db);
    $survey = find($db->surveys, fn($s) => $s->id === $id && $s->patientId === $actor->id);
    if ($survey === null) throw new ApiError('نظرسنجی پیدا نشد.');
    if (truthy(get($survey, 'answeredAt'))) throw new ApiError('پاسخ شما به این نظرسنجی قبلاً ثبت شده است. سپاسگزاریم.');
    if (!is_bool(get($input, 'recommend'))) throw new ApiError('بگویید ما را به دیگران پیشنهاد می‌کنید یا نه.');
    $commentIn = get($input, 'comment');
    $comment = trim_js($commentIn === null ? '' : (is_string($commentIn) ? $commentIn : json_write($commentIn)));
    $max = limit_of('MAX_SURVEY_COMMENT');
    if (length_js($comment) > $max) throw new ApiError('توضیحات بلندتر از ' . to_fa($max) . ' نویسه است.');
    $survey->overall = stars(get($input, 'overall'), 'تجربهٔ کلی');
    put($survey, 'doctor', truthy(get($survey, 'doctorId')) ? stars(get($input, 'doctor'), 'پزشک') : null);
    put($survey, 'consultant', truthy(get($survey, 'consultantId')) ? stars(get($input, 'consultant'), 'اکانت منیجر') : null);
    $survey->recommend = $input->recommend;
    put($survey, 'comment', $comment !== '' ? $comment : null);
    $survey->answeredAt = now_iso();
    $title = get(case_by_id($db, $survey->caseId), 'title') ?? '';
    record($db, $actor, "در نظرسنجی مشاورهٔ «{$title}» شرکت کرد", $actor->id);
    notify($db, $actor, each_to(keep($db->users, fn($u) => $u->role === 'admin'), fn($u) => $u->id), display_name($actor) . " به نظرسنجی مشاورهٔ «{$title}» پاسخ داد (" . to_fa($survey->overall) . ' از ۵).', null, '/admin/surveys');
    db_write($db);
    return survey_view($db, $survey);
}

/* ---------------- the walkthrough ---------------- */

function act_markTourSeen(): stdClass
{
    $db = db_read();
    $actor = me($db);
    if (truthy(get($actor, 'tourSeenAt'))) return $actor;
    $actor->tourSeenAt = now_iso();
    db_write($db);
    return $actor;
}

/* ---------------- text messages ---------------- */

/** Whether text messages go out and which templates are set; the server fills this in from its settings. */
function act_getSmsSetup(): stdClass
{
    require_admin(db_read());
    return obj(['live' => false, 'templates' => new stdClass()]);
}

function act_listSms(): array
{
    $db = db_read();
    require_admin($db);
    return array_reverse($db->sms);
}

/** Server only: hand the waiting messages to the sender. */
function act_takeSms(): array
{
    $db = db_read();
    $due = keep($db->sms, fn($m) => $m->status === 'waiting');
    if (!$due) return [];
    foreach ($due as $m) $m->status = 'sending';
    db_write($db);
    return copy_deep($due);
}

/** Server only: what became of the messages handed to the sender. */
function act_settleSms(array $results = []): ?stdClass
{
    $db = db_read();
    $at = now_iso();
    foreach ($results as $r) {
        $m = find($db->sms, fn($x) => $x->id === $r['id']);
        if ($m === null) continue;
        $m->status = $r['status'];
        put($m, 'note', $r['note'] ?? null);
        $m->doneAt = $at;
    }
    db_write($db);
    return null;
}

/** Server only: what time has made due (the apology after 30 minutes without an account manager). */
function act_sweepDue(): int
{
    $db = db_read();
    $now = now_ms();
    $done = 0;
    $promise = limit_of('CONSULTANT_PROMISE_MINUTES');
    foreach ($db->users as $u) {
        if ($u->role !== 'patient' || truthy(get($u, 'disabledAt')) || !truthy(get($u, 'profileCompletedAt')) || truthy(get($u, 'consultantId')) || truthy(get($u, 'lateNoticeAt')) || !truthy(get($u, 'queuedAt'))) continue;
        $waited = $now - (int) ms($u->queuedAt);
        // only within the day: someone who waited far longer is not written to now
        if ($waited < $promise * 60_000 || $waited > 24 * 60 * 60_000) continue;
        $u->lateNoticeAt = iso($now);
        notify($db, null, [$u->id], 'پوزش می‌خواهیم؛ اکانت منیجرهای کلینیک در ' . to_fa($promise) . ' دقیقهٔ گذشته فرصت پذیرش شما را نداشتند. به‌زودی با شما تماس می‌گیریم.', null, '/home');
        text_message($db, 'late', [$u->id], fn($p) => ['NAME' => first_name_of($p)]);
        $done++;
    }
    // the reminder before each call, once; never after the call has begun
    $ahead = limit_of('REMINDER_MINUTES_BEFORE') * 60_000;
    foreach ($db->appointments as $a) {
        if ($a->status !== 'booked' || truthy(get($a, 'remindedAt'))) continue;
        $start = (int) ms($a->start);
        $due = $start - $ahead;
        if ($now < $due || $now >= $start) continue;
        $a->remindedAt = iso($now);
        $done++;
        // booked inside the hour: the booking message has only just told them. A moved call is reminded,
        // since moving it sends no text message.
        if (!truthy(get($a, 'rescheduledAt')) && (int) ms($a->createdAt) >= $due) continue;
        $patient = find($db->users, fn($u) => $u->id === $a->patientId);
        $doctor = find($db->users, fn($u) => $u->id === $a->doctorId);
        if ($patient === null || $doctor === null) continue;
        $time = format_time($a->start);
        if ($a->type === 'video') {
            $room = '/call?id=' . $a->id;
            notify($db, null, [$patient->id], 'یادآوری: تماس تصویری شما با ' . display_name($doctor) . " ساعت {$time} آغاز می‌شود. اتاق تماس " . to_fa(limit_of('CALL_OPENS_MINUTES_BEFORE')) . ' دقیقه پیش از آن باز می‌شود.', null, $room);
            notify($db, null, [$doctor->id], 'یادآوری: تماس تصویری با ' . display_name($patient) . " ساعت {$time} آغاز می‌شود.", null, $room);
        } else {
            // a phone call: the doctor rings the patient's own number
            notify($db, null, [$patient->id], 'یادآوری: ' . display_name($doctor) . " ساعت {$time} با شمارهٔ موبایل شما تماس می‌گیرد.", $a->patientId);
            notify($db, null, [$doctor->id], "یادآوری: ساعت {$time} با " . display_name($patient) . ' به شمارهٔ ' . to_fa($patient->mobile) . ' تماس بگیرید.', $a->patientId);
        }
        text_message($db, 'reminder-patient', [$patient->id], fn($u) => ['NAME' => first_name_of($u), 'DOCTOR' => display_name($doctor), 'TIME' => $time]);
        text_message($db, 'reminder-doctor', [$doctor->id], fn() => ['PATIENT' => display_name($patient), 'TIME' => $time, 'MOBILE' => $patient->mobile]);
    }
    // a message handed to sms.ir by a server that stopped before writing down the answer
    foreach ($db->sms as $m) {
        if ($m->status === 'sending' && $now - (int) ms($m->at) > 15 * 60_000) {
            $m->status = 'failed';
            $m->note = 'پاسخ سرویس پیامک ثبت نشد';
            $m->doneAt = iso($now);
            $done++;
        }
    }
    if ($done) db_write($db);
    return $done;
}
