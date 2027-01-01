#!/usr/bin/env bash
# Download the music the game plays from its private container into public/music/, so the build carries it. A clip
# that src/design/musicLibrary.ts no longer names stays behind: the container keeps it until the next
# infra/upload-music.sh, and the site has no room for it (infra/AGENTS.md).
# The deploy workflow runs it; infra/upload-music.sh puts the music there and the key in the secret.
#
#   MUSIC_CONTAINER_URL='https://<account>.blob.core.windows.net/music?<sas>' infra/fetch-music.sh
#
# Fails rather than leave the folder empty, so a deploy never ships the game without its music.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
url="${MUSIC_CONTAINER_URL:?Set MUSIC_CONTAINER_URL to the address and read key of the music container (see infra/upload-music.sh).}"
base="${url%%\?*}"
key="${url#*\?}"
folder="$root/public/music"
mkdir -p "$folder"
played="$(sed -n "s/^ *id: '\([a-z0-9-]*\)',\$/\1.m4a/p" "$root/src/design/musicLibrary.ts")"
if [[ -z "$played" ]]; then
    echo "No clips named in src/design/musicLibrary.ts." >&2
    exit 1
fi

listing="$(curl --fail --silent --show-error --retry 3 "$base?restype=container&comp=list&$key")"
names="$(printf '%s' "$listing" | grep -o '<Name>[^<]*</Name>' | sed -e 's#<Name>##' -e 's#</Name>##' || true)"
count=0
while IFS= read -r name; do
    [[ -z "$name" ]] && continue
    # Only names the import makes, so nothing in the listing can write outside the folder.
    if [[ ! "$name" =~ ^[a-z0-9-]+\.m4a$ ]]; then
        echo "skipping unexpected blob $name" >&2
        continue
    fi
    if ! grep -qxF "$name" <<<"$played"; then
        echo "leaving $name behind: the game no longer plays it"
        continue
    fi
    curl --fail --silent --show-error --retry 3 --output "$folder/$name" "$base/$name?$key"
    count=$((count + 1))
done <<<"$names"

if [[ $count -eq 0 ]]; then
    echo "The music container holds nothing the game plays: run infra/upload-music.sh." >&2
    exit 1
fi
while IFS= read -r name; do
    [[ -e "$folder/$name" ]] || echo "$name is not in the container: run infra/upload-music.sh." >&2
done <<<"$played"
echo "Fetched $count tracks ($(du -sh "$folder" | cut -f1))."
