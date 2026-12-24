import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, execSync } from 'node:child_process';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const outDir = path.join(root, 'public', 'downloads');
const imgDir = path.join(root, 'src', 'assets', 'images');

fs.mkdirSync(outDir, { recursive: true });

// 1. Ensure fresh production build exists in dist/
console.log('Building production bundle for offline HTML...');
execSync('npm run build', { stdio: 'inherit' });

// 2. Read dist/index.html + assets
let html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');

// Inline CSS files
html = html.replace(/<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']+)["'][^>]*>/gi, (match, href) => {
  if (href.startsWith('http://') || href.startsWith('https://')) {
    // Drop external Google Fonts link from offline single-file HTML so it never hangs offline
    return '';
  }
  const cleanHref = href.replace(/^\//, '');
  const cssPath = path.join(distDir, cleanHref);
  if (fs.existsSync(cssPath)) {
    const css = fs.readFileSync(cssPath, 'utf8').replace(/<\/style>/gi, '<\\/style>');
    return `<style>${css}</style>`;
  }
  return match;
});

// Remove preconnect, manifest, and external icon links for pure offline file:// hygiene
html = html
  .replace(/<link[^>]+rel=["']preconnect["'][^>]*>/gi, '')
  .replace(/<link[^>]+rel=["']manifest["'][^>]*>/gi, '')
  .replace(/<link[^>]+href=["']\/apple-touch-icon\.png["'][^>]*>/gi, '')
  .replace(/<script[^>]+id=["']vite-plugin-pwa:register-sw["'][^>]*><\/script>/gi, '');

// Inline SVG favicon as data URI
const svgIconPath = path.join(root, 'public', 'icon.svg');
if (fs.existsSync(svgIconPath)) {
  const svgB64 = fs.readFileSync(svgIconPath).toString('base64');
  html = html.replace(
    /<link[^>]+rel=["']icon["'][^>]*>/i,
    `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${svgB64}" />`
  );
}

// Prepare base64 map for all 6 character portraits
const imgMap = new Map();
if (fs.existsSync(imgDir)) {
  for (const file of fs.readdirSync(imgDir)) {
    if (/\.(jpe?g|png|webp)$/i.test(file)) {
      const ext = path.extname(file).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const b64 = fs.readFileSync(path.join(imgDir, file)).toString('base64');
      imgMap.set(`/src/assets/images/${file}`, `data:${mime};base64,${b64}`);
    }
  }
}

// Inline JS bundle(s) and embed base64 character images directly inside JS
html = html.replace(
  /<script([^>]+)src=["']([^"']+)["']([^>]*)><\/script>/gi,
  (match, before, src, after) => {
    if (src.startsWith('http://') || src.startsWith('https://')) return match;
    const cleanSrc = src.replace(/^\//, '');
    const jsPath = path.join(distDir, cleanSrc);
    if (!fs.existsSync(jsPath)) return match;
    let js = fs.readFileSync(jsPath, 'utf8');
    for (const [urlPath, dataUri] of imgMap.entries()) {
      js = js.split(urlPath).join(dataUri);
    }
    // Safely escape closing script tags inside JS strings
    js = js.replace(/<\/script/gi, '<\\/script');
    const isModule = /type=["']module["']/i.test(before + after);
    return isModule
      ? `<script type="module">${js}</script>`
      : `<script>${js}</script>`;
  }
);

const offlineHtmlPath = path.join(outDir, 'neothesia-offline.html');
fs.writeFileSync(offlineHtmlPath, html, 'utf8');
const offlineMb = (fs.statSync(offlineHtmlPath).size / (1024 * 1024)).toFixed(2);
console.log(`Generated ${offlineHtmlPath} (${offlineMb} MB)`);

// 3. Build clean ZIP archive of the full project using Python zipfile (universal Windows Explorer compatible)
const zipOutPath = path.join(outDir, 'neothesia-project.zip');
const pyScript = `
import os, zipfile

root = os.getcwd()
out_zip = os.path.join(root, "public", "downloads", "neothesia-project.zip")
skip_dirs = {"node_modules", "dist", ".git", "release", "__pycache__"}
skip_rel_prefixes = (os.path.join("public", "downloads"),)

with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for dirpath, dirnames, filenames in os.walk(root):
        rel_dir = os.path.relpath(dirpath, root)
        if rel_dir == ".":
            rel_dir = ""
        # Prune skipped dirs
        dirnames[:] = [
            d for d in dirnames
            if d not in skip_dirs and not os.path.join(rel_dir, d).startswith(skip_rel_prefixes)
        ]
        for fname in filenames:
            if fname.endswith(".DS_Store") or fname == "neothesia-project.zip":
                continue
            full_path = os.path.join(dirpath, fname)
            rel_path = os.path.relpath(full_path, root)
            if rel_path.startswith(skip_rel_prefixes):
                continue
            zf.write(full_path, arcname=os.path.join("neothesia-learning", rel_path))
`;
execFileSync('python3', ['-c', pyScript], { cwd: root, stdio: 'inherit' });
const zipMb = (fs.statSync(zipOutPath).size / (1024 * 1024)).toFixed(2);
console.log(`Generated ${zipOutPath} (${zipMb} MB)`);
