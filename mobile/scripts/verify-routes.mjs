import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Keep this audit dependency-free so CI can run it immediately after npm ci.
const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '../app');
const extensions = new Set(['.js', '.jsx', '.ts', '.tsx']);

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(fullPath));
    else if (extensions.has(path.extname(entry.name))) files.push(fullPath);
  }
  return files;
}

function routeFromFile(file) {
  const relative = path.relative(appRoot, file).split(path.sep).join('/');
  const parts = relative.replace(/\.(?:js|jsx|ts|tsx)$/, '').split('/');
  if (parts.at(-1) === '_layout') return null;
  if (parts.at(-1) === 'index') parts.pop();
  return parts.length ? `/${parts.join('/')}` : '/';
}

function routeVariants(route) {
  const normalized = route.replace(/\/$/, '') || '/';
  const withoutGroups = normalized.split('/').filter(Boolean)
    .filter(segment => !/^\([^/]+\)$/.test(segment));
  const canonical = withoutGroups.length ? `/${withoutGroups.join('/')}` : '/';
  return new Set([normalized, canonical]);
}

function cleanSource(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter(line => !/^\s*\/\//.test(line))
    .join('\n');
}

function normalizeTarget(target) {
  let route = target.trim()
    .replace(/\$\{[^}]+\}/g, '[id]')
    .split(/[?#]/, 1)[0];
  if (!route.startsWith('/') || route.startsWith('//')) return null;
  route = route.replace(/\/{2,}/g, '/').replace(/\/$/, '') || '/';
  return route;
}

const files = await walk(appRoot);
const routes = new Set();
for (const file of files) {
  const route = routeFromFile(file);
  if (route) for (const variant of routeVariants(route)) routes.add(variant);
}

const references = [];
const patterns = [
  /(?:router|r)\.(?:push|replace|navigate)\(\s*(['"`])([^'"`]+)\1/g,
  /\bpathname\s*:\s*(['"`])([^'"`]+)\1/g,
  /<(?:Redirect|Link)\b[^>]*\bhref\s*=\s*{?\s*(['"`])([^'"`]+)\1/g,
];

for (const file of files) {
  const source = cleanSource(await readFile(file, 'utf8'));
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      const target = normalizeTarget(match[2]);
      if (!target || target === '/.' || target.startsWith('/_')) continue;
      references.push({ file: path.relative(appRoot, file).split(path.sep).join('/'), target });
    }
  }
}

const missing = [...new Map(references
  .filter(({ target }) => !routes.has(target))
  .map(item => [`${item.file}::${item.target}`, item]))
  .values()];

if (missing.length) {
  console.error('Unresolved Expo Router targets (check route files or update the link):');
  for (const item of missing) console.error(`- ${item.file} -> ${item.target}`);
  process.exitCode = 1;
} else {
  console.log(`Route audit passed: ${routes.size} route variants, ${references.length} navigation references checked.`);
}
