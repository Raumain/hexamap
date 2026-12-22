#!/usr/bin/env bash
# Hexamap — gate qualité déterministe.
#
# Critère binaire : exit 0 = la modification est acceptée, tout autre code = refusée.
# Chaque couche affiche son en-tête `=== gate: <nom> ===` pour qu'une session d'agent
# (ou un humain) identifie immédiatement ce qui a échoué. Fail-fast : la première
# couche rouge arrête tout.
#
# Les couches et leurs overrides sont décrits par les commentaires ci-dessous et
# les variables GATE_* du script.
set -euo pipefail

cd "$(dirname "$0")/.."

STARTED_AT=$(date +%s)

step() {
  printf '\n=== gate: %s ===\n' "$1"
}

section_done() {
  printf '=== gate: %s — ok ===\n' "$1"
}

# ---------------------------------------------------------------------------
# Semgrep — la seule couche qui ne tourne pas dans le conteneur `dev`.
#
# Deux exécuteurs, dans cet ordre : un binaire `semgrep` dans le PATH (plus
# rapide), sinon le service Docker `semgrep` (image épinglée, portable — c'est
# celui qui fonctionne sur une machine où seul Docker est installé). Ni l'un ni
# l'autre → couche ignorée, jamais simulée.
#
# Elle s'exécute AVANT l'entrée dans le conteneur `dev`, qui n'a pas le binaire :
# `GATE_SEMGREP_DONE` prévient la couche intérieure qu'elle est déjà faite.
# ---------------------------------------------------------------------------
SEMGREP_RAN=0
SEMGREP_ARGS=(
  --config p/nodejs
  --config p/react
  --config p/secrets
  --error
  --metrics=off
  --disable-version-check
  --quiet
)

semgrep_layer() {
  step 'semgrep'

  if [ "${GATE_SEMGREP_DONE:-0}" = '1' ]; then
    echo 'déjà exécuté avant l’entrée dans le conteneur'
    return 0
  fi

  if command -v semgrep >/dev/null 2>&1; then
    semgrep scan "${SEMGREP_ARGS[@]}"
  elif command -v docker >/dev/null 2>&1; then
    docker compose --profile tools run --rm -T \
      semgrep semgrep scan "${SEMGREP_ARGS[@]}"
  else
    echo 'ignoré : ni semgrep dans le PATH, ni docker pour le service semgrep'
    return 0
  fi

  SEMGREP_RAN=1
  section_done 'semgrep'
}

# Aucune couche ne doit pouvoir viser une base de production.
if [ "${NODE_ENV:-}" = 'production' ]; then
  echo 'gate: refus de tourner avec NODE_ENV=production.' >&2
  exit 1
fi

# ---------------------------------------------------------------------------
# Ré-exécution dans le conteneur.
#
# AGENTS.md règle 1 : tout tourne dans Docker. Et les spécifications y sont de
# toute façon obligatoires : `.env` pointe la base vers l'hôte Docker `db`, que
# l'hôte ne résout pas (`getaddrinfo ENOTFOUND db`). Depuis l'hôte, on se relance
# donc une fois dans le service `dev`, qui partage le réseau `backend` avec `db`.
#
# `GATE_NO_REEXEC=1` désactive cette relance : c'est ce que fait la CI, qui
# fournit déjà sa propre base de test et ne doit pas démarrer un second `db`.
# ---------------------------------------------------------------------------
if [ "${GATE_NO_REEXEC:-0}" != '1' ] &&
  [ "${GATE_IN_DOCKER:-0}" != "1" ] &&
  [ ! -f /.dockerenv ]; then
  if ! command -v docker >/dev/null 2>&1; then
    echo 'gate: docker est introuvable et la gate doit tourner dans le conteneur dev.' >&2
    exit 1
  fi

  # Contrôle routeTree.gen.ts côté hôte, où git est disponible (le conteneur
  # `dev` n'a pas git). Refuser un arbre déjà modifié : sinon `tsr generate`
  # reproduit le même contenu et la vérification de hash après build passerait
  # alors que la CI échoue sur `git diff --exit-code`.
  if [ "${GATE_BUILD_DONE:-0}" != '1' ] &&
    command -v git >/dev/null 2>&1 &&
    git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    if ! git diff --exit-code HEAD -- apps/web/src/routeTree.gen.ts; then
      echo 'gate: apps/web/src/routeTree.gen.ts diffère de HEAD — régénérer et committer l’arbre.' >&2
      exit 1
    fi
  fi

  # Couche Semgrep d'abord : elle vit ici, et non dans le conteneur.
  semgrep_layer

  echo 'gate: relance dans le service dev…'
  docker compose up -d db >/dev/null
  exec docker compose --profile tools run --rm -T \
    -e GATE_IN_DOCKER=1 \
    -e GATE_SEMGREP_DONE="${SEMGREP_RAN}" \
    -e GATE_BUILD_DONE="${GATE_BUILD_DONE:-0}" \
    dev bash scripts/gate.sh "$@"
fi

# ---------------------------------------------------------------------------
# 1. Biome — lint + format + import organization.
# ---------------------------------------------------------------------------
step 'biome'
bunx @biomejs/biome check .
section_done 'biome'

# ---------------------------------------------------------------------------
# 3. Typecheck exhaustif.
#
#    `bunx tsc --noEmit` utilise le tsconfig.json racine, qui couvre tout le
#    dépôt (`**/*.ts`, `**/*.tsx`) — y compris `scripts/`, que personne ne typait.
#    `apps/web/src/sw.ts` est exclu de ce programme et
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
# 6. Build — construit l'API et la SPA, et vérifie que la génération de
#    routeTree.gen.ts est stable (même hash sha256 avant et après). Un hash
#    qui change signale un arbre non régénéré dans le commit. `GATE_BUILD_DONE=1`
#    saute l'étape quand la CI l'a déjà exécutée avant la gate.
# ---------------------------------------------------------------------------
step 'build'
if [ "${GATE_BUILD_DONE:-0}" = '1' ]; then
  echo 'déjà exécuté avant l’entrée dans la gate'
else
  ROUTETREE_PATH=apps/web/src/routeTree.gen.ts
  ROUTETREE_BEFORE=$(sha256sum "$ROUTETREE_PATH" | awk '{print $1}')
  bun run build
  ROUTETREE_AFTER=$(sha256sum "$ROUTETREE_PATH" | awk '{print $1}')
  if [ "$ROUTETREE_BEFORE" != "$ROUTETREE_AFTER" ]; then
    echo "gate: le build a modifié ${ROUTETREE_PATH} (avant ${ROUTETREE_BEFORE}, après ${ROUTETREE_AFTER}) — régénérer et committer l’arbre." >&2
    exit 1
  fi
fi
section_done 'build'

# ---------------------------------------------------------------------------
# 7. Semgrep — no-op ici quand la couche a déjà tourné sur l'hôte. Reste
#    exécutable si la gate est lancée directement dans un conteneur qui possède
#    le binaire.
# ---------------------------------------------------------------------------
semgrep_layer

# ---------------------------------------------------------------------------
# 8. Base de test — migrée une seule fois, sérialement, avant les specs.
# ---------------------------------------------------------------------------
step 'database'
if [ -z "${TEST_DATABASE_URL:-}" ]; then
  echo 'gate: TEST_DATABASE_URL est absente (voir .env / scripts/gate.sh).' >&2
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
# 9. Spécifications. `bun test` nu est invalide ici : il ramasse les specs
#    Playwright de packages/e2e. La suite est donc scopée, comme `bun run test`.
#    La couverture est produite dans coverage/lcov.info (bunfig.toml) puis
#    contrôlée par scripts/check-coverage.ts : seuils global, périmètres
#    critiques (API, shared, db) et fichiers critiques bloquants.
# ---------------------------------------------------------------------------
step 'tests'
rm -rf coverage
if ! bun test packages/spec/src --coverage; then
  echo 'gate: des tests ont échoué — voir la sortie ci-dessus.' >&2
  exit 1
fi
bun scripts/check-coverage.ts
echo 'gate: couverture au-dessus des seuils — rapport lcov généré dans coverage/lcov.info (consultable localement).'
section_done 'tests'

# ---------------------------------------------------------------------------
# 10. Mesure de charge — seule, en dernier : elle mesure des latences et ne
#    supporte pas la contention des workers parallèles.
# ---------------------------------------------------------------------------
step 'perf'
bun test packages/spec/perf
section_done 'perf'

ELAPSED=$(( $(date +%s) - STARTED_AT ))
printf '\n=== gate: verte en %ss — modification acceptée ===\n' "${ELAPSED}"
