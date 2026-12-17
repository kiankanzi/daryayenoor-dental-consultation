// How the flows reach the stored data, wherever the app under test keeps it.
//   demo      in the browser's own storage (no server behind the pages)
//   folder    on the server, in a folder (DATA_DIR)
//   postgres  on the server, in PostgreSQL (DATABASE_URL)
//   mysql     on the server, in MySQL or MariaDB (DATABASE_URL)
const fs = require('fs');
const path = require('path');

const MODE = process.env.E2E_MODE || 'demo';
const KEY = 'daryayenoor-demo-v3';
const ADMIN = '09124873561';
const SERVER = MODE !== 'demo';

/** Read the clinic's document straight from the database, change it, and save it as a new version. */
async function editDatabase(change) {
  if (MODE === 'mysql') {
    const mysql = require('mysql2/promise');
    const db = await mysql.createConnection(process.env.DATABASE_URL);
    try {
      const [rows] = await db.query('SELECT data FROM app_state WHERE id = 1');
      const [data, r] = change(rows[0].data);
      await db.query('UPDATE app_state SET data = ?, version = version + 1 WHERE id = 1', [data]);
      return r;
    } finally { await db.end(); }
  }
  const { Client } = require('pg');
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const { rows } = await db.query('select data from app_state where id = 1');
    const [data, r] = change(rows[0].data);
    await db.query('update app_state set data = $1, version = version + 1 where id = 1', [data]);
    return r;
  } finally { await db.end(); }
}

/** One call to the server's actions from the test itself. `jar` carries the session cookie between calls. */
async function rpc(base, fn, args = [], jar = {}) {
  const res = await fetch(`${base}/api/rpc/`, { method: 'POST', headers: { 'content-type': 'application/json', ...(jar.cookie ? { cookie: jar.cookie } : {}) }, body: JSON.stringify({ fn, args }) });
  const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  for (const c of set) if (c.startsWith('clinic_session=')) jar.cookie = c.split(';')[0];
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
}

/** Sign in from the test itself (codes are on the screen in the tests). */
async function signIn(base, mobile) {
  const jar = {};
  const sent = await rpc(base, 'requestOtp', [mobile], jar);
  if (!sent.result) throw new Error(`no login code for ${mobile}: ${sent.error}`);
  const done = await rpc(base, 'verifyOtp', [mobile, sent.result.demoCode], jar);
  if (!done.result) throw new Error(`could not sign in as ${mobile}: ${done.error}`);
  return jar;
}

/** Start from the clinic's first state. A fresh browser is enough for the demo; a server has to be wiped. */
async function fresh(base) {
  if (!SERVER) return;
  const jar = await signIn(base, ADMIN);
  const wiped = await rpc(base, 'resetDemo', [], jar);
  if (wiped.status !== 200) throw new Error(`could not wipe the server's data: ${wiped.error}`);
}

/**
 * Change the stored data directly, the way time passing would: `source` is the body of a function
 * of (d, a) where d is the clinic's data. Screens notice within a few seconds.
 */
async function patch(page, source, arg) {
  const apply = (json) => { const d = JSON.parse(json); const r = new Function('d', 'a', source)(d, arg); return [JSON.stringify(d), r]; };
  if (MODE === 'demo') return page.evaluate(([k, f, a]) => { const d = JSON.parse(localStorage.getItem(k)); const r = new Function('d', 'a', f)(d, a); localStorage.setItem(k, JSON.stringify(d)); window.dispatchEvent(new Event('storage')); return r; }, [KEY, source, arg]);
  if (MODE === 'folder') {
    const file = path.join(process.env.DATA_DIR, 'state.json');
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    const [data, r] = apply(state.data);
    fs.writeFileSync(file, JSON.stringify({ version: state.version + 1, data }));
    return r;
  }
  return editDatabase(apply);
}

/** The session ends somewhere else: another tab signs out, or the clinic's server forgets it. */
async function endSessionElsewhere(page, base) {
  if (MODE === 'demo') return page.evaluate((k) => { const d = JSON.parse(localStorage.getItem(k)); d.sessionUserId = null; localStorage.setItem(k, JSON.stringify(d)); window.dispatchEvent(new Event('storage')); }, KEY);
  const cookie = (await page.context().cookies()).find((c) => c.name === 'clinic_session');
  // signing out with a copy of the cookie: the browser still holds its own, now worthless
  await rpc(base, 'logout', [], { cookie: `clinic_session=${cookie.value}` });
}

/** A patient's first visit opens a walkthrough over the page; flows that are not about it pass it by. */
async function dismissTours(page) {
  await page.addLocatorHandler(page.locator('[data-tour-skip]'), async () => {
    await page.locator('[data-tour-skip]').click();
  });
}

module.exports = { MODE, SERVER, ADMIN, rpc, signIn, fresh, patch, endSessionElsewhere, dismissTours };
