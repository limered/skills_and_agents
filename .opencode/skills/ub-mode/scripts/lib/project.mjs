import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { changedFiles, listFiles } from './files.mjs';
import { EXIT } from './report.mjs';

export const allFiles = (opts) => listFiles(opts.root, opts.stack.extensions, opts.excludes);

export const selectFiles = (opts) =>
  opts.all ? allFiles(opts) : changedFiles(opts.root, opts.base, opts.stack.extensions, opts.excludes);

export const readFunctions = (opts, files) =>
  files.flatMap((file) =>
    opts.stack.functions(readFileSync(join(opts.root, file), 'utf8'), file).map((fn) => ({ ...fn, file })),
  );

export function nothingToCheck(tool, opts, io) {
  const where = opts.all ? `under ${opts.root}` : `changed since ${opts.base}`;
  io.stdout.write(`${tool}: no ${opts.stack.name} files ${where}\n`);
  return EXIT.clean;
}
