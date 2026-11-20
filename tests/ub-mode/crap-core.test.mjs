import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crapScore, functionCoverage, scoreFunctions } from '../../.opencode/skills/ub-mode/scripts/lib/crap.mjs';
import { compileGlobs, matchesAny } from '../../.opencode/skills/ub-mode/scripts/lib/files.mjs';
import { parseLcov, parseCobertura } from '../../.opencode/skills/ub-mode/scripts/lib/coverage.mjs';
import { crapTable } from '../../.opencode/skills/ub-mode/scripts/lib/report.mjs';

test('crap score follows comp^2 * (1 - cov)^3 + comp', () => {
  assert.equal(crapScore(1, 1), 1);
  assert.equal(crapScore(5, 1), 5);
  assert.equal(crapScore(5, 0), 30);
  assert.equal(crapScore(10, 0.5), 22.5);
});

test('missing coverage scores like zero coverage', () => {
  assert.equal(crapScore(3, null), 12);
});

test('function coverage counts covered coverable lines inside the function', () => {
  const hits = new Map([[1, 1], [2, 1], [3, 0], [4, 3], [9, 1]]);
  assert.equal(functionCoverage({ startLine: 2, endLine: 4 }, hits), 2 / 3);
});

test('function coverage is null without data for the file', () => {
  assert.equal(functionCoverage({ startLine: 2, endLine: 4 }, undefined), null);
});

test('scoring keeps file data and marks files missing from coverage', () => {
  const fns = [
    { file: 'a.cs', name: 'A', startLine: 1, endLine: 2, complexity: 2 },
    { file: 'b.cs', name: 'B', startLine: 1, endLine: 2, complexity: 2 },
  ];
  const coverage = new Map([['a.cs', new Map([[1, 1], [2, 1]])]]);
  const [a, b] = scoreFunctions(fns, coverage);
  assert.deepEqual([a.coverage, a.crap], [1, 2]);
  assert.deepEqual([b.coverage, b.crap], [null, 6]);
});

test('globs match nested folders and file names', () => {
  const globs = compileGlobs(['**/bin/**', '**/*.test.*', 'docs/*.md']);
  assert.equal(matchesAny('bin/x.cs', globs), true);
  assert.equal(matchesAny('src/App/bin/x.cs', globs), true);
  assert.equal(matchesAny('src/a.test.ts', globs), true);
  assert.equal(matchesAny('docs/a.md', globs), true);
  assert.equal(matchesAny('docs/sub/a.md', globs), false);
  assert.equal(matchesAny('src/binary.cs', globs), false);
});

test('lcov records become line hits per root-relative file', () => {
  const lcov = ['SF:src/a.ts', 'DA:1,1', 'DA:2,0', 'end_of_record', 'SF:/abs/root/src/b.ts', 'DA:5,3', 'end_of_record'].join('\n');
  const files = parseLcov(lcov, '/abs/root');
  assert.deepEqual([...files.get('src/a.ts')], [[1, 1], [2, 0]]);
  assert.deepEqual([...files.get('src/b.ts')], [[5, 3]]);
});

test('cobertura classes become line hits, resolved against sources', () => {
  const xml = `<?xml version="1.0"?>
<coverage><sources><source>/abs/root/src/</source></sources>
<packages><package name="App"><classes>
<class name="App.Foo" filename="App/Foo.cs"><methods><method name="Bar"><lines><line number="3" hits="2" /></lines></method></methods>
<lines><line number="3" hits="2" /><line number="4" hits="0" branch="true" condition-coverage="50% (1/2)" /></lines></class>
<class name="App.Foo/&lt;Baz&gt;d__1" filename="App/Foo.cs"><lines><line number="9" hits="1" /></lines></class>
</classes></package></packages></coverage>`;
  const files = parseCobertura(xml, '/abs/root');
  assert.deepEqual([...files.get('src/App/Foo.cs')].sort((x, y) => x[0] - y[0]), [[3, 2], [4, 0], [9, 1]]);
});

test('crap table lists worst first and shows missing coverage as none', () => {
  const out = crapTable([
    { file: 'a.cs', name: 'Low', startLine: 3, complexity: 2, coverage: 1, crap: 2 },
    { file: 'b.cs', name: 'High', startLine: 7, complexity: 4, coverage: null, crap: 20 },
  ]);
  const lines = out.trim().split('\n');
  assert.match(lines[0], /^CRAP\s+CC\s+COV\s+FUNCTION\s+LOCATION$/);
  assert.match(lines[1], /^20\.0\s+4\s+none\s+High\s+b\.cs:7$/);
  assert.match(lines[2], /^2\.0\s+2\s+100%\s+Low\s+a\.cs:3$/);
});
