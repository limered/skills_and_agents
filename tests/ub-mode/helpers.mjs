import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parseLcov } from '../../.opencode/skills/ub-mode/scripts/lib/coverage.mjs';

const created = [];
process.on('exit', () => {
  for (const dir of created) rmSync(dir, { recursive: true, force: true });
});

export function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), 'ub-mode-test-'));
  created.push(root);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

export function gitRepo(root) {
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
      cwd: root,
      stdio: 'ignore',
    });
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'init');
  git('checkout', '-q', '-b', 'work');
  return git;
}

export function capture() {
  const io = { out: '', err: '' };
  io.stdout = { write: (s) => (io.out += s) };
  io.stderr = { write: (s) => (io.err += s) };
  return io;
}

// Each line "fn NAME START END COMPLEXITY" in a .x file declares one function.
export const fakeStack = {
  name: 'fake',
  extensions: ['.x'],
  excludes: ['**/gen/**'],
  coverage: { testCommand: 'node write-cov.mjs "{out}"', file: 'lcov.info', parse: parseLcov },
  functions(source) {
    return source
      .split('\n')
      .filter((l) => l.startsWith('fn '))
      .map((l) => {
        const [, name, start, end, cc] = l.split(' ');
        return { name, startLine: +start, endLine: +end, complexity: +cc };
      });
  },
};
