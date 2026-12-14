#!/usr/bin/env bash
# Pulls the latest main and (re)builds the stack. Run on the server, from the repo.
# The GitHub Actions "Deploy" workflow runs this over SSH after every push to main.
set -euo pipefail

# Wrapped in a function so bash reads the whole script before git reset can change it.
main() {
  cd "$(dirname "$0")/.."

  BRANCH="${DEPLOY_BRANCH:-main}"
  git fetch --quiet origin "$BRANCH"
  git reset --quiet --hard "origin/$BRANCH"
  echo "Deploying $(git log -1 --format='%h %s')"

  compose() { docker compose -f compose.yaml -f deploy/compose.prod.yaml "$@"; }
  compose up -d --build --remove-orphans
  docker image prune -f >/dev/null

  # Wait for WildFly to report healthy (first boot can take a minute on a small VM).
  for i in $(seq 1 60); do
    if compose exec -T impeccable-board curl -fs http://127.0.0.1:8080/api/health >/dev/null 2>&1; then
      echo "Healthy. Live at https://$(grep -E '^SITE_ADDRESS=' .env | cut -d= -f2-)"
      exit 0
    fi
    sleep 5
  done
  echo "The app did not become healthy in 5 minutes. Recent logs:" >&2
  compose logs --tail=80 impeccable-board >&2
  exit 1
}
main "$@"
