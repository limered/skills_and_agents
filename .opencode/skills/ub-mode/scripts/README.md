# ub-mode scripts

Plain Node (no packages). `<skill>` is the folder of the ub-mode skill.

```
node <skill>/scripts/crap.mjs --stack <csharp|vue|gdscript> [options]
node <skill>/scripts/dry.mjs  --stack <csharp|vue|gdscript> [options]
```

| Option | Default | Meaning |
|---|---|---|
| `--stack <name>` | required | `csharp`, `vue` or `gdscript`; see `../stacks/<name>.md` |
| `--root <dir>` | current folder | project folder; output paths are relative to it |
| `--all` | off | check every file, not only the changed ones |
| `--base <branch>` | `main` | changed = differs from the merge base with this branch (or `origin/<branch>`), plus uncommitted and untracked files |
| `--exclude <globs>` | stack defaults | more globs to skip, comma-separated or repeated; `**/` matches any folders |
| `--threshold <n>` | crap `10`, dry `0.8` | report at or above this value |
| `--json` | off | print JSON instead of the table |
| `--test-command <cmd>` | stack default | crap only; `{out}` becomes a temp folder the coverage report must land in |
| `--coverage-file <globs>` | — | crap only; read coverage from these files instead of `{out}` |
| `--use-existing-coverage` | off | crap only; skip the test run (needs `--coverage-file`, warns when the code is newer) |

## Output

- `crap.mjs`: `CRAP CC COV FUNCTION LOCATION`, worst first, only functions at or above the threshold. `COV none` means no coverage data for that function; it scores as 0%.
- `dry.mjs`: `SCORE LEFT RIGHT`, most similar first. Changed files are compared against the whole project; a pair needs one changed side.
- Both end with one summary line.

Exit codes: `0` nothing found, `2` findings, `1` error. A failing test command is an error, not a result.

## Pin the commands in AGENTS.md

Write the exact commands into the project's `AGENTS.md` once, so every session runs the same ones:

```md
## ub-mode

- crap: `node ~/.agents/skills/ub-mode/scripts/crap.mjs --stack csharp --root . --exclude "**/Migrations/**"`
- dry: `node ~/.agents/skills/ub-mode/scripts/dry.mjs --stack csharp --root . --exclude "**/Migrations/**"`
```

One line per check and stack folder; a repo with a C# backend and a Vue frontend pins both.

## How the checks work

- CRAP = CC² × (1 − coverage)³ + CC per function. Coverage is the share of covered lines inside the function.
- DRY normalizes each function (names and literals become placeholders; keywords, operators and called names stay), cuts it into 5-token shingles and scores pairs by multiset Jaccard. Functions under 4 lines or 25 tokens are skipped, and a function is never compared with one nested inside it.

Tests for these scripts live in the skills_and_agents repo: `node --test "tests/ub-mode/*.test.mjs"`.
