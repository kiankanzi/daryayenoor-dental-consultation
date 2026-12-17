// Starts the built app on a free port, the way a host would run it, and stops it again.
//   node: `next start`, the Node.js server (npm run build)
//   php:  the PHP package (npm run build:php) under PHP's own web server, standing in for Apache
const fs = require("fs");
const net = require("net");
const path = require("path");
const { spawn } = require("child_process");

const root = path.join(__dirname, "..", "..");
const site = path.join(root, "dist", "public_html");
const freePort = () => new Promise((done) => { const s = net.createServer().listen(0, () => { const { port } = s.address(); s.close(() => done(port)); }); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * `settings` are the environment variables that decide what the app is: none for the browser-only
 * demo, DATA_DIR or DATABASE_URL for a server, SMSIR_* for codes by SMS. `work` receives server.log.
 */
async function startApp(settings, work, kind = process.env.E2E_MODE === "php" ? "php" : "node") {
  const port = await freePort();
  const env = { ...process.env, PORT: String(port) };
  // nothing of the developer's own may leak in
  for (const k of Object.keys(env)) if (/^(DATABASE_URL|POSTGRES_URL|DATA_DIR|SMSIR_|ADMIN_MOBILE|SWEEP_EVERY_SECONDS|DB_|CLINIC_CONFIG|TRUST_PROXY)/.test(k)) delete env[k];
  Object.assign(env, settings);
  const logFile = path.join(work, "server.log");
  const log = fs.openSync(logFile, "a");
  let child, base;
  if (kind === "php") {
    // several workers, as Apache would have: the pages ask for changes while other requests run
    Object.assign(env, { PHP_CLI_SERVER_WORKERS: "8", CLINIC_CONFIG: path.join(work, "no-config.php") });
    // in a process group of its own: its workers do not stop with it, so the whole group is stopped
    child = spawn("php", ["-S", `127.0.0.1:${port}`, "-t", site, path.join(__dirname, "php-router.php")], { cwd: site, env, stdio: ["ignore", log, log], detached: true });
    base = `http://127.0.0.1:${port}`;
  } else {
    child = spawn(process.execPath, [path.join(root, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(port)], { cwd: root, env, stdio: ["ignore", log, log] });
    base = `http://localhost:${port}`;
  }
  for (let i = 0; ; i++) {
    const up = await fetch(`${base}/api/mode/`).then((r) => r.ok, () => false);
    if (up) break;
    if (i > 100 || child.exitCode !== null) throw new Error(`The app did not start. See ${logFile}`);
    await wait(200);
  }
  const stop = () => new Promise((done) => {
    if (child.exitCode !== null || child.signalCode !== null) return done();
    child.on("exit", done);
    if (kind !== "php") return child.kill();
    const group = (signal) => { try { process.kill(-child.pid, signal); } catch { /* already gone */ } };
    group("SIGTERM");
    setTimeout(() => group("SIGKILL"), 3000).unref();
  });
  return { base, logFile, stop };
}

module.exports = { root, site, startApp };
