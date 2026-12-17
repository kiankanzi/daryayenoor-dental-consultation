<?php
// Who is asking. Signing in puts a random token in a cookie the page's scripts cannot read; the
// server keeps only the token's hash, so reading the database does not let anyone sign in.
// The cookie, the token and the hash are the same as the Node server's (src/server/session.ts).

declare(strict_types=1);

require_once __DIR__ . '/store.php';
require_once __DIR__ . '/sms.php';

const SESSION_COOKIE = 'clinic_session';
const SESSION_DAYS = 30;

final class Who
{
    /** The signed-in person, once looked up in this request. */
    public static ?string $user = null;
    public static bool $known = false;
}

/**
 * A session started while login codes were shown on the screen (when anyone could sign in as anyone)
 * never counts once codes go out by SMS, and the other way round: the two are kept under different fingerprints.
 */
function session_hash(string $token): string
{
    return hash('sha256', (sms_configured() ? 'sms' : 'test') . ':' . $token);
}

function well_formed_token(mixed $token): bool
{
    return is_string($token) && preg_match('/^[A-Za-z0-9_-]{43}$/', $token) === 1;
}

function session_user_id(): ?string
{
    if (Who::$known) return Who::$user;
    $token = $_COOKIE[SESSION_COOKIE] ?? null;
    Who::$user = well_formed_token($token) ? Store::get()->sessionUser(session_hash($token)) : null;
    Who::$known = true;
    return Who::$user;
}

function is_https(): bool
{
    if (trust_proxy() && isset($_SERVER['HTTP_X_FORWARDED_PROTO'])) return strtolower(trim(explode(',', (string) $_SERVER['HTTP_X_FORWARDED_PROTO'])[0])) === 'https';
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['SERVER_PORT'] ?? '') === '443';
}

function start_session(string $userId): void
{
    $token = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
    $expires = now_ms() + SESSION_DAYS * 86_400_000;
    Store::get()->createSession(session_hash($token), $userId, $expires);
    // over plain http (only ever a developer's own machine) a "secure" cookie would not be kept
    setcookie(SESSION_COOKIE, $token, ['expires' => intdiv($expires, 1000), 'path' => '/', 'httponly' => true, 'secure' => is_https(), 'samesite' => 'Lax']);
    Who::$user = $userId;
    Who::$known = true;
}

function end_session(): void
{
    $token = $_COOKIE[SESSION_COOKIE] ?? null;
    if (well_formed_token($token)) Store::get()->deleteSession(session_hash($token));
    setcookie(SESSION_COOKIE, '', ['expires' => 1, 'path' => '/', 'httponly' => true, 'secure' => is_https(), 'samesite' => 'Lax']);
    Who::$user = null;
    Who::$known = true;
}

/** The address the request came from, for the limits on login codes. */
function client_ip(): string
{
    if (trust_proxy()) {
        $forwarded = trim(explode(',', (string) ($_SERVER['HTTP_X_FORWARDED_FOR'] ?? ''))[0]);
        if ($forwarded !== '') return $forwarded;
    }
    return (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
}

/** A request that changes something must come from the clinic's own pages; one that names another site is refused. */
function same_origin(): bool
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin === '') return true;
    $host = trust_proxy() && isset($_SERVER['HTTP_X_FORWARDED_HOST']) ? $_SERVER['HTTP_X_FORWARDED_HOST'] : ($_SERVER['HTTP_HOST'] ?? '');
    $host = strtolower(trim(explode(',', (string) $host)[0]));
    $parts = parse_url($origin);
    if ($parts === false || !isset($parts['host'])) return false;
    $originHost = strtolower($parts['host']) . (isset($parts['port']) ? ':' . $parts['port'] : '');
    return $originHost === $host;
}
