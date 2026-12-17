<?php
// One piece of a file on its way in. The pieces wait under an upload id until an action (uploading a
// document, sending a message) takes them as one of the clinic's files; that action decides whether
// the person may add a file to that patient. Uploads nobody takes are swept away after an hour.
declare(strict_types=1);
require __DIR__ . '/../_lib/server.php';

require_method('POST');
if (!same_origin()) respond(403, ['error' => INVALID]);
try {
    $store = Store::get();
    $actorId = session_user_id();
    // only someone who is signed in, with an account that is still active
    $actor = $actorId !== null ? run_action($actorId, 'getCurrentUser', [])['result'] : null;
    if ($actor === null) respond(401, ['error' => 'نشست شما پایان یافته است. دوباره وارد شوید.']);

    $chunk = limit_of('CHUNK_BYTES');
    $maxParts = (int) ceil(limit_of('MAX_FILE_BYTES') / $chunk);
    $id = (string) ($_GET['id'] ?? '');
    $partIn = (string) ($_GET['part'] ?? '');
    $partsIn = (string) ($_GET['parts'] ?? '');
    $name = trim(preg_replace('/[\x{0000}-\x{001f}\x{007f}\/\\\\]/u', ' ', (string) ($_GET['name'] ?? '')) ?? '');
    $name = mb_substr($name, 0, 200) ?: 'file';
    $type = (string) ($_GET['type'] ?? '');
    $mime = preg_match('/^[\w.+-]+\/[\w.+-]+$/', $type) ? strtolower($type) : 'application/octet-stream';
    if (!preg_match('/^[A-Za-z0-9-]{16,64}$/', $id) || !preg_match('/^\d+$/', $partIn) || !preg_match('/^\d+$/', $partsIn) || (int) $partIn >= (int) $partsIn) respond(400, ['error' => INVALID]);
    $part = (int) $partIn;
    if ((int) $partsIn > $maxParts) respond(413, ['error' => "حجم «{$name}» بیشتر از حد مجاز است."]);

    if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > $chunk) respond(413, ['error' => 'درخواست بیش از حد بزرگ است.']);
    $data = (string) file_get_contents('php://input', false, null, 0, $chunk + 1);
    if ($data === '' || strlen($data) > $chunk) respond(400, ['error' => "فایل «{$name}» خالی یا بیش از حد بزرگ است."]);

    // a patient sends a handful of photos; staff may be filing documents all day
    $allowed = $actor->role === 'patient' ? 30 : 600;
    if ($store->hit("upload:{$actor->id}", 3600) > $allowed) respond(429, ['error' => 'تعداد فایل‌های فرستاده‌شده بیش از حد مجاز است. حدود یک ساعت دیگر دوباره تلاش کنید.']);

    if (!$store->putChunk($id, $part, $data, $actor->id, $name, $mime)) respond(409, ['error' => 'بارگذاری فایل انجام نشد. دوباره تلاش کنید.']);
    if ($part === 0) {
        try {
            $store->sweepUploads();
        } catch (Throwable) {
        }
    }
    respond(200, ['ok' => true]);
} catch (ApiError $e) {
    respond(400, ['error' => $e->getMessage()]);
} catch (Throwable $e) {
    error_log('[upload] failed: ' . $e->getMessage());
    respond(500, ['error' => 'بارگذاری فایل انجام نشد. دوباره تلاش کنید.']);
}
