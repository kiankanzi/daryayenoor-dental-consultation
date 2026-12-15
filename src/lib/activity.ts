// How many things the app is waiting for right now: what the loading bar along the top shows.

export const BUSY_CHANGED = "clinic-busy";
let busy = 0;

const tell = () => {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(BUSY_CHANGED, { detail: busy }));
};

/** Count `work` as waiting until it settles. */
export function track<T>(work: Promise<T>): Promise<T> {
  busy++;
  tell();
  return work.finally(() => {
    busy--;
    tell();
  });
}

export const busyCount = () => busy;
