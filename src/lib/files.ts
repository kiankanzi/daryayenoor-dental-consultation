// Demo storage for uploaded files. localStorage is too small for photos and X-rays,
// so the file contents go to IndexedDB and only their details are kept with the other demo data.

const DB_NAME = "daryayenoor-demo-files";
const STORE = "files";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = work(tx.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        tx.oncomplete = () => db.close();
      }),
  );
}

export const putBlob = (id: string, blob: Blob) => run("readwrite", (s) => s.put(blob, id));
export const getBlob = (id: string) => run<Blob | undefined>("readonly", (s) => s.get(id));
export const deleteBlob = (id: string) => run("readwrite", (s) => s.delete(id));
export const clearBlobs = () => run("readwrite", (s) => s.clear());
