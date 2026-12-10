#!/usr/bin/env bash
# Hexamap — gate qualité déterministe.
#
# Critère binaire : exit 0 = la modification est acceptée, tout autre code = refusée.
# Chaque couche affiche son en-tête `=== gate: <nom> ===` pour qu'une session d'agent
# (ou un humain) identifie immédiatement ce qui a échoué. Fail-fast : la première
# couche rouge arrête tout, du moins cher au plus cher.
#
# Les couches et leurs overrides sont documentés dans GATE-NOTES.md.
set -euo pipefail

cd "$(dirname "$0")/.."

# ---------------------------------------------------------------------------
# Ré-exécution dans le conteneur.
#
# AGENTS.md règle 1 : tout tourne dans Docker. Et les spécifications y sont de
# toute façon obligatoires : `.env` pointe la base vers l'hôte Docker `db`, que
# l'hôte ne résout pas (`getaddrinfo ENOTFOUND db`). Depuis l'hôte, on se relance
# donc une fois dans le service `dev`, qui partage le réseau `backend` avec `db`.
# ---------------------------------------------------------------------------
if [ "${GATE_IN_DOCKER:-0}" != "1" ] && [ ! -f /.dockerenv ]; then
  if ! command -v docker >/dev/null 2>&1; then
    echo 'gate: docker est introuvable et la gate doit tourner dans le conteneur dev.' >&2
    exit 1
  fi

  echo 'gate: hors conteneur, relance dans le service dev…'
  docker compose up -d db >/dev/null
  exec docker compose --profile tools run --rm -T \
    -e GATE_IN_DOCKER=1 \
    dev bash scripts/gate.sh "$@"
fi

# Aucune couche ne doit pouvoir viser une base de production.
if [ "${NODE_ENV:-}" = 'production' ]; then
  echo 'gate: refus de tourner avec NODE_ENV=production.' >&2
  exit 1
fi

STARTED_AT=$(date +%s)

step() {
  printf '\n=== gate: %s ===\n' "$1"
}

section_done() {
  printf '=== gate: %s — ok ===\n' "$1"
}

# ---------------------------------------------------------------------------
# 1. Documentation — la moins chère : le contexte injecté est un coût payé à
#    chaque session et par chaque sous-agent.
# ---------------------------------------------------------------------------
step 'docs'
bun run docs:check
section_done 'docs'

# ---------------------------------------------------------------------------
# 2. Biome — lint + format + import organization.
# ---------------------------------------------------------------------------
step 'biome'
bunx @biomejs/biome check .
section_done 'biome'

# ---------------------------------------------------------------------------
# 3. Typecheck exhaustif.
#
#    `bunx tsc --noEmit` utilise le tsconfig.json racine, qui couvre tout le
#    dépôt (`**/*.ts`, `**/*.tsx`) — y compris `scripts/`, que personne ne typait.
#    `apps/web/src/sw.ts` est exclu de ce programme (voir GATE-NOTES.md) et
#    vérifié par son propre tsconfig, exactement comme `bun run typecheck`.
# ---------------------------------------------------------------------------
step 'typecheck'
bunx tsc --noEmit
bunx tsc --noEmit -p apps/web/tsconfig.sw.json
section_done 'typecheck'

# ---------------------------------------------------------------------------
# 4. Dépendances circulaires.
# ---------------------------------------------------------------------------
step 'madge'
bunx madge --circular --extensions ts,tsx apps packages scripts
section_done 'madge'

# ---------------------------------------------------------------------------
# 5. Code mort : fichiers, exports et dépendances inutilisés.
# ---------------------------------------------------------------------------
step 'knip'
bunx knip
section_done 'knip'

# ---------------------------------------------------------------------------
# 6. Semgrep — règles de sécurité Node/React/secrets.
#    Absent de cet environnement : la couche s'active d'elle-même le jour où le
#    binaire est dans le PATH. Voir GATE-NOTES.md §4.
# ---------------------------------------------------------------------------
step 'semgrep'
if command -v semgrep >/dev/null 2>&1; then
  semgrep scan \
    --config p/nodejs \
    --config p/react \
    --config p/secrets \
    --error \
    --metrics=off
  section_done 'semgrep'
else
  echo 'ignoré : semgrep absent du PATH (voir GATE-NOTES.md §4)'
fi

# ---------------------------------------------------------------------------
# 7. Base de test — migrée une seule fois, sérialement, avant les specs.
# ---------------------------------------------------------------------------
step 'database'
if [ -z "${TEST_DATABASE_URL:-}" ]; then
  echo 'gate: TEST_DATABASE_URL est absente (voir .env / GATE-NOTES.md).' >&2
  exit 1
fi
if [ "${TEST_DATABASE_URL}" = "${DATABASE_URL:-}" ]; then
  echo 'gate: TEST_DATABASE_URL est identique à DATABASE_URL : refus de migrer la base de développement.' >&2
  exit 1
fi
export DATABASE_URL="${TEST_DATABASE_URL}"
bun run --cwd packages/db db:prepare
section_done 'database'

# ---------------------------------------------------------------------------
# 8. Spécifications. `bun test` nu est invalide ici : il ramasse les specs
#    Playwright de packages/e2e. La suite est donc scopée, comme `bun run test`.
# ---------------------------------------------------------------------------
step 'tests'
bun test packages/spec/src --coverage
section_done 'tests'

# ---------------------------------------------------------------------------
# 9. Mesure de charge — seule, en dernier : elle mesure des latences et ne
#    supporte pas la contention des workers parallèles.
# ---------------------------------------------------------------------------
step 'perf'
bun test packages/spec/perf
section_done 'perf'

ELAPSED=$(( $(date +%s) - STARTED_AT ))
printf '\n=== gate: verte en %ss — modification acceptée ===\n' "${ELAPSED}"
