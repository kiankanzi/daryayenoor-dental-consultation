import { Pool } from "pg";
import type { Store, Upload } from "./store";

// The clinic's data in PostgreSQL.
//
// Tables are created on first use, so connecting a database is the only set-up step.
//   app_state        the clinic's document and its version (one row)
//   app_sessions     who is signed in, by the hash of the token in their cookie
//   app_rate         counters behind the limits on login codes
//   app_uploads      a file's details while and after it is uploaded
//   app_file_chunks  the file's contents, in pieces

// The lock keeps two copies of the server that start at the same moment from creating the tables at once.
const SCHEMA = `
begin;
select pg_advisory_xact_lock(726201105);
create table if not exists app_state (id int primary key, version bigint not null, data text not null);
insert into app_state (id, version, data) values (1, 0, '') on conflict (id) do nothing;
create table if not exists app_sessions (token_hash text primary key, user_id text not null, expires_at timestamptz not null, created_at timestamptz not null default now());
create table if not exists app_rate (key text primary key, count int not null, resets_at timestamptz not null);
create table if not exists app_uploads (id text primary key, owner_id text not null, name text not null, mime text not null, file_id text, created_at timestamptz not null default now());
create index if not exists app_uploads_file on app_uploads (file_id);
create table if not exists app_file_chunks (upload_id text not null references app_uploads (id) on delete cascade, part int not null, data bytea not null, primary key (upload_id, part));
commit;
`;

export async function openPostgres(connectionString: string): Promise<Store> {
  // A serverless function serves few requests at once; a small pool keeps the database's
  // connection limit for the many copies of the function that may be running.
  const pool = new Pool({ connectionString, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
  pool.on("error", () => {
    // an idle connection dropped by the database; the pool opens another when needed
  });
  await pool.query(SCHEMA);
  const q = <R extends Record<string, unknown>>(text: string, values: unknown[] = []) => pool.query<R>(text, values);

  return {
    kind: "postgres",

    async loadDoc(haveVersion) {
      const { rows } = await q<{ version: string; data: string | null }>("select version, case when version = $1 then null else data end as data from app_state where id = 1", [haveVersion ?? -1]);
      return { version: Number(rows[0].version), json: rows[0].data };
    },
    async saveDoc(json, expectedVersion) {
      const res = await q("update app_state set data = $1, version = version + 1 where id = 1 and version = $2", [json, expectedVersion]);
      return res.rowCount === 1;
    },
    async version() {
      const { rows } = await q<{ version: string }>("select version from app_state where id = 1");
      return Number(rows[0].version);
    },

    async createSession(tokenHash, userId, expiresAt) {
      await q("insert into app_sessions (token_hash, user_id, expires_at) values ($1, $2, $3)", [tokenHash, userId, expiresAt]);
      await q("delete from app_sessions where expires_at < now()");
    },
    async sessionUser(tokenHash) {
      const { rows } = await q<{ user_id: string }>("select user_id from app_sessions where token_hash = $1 and expires_at > now()", [tokenHash]);
      return rows[0]?.user_id ?? null;
    },
    async deleteSession(tokenHash) {
      await q("delete from app_sessions where token_hash = $1", [tokenHash]);
    },

    async hit(key, windowSeconds) {
      const { rows } = await q<{ count: number }>(
        `insert into app_rate (key, count, resets_at) values ($1, 1, now() + make_interval(secs => $2))
         on conflict (key) do update set
           count = case when app_rate.resets_at < now() then 1 else app_rate.count + 1 end,
           resets_at = case when app_rate.resets_at < now() then now() + make_interval(secs => $2) else app_rate.resets_at end
         returning count`,
        [key, windowSeconds],
      );
      return rows[0].count;
    },

    async putChunk(uploadId, part, data, meta) {
      await q("insert into app_uploads (id, owner_id, name, mime) values ($1, $2, $3, $4) on conflict (id) do nothing", [uploadId, meta.ownerId, meta.name, meta.mime]);
      // only into an upload that is this person's and has not yet become a file
      const res = await q(
        `insert into app_file_chunks (upload_id, part, data)
         select $1, $2, $3 where exists (select 1 from app_uploads where id = $1 and owner_id = $4 and file_id is null)
         on conflict (upload_id, part) do update set data = excluded.data`,
        [uploadId, part, Buffer.from(data), meta.ownerId],
      );
      return res.rowCount === 1;
    },
    async getUpload(uploadId) {
      const { rows } = await q<{ owner_id: string; name: string; mime: string; file_id: string | null; size: string; parts: string }>(
        `select u.owner_id, u.name, u.mime, u.file_id, coalesce(sum(length(c.data)), 0) as size, count(c.part) as parts
         from app_uploads u left join app_file_chunks c on c.upload_id = u.id where u.id = $1 group by u.id`,
        [uploadId],
      );
      const r = rows[0];
      return r ? ({ ownerId: r.owner_id, name: r.name, mime: r.mime, fileId: r.file_id, size: Number(r.size), parts: Number(r.parts) } satisfies Upload) : null;
    },
    async claimUpload(uploadId, fileId, from) {
      const res = await q("update app_uploads set file_id = $2 where id = $1 and file_id is not distinct from $3", [uploadId, fileId, from]);
      return res.rowCount === 1;
    },
    async fileParts(fileId) {
      const { rows } = await q<{ parts: string }>("select count(c.part) as parts from app_uploads u join app_file_chunks c on c.upload_id = u.id where u.file_id = $1", [fileId]);
      return Number(rows[0].parts);
    },
    async fileChunk(fileId, part) {
      const { rows } = await q<{ data: Buffer }>("select c.data from app_uploads u join app_file_chunks c on c.upload_id = u.id where u.file_id = $1 and c.part = $2", [fileId, part]);
      return rows[0]?.data ?? null;
    },
    async deleteFile(fileId) {
      await q("delete from app_uploads where file_id = $1", [fileId]);
    },
    async sweepUploads() {
      await q("delete from app_uploads where file_id is null and created_at < now() - interval '1 hour'");
    },

    async clearFilesAndSessions() {
      await q("truncate app_file_chunks, app_uploads, app_sessions, app_rate");
    },
  };
}
