#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
image=${1:?image digest required}
version=${2:?commit required}
[[ $image =~ ^[a-z0-9][a-z0-9_-]*/aguafix-api@sha256:[a-f0-9]{64}$ ]]
[[ $version =~ ^[a-f0-9]{40}$ ]]
app=/opt/aguafix
# Runtime overrides must come from the release file, not the administrator shell.
unset APP_VERSION AGUAFIX_IMAGE
[[ -s $app/.env && -s $app/compose.prod.yaml ]]
exec 9>"$app/.deploy.lock"
flock -n 9 || { echo 'Another deployment is running.' >&2; exit 1; }
release="$app/releases/$version"
[[ ! -e $release ]] || { echo 'Release already exists; review/recover before retry.' >&2; exit 1; }
install -d -m 0700 "$release" "$release/previous"
install -m 0600 compose.prod.yaml "$release/compose.prod.yaml"
printf 'AGUAFIX_IMAGE=%s\nAPP_VERSION=%s\n' "$image" "$version" > "$release/deployment.env"
compose=(docker compose --project-directory "$app" --env-file "$app/.env" --env-file "$release/deployment.env" -f "$release/compose.prod.yaml")
"${compose[@]}" config --quiet
"${compose[@]}" pull
cp "$app/compose.prod.yaml" "$release/previous/compose.prod.yaml"
if [[ -s $app/deployment.env ]]; then
  cp "$app/deployment.env" "$release/previous/deployment.env"
else
  # Capture initial bootstrap image/version before switching away from it.
  container=$(docker compose --project-directory "$app" --env-file "$app/.env" -f "$app/compose.prod.yaml" ps -q api)
  [[ -n $container ]]
  old_image=$(docker inspect --format '{{.Config.Image}}' "$container")
  pinned=$(docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$old_image" | head -n 1)
  if [[ -n $pinned ]]; then old_image=$pinned; fi
  old_version=$(docker exec "$container" node -p 'process.env.APP_VERSION || "3.0.0"')
  printf 'AGUAFIX_IMAGE=%s\nAPP_VERSION=%s\n' "$old_image" "$old_version" > "$release/previous/deployment.env"
fi
"${compose[@]}" up -d --wait --wait-timeout 180
container=$("${compose[@]}" ps -q api)
actual=$(docker inspect --format '{{.Image}}' "$container")
expected=$(docker image inspect --format '{{.Id}}' "$image")
[[ $actual == "$expected" ]]
docker image inspect --format '{{json .RepoDigests}}' "$image" |
  grep -Fq "${image#*@}"
docker exec -e EXPECTED_VERSION="$version" "$container" node -e '
fetch("http://127.0.0.1:3000/", {signal: AbortSignal.timeout(5000)})
.then(async r => { const j = await r.json(); if (r.status !== 200 || j.service !== "AguaFix API" || j.status !== "ok" || j.version !== process.env.EXPECTED_VERSION) process.exit(1); })
.catch(() => process.exit(1));'
install -m 0600 "$release/deployment.env" "$app/deployment.env"
install -m 0640 "$release/compose.prod.yaml" "$app/compose.prod.yaml"
printf 'Deployment started: %s\n' "$version"
