// Builds the clinic for a PHP + MySQL host (cPanel): `npm run build:php`.
//
// The result is dist/public_html: the pages as plain files, the PHP server under api/, and the
// .htaccess rules. Its contents go into the host's public_html folder (or a subdomain's folder).
// dist/clinic-config.example.php is the settings file, to fill in and put one folder above
// public_html as clinic-config.php. dist/daryayenoor-site.zip holds the same, for uploading in one go.
//
// To serve the app under a sub-path (example.com/consult), set NEXT_PUBLIC_BASE_PATH=/consult first.
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const run = (cmd, args, env = {}) => execFileSync(cmd, args, { cwd: root, stdio: "inherit", env: { ...process.env, ...env } });

console.log("1/3  the PHP server's fixed lists, from the TypeScript code");
run(process.execPath, ["scripts/export-php-data.js"]);

console.log("2/3  the pages, as plain files");
// With output: "export", distDir (.next-static) only names where the finished pages go: Next.js still
// works in .next, where the Node server's own build lives. That build is set aside and put back.
const pages = path.join(root, ".next-static");
const nodeBuild = path.join(root, ".next");
const keep = path.join(root, ".next-node-kept");
fs.rmSync(pages, { recursive: true, force: true });
fs.rmSync(keep, { recursive: true, force: true });
if (fs.existsSync(nodeBuild)) fs.renameSync(nodeBuild, keep);
try {
  run(process.execPath, [path.join(root, "node_modules", "next", "dist", "bin", "next"), "build"], { STATIC_EXPORT: "1" });
} finally {
  fs.rmSync(nodeBuild, { recursive: true, force: true });
  if (fs.existsSync(keep)) fs.renameSync(keep, nodeBuild);
}

console.log("3/3  the package");
const dist = path.join(root, "dist");
const site = path.join(dist, "public_html");
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(site, { recursive: true });
fs.cpSync(pages, site, { recursive: true });
fs.rmSync(path.join(site, ".nojekyll"), { force: true });
fs.cpSync(path.join(root, "php", "api"), path.join(site, "api"), { recursive: true });
fs.writeFileSync(path.join(site, ".htaccess"), fs.readFileSync(path.join(root, "php", "site.htaccess"), "utf8").replaceAll("__BASE__", base));
fs.copyFileSync(path.join(root, "php", "next-static.htaccess"), path.join(site, "_next", "static", ".htaccess"));
fs.copyFileSync(path.join(root, "php", "config.example.php"), path.join(dist, "clinic-config.example.php"));
// which version this is, for whoever uploads it (beside public_html, not in it)
let commit = process.env.GITHUB_SHA || "";
try { commit = commit || execFileSync("git", ["rev-parse", "HEAD"], { cwd: root }).toString().trim(); } catch { /* not a git checkout */ }
fs.writeFileSync(path.join(dist, "BUILD.txt"), `Daryayenoor online consultation, package for a PHP and MySQL host\nBuilt: ${new Date().toISOString()}\nCommit: ${commit || "unknown"}\nHow to put it on the host: docs/HOSTING.md, "Putting it on the host"\n`);
// a settings file must never be part of what is uploaded into public_html
for (const stray of ["config.php"]) fs.rmSync(path.join(site, "api", "_lib", stray), { force: true });

try {
  execFileSync("zip", ["-qr", path.join(dist, "daryayenoor-site.zip"), "public_html", "clinic-config.example.php", "BUILD.txt"], { cwd: dist, stdio: "inherit" });
  console.log(`\nReady: dist/public_html (and dist/daryayenoor-site.zip). See docs/HOSTING.md, "Putting it on the host".`);
} catch {
  console.log(`\nReady: dist/public_html. (No zip was made: the zip command is not installed here.) See docs/HOSTING.md.`);
}
