<?php
// Where the server keeps things, in MySQL or MariaDB: the same tables, columns and meanings as the
// Node server's store (src/server/store-mysql.ts), so a database either server has used can be
// used by the other.
//
// The clinic's data is one document with a version number. A change is saved only if the version
// is still the one that was read; otherwise the caller reads again and repeats the work, so two
// people saving at the same moment cannot overwrite each other.
//
// Times are milliseconds since 1970, compared with the server's own clock, so the database's time
// zone does not matter. Text is utf8mb4 with binary comparison: ids and hashes compare exactly.

declare(strict_types=1);

require_once __DIR__ . '/settings.php';

final class Store
{
    private const TABLE = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin';
    private const HOUR = 3_600_000;
    private static ?Store $open = null;

    private function __construct(private PDO $pdo)
    {
    }

    /** The store for this request, connected on first use. */
    public static function get(): Store
    {
        if (self::$open !== null) return self::$open;
        $c = database_settings();
        if ($c === null) throw new RuntimeException('No database is configured.');
        $dsn = $c['socket'] !== ''
            ? "mysql:unix_socket={$c['socket']};dbname={$c['name']};charset=utf8mb4"
            : "mysql:host={$c['host']};port={$c['port']};dbname={$c['name']};charset=utf8mb4";
        $pdo = new PDO($dsn, $c['user'], $c['password'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            // values travel apart from the SQL, so a large document or a file piece is not spelled out inside it
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_STRINGIFY_FETCHES => false,
        ]);
        $pdo->exec("SET NAMES utf8mb4 COLLATE utf8mb4_bin");
        $store = new Store($pdo);
        $store->ensureTables();
        return self::$open = $store;
    }

    /** Make the tables on the first request ever; afterwards this costs one small query. */
    private function ensureTables(): void
    {
        try {
            $this->pdo->query('SELECT 1 FROM app_state WHERE id = 1')->fetch();
            return;
        } catch (PDOException $e) {
            if ($e->getCode() !== '42S02') throw $e;
        }
        $t = self::TABLE;
        // the lock keeps two first requests at the same moment from making the tables at once
        $this->pdo->query("SELECT GET_LOCK('clinic_schema', 30)")->fetch();
        try {
            foreach ([
                "CREATE TABLE IF NOT EXISTS app_state (id INT PRIMARY KEY, version BIGINT NOT NULL, data LONGTEXT NOT NULL) {$t}",
                "INSERT INTO app_state (id, version, data) VALUES (1, 0, '') ON DUPLICATE KEY UPDATE id = id",
                "CREATE TABLE IF NOT EXISTS app_sessions (token_hash VARCHAR(191) PRIMARY KEY, user_id VARCHAR(191) NOT NULL, expires_at BIGINT NOT NULL, created_at BIGINT NOT NULL, KEY app_sessions_expiry (expires_at)) {$t}",
                "CREATE TABLE IF NOT EXISTS app_rate (key_hash CHAR(64) PRIMARY KEY, count INT NOT NULL, resets_at BIGINT NOT NULL) {$t}",
                "CREATE TABLE IF NOT EXISTS app_uploads (id VARCHAR(191) PRIMARY KEY, owner_id VARCHAR(191) NOT NULL, name TEXT NOT NULL, mime VARCHAR(255) NOT NULL, file_id VARCHAR(191) NULL, created_at BIGINT NOT NULL, KEY app_uploads_file (file_id)) {$t}",
                "CREATE TABLE IF NOT EXISTS app_file_chunks (upload_id VARCHAR(191) NOT NULL, part INT NOT NULL, data MEDIUMBLOB NOT NULL, PRIMARY KEY (upload_id, part), CONSTRAINT app_file_chunks_upload FOREIGN KEY (upload_id) REFERENCES app_uploads (id) ON DELETE CASCADE) {$t}",
            ] as $sql) $this->pdo->exec($sql);
        } finally {
            $this->pdo->query("SELECT RELEASE_LOCK('clinic_schema')")->fetch();
        }
    }

    private function one(string $sql, array $values = []): ?array
    {
        $s = $this->pdo->prepare($sql);
        $s->execute($values);
        $row = $s->fetch();
        return $row === false ? null : $row;
    }

    private function run(string $sql, array $values = []): int
    {
        $s = $this->pdo->prepare($sql);
        $s->execute($values);
        return $s->rowCount();
    }

    /** Several statements that must happen together; a deadlock simply tries again. */
    private function together(callable $work): mixed
    {
        for ($attempt = 1; ; $attempt++) {
            $this->pdo->beginTransaction();
            try {
                $result = $work();
                $this->pdo->commit();
                return $result;
            } catch (Throwable $e) {
                if ($this->pdo->inTransaction()) $this->pdo->rollBack();
                if ($attempt < 4 && $e instanceof PDOException && (int) ($e->errorInfo[1] ?? 0) === 1213) continue;
                throw $e;
            }
        }
    }

    /* ---- the document ---- */

    /** The data, unless the caller already has this version of it (then json is null). @return array{version:int,json:?string} */
    public function loadDoc(?int $haveVersion = null): array
    {
        $r = $this->one('SELECT version, CASE WHEN version = ? THEN NULL ELSE data END AS data FROM app_state WHERE id = 1', [$haveVersion ?? -1]);
        return ['version' => (int) $r['version'], 'json' => $r['data']];
    }

    /** Save over `$expectedVersion`. False means someone else saved first. */
    public function saveDoc(string $json, int $expectedVersion): bool
    {
        return $this->run('UPDATE app_state SET data = ?, version = version + 1 WHERE id = 1 AND version = ?', [$json, $expectedVersion]) === 1;
    }

    public function version(): int
    {
        return (int) $this->one('SELECT version FROM app_state WHERE id = 1')['version'];
    }

    /* ---- sessions ---- */

    public function createSession(string $tokenHash, string $userId, int $expiresAt): void
    {
        $now = now_ms();
        $this->run('INSERT INTO app_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)', [$tokenHash, $userId, $expiresAt, $now]);
        $this->run('DELETE FROM app_sessions WHERE expires_at < ?', [$now]);
    }

    public function sessionUser(string $tokenHash): ?string
    {
        $r = $this->one('SELECT user_id FROM app_sessions WHERE token_hash = ? AND expires_at > ?', [$tokenHash, now_ms()]);
        return $r['user_id'] ?? null;
    }

    public function deleteSession(string $tokenHash): void
    {
        $this->run('DELETE FROM app_sessions WHERE token_hash = ?', [$tokenHash]);
    }

    /* ---- limits ---- */

    /** Count one more event under `$key`; the count starts again after `$windowSeconds`. */
    public function hit(string $key, int $windowSeconds): int
    {
        $k = hash('sha256', $key);
        return $this->together(function () use ($k, $windowSeconds) {
            $now = now_ms();
            $next = $now + $windowSeconds * 1000;
            $this->run(
                'INSERT INTO app_rate (key_hash, count, resets_at) VALUES (?, 1, ?)
                 ON DUPLICATE KEY UPDATE count = IF(resets_at < ?, 1, count + 1), resets_at = IF(resets_at < ?, ?, resets_at)',
                [$k, $next, $now, $now, $next],
            );
            return (int) $this->one('SELECT count FROM app_rate WHERE key_hash = ?', [$k])['count'];
        });
    }

    /* ---- files, in pieces ---- */

    /** Store one piece of an upload. False when the upload belongs to someone else or has already become a file. */
    public function putChunk(string $uploadId, int $part, string $data, string $ownerId, string $name, string $mime): bool
    {
        $this->run('INSERT INTO app_uploads (id, owner_id, name, mime, created_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = id', [$uploadId, $ownerId, $name, $mime, now_ms()]);
        return $this->together(function () use ($uploadId, $part, $data, $ownerId) {
            // only into an upload that is this person's and has not yet become a file; the lock holds off a claim until this piece is in
            if ($this->one('SELECT 1 AS ok FROM app_uploads WHERE id = ? AND owner_id = ? AND file_id IS NULL FOR UPDATE', [$uploadId, $ownerId]) === null) return false;
            $this->run('DELETE FROM app_file_chunks WHERE upload_id = ? AND part = ?', [$uploadId, $part]);
            $s = $this->pdo->prepare('INSERT INTO app_file_chunks (upload_id, part, data) VALUES (?, ?, ?)');
            $s->bindValue(1, $uploadId);
            $s->bindValue(2, $part, PDO::PARAM_INT);
            $s->bindValue(3, $data, PDO::PARAM_LOB);
            $s->execute();
            return true;
        });
    }

    /** @return ?array{ownerId:string,name:string,mime:string,fileId:?string,size:int,parts:int} */
    public function getUpload(string $uploadId): ?array
    {
        $r = $this->one(
            'SELECT u.owner_id, u.name, u.mime, u.file_id, COALESCE(SUM(LENGTH(c.data)), 0) AS size, COUNT(c.part) AS parts
             FROM app_uploads u LEFT JOIN app_file_chunks c ON c.upload_id = u.id WHERE u.id = ?
             GROUP BY u.id, u.owner_id, u.name, u.mime, u.file_id',
            [$uploadId],
        );
        return $r === null ? null : ['ownerId' => $r['owner_id'], 'name' => $r['name'], 'mime' => $r['mime'], 'fileId' => $r['file_id'], 'size' => (int) $r['size'], 'parts' => (int) $r['parts']];
    }

    /** Make an upload the contents of the file `$fileId` (null: of no file again), only if it currently is the contents of `$from`. */
    public function claimUpload(string $uploadId, ?string $fileId, ?string $from): bool
    {
        return $this->run('UPDATE app_uploads SET file_id = ? WHERE id = ? AND file_id <=> ?', [$fileId, $uploadId, $from]) === 1;
    }

    public function fileParts(string $fileId): int
    {
        return (int) $this->one('SELECT COUNT(c.part) AS parts FROM app_uploads u JOIN app_file_chunks c ON c.upload_id = u.id WHERE u.file_id = ?', [$fileId])['parts'];
    }

    public function fileChunk(string $fileId, int $part): ?string
    {
        $r = $this->one('SELECT c.data FROM app_uploads u JOIN app_file_chunks c ON c.upload_id = u.id WHERE u.file_id = ? AND c.part = ?', [$fileId, $part]);
        if ($r === null) return null;
        $data = $r['data'];
        return is_resource($data) ? (string) stream_get_contents($data) : (string) $data;
    }

    public function deleteFile(string $fileId): void
    {
        $this->run('DELETE FROM app_uploads WHERE file_id = ?', [$fileId]);
    }

    /** Remove uploads that no action ever took, older than an hour. */
    public function sweepUploads(): void
    {
        $this->run('DELETE FROM app_uploads WHERE file_id IS NULL AND created_at < ?', [now_ms() - self::HOUR]);
    }

    /** Forget every file, session and count. The document is emptied by saving an empty one. */
    public function clearFilesAndSessions(): void
    {
        // TRUNCATE is refused on a table another table points to; DELETE is not
        $this->run('DELETE FROM app_file_chunks');
        $this->run('DELETE FROM app_uploads');
        $this->run('DELETE FROM app_sessions');
        $this->run('DELETE FROM app_rate');
    }
}
