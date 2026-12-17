<?php
// What kind of deployment this is, for the pages: whether login codes are shown on the screen, and
// whether the SMS settings are half done. This server always keeps the data itself.
declare(strict_types=1);
require __DIR__ . '/../_lib/server.php';

require_method('GET');
try {
    $doc = read_doc();
    respond(200, ['server' => true, 'codeOnScreen' => !sms_configured() && !$doc['live'], 'smsIncomplete' => sms_incomplete()]);
} catch (Throwable $e) {
    error_log('[mode] failed: ' . $e->getMessage());
    respond(500, ['error' => 'خطایی در سرور رخ داد.']);
}
