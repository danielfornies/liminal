---
name: preflight
description: Gate the working diff of Wake Up before it becomes a commit. Runs Biome, tsc and the tests, checks the touched directories' AGENTS.md stay true, and catches stray files and conventions Biome cannot enforce. ALWAYS run this before committing or pushing, since there are no git hooks, and a push to main deploys. Also use it when asked to "preflight", "check" or "review my changes for consistency". For bug hunting use /code-review; for refactors use /simplify.
---

Gate the **working diff** before it becomes a commit. You are checking consistency and completeness, not
hunting bugs. [`CODING_GUIDELINES.md`](../../../CODING_GUIDELINES.md) holds the rules, and Step 4 checks the
diff against them.

- **Fix directly**: Biome autofixes, stale references after a rename, `AGENTS.md` lines you can state from
  the code, debug leftovers.
- **Report, don't fix**: anything that needs intent you would be inventing. That covers new prose about a
  place, naming judgements, and whether an untracked file belongs in the commit.

## Step 1: Scope

```sh
git status --short
git diff --stat
git diff
```

- List the touched files and directories. Scope everything below to them, and never audit the whole repo.
- **The checkout may hold other work in progress**, from the user or another session. Commit only the files
  of this change, staged by explicit path, never `git add -A` or `git add .`. If a touched file also holds
  edits that are not yours, say so and ask.
- Read untracked files in full. They have no baseline.

## Step 2: Gates

Run all of them and collect every failure in one pass. Judge each by its exit code or its own summary
line, never by a `grep` over its output.

```sh
pnpm lint:fix                  # Biome: format, organise imports, lint
pnpm type-check
pnpm test:affected             # the suites the diff reaches; every suite runs on GitHub on each push
```

- `pnpm lint:fix` does not remove an unused import, which is an error. Remove it by hand.
- `pnpm test:affected` runs only the test files that import what changed. When the diff reaches only some
  recipe files, it builds only their rooms and skips the oddity checks. GitHub runs the rest after the
  push, and a commit that failed there is not deployed. Its first line says which rooms it built.
- Warnings never fail, but **warnings on lines you wrote are findings**: `noExcessiveLinesPerFunction`
  (50 lines), `noExcessiveCognitiveComplexity` (25), `noNonNullAssertion`, `noExplicitAny`.
- A failing archetype or oddity check names its id. Rerun just it while fixing:
  `pnpm vitest run src/construction/tests -t <id>`.
- If `src/design/tests/curated.test.ts` says the curated world is not pinned in full, run
  `pnpm curated:freeze` and commit what it writes.
- A failing snapshot in `src/design/tests/curated.test.ts` means a room of the curated world is built
  differently. If the change meant that, accept it with `-u` and say which rooms changed. If not, fix the code.
- If a test encodes intended behaviour, fix the code. If the change means to alter that behaviour, update the
  test and say so.
- If `infra/main.bicep` changed: `az bicep build --file infra/main.bicep --stdout > /dev/null`.

## Step 3: Stray files

- Debug leftovers: `console.log`, a `?view=` URL pasted into code, `test.only`, `describe.only`,
  commented-out code.
- Nothing under `public/music/` or `dist/`, and no `.env` or key file, in the commit.

## Step 4: Rules Biome cannot check

For each touched file:

- **Seeded randomness.** New draws in anything that builds the world come from a `SeededRandom` it was
  handed. `Math.random` only appears in passing moments, such as `world/Unease.ts`.
- **Saves stay readable.** A change to `world/worldSave.ts` or to what a chunk record holds must still read
  every save already in players' browsers.
- **No abbreviations**, words of the world as in `CODING_GUIDELINES.md` § 5, arrow functions, and a blank line
  after a single-line `if`.
- **Comments** say only what the code cannot, in the voice of the existing JSDoc.

## Step 5: Docs move with the code

- For each touched directory, read its `AGENTS.md`, or the nearest parent's. Is every file, field, knob and
  place it names still there, and does it describe what the code now does? Fix the lines you can state from
  the code. Report a missing section for a new place or rule, with a draft.
- A new or changed control or URL parameter goes in `README.md`.
- A renamed symbol: `git grep -n '<oldName>' -- '*.md'` finds the docs it strands.

## Step 6: The commit message

One line in the imperative, about what a player now meets, in the voice of `git log --oneline`. An optional
body in the same voice for a bigger change. No prefixes and no ticket numbers.

## Report

List each gate with pass or fail, each finding with `file:line` and whether you fixed it, and the files
the commit should contain. **Don't commit or push** unless the user asked. Every other session builds on
what reaches `main`, and a push there publishes it once its tests pass.
