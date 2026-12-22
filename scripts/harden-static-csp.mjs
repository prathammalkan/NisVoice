import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.join(process.cwd(), 'out');
const syncVercel = process.argv.includes('--sync-vercel');
const verifyVercel = process.argv.includes('--verify-vercel');
const allStaticHashes = new Set();

function walkHtml(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkHtml(full, acc);
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      acc.push(full);
    }
  }
  return acc;
}

const htmlFiles = walkHtml(outDir);
let updatedCount = 0;

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  if (!html.includes('Content-Security-Policy')) continue;

  const hashes = new Set();
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptRe.exec(html)) !== null) {
    const attrs = match[1] || '';
    const body = match[2] || '';
    if (/\bsrc\s*=/.test(attrs) || body.trim().length === 0) continue;
    const digest = crypto.createHash('sha256').update(body, 'utf8').digest('base64');
    hashes.add(`'sha256-${digest}'`);
    allStaticHashes.add(`'sha256-${digest}'`);
  }

  const hashTokens = Array.from(hashes).join(' ');
  const replacement = hashTokens ? `script-src 'self' ${hashTokens}` : `script-src 'self'`;

  // Rewrite ONLY the HTML <meta http-equiv="Content-Security-Policy"> tag (never touch __next_f script JSON!)
  const metaRe = /<meta\s+http-equiv="Content-Security-Policy"[^>]*>/i;
  if (!metaRe.test(html)) {
    throw new Error(`Missing <meta Content-Security-Policy> in ${file}`);
  }
  const nextHtml = html.replace(metaRe, (metaTag) =>
    metaTag.replace(/script-src\s+(?:&#x27;|&#39;|[^";])+/, replacement)
  );

  if (nextHtml !== html) {
    fs.writeFileSync(file, nextHtml, 'utf8');
  }
  updatedCount += 1;
}

console.log(`Hardened script-src SHA-256 CSP across ${updatedCount}/${htmlFiles.length} static HTML files.`);

if (syncVercel) {
  const vercelPath = path.join(process.cwd(), 'vercel.json');
  if (fs.existsSync(vercelPath)) {
    const cfg = JSON.parse(fs.readFileSync(vercelPath, 'utf8'));
    const scriptDirective =
      allStaticHashes.size > 0
        ? `script-src 'self' ${Array.from(allStaticHashes).sort().join(' ')}`
        : `script-src 'self'`;
    for (const rule of cfg.headers ?? []) {
      for (const h of rule.headers ?? []) {
        if (h.key === 'Content-Security-Policy' && typeof h.value === 'string') {
          h.value = h.value.replace(/script-src\s+[^;]+/, scriptDirective);
        }
      }
    }
    fs.writeFileSync(vercelPath, `${JSON.stringify(cfg, null, 2)}\n`, 'utf8');
    console.log(`Synced ${allStaticHashes.size} script-src hashes into vercel.json.`);
  }
}

if (verifyVercel) {
  const vercelPath = path.join(process.cwd(), 'vercel.json');
  if (!fs.existsSync(vercelPath)) {
    throw new Error('vercel.json not found for --verify-vercel check.');
  }
  const cfg = JSON.parse(fs.readFileSync(vercelPath, 'utf8'));
  const cspHeader = (cfg.headers ?? [])
    .flatMap((rule) => rule.headers ?? [])
    .find((h) => h.key === 'Content-Security-Policy')?.value;
  if (typeof cspHeader !== 'string') {
    throw new Error('Content-Security-Policy header missing in vercel.json.');
  }
  const scriptSrcMatch = cspHeader.match(/script-src\s+([^;]+)/);
  const vercelHashes = new Set(scriptSrcMatch?.[1]?.match(/'sha256-[^']+'/g) ?? []);
  const missingInVercel = Array.from(allStaticHashes).filter((h) => !vercelHashes.has(h));
  const extraInVercel = Array.from(vercelHashes).filter((h) => !allStaticHashes.has(h));

  if (missingInVercel.length > 0 || extraInVercel.length > 0) {
    throw new Error(
      `vercel.json CSP mismatch (missing=${missingInVercel.length}, extra=${extraInVercel.length}). Run npm run build:prod.`
    );
  }
  console.log(
    `Verified vercel.json script-src matches out/ (${allStaticHashes.size} hashes, 0 missing, 0 extra).`
  );
}
