#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
[[ ${DOCKER_USER:-} =~ ^[a-z0-9][a-z0-9_-]*$ ]]
[[ ${IMAGE_DIGEST:-} =~ ^sha256:[a-f0-9]{64}$ ]]
[[ ${DEPLOY_SHA:-} =~ ^[a-f0-9]{40}$ ]]
[[ ${EC2_HOST:-} =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]]
[[ ${EC2_SSH_USER:-} =~ ^[a-z_][a-z0-9_-]*$ ]]
: "${EC2_SSH_KEY:?}" "${EC2_KNOWN_HOSTS:?}" "${DEPLOY_RUNNER_LABELS:?Agree runner connectivity with Santiago first}"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
printf '%s\n' "$EC2_SSH_KEY" > "$scratch/key"
printf '%s\n' "$EC2_KNOWN_HOSTS" > "$scratch/known_hosts"
unset EC2_SSH_KEY
ssh_options=(-i "$scratch/key" -o IdentitiesOnly=yes -o BatchMode=yes
  -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$scratch/known_hosts" -o ConnectTimeout=15)
target="$EC2_SSH_USER@$EC2_HOST"
# Fixed archive contents; no private .env or credentials travel in the bundle.
tar -czf "$scratch/release.tar.gz" compose.prod.yaml scripts/deploy-remote.sh
ssh "${ssh_options[@]}" "$target" "umask 077; mkdir -p /tmp/aguafix-$DEPLOY_SHA"
scp "${ssh_options[@]}" "$scratch/release.tar.gz" "$target:/tmp/aguafix-$DEPLOY_SHA/release.tar.gz"
ssh "${ssh_options[@]}" "$target" "set -eu; cd /tmp/aguafix-$DEPLOY_SHA; tar -xzf release.tar.gz; sudo -n bash scripts/deploy-remote.sh '$DOCKER_USER/aguafix-api@$IMAGE_DIGEST' '$DEPLOY_SHA'; cd /; rm -rf /tmp/aguafix-$DEPLOY_SHA"
