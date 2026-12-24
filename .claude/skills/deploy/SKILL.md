---
name: deploy
description: Publish Wake Up to its live site with its release notes, upload new music for the deploys, or apply a change to infra/main.bicep, and check the result. Use when asked to deploy, ship, release or publish the game, to say what is live, or when a deploy fails.
---

**Every deploy is a real publish** to the live site. Deploy only when the user asked for it. What the
infrastructure is and why is in [`infra/AGENTS.md`](../../../infra/AGENTS.md).

## Which kind

| Changed | Do |
| --- | --- |
| The game | Write the release notes, then push to `main` |
| The music | `node scripts/music/import.ts …` then `infra/upload-music.sh`, then deploy the game (`gh workflow run deploy.yml` if nothing else changed, or `pnpm ship`) |
| `infra/main.bicep` | `az bicep build --file infra/main.bicep --stdout > /dev/null`, then `az deployment group create -g liminal-rg -f infra/main.bicep` |
| `staticwebapp.config.json` or `infra/deploy.sh` | Deploy the game; both ride along with every upload |

## The game: release notes, then push

A push to `main` deploys once its tests pass (`.github/workflows/deploy.yml` runs `infra/ship.sh`).

1. **See what goes out.** `git fetch origin --tags --force && git log --no-merges --format='%h %s' live..HEAD`
   lists every commit since the last deploy. If it is empty, the site is up to date.
2. **Write the release notes.** Add a section at the top of `CHANGELOG.md`, right under its introduction,
   headed with today's date (`## 20 December 2026`). Write one bullet per change a player would notice, in
   plain words for someone who plays the game and never reads code: what they now see, hear or can do. Merge
   commits that touch the same thing into one bullet. Leave out what a player cannot notice: refactors,
   tests, docs, tooling. Keep each bullet to a sentence or two.
3. **Commit the notes and push them with the changes**, with the message "Write down what this deploy changes
   in the release notes". Notes pushed after the changes are too late.
4. **Watch it.** `gh run list --workflow deploy.yml --limit 1` shows the run, which starts when the tests
   end. `pnpm ship` deploys from the laptop instead, if GitHub cannot. It fails early without
   `gh auth login`, `az login` or Docker.

If you skip step 2, the deploy writes the notes from the commit subjects instead. That is a fallback: the
subjects are long and name every small change.

`pnpm ship` stops with a message in these cases:

- **The tests failed on GitHub, or the build failed.** Nothing was pushed or published. It prints the run's
  link. Fix them, push and ship again.
- **No test run on GitHub covers the commit.** It was never pushed, or the run was never started. Start one
  with `gh workflow run test.yml` and ship again.
- **`main` moved while it pushed its own release notes.** Run it again.
- **Another deploy is running.** If none is, an earlier one was cut off: remove `.git/ship.lock`.
- **`fetch-music.sh` failed.** The main checkout has no `public/music/`, and the key in
  `MUSIC_CONTAINER_URL` is missing or has expired. Run `infra/upload-music.sh` from a checkout that has the
  music, which writes a new key, or copy the music in.
- **The upload failed with `AuthenticationFailed`.** Run it again, on a faster connection if it repeats.
- **The site does not serve the build after a minute.** Check it by hand, below. `live` has not moved.

## Check it is live

```sh
host=$(az staticwebapp show -n liminal -g liminal-rg --query defaultHostname -o tsv)
curl -sI "https://$host/" | grep -iE '^(HTTP|x-robots-tag)'   # 200, and noindex, nofollow, noarchive
```

`pnpm ship` already compares the site's `index.html` with the build. If a browser tool is available, open
the site and check the title card appears. Tell the user the commit that is now live and the release notes it
went out with.
