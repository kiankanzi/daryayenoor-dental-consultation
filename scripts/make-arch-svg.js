// Redraws public/arch.svg, the line drawing of the dental arches on the sign-in screen, from the
// chart's own geometry (src/lib/chart-geometry.ts). The drawing is a file so that the sign-in page
// does not have to carry the chart's code. Run from the project folder: node scripts/make-arch-svg.js
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const out = fs.mkdtempSync(path.join(os.tmpdir(), "arch-"));
execFileSync("npx", ["tsc", "src/lib/chart-geometry.ts", "--outDir", out, "--module", "commonjs", "--target", "es2022", "--skipLibCheck"], { stdio: "inherit" });
const { layoutOcclusal, occlusalFissures, occlusalOutline } = require(path.join(out, "chart-geometry.js"));

// the drawing's colour: the clinic's mauve (brand-400)
const STROKE = "#A58BB6";
const round = (d) => d.replace(/-?\d+\.\d+/g, (n) => String(Math.round(parseFloat(n) * 10) / 10));
const num = (n) => String(Math.round(n * 1000) / 1000);
const layout = layoutOcclusal("permanent");
// drawn from the front teeth outwards on both arches
const order = [...layout.items].sort((a, b) => a.tooth.pos - b.tooth.pos);
const teeth = order
  .map((it, i) => {
    const delay = `animation-delay:${i * 28}ms`;
    const m = [it.ux, it.uy, it.vx, it.vy, it.cx, it.cy].map(num).join(" ");
    return (
      `<g transform="matrix(${m})">` +
      `<path d="${round(occlusalOutline(it.tooth, it.w, it.d))}" stroke-width="1.1" pathLength="1" style="${delay}"/>` +
      `<path d="${round(occlusalFissures(it.tooth, it.w, it.d))}" stroke-width=".7" opacity=".55" stroke-linecap="round" pathLength="1" style="${delay}"/>` +
      `</g>`
    );
  })
  .join("");
const style =
  "path{stroke-dasharray:1;stroke-dashoffset:1;animation:d 1.1s cubic-bezier(.23,1,.32,1) forwards}" +
  "@keyframes d{to{stroke-dashoffset:0}}" +
  "@media (prefers-reduced-motion:reduce){path{animation:none;stroke-dashoffset:0}}";
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${layout.width} ${layout.height}" fill="none" stroke="${STROKE}"><style>${style}</style>${teeth}</svg>\n`;
fs.writeFileSync("public/arch.svg", svg);
fs.rmSync(out, { recursive: true, force: true });
console.log(`public/arch.svg: ${svg.length} bytes`);
