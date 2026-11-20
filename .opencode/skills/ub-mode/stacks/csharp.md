# C# stack

If the project's `AGENTS.md` pins a ub-mode command, run that one. Otherwise build it from this file. Options, output and exit codes: `../scripts/README.md`.

## Crapper

```
node <skill>/scripts/crap.mjs --stack csharp --root <folder with the .sln or .slnx>
```

- Runs `dotnet test --collect "XPlat Code Coverage" --results-directory "{out}"` and reads the Cobertura line coverage. Test projects need `coverlet.collector` (the xunit and NUnit templates include it).
- More than one solution in the folder, or tests to leave out: pass your own command and keep `{out}`:
  `--test-command 'dotnet test MonoRepo.slnx --filter "FullyQualifiedName!~Integration" --collect "XPlat Code Coverage" --results-directory "{out}"'`
- A function is a method, constructor or expression-bodied member, named `Type.Method`. Lambdas and local functions count toward their method. Properties and top-level statements are not scored.
- CC = 1 + each `if`, `while`, `for`, `foreach`, `case`, `catch`, `&&`, `||`, `??`, `?:`, pattern `and`/`or`, and each switch-expression arm except `_`. It is read from the source, not from coverlet: coverlet counts the branches of compiled async state machines.
- Skipped: `*Tests/`, `*.Test/`, `bin/`, `obj/`, `*.g.cs`, `*.Designer.cs`. Add generated code with `--exclude`, e.g. `--exclude "**/Migrations/**,**/*.bmg.cs"`.

## Dryer

```
node <skill>/scripts/dry.mjs --stack csharp --root <folder>
```

Use the same `--exclude` as for the crapper.

## Mutator

Only when invoked as `/ub-mode mutate`. Uses [Stryker.NET](https://stryker-mutator.io/docs/stryker-net/introduction/):

```
dotnet tool install -g dotnet-stryker
dotnet stryker --since:main --reporter cleartext --reporter json
```

Run it in the test project folder (or the solution folder). `--since:main` mutates only code changed since `main`.

- `Survived`: the tests still pass with the code changed. Add the assertion that kills it.
- `NoCoverage`: no test runs that code. Cover it, or delete it when it is dead.
- Full report: `StrykerOutput/<run>/reports/mutation-report.json`.
