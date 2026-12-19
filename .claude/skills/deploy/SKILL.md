---
name: deploy
description: Publish Wake Up to its live site, upload new music for the deploys, or apply a change to infra/main.bicep, and check the result. Use when asked to deploy, ship, release or publish the game, to say what is live, or when a deploy fails.
---

**Every deploy is a real publish** to the live site. Deploy only when the user asked for it. What the
infrastructure is and why is in [`infra/AGENTS.md`](../../../infra/AGENTS.md).

## Which kind

| Changed | Do |
| --- | --- |
| The game | Push to `main`. The workflow tests, builds and publishes that commit. |
| The music | `node scripts/music/import.ts …` then `infra/upload-music.sh`, then deploy the game |
| `infra/main.bicep` | `az bicep build --file infra/main.bicep --stdout > /dev/null`, then `az deployment group create -g liminal-rg -f infra/main.bicep` |
| `staticwebapp.config.json` or `infra/deploy.sh` | Deploy the game; both ride along with every upload |

## The game: push, then watch

Run the `preflight` skill first. Then:

```sh
git push origin main
gh run list --workflow deploy.yml --limit 1     # find the run the push started
gh run watch <run-id> --exit-status            # exit status 0 means it published
```

A burst of pushes deploys the last one: a newer push replaces a queued run, and a running upload is never cut
off. If the run fails, `gh run view <run-id> --log-failed` shows why. The usual causes:

- **The tests failed.** Nothing was published. Fix them and push again.
- **`fetch-music.sh` failed.** The music key in `MUSIC_CONTAINER_URL` has expired or been revoked. Run
  `infra/upload-music.sh`, which writes a new one, then rerun with `gh run rerun <run-id>`.
- **The upload failed with `AuthenticationFailed`.** Rerun the workflow.

## By hand: deploy the commit, never the checkout

Only when the workflow cannot run. `pnpm run deploy` with no argument builds the working tree, uncommitted
changes and other sessions' half-finished work included. So build a clean commit instead:

```sh
WORKTREE=../liminal-deploy-$(date +%H%M%S)      # a path of this deploy's own
git fetch origin && git worktree add "$WORKTREE" origin/main
cp -R public/music "$WORKTREE/public/"          # gitignored, so the worktree has none; Vite copies it into dist
(cd "$WORKTREE" && pnpm install --frozen-lockfile && pnpm build)
infra/deploy.sh "$WORKTREE/dist"
git worktree remove --force "$WORKTREE"
```

This needs `az login` and, on a Mac, Docker running. If `public/music/` is empty here, run
`infra/fetch-music.sh` with `MUSIC_CONTAINER_URL` set, or the site ships silent.

## Check it is live

```sh
host=$(az staticwebapp show -n liminal -g liminal-rg --query defaultHostname -o tsv)
curl -sI "https://$host/" | grep -iE '^(HTTP|x-robots-tag)'   # 200, and noindex, nofollow, noarchive
```

If a browser tool is available, open the site and check the title card appears. Tell the user the commit
that is now live.
