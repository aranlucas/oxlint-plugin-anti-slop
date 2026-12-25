# Feature map

| File | What it covers |
| --- | --- |
| [oxlint.md](oxlint.md) | Every rule in Oxlint, the fixer, odd input, a wrong rule name |
| [eslint.md](eslint.md) | The same plugin in ESLint's flat config, and its types |

## Baseline

The shell from [SKILL.md](../SKILL.md) is open in `$RUN/app`, Launch printed `ready`, and Doctor printed three `ok` lines. `rules.txt` lists the rules the installed package exports.

## Proof rules

- Compare the rules that fired with `rules.txt`, not with a number written here.
- Read the exit code that each step prints. Clean output with exit 1 is a failure, and so is the opposite.
- Work only in `$RUN/app`. The repo lints itself with an older published version, so that proves nothing about a change.
