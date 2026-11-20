import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { COMMON_EXCLUDES, compileGlobs } from './files.mjs';

const list = (values) => (values ?? []).flatMap((v) => v.split(',')).map((v) => v.trim()).filter(Boolean);

export function parseOptions(argv, stacks, defaultThreshold) {
  const { values } = parseArgs({
    args: argv,
    options: {
      stack: { type: 'string' },
      root: { type: 'string' },
      'test-command': { type: 'string' },
      'coverage-file': { type: 'string', multiple: true },
      exclude: { type: 'string', multiple: true },
      base: { type: 'string', default: 'main' },
      all: { type: 'boolean', default: false },
      'use-existing-coverage': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
      threshold: { type: 'string' },
    },
  });
  const names = Object.keys(stacks).join(', ');
  if (!values.stack) throw new Error(`--stack is required (${names})`);
  const stack = stacks[values.stack];
  if (!stack) throw new Error(`unknown --stack ${values.stack} (${names})`);
  const threshold = values.threshold === undefined ? defaultThreshold : Number(values.threshold);
  if (!Number.isFinite(threshold)) throw new Error(`--threshold must be a number: ${values.threshold}`);
  return {
    stack,
    root: resolve(values.root ?? process.cwd()),
    threshold,
    excludes: compileGlobs([...COMMON_EXCLUDES, ...stack.excludes, ...list(values.exclude)]),
    base: values.base,
    all: values.all,
    json: values.json,
    useExisting: values['use-existing-coverage'],
    testCommand: values['test-command'],
    coverageFiles: list(values['coverage-file']),
  };
}
