#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const appRoot = path.resolve(process.cwd(), 'app');
const sourceExtensions = new Set(['.js', '.jsx', '.ts', '.tsx']);
const routeFiles = [];
const sourceFiles = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
      continue;
    }
    if (!sourceExtensions.has(path.extname(entry.name))) continue;
    const relative = path.relative(appRoot, fullPath).split(path.sep).join('/');
    sourceFiles.push({ fullPath, relative });
    if (entry.name === '_layout.js' || entry.name === '_layout.tsx' || entry.name.startsWith('+')) continue;
    let route = '/' + relative.replace(/\.(js|jsx|ts|tsx)$/, '').replace(/\/index$/, '');
    route = route.split('/').filter(Boolean).filter((segment) => !/^\(.*\)$/.test(segment))
      .map((segment) => segment.startsWith('[') && segment.endsWith(']')
        ? segment.startsWith('[...') ? '*'
          : ':' + segment.slice(1, -1)
        : segment)
      .join('/');
    routeFiles.push(route ? '/' + route : '/');
  }
}

function normalizeTarget(value) {
  let target = value.replace(/\\/g, '').split(/[?#]/, 1)[0];
  if (!target.startsWith('/') || target.startsWith('//')) return null;
  target = target.replace(/\$\{[^}]+\}/g, ':dynamic').replace(/\[(?:\.\.\.)?([^\]]+)\]/g, (_match, name) => name.startsWith('...') ? '*' : ':' + name);
  const segments = target.split('/').filter(Boolean).filter((segment) => !/^\(.*\)$/.test(segment));
  return segments.length ? '/' + segments.join('/') : '/';
}

function routeMatches(route, target) {
  const routeParts = route.split('/').filter(Boolean);
  const targetParts = target.split('/').filter(Boolean);
  if (routeParts.includes('*')) return targetParts.length >= routeParts.indexOf('*');
  if (routeParts.length !== targetParts.length) return false;
  return routeParts.every((part, index) => part.startsWith(':') || part === targetParts[index]);
}

walk(appRoot);
const targets = [];
const patterns = [
  /(?:router|r)\.(?:push|replace|navigate)\(\s*(['"])([^'"]+)\1/g,
  /(?:router|r)\.(?:push|replace|navigate)\(\s*`([^`]+)`/g,
  /\bhref\s*=\s*(['"])([^'"]+)\1/g,
  /\bhref\s*:\s*(['"])([^'"]+)\1/g,
  /\broute\s*:\s*(['"])([^'"]+)\1/g,
];

for (const file of sourceFiles) {
  const source = fs.readFileSync(file.fullPath, 'utf8');
  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(source))) {
      const raw = match[2] ?? match[1];
      const target = normalizeTarget(raw);
      if (target) targets.push({ from: file.relative, raw, target });
    }
  }
}

const missing = targets.filter(({ target }) => !routeFiles.some((route) => routeMatches(route, target)));
if (missing.length) {
  console.error('Unresolved Expo Router targets:');
  for (const item of missing) console.error(`- ${item.from}: ${item.raw} (normalized: ${item.target})`);
  process.exitCode = 1;
} else {
  console.log(`Route audit passed: ${routeFiles.length} route files, ${targets.length} static navigation targets.`);
}
