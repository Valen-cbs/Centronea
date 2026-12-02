#!/usr/bin/env bash
set -euo pipefail

if [[ $# -gt 1 || ( $# -eq 1 && "$1" != "--push" ) ]]; then
  printf 'Uso: bash scripts/check-before-push.sh [--push]\n' >&2
  exit 2
fi

cd "$(git rev-parse --show-toplevel)"
expected_node=$(cat .node-version)
if [[ $(node -p 'process.versions.node.split(".")[0]') != "$expected_node" ]]; then
  printf 'Usá Node.js %s, la misma versión mayor que GitHub Actions.\n' "$expected_node" >&2
  exit 1
fi

if [[ -n $(git status --porcelain) ]]; then
  printf 'Confirmá en git los cambios que querés validar y conservá aparte los cambios locales.\n' >&2
  exit 1
fi

revision=$(git rev-parse HEAD)
if [[ ${1:-} == --push ]]; then
  branch=$(git symbolic-ref --short HEAD)
fi
git fetch --no-tags origin refs/heads/main:refs/remotes/origin/main
base=$(git rev-parse refs/remotes/origin/main)
if ! candidate=$(git merge-tree --write-tree "$base" "$revision"); then
  printf 'No se pudo combinar el commit con main. Resolvé los conflictos antes de publicar.\n%s\n' "$candidate" >&2
  exit 1
fi

scratch=$(mktemp -d "${TMPDIR:-/tmp}/centronea-publish.XXXXXX")
database_container=
cleanup() {
  if [[ -n "$database_container" ]]; then
    docker stop "$database_container" >/dev/null 2>&1 || true
  fi
  rm -rf -- "$scratch"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

printf 'Validando %s sobre main %s con %s\n' "$revision" "$base" "$(node --version)"
git archive "$candidate" | tar -x -C "$scratch"
(
  cd "$scratch"
  export CI=true
  unset DATABASE_URL MIGRATION_DATABASE_URL VERCEL VERCEL_ENV R2_PUBLIC_URL R2_LEGACY_PUBLIC_URLS
  npm ci --no-audit
  npm run quality
  if [[ ${PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD:-} != 1 ]]; then
    npm exec -- playwright install --only-shell chromium
  fi
  npm run test:browser
)

if [[ -z ${TEST_DATABASE_URL:-} ]]; then
  password=$(node -p 'require("node:crypto").randomBytes(24).toString("hex")')
  database_container=$(POSTGRES_PASSWORD="$password" docker run --detach --rm \
    --env POSTGRES_PASSWORD --env POSTGRES_DB=centronea_test \
    --publish 127.0.0.1::5432 postgres:16-alpine)
  for attempt in {1..30}; do
    if docker exec "$database_container" pg_isready -h 127.0.0.1 -U postgres -d centronea_test >/dev/null; then
      break
    fi
    sleep 1
  done
  docker exec "$database_container" pg_isready -h 127.0.0.1 -U postgres -d centronea_test
  database_address=$(docker port "$database_container" 5432/tcp)
  export TEST_DATABASE_URL="postgresql://postgres:$password@$database_address/centronea_test"
fi
(cd "$scratch" && CI=true npm run test:database)

if [[ ${1:-} == --push ]]; then
  git fetch --no-tags origin refs/heads/main:refs/remotes/origin/main
  if [[ $(git rev-parse refs/remotes/origin/main) != "$base" ]]; then
    printf 'main cambió durante el control. Volvé a validar la combinación actual.\n' >&2
    exit 1
  fi
  if [[ $(git rev-parse HEAD) != "$revision" || $(git symbolic-ref --short HEAD) != "$branch" || -n $(git status --porcelain) ]]; then
    printf 'La rama de trabajo cambió durante el control. Volvé a validar el commit que querés publicar.\n' >&2
    exit 1
  fi
  git push origin "$revision:refs/heads/$branch"
else
  printf 'Validación de publicación aprobada para %s.\n' "$revision"
fi
