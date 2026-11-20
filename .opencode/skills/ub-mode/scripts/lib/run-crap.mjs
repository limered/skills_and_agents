import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { scoreFunctions } from './crap.mjs';
import { mergeCoverage } from './coverage.mjs';
import { changedFiles, findFiles, listFiles } from './files.mjs';
import { parseOptions } from './options.mjs';
import { EXIT, crapTable } from './report.mjs';
import { STACKS } from './stacks.mjs';

export function selectFiles(opts) {
  const { root, stack, excludes } = opts;
  return opts.all ? listFiles(root, stack.extensions, excludes) : changedFiles(root, opts.base, stack.extensions, excludes);
}

const tail = (text, lines) => text.trimEnd().split('\n').slice(-lines).join('\n');

function runTests(opts, out, io) {
  const own = opts.testCommand;
  if (own && !own.includes('{out}') && !opts.coverageFiles.length) {
    throw new Error('--test-command needs {out} or --coverage-file');
  }
  const command = (own ?? opts.stack.coverage.testCommand).replaceAll('{out}', out);
  io.stderr.write(`crap: running ${command}\n`);
  const r = spawnSync(command, { cwd: opts.root, shell: true, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.error) throw r.error;
  if (r.status !== 0) {
    throw new Error(`test command failed with exit ${r.status}: ${command}\n${tail(`${r.stdout}${r.stderr}`, 30)}`);
  }
}

function warnIfStale(paths, files, opts, io) {
  const oldest = Math.min(...paths.map((p) => statSync(p).mtimeMs));
  const newer = files.find((f) => statSync(join(opts.root, f)).mtimeMs > oldest);
  if (newer) io.stderr.write(`crap: warning: coverage is older than ${newer}\n`);
}

function loadCoverage(opts, files, io) {
  if (opts.useExisting && !opts.coverageFiles.length) throw new Error('--use-existing-coverage needs --coverage-file');
  const out = mkdtempSync(join(tmpdir(), 'ub-mode-'));
  try {
    const started = Date.now();
    if (!opts.useExisting) runTests(opts, out, io);
    const paths = opts.coverageFiles.length
      ? findFiles(opts.root, opts.coverageFiles)
      : findFiles(out, [opts.stack.coverage.file]);
    if (!paths.length) throw new Error('no coverage file found');
    if (opts.useExisting) warnIfStale(paths, files, opts, io);
    else {
      const stale = paths.find((p) => statSync(p).mtimeMs < started - 2000);
      if (stale) throw new Error(`coverage file not written by the test command: ${stale}`);
    }
    return mergeCoverage(paths.map((p) => opts.stack.coverage.parse(readFileSync(p, 'utf8'), opts.root)));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

export function stackFunctions(opts, files) {
  return files.flatMap((file) =>
    opts.stack
      .functions(readFileSync(join(opts.root, file), 'utf8'), file)
      .map(({ name, startLine, endLine, complexity }) => ({ file, name, startLine, endLine, complexity })),
  );
}

export function nothingToCheck(tool, opts, io) {
  const where = opts.all ? `under ${opts.root}` : `changed since ${opts.base}`;
  io.stdout.write(`${tool}: no ${opts.stack.name} files ${where}\n`);
  return EXIT.clean;
}

export async function runCrap(argv, io, stacks = STACKS) {
  try {
    const opts = parseOptions(argv, stacks, 10);
    const files = selectFiles(opts);
    if (!files.length) return nothingToCheck('crap', opts, io);
    const coverage = opts.stack.coverage ? loadCoverage(opts, files, io) : null;
    const entries = scoreFunctions(stackFunctions(opts, files), coverage);
    const findings = entries.filter((e) => e.crap >= opts.threshold).sort((a, b) => b.crap - a.crap);
    if (opts.json) {
      const result = { stack: opts.stack.name, threshold: opts.threshold, files: files.length, functions: entries.length, findings };
      io.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    } else {
      if (findings.length) io.stdout.write(crapTable(findings));
      io.stdout.write(
        `crap: ${findings.length} of ${entries.length} functions at or above ${opts.threshold} ` +
          `(${files.length} files, stack ${opts.stack.name})\n`,
      );
    }
    return findings.length ? EXIT.findings : EXIT.clean;
  } catch (e) {
    io.stderr.write(`crap: ${e.message}\n`);
    return EXIT.error;
  }
}
