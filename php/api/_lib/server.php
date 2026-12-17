<?php
// Runs the clinic's actions for the pages, the way src/server/rpc.ts does for the Node server:
// the same addresses, the same answers, the same checks and limits.
//
// Each call reads the clinic's document, runs the action on it as the signed-in person, and saves
// it if the action changed it. If someone else saved in between, the call runs again on the newer
// document, so no change is lost and none is applied to stale data.

declare(strict_types=1);

require_once __DIR__ . '/actions.php';
require_once __DIR__ . '/session.php';

// Every PHP warning is a fault, not something to carry on past: the answer is "the server failed".
set_error_handler(function (int $severity, string $message, string $file, int $line): bool {
    if (!(error_reporting() & $severity)) return false;
    throw new ErrorException($message, 0, $severity, $file, $line);
});
ini_set('display_errors', '0');
date_default_timezone_set('UTC');

const FAILED = 'خطایی در سرور رخ داد. چند لحظهٔ دیگر دوباره تلاش کنید.';
const INVALID = 'درخواست نامعتبر است.';
const NO_SERVER = 'سرور هنوز تنظیم نشده است.';
const CLOSED = 'ورود در حال حاضر ممکن نیست: سرویس پیامک روی سرور تنظیم نشده است. با کلینیک تماس بگیرید.';
const TOO_MANY = 'تعداد درخواست‌ها بیش از حد مجاز است. حدود یک ساعت دیگر دوباره تلاش کنید.';
const UPLOAD_FAILED = 'بارگذاری فایل کامل نشد. دوباره تلاش کنید.';
const HOUR_SECONDS = 3600;

/** A finished upload standing in for a browser's File. Only the server makes these (see file_for). */
final class Uploaded
{
    public function __construct(public string $name, public string $type, public int $size, public string $uploadId)
    {
    }
}

/** What one run of an action has read and changed. */
final class Call
{
    public ?stdClass $db = null;
    public bool $changed = false;
    /** @var callable[] work that must wait until the change is stored, such as removing a file's contents */
    public array $afterSave = [];
    /** @var array<string,string> uploads this request has turned into files: upload id → file id */
    public array $claims = [];
}

final class Server
{
    public static ?Call $call = null;
    /** The clinic's document as last read or saved in this request. */
    public static ?array $doc = null;
    /** @var callable[] work to do once the answer has gone out */
    public static array $later = [];
    public static bool $delivery = false;
}

/** The server's backing for the rules: the document of the call that is running, and uploads in the database. */
final class ServerBacking implements Backing
{
    private function call(): Call
    {
        return Server::$call ?? throw new LogicException("The clinic's data was touched outside a call.");
    }

    public function load(): ?stdClass
    {
        return $this->call()->db;
    }

    public function save(stdClass $db): void
    {
        $call = $this->call();
        $call->db = $db;
        $call->changed = true;
    }

    public function putBlob(string $id, object $file): void
    {
        // whatever a caller sends that merely looks like an upload is not one
        if (!$file instanceof Uploaded) throw new LogicException('A file reached the server without its upload.');
        $call = $this->call();
        // the contents are tied to the file before the file is recorded
        if (!Store::get()->claimUpload($file->uploadId, $id, $call->claims[$file->uploadId] ?? null)) throw new LogicException('The upload was already used for another file.');
        $call->claims[$file->uploadId] = $id;
    }

    public function deleteBlob(string $id): void
    {
        $this->call()->afterSave[] = fn() => Store::get()->deleteFile($id);
    }

    public function clearBlobs(): void
    {
        $this->call()->afterSave[] = fn() => Store::get()->clearFilesAndSessions();
    }

    public function reset(): void
    {
        $call = $this->call();
        $call->db = empty_db();
        $call->changed = true;
        $call->afterSave[] = fn() => Store::get()->clearFilesAndSessions();
    }
}

Rules::$backing = new ServerBacking();

/* ---- the document ---- */

/** @return array{version:int,json:string,live:bool} */
function read_doc(bool $fresh = false): array
{
    if (!$fresh && Server::$doc !== null) return Server::$doc;
    $got = Store::get()->loadDoc(Server::$doc['version'] ?? null);
    if ($got['json'] === null) return Server::$doc;
    // an empty document is only ever right before the first save; anything else must stop here
    if ($got['json'] === '' && $got['version'] > 0) throw new RuntimeException("The clinic's data is missing at version {$got['version']}.");
    $live = $got['json'] !== '' && (json_decode($got['json'], true)['live'] ?? false) === true;
    return Server::$doc = ['version' => $got['version'], 'json' => $got['json'], 'live' => $live];
}

/** Run an action of the rules as `$actorId`. @return array{result:mixed,actorId:?string,version:int} */
function run_action(?string $actorId, string $name, array $args): array
{
    $store = Store::get();
    $claims = [];
    $release = function () use (&$claims, $store) {
        foreach ($claims as $uploadId => $fileId) {
            try {
                $store->claimUpload($uploadId, null, $fileId);
            } catch (Throwable) {
            }
        }
    };
    for ($attempt = 0; ; $attempt++) {
        // a second try means someone else saved first: read what they saved
        $doc = read_doc($attempt > 0);
        $stored = $doc['json'] !== '' ? json_read($doc['json']) : null;
        $call = new Call();
        $call->db = $stored ?? new stdClass();
        $call->db->sessionUserId = $actorId;
        $call->claims = $claims;
        Server::$call = $call;
        $result = null;
        $failure = null;
        try {
            $result = ('act_' . $name)(...$args);
        } catch (Throwable $e) {
            $failure = $e;
        } finally {
            Server::$call = null;
        }
        $claims = $call->claims;
        $version = $doc['version'];
        // an action may change something and then refuse (a wrong login code is counted, then refused)
        if ($call->changed) {
            $saving = clone $call->db;
            $saving->sessionUserId = null;
            $json = json_write($saving);
            if ($json !== $doc['json']) {
                if (!$store->saveDoc($json, $doc['version'])) {
                    // someone else saved first; when many save at once only one gets through each round
                    if ($attempt < 39) {
                        usleep(random_int(0, min(10 * ($attempt + 1), 80)) * 1000);
                        continue;
                    }
                    $release();
                    throw new RuntimeException("The clinic's data kept changing; the call was given up after 40 tries.");
                }
                $version = $doc['version'] + 1;
                Server::$doc = ['version' => $version, 'json' => $json, 'live' => get($call->db, 'live') === true];
            }
            foreach ($call->afterSave as $work) {
                try {
                    $work();
                } catch (Throwable $e) {
                    error_log('[rpc] clean-up after a change failed: ' . $e->getMessage());
                }
            }
            // text messages the change queued go out once the answer has been sent
            if ($name !== 'takeSms' && $name !== 'settleSms' && some(get($call->db, 'sms') ?? [], fn($m) => $m->status === 'waiting')) deliver_soon();
        }
        if ($failure !== null) {
            $release();
            throw $failure;
        }
        return ['result' => $result, 'actorId' => $call->changed ? get($call->db, 'sessionUserId') : $actorId, 'version' => $version];
    }
}

/* ---- work that does not hold up the answer ---- */

function later(callable $work): void
{
    Server::$later[] = $work;
}

/** Send the waiting text messages once this request has answered; nothing is sent while codes are shown on the screen. */
function deliver_soon(): void
{
    if (!sms_configured() || Server::$delivery) return;
    Server::$delivery = true;
    later('deliver');
}

const SMS_STALE_MS = 60 * 60_000;

function deliver(): void
{
    $taken = run_action(null, 'takeSms', [])['result'];
    if (!$taken) return;
    $results = [];
    foreach ($taken as $m) {
        if (now_ms() - (int) ms($m->at) > SMS_STALE_MS) {
            $results[] = ['id' => $m->id, 'status' => 'skipped', 'note' => 'دیر شده بود و فرستاده نشد'];
            continue;
        }
        $sent = send_message($m->kind, $m->mobile, $m->params);
        $results[] = $sent === true ? ['id' => $m->id, 'status' => 'sent'] : ['id' => $m->id, 'status' => template_for($m->kind) ? 'failed' : 'skipped', 'note' => $sent];
    }
    run_action(null, 'settleSms', [$results]);
}

/**
 * Look for what time has made due (a patient waiting longer than promised), after this request has
 * answered, at most once every SWEEP_EVERY_SECONDS (60) on this server.
 */
function sweep_soon(): void
{
    $every = (int) (setting('SWEEP_EVERY_SECONDS') === '' ? 60 : setting('SWEEP_EVERY_SECONDS'));
    $mark = sys_get_temp_dir() . '/clinic-sweep-' . md5(__DIR__ . (database_settings()['name'] ?? ''));
    if ($every > 0 && is_file($mark) && filemtime($mark) > time() - $every) return;
    @touch($mark);
    later(function () {
        $done = run_action(null, 'sweepDue', []);
        if ($done['result'] && sms_configured()) deliver();
    });
}

/* ---- what kind of deployment this is ---- */

/** test: codes on the screen; live: codes by SMS; closed: real data but SMS is not set up, nobody signs in. */
function deployment_state(): string
{
    $doc = read_doc();
    if (!sms_configured()) return $doc['live'] ? 'closed' : 'test';
    // the first request after SMS is set up: test data is dropped and the admins of ADMIN_MOBILE start the real data
    if (!$doc['live']) run_action(null, 'startLive', [owner_mobiles()]);
    return 'live';
}

function limit_hit(string $key, int $max, int $seconds = HOUR_SECONDS): void
{
    if (Store::get()->hit($key, $seconds) > $max) throw new ApiError(TOO_MANY);
}

/** Nothing a page sends is longer or deeper than this; whatever is, did not come from a page. */
function plausible(mixed $value, int $depth = 0): bool
{
    if (is_string($value)) return length_js($value) <= 10_000;
    if (!is_array($value) && !is_object($value)) return true;
    if ($depth > 6) return false;
    if (is_array($value)) return count($value) <= 500 && every($value, fn($v) => plausible($v, $depth + 1));
    $keys = array_keys(get_object_vars($value));
    return count($keys) <= 60 && every($keys, fn($k) => $k !== '__proto__' && $k !== 'constructor' && $k !== 'prototype' && plausible($value->$k, $depth + 1));
}

/** The file a caller means by { $upload: id }: their own finished upload, described by what actually arrived. */
function file_for(mixed $ref, ?string $actorId): Uploaded
{
    $id = is_object($ref) ? get($ref, '$upload') : null;
    if (!is_string($id) || $actorId === null) throw new ApiError(UPLOAD_FAILED);
    $upload = Store::get()->getUpload($id);
    if ($upload === null || $upload['ownerId'] !== $actorId || $upload['fileId'] !== null) throw new ApiError(UPLOAD_FAILED);
    return new Uploaded($upload['name'], $upload['mime'], $upload['size'], $id);
}

function is_question(string $fn): bool
{
    return preg_match('/^(get|list|count)/', $fn) === 1;
}

/** One action asked for by a page. @return array{status:int,body:array} */
function handle(mixed $name, mixed $rawArgs): array
{
    if (!is_string($name) || !in_array($name, Rules::data()->actions, true) || !is_array($rawArgs) || !array_is_list($rawArgs) || count($rawArgs) > 6 || !plausible($rawArgs)) return ['status' => 400, 'body' => ['error' => INVALID]];
    $fn = $name;
    try {
        $store = Store::get();
        $mode = deployment_state();
        $actorId = session_user_id();
        $args = $rawArgs;

        if ($fn === 'requestOtp' || $fn === 'verifyOtp') {
            if ($mode === 'closed') throw new ApiError(CLOSED);
            $mobile = $fn === 'requestOtp' ? normalize_mobile($args[0] ?? null) : null;
            // once codes go out by SMS, each costs money and lands on someone's phone: few per number, a ceiling per sender
            if ($mode === 'live' && $fn === 'requestOtp') {
                limit_hit('code:ip:' . client_ip(), 60);
                if ($mobile !== null) {
                    limit_hit("code:to:{$mobile}", 6);
                    limit_hit("code:day:{$mobile}", 15, 24 * HOUR_SECONDS);
                }
            }
            // the admins' numbers (ADMIN_MOBILE) always get in, as admins
            if ($mobile !== null && is_owner($mobile)) run_action(null, 'ensureOwner', [$mobile]);
            if ($mode === 'live' && $fn === 'verifyOtp') limit_hit('try:ip:' . client_ip(), 200);
        }
        sweep_soon();
        // the sample accounts and wiping the data exist only while codes are shown on the screen
        if ($fn === 'listDemoAccounts' && $mode !== 'test') return ['status' => 200, 'body' => ['result' => [], 'v' => $store->version()]];
        if ($fn === 'resetDemo' && $mode !== 'test') throw new ApiError('پاک کردن داده‌ها فقط در حالت آزمایشی ممکن است.');

        // every change is saved into the clinic's one document: nobody makes them faster than a person can
        if ($actorId !== null && !is_question($fn)) {
            limit_hit("act:{$actorId}", 1500);
            if ($fn === 'sendMessage') limit_hit("msg:{$actorId}", 120);
        }

        // a file is named only where a file belongs, and only by the person who uploaded it
        if ($fn === 'uploadFile') $args[1] = file_for($args[1] ?? null, $actorId);
        if ($fn === 'sendMessage' && isset($args[2]) && is_object($args[2])) {
            $input = $args[2];
            $file = get($input, 'file');
            $args[2] = obj(['text' => get($input, 'text')]);
            $args[2]->file = $file === null ? null : file_for($file, $actorId);
        }

        $done = run_action($actorId, $fn, $args);
        $result = $done['result'];

        // only the server knows its SMS settings (the rules have checked this is an admin)
        if ($fn === 'getSmsSetup') {
            $templates = new stdClass();
            foreach (array_keys(get_object_vars(Rules::data()->sms->templates)) as $kind) $templates->$kind = template_for($kind) > 0;
            $result = obj(['live' => sms_configured(), 'templates' => $templates]);
        }

        if ($fn === 'requestOtp' && $mode === 'live') {
            if (!send_login_code($result->mobile, $result->demoCode)) {
                run_action(null, 'cancelOtp', [$result->mobile]);
                throw new ApiError('ارسال پیامک انجام نشد. چند لحظهٔ دیگر دوباره تلاش کنید.');
            }
            // the code travels by SMS only
            $result = with($result, ['demoCode' => '']);
        }

        // signing in, signing out, or signing in as someone else: the old session ends either way
        if ($done['actorId'] !== $actorId) {
            if ($actorId !== null) end_session();
            if ($done['actorId'] !== null) start_session($done['actorId']);
        }
        return ['status' => 200, 'body' => ['result' => $result, 'v' => $done['version']]];
    } catch (ApiError $e) {
        // a refusal by the clinic's rules is an answer, not a failure of the request
        return ['status' => 200, 'body' => ['error' => $e->getMessage()]];
    } catch (Throwable $e) {
        error_log("[rpc] {$fn} failed: " . $e::class . ': ' . $e->getMessage() . ' at ' . $e->getFile() . ':' . $e->getLine());
        return ['status' => 500, 'body' => ['error' => FAILED]];
    }
}

/* ---- answering ---- */

/**
 * Send the answer, then do the work that waits for it (sending text messages, the sweep). The
 * page has its answer before that work begins.
 */
function respond(int $status, mixed $body, array $headers = []): never
{
    $text = is_string($body) ? $body : json_write($body);
    http_response_code($status);
    if (!isset($headers['Content-Type'])) header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: ' . ($headers['Cache-Control'] ?? 'no-store'));
    foreach ($headers as $k => $v) if ($k !== 'Cache-Control') header("{$k}: {$v}");
    header('Content-Length: ' . strlen($text));
    if (Server::$later) header('Connection: close');
    echo $text;
    if (Server::$later) {
        ignore_user_abort(true);
        // PHP-FPM and LiteSpeed (common on cPanel hosts) can end the answer and keep working
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        elseif (function_exists('litespeed_finish_request')) litespeed_finish_request();
        else {
            while (ob_get_level() > 0) ob_end_flush();
            flush();
        }
        // the work may itself add work (a sweep that queues a message)
        while ($work = array_shift(Server::$later)) {
            try {
                $work();
            } catch (Throwable $e) {
                error_log('[rpc] work after the answer failed: ' . $e->getMessage());
            }
        }
    }
    exit;
}

/** Only the methods an address answers to. */
function require_method(string $method): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== $method) {
        header("Allow: {$method}");
        respond(405, ['error' => INVALID]);
    }
    if (!has_store()) respond(503, ['error' => NO_SERVER]);
}
