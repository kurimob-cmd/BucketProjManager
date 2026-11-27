// Client bundle (standalone build).
//
// Bundles src/main.tsx with Bun.build + bun-plugin-tailwind (which
// compiles the Tailwind v4 stylesheet imported by main.tsx), then
// writes dist/index.html from index.html, pointing it at the emitted
// JS/CSS files instead of the TypeScript entry.

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import tailwindPlugin from "bun-plugin-tailwind";

const clientDir = import.meta.dir;
const outdir = path.join(clientDir, "dist");

const result = await Bun.build({
  entrypoints: [path.join(clientDir, "src/main.tsx")],
  outdir,
  target: "browser",
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [tailwindPlugin],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

const jsFile = result.outputs.find((o) => o.path.endsWith(".js"));
const cssFile = result.outputs.find((o) => o.path.endsWith(".css"));
if (!jsFile) {
  console.error("build produced no JS bundle");
  process.exit(1);
}
const jsName = path.basename(jsFile.path);
const cssName = cssFile ? path.basename(cssFile.path) : null;

let html = readFileSync(path.join(clientDir, "index.html"), "utf8");
html = html.replace(
  /<script src="\.\/src\/main\.tsx" type="module"><\/script>/,
  [
    cssName ? `<link rel="stylesheet" href="./${cssName}" />` : "",
    `<script src="./${jsName}" type="module"></script>`,
  ]
    .filter(Boolean)
    .join("\n    "),
);
writeFileSync(path.join(outdir, "index.html"), html);
console.log(`Built client: ${jsName}${cssName ? ` + ${cssName}` : ""} -> dist/index.html`);
