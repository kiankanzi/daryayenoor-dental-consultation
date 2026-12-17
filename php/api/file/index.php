<?php
// One piece of a stored file, for someone who may read that patient's record. The contents always
// leave as a plain download, whatever the file claims to be: a browser must never run an uploaded
// file as a page of the clinic's own site. The page puts the pieces together and shows them.
declare(strict_types=1);
require __DIR__ . '/../_lib/server.php';

require_method('GET');
try {
    $id = (string) ($_GET['id'] ?? '');
    $partIn = (string) ($_GET['part'] ?? '0');
    if ($id === '' || strlen($id) > 64 || !preg_match('/^\d+$/', $partIn)) respond(400, ['error' => INVALID]);
    // the same check as every other look into a patient's record
    $meta = run_action(session_user_id(), 'getFileMeta', [$id])['result'];
    if ($meta === null) respond(404, ['error' => 'این فایل پیدا نشد.']);
    $store = Store::get();
    $parts = $store->fileParts($id);
    $data = $store->fileChunk($id, (int) $partIn);
    if ($data === null) respond(404, ['error' => 'این فایل پیدا نشد.']);
    respond(200, $data, [
        'Content-Type' => 'application/octet-stream',
        'Content-Disposition' => 'attachment',
        'X-Content-Type-Options' => 'nosniff',
        'Cache-Control' => 'private, no-store',
        'X-Parts' => (string) $parts,
        'X-File-Type' => preg_match('/^[\w.+-]+\/[\w.+-]+$/', (string) $meta->mime) ? $meta->mime : 'application/octet-stream',
    ]);
} catch (ApiError $e) {
    respond(403, ['error' => $e->getMessage()]);
} catch (Throwable $e) {
    error_log('[file] failed: ' . $e->getMessage());
    respond(500, ['error' => 'دریافت فایل انجام نشد.']);
}
