import { duplicatePairs } from './dry.mjs';
import { parseOptions } from './options.mjs';
import { allFiles, nothingToCheck, readFunctions, selectFiles } from './project.mjs';
import { EXIT, dryTable } from './report.mjs';
import { STACKS } from './stacks.mjs';

export async function runDry(argv, io, stacks = STACKS) {
  try {
    const opts = parseOptions(argv, stacks, 0.8);
    const files = allFiles(opts);
    const targets = new Set(opts.all ? files : selectFiles(opts));
    if (!targets.size) return nothingToCheck('dry', opts, io);
    const { compared, pairs } = duplicatePairs(readFunctions(opts, files), (fn) => targets.has(fn.file), opts.threshold);
    if (opts.json) {
      const result = { stack: opts.stack.name, threshold: opts.threshold, files: files.length, functions: compared, pairs };
      io.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    } else {
      if (pairs.length) io.stdout.write(dryTable(pairs));
      io.stdout.write(
        `dry: ${pairs.length} pairs at or above ${opts.threshold} ` +
          `(${compared} functions in ${files.length} files, stack ${opts.stack.name})\n`,
      );
    }
    return pairs.length ? EXIT.findings : EXIT.clean;
  } catch (e) {
    io.stderr.write(`dry: ${e.message}\n`);
    return EXIT.error;
  }
}
