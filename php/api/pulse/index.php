<?php
// A page asks this every few seconds: has the clinic's data changed, and am I still signed in?
// It answers with the data's version number and the id of the signed-in person, nothing else.
declare(strict_types=1);
require __DIR__ . '/../_lib/server.php';

require_method('GET');
try {
    $v = Store::get()->version();
    $u = session_user_id();
    // pages ask this every few seconds: a good moment to look for what time has made due
    sweep_soon();
    respond(200, ['v' => $v, 'u' => $u]);
} catch (Throwable $e) {
    error_log('[pulse] failed: ' . $e->getMessage());
    respond(500, ['error' => 'خطایی در سرور رخ داد.']);
}
