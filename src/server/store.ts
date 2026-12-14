// Where the server keeps things. Three stores implement this: PostgreSQL, MySQL/MariaDB (for hosts
// such as cPanel that offer only that), and a folder of files (running on your own machine, and the tests). Nothing above this file knows which.
//
// The clinic's data is one document with a version number. A change is saved only if the version
// is still the one that was read; otherwise the caller reads again and repeats the work, so two
// people saving at the same moment cannot overwrite each other.

export interface Upload {
  ownerId: string;
  name: string;
  mime: string;
  /** bytes received so far */
  size: number;
  /** pieces received so far */
  parts: number;
  /** set once an action has taken the upload as one of the clinic's files */
  fileId: string | null;
}

export interface Store {
  kind: "postgres" | "mysql" | "folder";

  /** The data, unless the caller already has this version of it (then `json` is null). */
  loadDoc(haveVersion?: number): Promise<{ version: number; json: string | null }>;
  /** Save over `expectedVersion`. False means someone else saved first. */
  saveDoc(json: string, expectedVersion: number): Promise<boolean>;
  version(): Promise<number>;

  createSession(tokenHash: string, userId: string, expiresAt: Date): Promise<void>;
  sessionUser(tokenHash: string): Promise<string | null>;
  deleteSession(tokenHash: string): Promise<void>;

  /** Count one more event under `key`; the count starts again after `windowSeconds`. */
  hit(key: string, windowSeconds: number): Promise<number>;

  /** Store one piece of an upload. False when the upload belongs to someone else or has already become a file. */
  putChunk(uploadId: string, part: number, data: Uint8Array, meta: { ownerId: string; name: string; mime: string }): Promise<boolean>;
  getUpload(uploadId: string): Promise<Upload | null>;
  /**
   * Make an upload the contents of the clinic's file `fileId` (null: of no file again). It happens
   * only if the upload is currently the contents of `from`; false means it was something else.
   */
  claimUpload(uploadId: string, fileId: string | null, from: string | null): Promise<boolean>;
  fileParts(fileId: string): Promise<number>;
  fileChunk(fileId: string, part: number): Promise<Uint8Array | null>;
  deleteFile(fileId: string): Promise<void>;
  /** Remove uploads that no action ever took, older than an hour. (An action takes an upload within seconds.) */
  sweepUploads(): Promise<void>;

  /** Forget every file and every session. The document is emptied by saving an empty one. */
  clearFilesAndSessions(): Promise<void>;
}

/** The connection string of the clinic's database, under the names hosting providers give it: postgres://… or mysql://… */
export const databaseUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
/** A folder to keep the data in instead of a database: for running on your own machine. */
export const dataFolder = () => process.env.DATA_DIR || "";

/** Whether this deployment keeps data on the server at all. Without it the app is the browser-only demo. */
export const hasStore = () => Boolean(databaseUrl() || dataFolder());

// One store per server process. It hangs off globalThis so that reloading code while developing
// does not open a second pool of database connections.
const holder = globalThis as unknown as { __clinicStore?: Promise<Store> };

export function getStore(): Promise<Store> {
  holder.__clinicStore ??= (async () => {
    const url = databaseUrl();
    // only the driver that is needed is loaded
    if (url && /^(mysql2?|mariadb):\/\//i.test(url)) return (await import("./store-mysql")).openMysql(url);
    if (url) return (await import("./store-postgres")).openPostgres(url);
    if (dataFolder()) return (await import("./store-folder")).openFolder(dataFolder());
    throw new Error("No data store is configured (set DATABASE_URL, or DATA_DIR for local work).");
  })();
  holder.__clinicStore.catch(() => {
    // a failed start must not be remembered: the next request tries again
    holder.__clinicStore = undefined;
  });
  return holder.__clinicStore;
}
