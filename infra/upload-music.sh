#!/usr/bin/env bash
# Mirror public/music/ into the private `music` container that infra/main.bicep creates, and give the
# deploy workflow read access to it.
#
#   infra/upload-music.sh            # upload what changed, remove what is gone, refresh the deploy key
#   infra/upload-music.sh --no-key   # only mirror the files
#
# Make public/music/ first with `node scripts/music/import.ts`. Needs `az login`, and `gh` signed in
# to set the MUSIC_CONTAINER_URL secret. The key is a read-and-list SAS under the container's stored
# access policy `deploy-read`, valid two years from each run; deleting that policy revokes it at once:
#
#   az storage container policy delete -c music -n deploy-read --account-name <account>
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
resource_group="${AZURE_RESOURCE_GROUP:-liminal-rg}"
folder="$root/public/music"
container=music
policy=deploy-read

account="$(az storage account list --resource-group "$resource_group" \
    --query "[?tags.purpose=='liminal-music'].name | [0]" --output tsv)"
if [[ -z "$account" ]]; then
    echo "No music storage in $resource_group: deploy infra/main.bicep first." >&2
    exit 1
fi
shopt -s nullglob
files=("$folder"/*.m4a)
if [[ ${#files[@]} -eq 0 ]]; then
    echo "No music in $folder: run node scripts/music/import.ts first." >&2
    exit 1
fi

# az storage reads these, which keeps the account key off every command line.
AZURE_STORAGE_ACCOUNT="$account"
AZURE_STORAGE_KEY="$(az storage account keys list --account-name "$account" --resource-group "$resource_group" \
    --query '[0].value' --output tsv)"
export AZURE_STORAGE_ACCOUNT AZURE_STORAGE_KEY

# What the container holds already, as "name md5" lines, so unchanged files are not sent again.
stored="$(az storage blob list --container-name "$container" --num-results '*' \
    --query "[].[name, properties.contentSettings.contentMd5]" --output tsv)"

for file in "${files[@]}"; do
    name="$(basename "$file")"
    md5="$(openssl md5 -binary "$file" | base64)"
    if grep -qxF "$name	$md5" <<<"$stored"; then
        continue
    fi
    echo "uploading $name"
    az storage blob upload --container-name "$container" --name "$name" --file "$file" \
        --content-type audio/mp4 --content-md5 "$md5" --overwrite --only-show-errors --output none
done

while IFS=$'\t' read -r name _; do
    if [[ -n "$name" && ! -e "$folder/$name" ]]; then
        echo "removing $name"
        az storage blob delete --container-name "$container" --name "$name" --only-show-errors --output none
    fi
done <<<"$stored"

[[ "${1:-}" == --no-key ]] && exit 0

expiry="$(date -u -v+2y +%Y-%m-%dT%H:%MZ 2>/dev/null || date -u -d '+2 years' +%Y-%m-%dT%H:%MZ)"
policies="$(az storage container policy list --container-name "$container" --query "keys(@)" --output tsv)"
if grep -qxF "$policy" <<<"$policies"; then
    az storage container policy update --container-name "$container" --name "$policy" \
        --permissions rl --expiry "$expiry" --only-show-errors >/dev/null
else
    az storage container policy create --container-name "$container" --name "$policy" \
        --permissions rl --expiry "$expiry" --only-show-errors >/dev/null
fi
sas="$(az storage container generate-sas --name "$container" --policy-name "$policy" --https-only --output tsv)"
# Through stdin, not an argument, so the key never shows in the process list.
printf '%s' "https://$account.blob.core.windows.net/$container?$sas" |
    gh secret set MUSIC_CONTAINER_URL --repo "$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
echo "Deploy key for $account/$container valid until $expiry, in the MUSIC_CONTAINER_URL secret."
