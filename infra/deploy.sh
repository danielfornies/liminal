#!/usr/bin/env bash
# Upload a built game to the Static Web App that infra/main.bicep creates. `pnpm ship` builds a clean
# worktree of origin/main and hands its dist here.
#
#   infra/deploy.sh path/dist
#
# Needs `az login`, or the token in SWA_CLI_DEPLOYMENT_TOKEN as the GitHub workflow gives it, and
# on a Mac, Docker running. The upload always carries staticwebapp.config.json, which keeps the
# public site out of search engines.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
resource_group="${AZURE_RESOURCE_GROUP:-liminal-rg}"
app="${AZURE_STATIC_WEB_APP_NAME:-liminal}"

if [[ $# -ne 1 ]]; then
    echo "usage: infra/deploy.sh path/dist (to build and deploy origin/main, run pnpm ship)" >&2
    exit 2
fi
dist="$(cd "$1" && pwd)"
cp "$root/staticwebapp.config.json" "$dist/"
node "$root/infra/room.ts" "$dist"

token="${SWA_CLI_DEPLOYMENT_TOKEN:-}"
if [[ -z "$token" ]]; then
    token="$(az staticwebapp secrets list --name "$app" --resource-group "$resource_group" \
        --query properties.apiKey --output tsv)"
fi
if [[ -z "$token" ]]; then
    echo "No deployment token for $app in $resource_group: deploy infra/main.bicep first." >&2
    exit 1
fi
export SWA_CLI_DEPLOYMENT_TOKEN="$token"

# swa deploy signs its upload for about two minutes, so a very large one (all the music is
# ~150 MB) can fail with AuthenticationFailed on a slow connection. Run it again on a faster one.
if [[ "$(uname -s)-$(uname -m)" == Linux-x86_64 ]]; then
    npx --yes @azure/static-web-apps-cli deploy "$dist" --env production
else
    # Anywhere else, the upload runs in an Intel Linux container. swa deploy hands the files to
    # StaticSitesClient, which ships for macOS only as an Intel binary, and an Apple Silicon Mac
    # without Rosetta cannot run it ("spawn Unknown system error -86"). The token goes in through
    # the environment rather than the command line, and DOTNET_SYSTEM_GLOBALIZATION_INVARIANT
    # spares the .NET uploader from needing ICU in the image.
    docker run --rm --platform linux/amd64 \
        -e SWA_CLI_DEPLOYMENT_TOKEN -e DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1 \
        -v "$dist":/site:ro \
        node:22 npx --yes @azure/static-web-apps-cli deploy /site --env production
fi
