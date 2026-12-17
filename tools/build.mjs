// Builds dist/index.html: one self-contained file with all scripts, the
// stylesheet, the optimizer worker and every image inlined. It runs from a
// web server (GitHub Pages) and straight from disk (double-click), offline.
//
// Usage: node tools/build.mjs [--out dist]

import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, extname, posix } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : "dist");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

/**
 * Bundles an ES module graph into one classic script. Every module keeps its
 * own scope; imports become reads from the imported module's export object.
 */
function bundle(entry) {
  const order = [];
  const seen = new Map();
  const idOf = (file) => seen.get(file).id;

  function visit(file) {
    if (seen.has(file)) return;
    const record = { id: `__m${seen.size}`, file, code: readFileSync(file, "utf8") };
    seen.set(file, record);
    const deps = [...record.code.matchAll(/^import\s+[^;]*?from\s+["']([^"']+)["'];?/gm)].map((m) => resolve(dirname(file), m[1]));
    deps.forEach(visit);
    order.push(record);
  }
  visit(resolve(root, entry));

  const parts = order.map((rec) => {
    let code = rec.code;
    code = code.replace(/^import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["'];?/gm, (_, names, from) => {
      const target = idOf(resolve(dirname(rec.file), from));
      const list = names
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => s.replace(/^(\w+)\s+as\s+(\w+)$/, "$1: $2"));
      return `const { ${list.join(", ")} } = ${target};`;
    });
    if (/^import\s/m.test(code)) throw new Error(`Unsupported import form in ${relative(root, rec.file)}`);
    const exported = [];
    code = code.replace(/^export\s+(async\s+function|function|const|let|class)\s+(\w+)/gm, (_, kind, name) => {
      exported.push(name);
      return `${kind} ${name}`;
    });
    if (/^export\s/m.test(code)) throw new Error(`Unsupported export form in ${relative(root, rec.file)}`);
    return `// ${posix.normalize(relative(root, rec.file).replaceAll("\\", "/"))}\nconst ${rec.id} = (() => {\n${code}\nreturn { ${exported.join(", ")} };\n})();`;
  });
  return `"use strict";\n${parts.join("\n\n")}\n`;
}

const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".svg": "image/svg+xml" };
function assetMap() {
  const map = {};
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (MIME[extname(name).toLowerCase()]) {
        const key = relative(root, full).replaceAll("\\", "/");
        map[key] = `data:${MIME[extname(name).toLowerCase()]};base64,${readFileSync(full).toString("base64")}`;
      }
    }
  };
  walk(join(root, "assets"));
  return map;
}

const scriptSafe = (code) => code.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");

const assets = assetMap();
// Scripts look up portraits and icons by path; page-only images (the
// background) are inlined where the page uses them and nowhere else.
const scriptAssets = Object.fromEntries(
  Object.entries(assets).filter(([path]) => !path.startsWith("assets/backgrounds/") && !path.startsWith("assets/ui/"))
);
let html = readFileSync(join(root, "index.html"), "utf8");
const css = readFileSync(join(root, "styles/app.css"), "utf8");
const app = bundle("src/app/main.js");
const worker = bundle("src/app/worker.js");

// The stylesheet lives in styles/, so its asset URLs start with ../assets/.
const inlineCss = css.replace(/url\((["']?)\.\.\/(assets\/[^"')]+)\1\)/g, (m, q, path) => {
  if (!assets[path]) throw new Error(`Missing asset ${path} in styles/app.css`);
  return `url("${assets[path]}")`;
});
html = html.replace(/<link rel="stylesheet" href="styles\/app\.css">/, () => `<style>\n${inlineCss}</style>`);
html = html.replace(/(src|href)="(assets\/[^"]+)"/g, (m, attr, path) => {
  if (!assets[path]) throw new Error(`Missing asset ${path}`);
  return `${attr}="${assets[path]}"`;
});
html = html.replace(
  /<script type="module" src="src\/app\/main\.js"><\/script>/,
  () =>
    `<script type="text/plain" id="worker-source">${scriptSafe(worker)}</script>\n` +
    `<script>window.__ASSETS__ = ${JSON.stringify(scriptAssets)};</script>\n` +
    `<script>\n${scriptSafe(app)}</script>`
);
html = html.replace("<head>", `<head>\n<!-- Ancestral Ruins Simulator ${pkg.version}. Built file; edit the sources instead. -->`);
if (/type="module"|styles\/app\.css|src="assets\//.test(html)) throw new Error("Build left an external reference behind");

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "index.html"), html);
console.log(`${relative(root, join(outDir, "index.html"))}: ${(Buffer.byteLength(html) / 1024).toFixed(0)} KiB, version ${pkg.version}`);
