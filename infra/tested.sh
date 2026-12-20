#!/usr/bin/env bash
# Every Vitest suite, run once per set of files: `pnpm ship` skips the tests for a commit whose files they
# already passed on, as `pnpm test:all` in preflight leaves them.
#
#   infra/tested.sh run   # run every suite here, and remember the files when they all pass
#   infra/tested.sh has   # whether they already passed on exactly the files here
#
# The files are named by the git tree they make, untracked ones included and CHANGELOG.md left out, since
# release notes change nothing the tests see. What passed is kept in .git/tested/, shared by every worktree.
set -euo pipefail

root="$(git rev-parse --show-toplevel)"
passed="$(git -C "$root" rev-parse --path-format=absolute --git-common-dir)/tested"

# The tree of the files as they stand, built in an index of its own so the real one is left alone.
tree() {
    local index
    index="$(mktemp)"
    cp "$(git -C "$root" rev-parse --path-format=absolute --git-path index)" "$index"
    GIT_INDEX_FILE="$index" git -C "$root" add --all -- . ':!CHANGELOG.md'
    GIT_INDEX_FILE="$index" git -C "$root" rm --cached --quiet --ignore-unmatch -- CHANGELOG.md
    GIT_INDEX_FILE="$index" git -C "$root" write-tree
    rm "$index"
}

case "${1:-}" in
    has)
        [[ -e "$passed/$(tree)" ]]
        ;;
    run)
        before="$(tree)"
        "$root/node_modules/.bin/vitest" run --root "$root"
        # A file edited during the run, as another session may do, leaves a set that never passed whole.
        if [[ "$(tree)" == "$before" ]]; then
            mkdir -p "$passed"
            touch "$passed/$before"
        fi
        ;;
    *)
        echo "usage: infra/tested.sh run|has (for part of the suite, pnpm vitest run …)" >&2
        exit 2
        ;;
esac
