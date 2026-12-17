import { AsyncLocalStorage } from "node:async_hooks";

// What one request has already looked up, so that the calls of a batch do not each ask the database
// again who is signed in and whether the clinic's data has changed.

interface Scope {
  session?: Promise<string | null>;
  doc?: unknown;
  /** text messages were queued by this request and their sending is already arranged */
  delivery?: boolean;
}

const requests = new AsyncLocalStorage<Scope>();

/** Run the handling of one request with its own memory. */
export const inRequest = <T>(work: () => Promise<T>): Promise<T> => requests.run({}, work);

/** The memory of the request being handled, if any. */
export const requestScope = () => requests.getStore();
