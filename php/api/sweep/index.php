<?php
// Asks the server to do what time has made due (a patient no account manager has taken on within
// 30 minutes gets an apology) and to send any text messages waiting. The server does this anyway
// while people use the app; the host's scheduled job (cron) calls this every minute so it also
// happens when nobody has the app open. Calling it more often changes nothing.
declare(strict_types=1);
require __DIR__ . '/../_lib/server.php';

require_method('GET');
try {
    sweep_soon();
    respond(200, ['ok' => true]);
} catch (Throwable $e) {
    error_log('[sweep] failed: ' . $e->getMessage());
    respond(500, ['error' => 'خطایی در سرور رخ داد.']);
}
