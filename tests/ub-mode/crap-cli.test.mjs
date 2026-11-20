import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { runCrap } from '../../.opencode/skills/ub-mode/scripts/lib/run-crap.mjs';
import { capture, fakeStack, fixture, gitRepo } from './helpers.mjs';

const stacks = { fake: fakeStack };
const LCOV = 'SF:a.x\\nDA:1,1\\nDA:2,1\\nDA:3,1\\nDA:4,0\\nDA:5,0\\nDA:6,0\\nend_of_record\\n';
const writeCov = `import { writeFileSync } from 'node:fs';\nwriteFileSync(process.argv[2] + '/lcov.info', '${LCOV}');\n`;

const project = () =>
  fixture({
    'a.x': 'fn Covered 1 3 4\nfn Uncovered 4 6 4\n',
    'b.x': 'fn Simple 1 1 1\n',
    'gen/c.x': 'fn Generated 1 9 9\n',
    'write-cov.mjs': writeCov,
  });

test('runs the test command and reports functions at or above the threshold', async () => {
  const io = capture();
  const code = await runCrap(['--stack', 'fake', '--root', project(), '--all'], io, stacks);
  assert.equal(code, 2);
  assert.match(io.out, /^20\.0\s+4\s+0%\s+Uncovered\s+a\.x:4$/m);
  assert.doesNotMatch(io.out, /Covered\s+a\.x:1|Simple|Generated/);
  assert.match(io.out, /crap: 1 of 3 functions at or above 10 \(2 files, stack fake\)/);
});

test('files missing from coverage count as uncovered', async () => {
  const io = capture();
  await runCrap(['--stack', 'fake', '--root', project(), '--all', '--threshold', '2'], io, stacks);
  assert.match(io.out, /^2\.0\s+1\s+none\s+Simple\s+b\.x:1$/m);
});

test('exits clean when every function is below the threshold', async () => {
  const io = capture();
  const code = await runCrap(['--stack', 'fake', '--root', project(), '--all', '--threshold', '21'], io, stacks);
  assert.equal(code, 0);
  assert.match(io.out, /crap: 0 of 3 functions at or above 21/);
});

test('reads an existing coverage file without running tests', async () => {
  const root = project();
  writeFileSync(join(root, 'old.info'), 'SF:a.x\nDA:1,1\nDA:2,1\nDA:3,1\nDA:4,1\nDA:5,1\nDA:6,1\nend_of_record\n');
  const io = capture();
  const code = await runCrap(
    ['--stack', 'fake', '--root', root, '--all', '--use-existing-coverage', '--coverage-file', 'old.info'],
    io,
    stacks,
  );
  assert.equal(code, 0);
});

test('warns when existing coverage is older than the checked code', async () => {
  const root = project();
  writeFileSync(join(root, 'old.info'), 'SF:a.x\nDA:4,1\nend_of_record\n');
  utimesSync(join(root, 'old.info'), new Date(2000, 0, 1), new Date(2000, 0, 1));
  const io = capture();
  await runCrap(['--stack', 'fake', '--root', root, '--all', '--use-existing-coverage', '--coverage-file', 'old.info'], io, stacks);
  assert.match(io.err, /coverage is older than a\.x/);
});

test('existing coverage needs a coverage file', async () => {
  const io = capture();
  const code = await runCrap(['--stack', 'fake', '--root', project(), '--all', '--use-existing-coverage'], io, stacks);
  assert.equal(code, 1);
  assert.match(io.err, /--use-existing-coverage needs --coverage-file/);
});

test('finds coverage files by glob', async () => {
  const root = project();
  writeFileSync(join(root, 'gen', 'lcov-a.info'), 'SF:a.x\nDA:1,1\nDA:2,1\nDA:3,1\nend_of_record\n');
  writeFileSync(join(root, 'lcov-b.info'), 'SF:a.x\nDA:4,1\nDA:5,1\nDA:6,1\nend_of_record\n');
  const io = capture();
  const args = ['--stack', 'fake', '--root', root, '--all', '--use-existing-coverage', '--coverage-file', '**/lcov-*.info'];
  assert.equal(await runCrap(args, io, stacks), 0);
});

test('an own test command must say where the coverage goes', async () => {
  const io = capture();
  const code = await runCrap(['--stack', 'fake', '--root', project(), '--all', '--test-command', 'node -e ""'], io, stacks);
  assert.equal(code, 1);
  assert.match(io.err, /--test-command needs \{out\} or --coverage-file/);
});

test('an unknown base branch is an error', async () => {
  const root = project();
  gitRepo(root);
  const io = capture();
  assert.equal(await runCrap(['--stack', 'fake', '--root', root, '--base', 'nope'], io, stacks), 1);
  assert.match(io.err, /base branch not found: nope/);
});

test('a failing test command is an error, not a result', async () => {
  const io = capture();
  const code = await runCrap(
    ['--stack', 'fake', '--root', project(), '--all', '--test-command', 'node -e "process.exit(3)" {out}'],
    io,
    stacks,
  );
  assert.equal(code, 1);
  assert.match(io.err, /test command failed with exit 3/);
});

test('json output carries every finding', async () => {
  const io = capture();
  await runCrap(['--stack', 'fake', '--root', project(), '--all', '--json'], io, stacks);
  const result = JSON.parse(io.out);
  assert.deepEqual(
    [result.stack, result.threshold, result.files, result.functions, result.findings.map((f) => f.name)],
    ['fake', 10, 2, 3, ['Uncovered']],
  );
});

test('checks only files changed since the base branch by default', async () => {
  const root = project();
  gitRepo(root);
  writeFileSync(join(root, 'b.x'), 'fn Changed 1 1 5\n');
  const io = capture();
  await runCrap(['--stack', 'fake', '--root', root, '--threshold', '1'], io, stacks);
  assert.match(io.out, /Changed\s+b\.x:1/);
  assert.doesNotMatch(io.out, /a\.x/);
});

test('reports nothing to check when no file changed', async () => {
  const root = project();
  gitRepo(root);
  const io = capture();
  const code = await runCrap(['--stack', 'fake', '--root', root], io, stacks);
  assert.equal(code, 0);
  assert.match(io.out, /crap: no fake files changed since main/);
});

test('rejects a missing or unknown stack', async () => {
  for (const args of [[], ['--stack', 'cobol']]) {
    const io = capture();
    assert.equal(await runCrap(args, io, stacks), 1);
    assert.match(io.err, /--stack/);
  }
});
