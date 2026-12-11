// Runs every end-to-end flow against the built site, at desktop and phone size.
//   npm run build && npm run test:e2e
// Needs Playwright with Chromium: npm install --no-save playwright && npx playwright install chromium
// Screenshots of every step are written to a temporary folder, printed at the end.
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const root = path.join(__dirname, "..", "..", "out");
const FLOWS = ["doctor-flow", "admin-flow", "messages-flow", "appointments-flow"];
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain" };

if (!fs.existsSync(path.join(root, "index.html"))) {
  console.error("The built site is missing. Run `npm run build` first.");
  process.exit(1);
}

const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(new URL(req.url, "http://localhost").pathname));
  if (!file.startsWith(root)) return res.writeHead(403).end();
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!fs.existsSync(file)) return res.writeHead(404).end("not found");
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});

server.listen(0, async () => {
  const base = `http://localhost:${server.address().port}`;
  const shots = fs.mkdtempSync(path.join(os.tmpdir(), "daryayenoor-e2e-"));
  const only = process.argv.slice(2);
  const failed = [];
  for (const flow of FLOWS.filter((f) => only.length === 0 || only.includes(f))) {
    const dir = path.join(shots, flow);
    fs.mkdirSync(dir);
    console.log(`\n== ${flow}`);
    const code = await new Promise((done) => spawn(process.execPath, [path.join(__dirname, `${flow}.js`), dir], { stdio: "inherit", env: { ...process.env, BASE_URL: base } }).on("exit", done));
    if (code !== 0) failed.push(flow);
  }
  server.close();
  console.log(`\nScreenshots: ${shots}`);
  console.log(failed.length ? `FAILED: ${failed.join(", ")}` : "All flows passed.");
  process.exit(failed.length ? 1 : 0);
});
