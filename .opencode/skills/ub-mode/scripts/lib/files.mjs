import { existsSync, readdirSync } from 'node:fs';
import { extname, join, relative, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';

export const COMMON_EXCLUDES = [
  '**/.*/**',
  '**/node_modules/**',
  '**/bin/**',
  '**/obj/**',
  '**/dist/**',
  '**/test/**',
  '**/tests/**',
  '**/spec/**',
  '**/__tests__/**',
];

export const toPosix = (path) => path.split(sep).join('/');

export const relPath = (root, path) => toPosix(relative(root, resolve(root, path)));

export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      const slash = glob[i + 2] === '/';
      re += slash ? '(?:.*/)?' : '.*';
      i += slash ? 2 : 1;
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, 'i');
}

export const compileGlobs = (patterns) => patterns.map(globToRegExp);

export const matchesAny = (path, globs) => globs.some((g) => g.test(path));

const hasExtension = (path, extensions) => extensions.includes(extname(path).toLowerCase());

export function listFiles(root, extensions, excludes) {
  const out = [];
  const visit = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      const rel = toPosix(relative(root, full));
      if (entry.isDirectory()) {
        if (!matchesAny(`${rel}/`, excludes)) visit(full);
      } else if (hasExtension(rel, extensions) && !matchesAny(rel, excludes)) out.push(rel);
    }
  };
  visit(root);
  return out.sort();
}

export function findFiles(base, patterns) {
  const plain = patterns.filter((p) => !/[*?]/.test(p)).map((p) => resolve(base, p));
  const globs = compileGlobs(patterns.filter((p) => /[*?]/.test(p)));
  const out = plain.filter((p) => existsSync(p));
  const visit = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (matchesAny(toPosix(relative(base, full)), globs)) out.push(full);
    }
  };
  if (globs.length) visit(base);
  return [...new Set(out)].sort();
}

function git(root, args) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${(r.stderr ?? '').trim()}`);
  return r.stdout;
}

function resolveBase(root, base) {
  for (const candidate of [base, `origin/${base}`]) {
    const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', candidate], { cwd: root, encoding: 'utf8' });
    if (r.status === 0) return candidate;
  }
  throw new Error(`base branch not found: ${base}`);
}

export function changedFiles(root, base, extensions, excludes) {
  const top = git(root, ['rev-parse', '--show-toplevel']).trim();
  const mergeBase = git(root, ['merge-base', resolveBase(root, base), 'HEAD']).trim();
  const names = [
    ...git(root, ['diff', '--name-only', '--diff-filter=d', mergeBase]).split('\n'),
    ...git(root, ['ls-files', '--others', '--exclude-standard', '--full-name']).split('\n'),
  ];
  const files = new Set();
  for (const name of names.map((n) => n.trim()).filter(Boolean)) {
    const abs = join(top, name);
    const rel = toPosix(relative(root, abs));
    if (rel.startsWith('..') || !existsSync(abs)) continue;
    if (hasExtension(rel, extensions) && !matchesAny(rel, excludes)) files.add(rel);
  }
  return [...files].sort();
}
