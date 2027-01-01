#!/usr/bin/env bash
# The only command that the GitHub deploy key may run (see authorized_keys on the server).
# Input: the commit to deploy as the SSH command, and a short-lived registry token on stdin.
set -euo pipefail

commit="${SSH_ORIGINAL_COMMAND:-}"
if [[ ! "$commit" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Expected a full commit id" >&2
  exit 1
fi

cd "$(dirname "$(readlink -f "$0")")"
exec 9> .deploy.lock
flock 9

# A separate Docker login, so that other projects on this server keep theirs.
DOCKER_CONFIG="$(mktemp -d)"
export DOCKER_CONFIG
trap 'rm -rf "$DOCKER_CONFIG"' EXIT
docker login ghcr.io -u github-actions --password-stdin

previous="$(sed -n 's/^IMAGE_TAG=//p' .env)"
start() {
  sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$1/" .env
  docker compose pull --quiet backend frontend && docker compose up -d --wait --wait-timeout 60 && answers
}
answers() {
  for _ in $(seq 1 20); do
    docker compose exec -T backend wget -qO- http://127.0.0.1:9000/health && return 0
    sleep 1
  done
  return 1
}

if start "$commit"; then
  echo "Deployed $commit"
  exit 0
fi
docker compose logs --tail 40 backend >&2 || true
if [[ "$previous" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Going back to $previous" >&2
  start "$previous" >&2
fi
exit 1
