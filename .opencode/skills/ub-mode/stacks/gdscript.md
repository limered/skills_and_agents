# GDScript stack

Godot 4 projects written in GDScript. A Godot project written in C# uses the C# stack.

If the project's `AGENTS.md` pins a ub-mode command, run that one. Otherwise build it from this file. Options, output and exit codes: `../scripts/README.md`.

## Crapper

```
node <skill>/scripts/crap.mjs --stack gdscript --root <folder with project.godot>
```

- No test run: there is no GDScript coverage tool that works with plain scene tests yet. Every function shows `COV none` and scores as uncovered, so CRAP = CC² + CC and anything with CC 3 or more is reported. Split it, or move the logic somewhere it can be tested.
- A function is a `func` (also `static func`, and `Inner.func` in inner classes). Lambdas count toward the function they are in.
- CC = 1 + each `if`, `elif`, `for`, `while`, `and`, `or`, `&&`, `||` and each `match` pattern except `_`.
- Skipped: `addons/`, `test/`, `tests/`, `*_test.gd`, `test_*.gd` and hidden folders such as `.godot/`.

## Dryer

```
node <skill>/scripts/dry.mjs --stack gdscript --root <folder with project.godot>
```

## Mutator

Only when invoked as `/ub-mode mutate`, and only when the project has GUT or gdUnit4 tests. [gdmutant](https://github.com/kphutt/gdmutant) (young, version 0.x) runs them:

```
pip install gdmutant
gdmutant run <source folder> --project . --runner gut --tests res://test/unit --coverage-analysis all --json gdmutant.json
```

Use `--runner gdunit4` for gdUnit4. The source folder must lie inside `--project`. Without GUT or gdUnit4 tests, skip the mutator and say so.

- `Survived`: the tests still pass with the code changed. Add the assertion that kills it.
- `NoCoverage`: no test runs that code. Cover it, or delete it when it is dead.
