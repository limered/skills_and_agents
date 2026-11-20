#!/usr/bin/env node
import { runCrap } from './lib/run-crap.mjs';

process.exitCode = await runCrap(process.argv.slice(2), process);
