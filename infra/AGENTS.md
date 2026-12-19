# infra: hosting and deploys

The game is a static build on an Azure Static Web App, Free plan, $0. The music lives apart, in a private
blob container. Everything is declared in `main.bicep` and deployed into the resource group `liminal-rg`.
The `deploy` skill is the procedure for publishing; this file is what to know before changing any of it.

| File | What it does |
| --- | --- |
| `main.bicep` | The Static Web App and the music's storage account and container |
| `deploy.sh` | Builds the game, or takes a built `dist`, and uploads it with the deployment token (`pnpm run deploy`) |
| `upload-music.sh` | Mirrors `public/music/` into the private container and refreshes the deploy's read key |
| `fetch-music.sh` | Downloads the music in CI before the build, and fails rather than ship the game silent |
| `../.github/workflows/deploy.yml` | On every push to `main`: the tests in three shards side by side, then fetch the music, build, upload |
| `../staticwebapp.config.json` | The `noindex` header on every file |

## Rules

- **A push to `main` is a deploy.** The workflow builds the pushed commit, not anyone's working tree, so
  nothing uncommitted reaches the site. Prefer it to deploying by hand.
- **Deploy a commit, never the checkout.** `pnpm run deploy` with no argument builds the working tree,
  uncommitted changes included. To deploy by hand, build a clean worktree of `origin/main` and pass its
  `dist` (the `deploy` skill has the steps).
- **Check a template compiles before deploying it**: `az bicep build --file infra/main.bicep --stdout >
  /dev/null`. It needs no subscription.
- **`main.bicep` describes a live deployment.** Treat an edit as a change to something running, not a first
  run, and deploy it with `az deployment group create -g liminal-rg -f infra/main.bicep`.
- **Keep the site out of search engines.** `staticwebapp.config.json` sends
  `X-Robots-Tag: noindex, nofollow, noarchive` with every file, and `index.html` carries the same `robots`
  meta tag. There is deliberately no `robots.txt`: a crawler that may not fetch a page never sees its
  `noindex`, and can still list the bare address.
- **No secret goes in the repository.** The deployment token and the music key live in GitHub secrets
  (`AZURE_STATIC_WEB_APPS_TOKEN`, `MUSIC_CONTAINER_URL`).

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
- **The Free plan holds 250 MB.** The build is mostly music, about 90 MB of clips as AAC at 128 kbps.

## The music store

The music is not in the repository. It lives in a private blob container, `music`, in the storage account
`main.bicep` creates beside the site, found by its tag `purpose: liminal-music`. Nothing in it can be read
anonymously. Built into the site, the music is as public as the game.

- `upload-music.sh` mirrors `public/music/` into the container, sending only what changed. It puts a
  read-only key, valid two years, in the `MUSIC_CONTAINER_URL` secret. Run it after every import, and again
  within two years to renew the key.
- The key hangs on the container's stored access policy `deploy-read`, so deleting the policy revokes it at
  once:

  ```sh
  az storage container policy delete -c music -n deploy-read \
    --account-name "$(az storage account list -g liminal-rg --query "[?tags.purpose=='liminal-music'].name | [0]" -o tsv)"
  ```

## Deploying by hand

`deploy.sh` needs `az login` (or the token in `SWA_CLI_DEPLOYMENT_TOKEN`). Off Intel Linux it also needs
Docker, since the uploader has no build for Apple Silicon and runs in an Intel Linux container. It takes the
music from `public/music/`. The upload is signed for about two minutes. An upload of about 150 MB or more
can outlast that on a slow connection and fail with `AuthenticationFailed`, so run it again on a faster one.

## If you ever add a budget

Azure budgets do not stop spending: they only send mail. **A budget's start date must be a constant** on
the first of a month, never `utcNow()`. Azure refuses to move an existing budget's start date, and that
fails the whole template from the next month on.
