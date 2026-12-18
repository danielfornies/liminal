#!/usr/bin/env bash
# Upload the game to the Static Web App that infra/main.bicep creates.
#
#   infra/deploy.sh             # build this working tree, uncommitted changes included, and deploy it
#   infra/deploy.sh path/dist   # deploy a build made elsewhere, such as a clean checkout of main
#
# Needs `az login` and Docker running. The upload always carries staticwebapp.config.json, the rule
# that only invited players get in: without it, anyone with the address could play.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
resource_group="${AZURE_RESOURCE_GROUP:-liminal-rg}"
app="${AZURE_STATIC_WEB_APP_NAME:-liminal}"

if [[ $# -gt 0 ]]; then
    dist="$(cd "$1" && pwd)"
else
    pnpm --dir "$root" build
    dist="$root/dist"
fi
cp "$root/staticwebapp.config.json" "$dist/"

token="$(az staticwebapp secrets list --name "$app" --resource-group "$resource_group" \
    --query properties.apiKey --output tsv)"
if [[ -z "$token" ]]; then
    echo "No deployment token for $app in $resource_group: deploy infra/main.bicep first." >&2
    exit 1
fi

# The upload runs in an Intel Linux container. swa deploy hands the files to StaticSitesClient,
# which ships for macOS only as an Intel binary, and an Apple Silicon Mac without Rosetta cannot
# run it ("spawn Unknown system error -86"). Docker runs the Linux build instead. The token goes in
# through the environment rather than the command line, and DOTNET_SYSTEM_GLOBALIZATION_INVARIANT
# spares the .NET uploader from needing ICU in the image.
#
# swa deploy signs its upload for about two minutes, so a very large one (all the music is
# ~150 MB) can fail with AuthenticationFailed on a slow connection. Run it again on a faster one.
export SWA_CLI_DEPLOYMENT_TOKEN="$token"
docker run --rm --platform linux/amd64 \
    -e SWA_CLI_DEPLOYMENT_TOKEN -e DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1 \
    -v "$dist":/site:ro \
    node:22 npx --yes @azure/static-web-apps-cli deploy /site --env production
