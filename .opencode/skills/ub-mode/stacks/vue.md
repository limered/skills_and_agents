# Vue stack

Vue 3 single-file components plus TypeScript and JavaScript modules, tested with Vitest.

If the project's `AGENTS.md` pins a ub-mode command, run that one. Otherwise build it from this file. Options, output and exit codes: `../scripts/README.md`.

## Crapper

```
node <skill>/scripts/crap.mjs --stack vue --root <folder with package.json>
```

- Runs `npx vitest run --coverage --coverage.reporter=lcovonly --coverage.reportsDirectory="{out}"` and reads the LCOV line coverage. Needs `@vitest/coverage-v8` (or `-istanbul`) and `coverage.include` in the Vitest config; files outside `include` show `COV none`.
- Every function is scored on its own: declarations, methods, arrow functions and callbacks. A nested function's code does not count toward the outer one, so composables and setup stores are not one huge function. Names read `outer.inner`; callbacks take the name of the function they are passed to (`onMounted`, `load.then`).
- In `.vue` files only `<script>` blocks are scored, not the template.
- CC = 1 + each `if`, `for`, `while`, `case`, `catch`, `&&`, `||`, `??`, `&&=`, `||=`, `??=` and `?:`.
- Skipped: `*.test.*`, `*.spec.*`, `*.stories.*`, `*.d.ts`, `*.config.*`, `coverage/`, `public/`, `dist/`, `node_modules/`. Add generated code with `--exclude`, e.g. `--exclude "**/auto-gen/**,**/*.bmg.*"`.

## Dryer

```
node <skill>/scripts/dry.mjs --stack vue --root <folder with package.json>
```

Use the same `--exclude` as for the crapper.

## Mutator

Only when invoked as `/ub-mode mutate`. Uses [StrykerJS](https://stryker-mutator.io/docs/stryker-js/guides/vuejs/) with the Vitest runner:

```
npm install --save-dev @stryker-mutator/core @stryker-mutator/vitest-runner
npx stryker run --testRunner vitest --reporters clear-text,json --mutate "<changed files, comma-separated>"
```

Pass the changed `src` files (`git diff --name-only main -- src`) to `--mutate`; without it StrykerJS mutates the whole project.

- `Survived`: the tests still pass with the code changed. Add the assertion that kills it.
- `NoCoverage`: no test runs that code. Cover it, or delete it when it is dead.
- Full report: `reports/mutation/mutation.json`.
