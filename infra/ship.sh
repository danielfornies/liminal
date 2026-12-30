#!/usr/bin/env bash
# Publish the newest commit on origin/main to the live site (README → Hosting). GitHub runs it after the tests
# pass on main (.github/workflows/deploy.yml), and it runs from this machine as well.
#
#   pnpm ship                # once the tests pass on GitHub, build and upload origin/main, then check it is live
#   pnpm ship --skip-tests   # build and upload without waiting for them
#
# The tests run on GitHub on every push (.github/workflows/test.yml). It waits for that run on the commit,
# or on an earlier one whose files differ from it only in CHANGELOG.md, and stops if it failed.
# It builds a fresh worktree of origin/main, never a checkout, so uncommitted work and other sessions'
# half-finished edits never reach the site. The music comes from the main checkout's public/music/, or,
# when that is empty, from the private container at MUSIC_CONTAINER_URL. Needs `az login`, or both
# SWA_CLI_DEPLOYMENT_TOKEN and AZURE_STATIC_WEB_APP_HOSTNAME, and, off Intel Linux, Docker running.
#
# Every deploy has its release notes at the top of CHANGELOG.md. When none were written since the last
# deploy, it writes them from the commit subjects and pushes them first. The tag `live` marks what the site
# serves, and moves once the upload is live.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
resource_group="${AZURE_RESOURCE_GROUP:-liminal-rg}"
app="${AZURE_STATIC_WEB_APP_NAME:-liminal}"

tests=true
case "${1:-}" in
    '') ;;
    --skip-tests) tests=false ;;
    *)
        echo "usage: pnpm ship [--skip-tests]" >&2
        exit 2
        ;;
esac

# Fail before the slow part when something the upload needs is missing.
if $tests && ! gh auth status >/dev/null 2>&1; then
    echo "Sign in to GitHub first, to see the tests: gh auth login" >&2
    exit 1
fi
host="${AZURE_STATIC_WEB_APP_HOSTNAME:-}"
if [[ -z "${SWA_CLI_DEPLOYMENT_TOKEN:-}" || -z "$host" ]] && ! az account show >/dev/null 2>&1; then
    echo "Sign in to Azure first: az login" >&2
    exit 1
fi
if [[ "$(uname -s)-$(uname -m)" != Linux-x86_64 ]] && ! docker info >/dev/null 2>&1; then
    echo "Start Docker first: the upload runs in a container (infra/deploy.sh)." >&2
    exit 1
fi

# The repository's .git, shared by every worktree, and the main checkout beside it, which holds the music.
common="$(git -C "$root" rev-parse --path-format=absolute --git-common-dir)"
checkout="$(dirname "$common")"

# One deploy at a time on this machine, whichever session starts it, so an older build never lands
# after a newer one.
lock="$common/ship.lock"
if ! mkdir "$lock" 2>/dev/null; then
    echo "Another deploy is running. If none is, one was cut off: remove $lock and try again." >&2
    exit 1
fi
worktree="$(mktemp -d)/liminal"
cleanup() {
    git -C "$checkout" worktree remove --force "$worktree" 2>/dev/null || true
    rmdir "$lock"
}
trap cleanup EXIT

git -C "$checkout" fetch --quiet --force origin main 'refs/tags/live:refs/tags/live'
git -C "$checkout" worktree add --quiet --detach "$worktree" origin/main
cd "$worktree"

# What the site is not built from: a change to these alone leaves nothing to publish.
if git diff --quiet live HEAD -- . ':!*.md' ':!desktop' ':!infra' ':!scripts' ':!.github' ':!.claude'; then
    echo "The site already serves $(git log -1 --format='%h %s' live)."
    exit 0
fi

echo "Deploying $(git log -1 --format='%h %s')"

if compgen -G "$checkout/public/music/*.m4a" >/dev/null; then
    cp -R "$checkout/public/music" public/
else
    # Fails rather than leave the folder empty, so the site never ships silent.
    infra/fetch-music.sh
fi

# The Test run that vouches for HEAD: on it, or on the newest commit before it with the same files but for
# CHANGELOG.md, since release notes change nothing the tests see. Empty while none has started. A run cancelled on a
# branch, as when a newer commit is pushed there, says nothing of the commit.
test_run() {
    local commit run
    for commit in $(git rev-list --first-parent --max-count=20 HEAD); do
        git diff --quiet "$commit" HEAD -- . ':!CHANGELOG.md' || return 0
        run="$(gh run list --workflow test.yml --commit "$commit" --limit 5 --json databaseId,conclusion \
            --jq 'map(select(.conclusion != "cancelled"))[0].databaseId // empty')"
        if [[ -n "$run" ]]; then
            echo "$run"
            return 0
        fi
    done
}

if $tests; then
    # A push starts its run within seconds; wait a minute for it to show.
    run=""
    for _ in {1..12}; do
        run="$(test_run)"
        [[ -n "$run" ]] && break
        sleep 5
    done
    if [[ -z "$run" ]]; then
        echo "No test run on GitHub covers $(git log -1 --format=%h). Push it, or start one: gh workflow run test.yml" >&2
        exit 1
    fi
    url="$(gh run view "$run" --json url --jq .url)"
    echo "Waiting for the tests on GitHub: $url"
    if ! gh run watch "$run" --exit-status --interval 20 >/dev/null; then
        echo "The tests failed on GitHub: $url" >&2
        exit 1
    fi
    echo "The tests passed."
fi

pnpm install --frozen-lockfile --silent
pnpm build

# Release notes from the commit subjects, when no one has written them since the last deploy. They are
# written once the build has passed, and leave the build as it is: CHANGELOG.md is not part of the site.
if git diff --quiet live HEAD -- CHANGELOG.md; then
    {
        echo "## $(date '+%-d %B %Y, %H:%M')"
        echo
        git log --reverse --no-merges --format='- %s' live..HEAD
    } >notes.md
    # The heading and its introduction stay first; the newest deploy comes right after them.
    awk 'FNR == NR { notes = notes $0 "\n"; next } !done && /^## / { printf "%s\n", notes; done = 1 } { print }
        END { if (!done) printf "\n%s", notes }' notes.md CHANGELOG.md >CHANGELOG.next
    mv CHANGELOG.next CHANGELOG.md
    rm notes.md
    git add CHANGELOG.md
    git commit --quiet -m 'Write down what this deploy changes in the release notes'
    if ! git push --quiet origin HEAD:main; then
        echo "main moved while the release notes were written. Run pnpm ship again." >&2
        exit 1
    fi
fi
commit="$(git log -1 --format='%h %s')"

infra/deploy.sh dist

# The built index.html names every hashed asset, so the site serving the same one means this build is live.
if [[ -z "$host" ]]; then
    host="$(az staticwebapp show --name "$app" --resource-group "$resource_group" --query defaultHostname --output tsv)"
fi
for _ in {1..12}; do
    if curl --fail --silent "https://$host/" | cmp -s - dist/index.html; then
        git tag --force live HEAD
        git push --quiet --force origin refs/tags/live
        echo "Live at https://$host/: $commit"
        exit 0
    fi
    sleep 5
done
echo "Uploaded, but https://$host/ does not serve this build after a minute. Check it by hand." >&2
exit 1
