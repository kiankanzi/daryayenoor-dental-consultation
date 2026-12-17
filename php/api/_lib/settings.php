<?php
// The server's settings: the database, SMS through sms.ir, and the admins' numbers.
//
// They are read from a file, clinic-config.php, kept one folder above the public web folder
// (public_html) so that it can never be served to anyone. Its form is in config.example.php. An
// environment variable of the same name, where the host offers them, takes precedence; the tests
// use those.

declare(strict_types=1);

require_once __DIR__ . '/base.php';

/** The settings file's values, read once per request. */
function config_file(): array
{
    static $config = null;
    if ($config !== null) return $config;
    $candidates = array_filter([
        getenv('CLINIC_CONFIG') ?: null,
        // public_html/api/_lib → the folder above public_html
        dirname(__DIR__, 3) . '/clinic-config.php',
        __DIR__ . '/config.php',
    ]);
    foreach ($candidates as $file) {
        if (is_file($file)) {
            $read = require $file;
            return $config = is_array($read) ? $read : [];
        }
    }
    return $config = [];
}

/** One setting as text: from the environment, or the settings file, or "". */
function setting(string $name): string
{
    $env = getenv($name);
    if ($env !== false && $env !== '') return $env;
    $value = config_file()[$name] ?? '';
    return is_scalar($value) ? trim((string) $value) : '';
}

/**
 * How to reach the database: DATABASE_URL (mysql://user:password@host:3306/name, as the Node server
 * takes it), or DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD and DB_SOCKET one by one, as cPanel
 * shows them. Null when neither is set.
 * @return ?array{host:string,port:int,name:string,user:string,password:string,socket:string}
 */
function database_settings(): ?array
{
    $url = setting('DATABASE_URL');
    if ($url !== '' && preg_match('#^(mysql2?|mariadb)://#i', $url)) {
        $p = parse_url(preg_replace('#^(mysql2?|mariadb)://#i', 'mysql://', $url));
        if ($p === false) return null;
        parse_str($p['query'] ?? '', $query);
        return [
            'host' => $p['host'] ?? 'localhost',
            'port' => (int) ($p['port'] ?? 3306),
            'name' => ltrim(rawurldecode($p['path'] ?? ''), '/'),
            'user' => rawurldecode($p['user'] ?? ''),
            'password' => rawurldecode($p['pass'] ?? ''),
            'socket' => (string) ($query['socketPath'] ?? ''),
        ];
    }
    if (setting('DB_NAME') === '') return null;
    return [
        'host' => setting('DB_HOST') ?: 'localhost',
        'port' => (int) (setting('DB_PORT') ?: 3306),
        'name' => setting('DB_NAME'),
        'user' => setting('DB_USER'),
        'password' => setting('DB_PASSWORD'),
        'socket' => setting('DB_SOCKET'),
    ];
}

function has_store(): bool
{
    return database_settings() !== null;
}

/** A proxy in front of PHP that says who is asking (X-Forwarded-For, -Host, -Proto). Off on an ordinary shared host. */
function trust_proxy(): bool
{
    return in_array(strtolower(setting('TRUST_PROXY')), ['1', 'true', 'yes'], true);
}
