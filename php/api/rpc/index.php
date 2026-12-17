<?php
// Every action of the app arrives here as { fn, args } and is run as the signed-in person. The
// answer is { result } or, when the clinic's rules refuse the action, { error } with the message to
// show. A page that asks several things at once sends { calls: [{ fn, args }, …] } and gets
// { results: […] } back in the same order.
declare(strict_types=1);
require __DIR__ . '/../_lib/server.php';

/** Actions that change who is signed in come alone. */
const SOLO = ['requestOtp', 'verifyOtp', 'logout', 'resetDemo'];
const MAX_CALLS = 16;

require_method('POST');
if (!same_origin()) respond(403, ['error' => INVALID]);
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 400_000) respond(413, ['error' => 'درخواست بیش از حد بزرگ است.']);
$text = (string) file_get_contents('php://input', false, null, 0, 200_001);
if (strlen($text) > 200_000) respond(413, ['error' => 'درخواست بیش از حد بزرگ است.']);
try {
    $body = json_read($text);
} catch (Throwable) {
    $body = null;
}
if (!is_object($body)) respond(400, ['error' => INVALID]);

$calls = get($body, 'calls');
if (is_array($calls)) {
    if (count($calls) === 0 || count($calls) > MAX_CALLS) respond(400, ['error' => INVALID]);
    $results = [];
    $v = 0;
    // one after another, in the order the page made them
    foreach ($calls as $call) {
        if (!is_object($call) || in_array(get($call, 'fn'), SOLO, true)) {
            $results[] = ['error' => INVALID, 'status' => 400];
            continue;
        }
        $done = handle(get($call, 'fn'), get($call, 'args') ?? []);
        if (isset($done['body']['v'])) $v = max($v, $done['body']['v']);
        $results[] = $done['status'] === 200 ? $done['body'] : $done['body'] + ['status' => $done['status']];
    }
    respond(200, ['results' => $results, 'v' => $v]);
}
$done = handle(get($body, 'fn'), get($body, 'args') ?? []);
respond($done['status'], $done['body']);
