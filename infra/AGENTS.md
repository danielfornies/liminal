# infra: hosting and deploys

The game is a static build on an Azure Static Web App, Free plan, $0. The music lives apart, in a private
blob container. Everything is declared in `main.bicep` and deployed into the resource group `liminal-rg`.
The `deploy` skill is the procedure for publishing; this file is what to know before changing any of it.

| File | What it does |
| --- | --- |
| `main.bicep` | The Static Web App and the music's storage account and container |
| `ship.sh` | The deploy, run by `deploy.yml` or as `pnpm ship`: waits for GitHub's tests on `origin/main`, builds a fresh worktree of it, writes release notes if none were, uploads, checks it is live |
| `deploy.sh` | Uploads a built `dist` with the deployment token |
| `upload-music.sh` | Mirrors `public/music/` into the private container and refreshes the deploy's read key |
| `fetch-music.sh` | Downloads the music before a build that has none, and fails rather than ship the game silent |
| `../.github/workflows/test.yml` | Every suite, dealt out evenly over ten machines (`scripts/tests/evenShards.ts`), on every push to any branch. A commit that passed on its branch is not tested again on `main` |
| `../.github/workflows/windows.yml` | Opens a few places of the built game in Chrome on Windows and photographs them (`scripts/looks/look.ts`), on every push to any branch, but for a commit that passed on its branch. No deploy waits for it |
| `../.github/workflows/passed.yml` | Says whether a commit pushed to `main` has passed a workflow before, for the two above |
| `../.github/workflows/deploy.yml` | Runs `ship.sh` when the tests pass on `main`, or by hand |
| `../.github/workflows/playthrough.yml` | Has the game play itself on one of GitHub's Macs, by hand, and keeps the report |
| `../.github/workflows/stores.yml` | Makes the game for itch.io and the desktop version, and tries them out ([`../desktop/AGENTS.md`](../desktop/AGENTS.md)) |
| `../CHANGELOG.md` | The release notes: what each deploy changed, for players, newest first |
| `../staticwebapp.config.json` | The `noindex` header on every file, a year's caching for `/assets/`, and the type `manifest.webmanifest` is served as |

## Rules

- **A push to `main` deploys.** Once `test.yml` passes there, `deploy.yml` runs `ship.sh`, which publishes
  the newest commit on `main`. `pnpm ship` does the same from the laptop, when GitHub cannot
  (`gh workflow run deploy.yml` starts it again by hand). Do not run both at once: the lock is per machine.
- **Deploy a commit, never the checkout.** `ship.sh` builds a fresh worktree of `origin/main`, so neither
  uncommitted work nor other sessions' half-finished edits reach the site. A lock in `.git/ship.lock`
  keeps two sessions from uploading at once.
- **A change the site is not built from publishes nothing**: the docs, `desktop/`, `infra/`, `scripts/` and the workflows.
- **The tests run on GitHub, not the laptop.** The repository is public, so its runners cost nothing, and
  `test.yml` runs every suite on every push. A push to `main` of a commit that has already passed on its branch
  passes at once and deploys, so wait for the branch to pass before landing it. `ship.sh` waits for that run on
  the commit it deploys, or on the newest earlier commit that differs from it only in `CHANGELOG.md`, and stops
  if it failed.
- **The tag `live` marks what the site serves.** `ship.sh` moves it once the site serves the new build, so
  `git log live..origin/main` lists what is waiting to go out.
- **Every deploy has release notes** at the top of `CHANGELOG.md`. The `deploy` skill writes them by hand.
  When none were written since `live`, `ship.sh` writes them from the commit subjects and pushes them
  before the upload, so hand-written notes go in the same push as the changes.
- **Check a template compiles before deploying it**: `az bicep build --file infra/main.bicep --stdout >
  /dev/null`. It needs no subscription.
- **`main.bicep` describes a live deployment.** Treat an edit as a change to something running, not a first
  run, and deploy it with `az deployment group create -g liminal-rg -f infra/main.bicep`.
- **Keep the site out of search engines.** `staticwebapp.config.json` sends
  `X-Robots-Tag: noindex, nofollow, noarchive` with every file, and `index.html` carries the same `robots`
  meta tag. There is deliberately no `robots.txt`: a crawler that may not fetch a page never sees its
  `noindex`, and can still list the bare address.
- **Browsers keep `/assets/` for a year without asking again.** Vite names every file there by a hash of its
  contents, so a changed file arrives under a new name. Never serve a file under `/assets/` whose name does not
  change with its contents.
- **The page and the worker that draws chunks load the same files** (`sharedChunkWorker` in `vite.config.ts`), so the
  rooms and props are downloaded once. The code ships in a chunk for each part, such as the rooms or three.js. The
  parts of the world import each other in circles, so a change to one renames them all, but three.js and the
  interface (`main`) keep their names. **No other part may import `src/App.ts`, `src/ui/`, `src/audio/` or
  `src/player/` for its code**, or the interface joins the circle and the worker loads it too.
- **The texture and music workers stay whole**, apart from three.js: they share little with the page, and start sooner so.
- **The signature needs nothing but `index.html`.** The build puts its typeface, cut down to its four
  letters, and the pointer inside the page, since both are under Vite's 4 kB. `src/boot.ts` holds it up while the
  game downloads. Keep both free of anything that has to be fetched first.
- **The game installs as an app without a service worker.** `public/manifest.webmanifest` and its icons are all a browser
  asks for. A service worker could go on serving an old build after a deploy, and the game is too large to keep whole
  for playing offline.
- **The title card downloads the first world's files** (`src/world/worldFiles.ts`): the texture worker and the
  scans, one at a time and at low priority, while the player is still choosing.
- **One build runs anywhere**: at the root of the site, in a folder of a store's, and on a desktop's disk. Its files are
  named from the page (`base: './'` in `vite.config.ts`). Name a file under `public/` with `servedUrl` (`src/shared/served.ts`),
  never by a path from the root.
- **The build stays under 1,000 files**, the most itch.io takes. The photographs of the rooms, about a thousand, are kept
  in `thumbnails/` and shipped as a pack for each page of the gallery (`src/ui/thumbnailPack.ts`). `scripts/stores/itch.ts`
  counts them.
- **No secret goes in the repository.** `deploy.sh` reads the deployment token through `az` at each
  upload. For the workflow, the token, the host name and the music key
  live in GitHub secrets (`AZURE_STATIC_WEB_APPS_TOKEN`, `AZURE_STATIC_WEB_APP_HOSTNAME`,
  `MUSIC_CONTAINER_URL`).

## The Static Web App

- **Not linked to the repository** (`provider: 'Custom'`). A `repositoryUrl` would make Azure generate a
  GitHub workflow of its own, a second pipeline beside `deploy.yml`.
- **No preview environments** (`stagingEnvironmentPolicy: 'Disabled'`). Each would be another public copy of
  the site on a hostname nobody watches.
- **`allowConfigFileUpdates: true`** lets the uploaded `staticwebapp.config.json`, which holds the `noindex`
  header, take effect.
- **Its region is limited to five.** Static Web Apps runs only in `westeurope`, `eastasia`, `centralus`,
  `eastus2` and `westus2`. `westeurope` has refused new apps with `RequestDisallowedByAzure`, so the default
  is `eastus2`. The region places only the unused functions backend, since files are served from the edge.
- **The Free plan holds 250 MB, and the build nearly fills it**: 262,144,000 bytes by plain file size. A larger build is
  refused with `BadRequest`, and the site stays as it was, so `room.ts` measures every build before it is uploaded, and each
  deploy's log says how much is left. Look there before adding anything of a megabyte or more.
- **Most of the site is music**, AAC at 112 kbps, about 0.84 MB a minute. More of it needs other clips shortened or left out,
  or a lower bit rate. Measure `dist/` after an import, before uploading the music: `node infra/room.ts dist`.

## The music store

The music is not in the repository. It lives in a private blob container, `music`, in the storage account
`main.bicep` creates beside the site, found by its tag `purpose: liminal-music`. Nothing in it can be read
anonymously. Built into the site, the music is as public as the game.

- `fetch-music.sh` brings a build only the clips that `src/design/musicLibrary.ts` names, so one taken out of the library
  leaves the site with the next deploy, whether or not the container still holds it.
- `upload-music.sh` mirrors `public/music/` into the container, sending only what changed. It puts a
  read-only key, valid two years, in the `MUSIC_CONTAINER_URL` secret. Run it after every import, and again
  within two years to renew the key.
- The key hangs on the container's stored access policy `deploy-read`, so deleting the policy revokes it at
  once:

  ```sh
  az storage container policy delete -c music -n deploy-read \
    --account-name "$(az storage account list -g liminal-rg --query "[?tags.purpose=='liminal-music'].name | [0]" -o tsv)"
  ```

## Deploying from the laptop

`ship.sh` needs `az login` (or the token in `SWA_CLI_DEPLOYMENT_TOKEN`). Off Intel Linux it also needs
Docker, since the uploader has no build for Apple Silicon and runs in an Intel Linux container. It takes the
music from the main checkout's `public/music/`, or fetches it with `MUSIC_CONTAINER_URL` when that is empty. The upload is signed for about two minutes. An upload of about 150 MB or more
can outlast that on a slow connection and fail with `AuthenticationFailed`, so run it again on a faster one.

## If you ever add a budget

Azure budgets do not stop spending: they only send mail. **A budget's start date must be a constant** on
the first of a month, never `utcNow()`. Azure refuses to move an existing budget's start date, and that
fails the whole template from the next month on.
