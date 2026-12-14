import { createHash } from "node:crypto";
import { createPool, type PoolConnection, type ResultSetHeader, type RowDataPacket } from "mysql2/promise";
import type { Store, Upload } from "./store";

// The clinic's data in MySQL or MariaDB: the same tables as in PostgreSQL, for hosts (cPanel and
// the like) that offer only these. Tested on MySQL 8.0 and MariaDB 10.11.
//
// Times are kept as milliseconds since 1970 and compared with the app's own clock, so the database's
// time zone setting does not matter. Text is utf8mb4 with binary comparison: ids and hashes compare
// exactly, letter case included.
//
// One limit to know: the database refuses a single statement larger than its `max_allowed_packet`.
// A file piece is 2 MB; the clinic's document is saved whole, so it must stay below that size too.

const TABLE = "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin";
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS app_state (id INT PRIMARY KEY, version BIGINT NOT NULL, data LONGTEXT NOT NULL) ${TABLE}`,
  `INSERT INTO app_state (id, version, data) VALUES (1, 0, '') ON DUPLICATE KEY UPDATE id = id`,
  `CREATE TABLE IF NOT EXISTS app_sessions (token_hash VARCHAR(191) PRIMARY KEY, user_id VARCHAR(191) NOT NULL, expires_at BIGINT NOT NULL, created_at BIGINT NOT NULL, KEY app_sessions_expiry (expires_at)) ${TABLE}`,
  `CREATE TABLE IF NOT EXISTS app_rate (key_hash CHAR(64) PRIMARY KEY, count INT NOT NULL, resets_at BIGINT NOT NULL) ${TABLE}`,
  `CREATE TABLE IF NOT EXISTS app_uploads (id VARCHAR(191) PRIMARY KEY, owner_id VARCHAR(191) NOT NULL, name TEXT NOT NULL, mime VARCHAR(255) NOT NULL, file_id VARCHAR(191) NULL, created_at BIGINT NOT NULL, KEY app_uploads_file (file_id)) ${TABLE}`,
  `CREATE TABLE IF NOT EXISTS app_file_chunks (upload_id VARCHAR(191) NOT NULL, part INT NOT NULL, data MEDIUMBLOB NOT NULL, PRIMARY KEY (upload_id, part), CONSTRAINT app_file_chunks_upload FOREIGN KEY (upload_id) REFERENCES app_uploads (id) ON DELETE CASCADE) ${TABLE}`,
];

const HOUR = 3_600_000;
/** The counters are keyed by a fingerprint, so a key of any length or alphabet fits the column. */
const rateKey = (key: string) => createHash("sha256").update(key).digest("hex");

/** The database runs on the same machine (as on a cPanel host): nothing travels over a network. */
function onThisMachine(url: string): boolean {
  try {
    return ["localhost", "127.0.0.1", "[::1]", "::1"].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

export async function openMysql(connectionString: string): Promise<Store> {
  const uri = connectionString.replace(/^(mysql2|mariadb):/i, "mysql:");
  const pool = createPool({
    uri,
    // MySQL 8's way of checking passwords asks for the server's key when the connection is not
    // encrypted. Over a network that key could be swapped by someone in between, so the driver
    // refuses; on the same machine there is no one in between.
    ...(onThisMachine(uri) ? { allowPublicKeyRetrieval: true } : {}),
    // shared hosts allow each database user only a few connections, and may run several copies of the app
    connectionLimit: 3,
    maxIdle: 1,
    idleTimeout: 10_000,
    connectTimeout: 10_000,
    enableKeepAlive: true,
    charset: "UTF8MB4_BIN",
  });

  // The lock keeps two copies of the server that start at the same moment from creating the tables at once.
  const setup = await pool.getConnection();
  try {
    await setup.query("SELECT GET_LOCK('clinic_schema', 30)");
    for (const statement of SCHEMA) await setup.query(statement);
  } finally {
    await setup.query("SELECT RELEASE_LOCK('clinic_schema')").catch(() => {});
    setup.release();
  }

  const rows = async <R>(sql: string, values: unknown[] = []) => (await pool.query<RowDataPacket[]>(sql, values))[0] as unknown as R[];
  const run = async (sql: string, values: unknown[] = []) => (await pool.query<ResultSetHeader>(sql, values))[0];
  /** Several statements that must happen together, on one connection. */
  async function together<T>(work: (c: PoolConnection) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      const c = await pool.getConnection();
      try {
        await c.beginTransaction();
        const result = await work(c);
        await c.commit();
        return result;
      } catch (e) {
        await c.rollback().catch(() => {});
        // two requests at the same moment can hold each other up; the database then undoes one of
        // them (a "deadlock"), which simply tries again
        if (attempt < 4 && (e as { errno?: number }).errno === 1213) continue;
        throw e;
      } finally {
        c.release();
      }
    }
  }

  return {
    kind: "mysql",

    async loadDoc(haveVersion) {
      const [r] = await rows<{ version: string | number; data: string | null }>("SELECT version, CASE WHEN version = ? THEN NULL ELSE data END AS data FROM app_state WHERE id = 1", [haveVersion ?? -1]);
      return { version: Number(r.version), json: r.data };
    },
    async saveDoc(json, expectedVersion) {
      // sent as it is (a prepared statement), not spelled out inside the SQL, which would make it larger
      const [res] = await pool.execute<ResultSetHeader>("UPDATE app_state SET data = ?, version = version + 1 WHERE id = 1 AND version = ?", [json, expectedVersion]);
      return res.affectedRows === 1;
    },
    async version() {
      const [r] = await rows<{ version: string | number }>("SELECT version FROM app_state WHERE id = 1");
      return Number(r.version);
    },

    async createSession(tokenHash, userId, expiresAt) {
      const now = Date.now();
      await run("INSERT INTO app_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)", [tokenHash, userId, expiresAt.getTime(), now]);
      await run("DELETE FROM app_sessions WHERE expires_at < ?", [now]);
    },
    async sessionUser(tokenHash) {
      const [r] = await rows<{ user_id: string }>("SELECT user_id FROM app_sessions WHERE token_hash = ? AND expires_at > ?", [tokenHash, Date.now()]);
      return r?.user_id ?? null;
    },
    async deleteSession(tokenHash) {
      await run("DELETE FROM app_sessions WHERE token_hash = ?", [tokenHash]);
    },

    async hit(key, windowSeconds) {
      const k = rateKey(key);
      return together(async (c) => {
        const now = Date.now();
        const next = now + windowSeconds * 1000;
        // the row stays locked until the end, so two requests at once count as two
        await c.query(
          `INSERT INTO app_rate (key_hash, count, resets_at) VALUES (?, 1, ?)
           ON DUPLICATE KEY UPDATE count = IF(resets_at < ?, 1, count + 1), resets_at = IF(resets_at < ?, ?, resets_at)`,
          [k, next, now, now, next],
        );
        const [[r]] = await c.query<RowDataPacket[]>("SELECT count FROM app_rate WHERE key_hash = ?", [k]);
        return Number(r.count);
      });
    },

    async putChunk(uploadId, part, data, meta) {
      await run("INSERT INTO app_uploads (id, owner_id, name, mime, created_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = id", [uploadId, meta.ownerId, meta.name, meta.mime, Date.now()]);
      return together(async (c) => {
        // only into an upload that is this person's and has not yet become a file; the lock holds
        // off a claim of the upload until this piece is in
        const [found] = await c.query<RowDataPacket[]>("SELECT 1 FROM app_uploads WHERE id = ? AND owner_id = ? AND file_id IS NULL FOR UPDATE", [uploadId, meta.ownerId]);
        if (found.length === 0) return false;
        await c.query("DELETE FROM app_file_chunks WHERE upload_id = ? AND part = ?", [uploadId, part]);
        // sent as bytes; spelled out inside the SQL it would take twice the size
        await c.execute("INSERT INTO app_file_chunks (upload_id, part, data) VALUES (?, ?, ?)", [uploadId, part, Buffer.from(data)]);
        return true;
      });
    },
    async getUpload(uploadId) {
      const [r] = await rows<{ owner_id: string; name: string; mime: string; file_id: string | null; size: string | number; parts: string | number }>(
        `SELECT u.owner_id, u.name, u.mime, u.file_id, COALESCE(SUM(LENGTH(c.data)), 0) AS size, COUNT(c.part) AS parts
         FROM app_uploads u LEFT JOIN app_file_chunks c ON c.upload_id = u.id WHERE u.id = ?
         GROUP BY u.id, u.owner_id, u.name, u.mime, u.file_id`,
        [uploadId],
      );
      return r ? ({ ownerId: r.owner_id, name: r.name, mime: r.mime, fileId: r.file_id, size: Number(r.size), parts: Number(r.parts) } satisfies Upload) : null;
    },
    async claimUpload(uploadId, fileId, from) {
      const res = await run("UPDATE app_uploads SET file_id = ? WHERE id = ? AND file_id <=> ?", [fileId, uploadId, from]);
      return res.affectedRows === 1;
    },
    async fileParts(fileId) {
      const [r] = await rows<{ parts: string | number }>("SELECT COUNT(c.part) AS parts FROM app_uploads u JOIN app_file_chunks c ON c.upload_id = u.id WHERE u.file_id = ?", [fileId]);
      return Number(r.parts);
    },
    async fileChunk(fileId, part) {
      const [r] = await rows<{ data: Buffer }>("SELECT c.data FROM app_uploads u JOIN app_file_chunks c ON c.upload_id = u.id WHERE u.file_id = ? AND c.part = ?", [fileId, part]);
      return r?.data ?? null;
    },
    async deleteFile(fileId) {
      await run("DELETE FROM app_uploads WHERE file_id = ?", [fileId]);
    },
    async sweepUploads() {
      await run("DELETE FROM app_uploads WHERE file_id IS NULL AND created_at < ?", [Date.now() - HOUR]);
    },

    async clearFilesAndSessions() {
      // TRUNCATE is refused on a table another table points to; DELETE is not
      await run("DELETE FROM app_file_chunks");
      await run("DELETE FROM app_uploads");
      await run("DELETE FROM app_sessions");
      await run("DELETE FROM app_rate");
    },
  };
}
