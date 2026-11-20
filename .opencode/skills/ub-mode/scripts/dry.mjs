#!/usr/bin/env node
import { runDry } from './lib/run-dry.mjs';

process.exitCode = await runDry(process.argv.slice(2), process);
