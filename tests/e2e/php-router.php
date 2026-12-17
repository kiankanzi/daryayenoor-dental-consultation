<?php
// For the tests only: lets PHP's built-in server stand in for Apache in front of the PHP package
// (dist/public_html). The API's addresses go to their index.php; the server's own code is never
// served; everything else is a plain file, with the 404 page for what does not exist.
$root = $_SERVER['DOCUMENT_ROOT'];
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?? '/');
if (str_starts_with($path, '/api/_lib') || preg_match('#/\.#', $path)) {
    http_response_code(403);
    exit;
}
if (preg_match('#^/api/([a-z]+)/?$#', $path, $m)) {
    $script = "{$root}/api/{$m[1]}/index.php";
    if (!is_file($script)) {
        http_response_code(404);
        exit;
    }
    $_SERVER['SCRIPT_FILENAME'] = $script;
    chdir(dirname($script));
    require $script;
    exit;
}
$file = $root . $path;
if (is_dir($file)) $file = rtrim($file, '/') . '/index.html';
if (is_file($file)) return false;
http_response_code(404);
header('Content-Type: text/html; charset=utf-8');
readfile("{$root}/404.html");
