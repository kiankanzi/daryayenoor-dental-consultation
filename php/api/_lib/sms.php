<?php
// Text messages through sms.ir: the login code, and the clinic's other messages, each through its
// own approved template. The settings (see config.example.php):
//   SMSIR_API_KEY       the key from the sms.ir panel
//   SMSIR_TEMPLATE_ID   the login code's template
//   ADMIN_MOBILE        the admins' mobile numbers, separated by commas; each is always an admin
//   SMSIR_CODE_PARAM    the name of the code's parameter in its template (default CODE)
//   SMSIR_TEMPLATE_…    the template of each other message (src/lib/sms-templates.ts); unset: not sent
//   SMSIR_URL           only for tests: another address to send to
// Until the first three are all set, login codes are shown on the screen instead.

declare(strict_types=1);

require_once __DIR__ . '/settings.php';
require_once __DIR__ . '/rules.php';

/** The admins' numbers (ADMIN_MOBILE), however they were typed. @return string[] */
function owner_mobiles(): array
{
    $parts = preg_split('/[\s,،;]+/u', setting('ADMIN_MOBILE')) ?: [];
    return unique(array_values(array_filter(array_map('normalize_mobile', $parts))));
}

function is_owner(string $mobile): bool
{
    return in_array($mobile, owner_mobiles(), true);
}

function sms_configured(): bool
{
    return setting('SMSIR_API_KEY') !== '' && (int) setting('SMSIR_TEMPLATE_ID') > 0 && count(owner_mobiles()) > 0;
}

/** Some of the SMS settings are there and some are not. ADMIN_MOBILE on its own is not this. */
function sms_incomplete(): bool
{
    return !sms_configured() && (setting('SMSIR_API_KEY') !== '' || setting('SMSIR_TEMPLATE_ID') !== '');
}

/** The sms.ir template number set for a message, or 0. */
function template_for(string $kind): int
{
    $env = Rules::data()->sms->templates->$kind ?? null;
    $id = $env ? (int) setting($env) : 0;
    return $id > 0 ? $id : 0;
}

/** Send one message through a template. True, or the reason it was not sent (also logged, without the values). */
function send_template(string $mobile, int $templateId, array $params, string $what): true|string
{
    $endpoint = setting('SMSIR_URL') ?: 'https://api.sms.ir/v1/send/verify';
    $body = json_write(obj(['mobile' => $mobile, 'templateId' => $templateId, 'parameters' => array_map(fn($k) => obj(['name' => (string) $k, 'value' => (string) $params[$k]]), array_keys($params))]));
    $curl = curl_init($endpoint);
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json', 'x-api-key: ' . setting('SMSIR_API_KEY')],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_CONNECTTIMEOUT => 5,
    ]);
    $raw = curl_exec($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    $error = curl_error($curl);
    curl_close($curl);
    if ($raw === false) {
        error_log("[sms] sms.ir could not be reached for {$what}: {$error}");
        return 'سرویس پیامک در دسترس نبود';
    }
    $answer = json_decode((string) $raw, true);
    if ($status >= 200 && $status < 300 && is_array($answer) && ($answer['status'] ?? null) === 1) return true;
    $message = is_array($answer) ? ($answer['message'] ?? null) : null;
    error_log("[sms] sms.ir refused {$what}: HTTP {$status}, status " . (is_array($answer) ? json_encode($answer['status'] ?? '?') : '?') . ', ' . ($message ?? 'no message'));
    return is_string($message) && $message !== '' ? $message : "HTTP {$status}";
}

/** Send a login code; false when sms.ir did not take it. The code itself is never logged. */
function send_login_code(string $mobile, string $code): bool
{
    $param = setting('SMSIR_CODE_PARAM') ?: 'CODE';
    return send_template($mobile, (int) setting('SMSIR_TEMPLATE_ID'), [$param => $code], 'a login code') === true;
}

/** Send one of the clinic's messages: true, or why it was not sent. */
function send_message(string $kind, string $mobile, object $params): true|string
{
    $id = template_for($kind);
    if ($id === 0) return 'شناسهٔ قالب ' . (Rules::data()->sms->templates->$kind ?? $kind) . ' روی سرور تنظیم نشده است';
    return send_template($mobile, $id, get_object_vars($params), "a \"{$kind}\" message");
}
