#!/usr/bin/env bash
# Lanceur dédié à la vague C du roadmap Hexamap (C24–C34).
#
# Le plan (`plan.tsv`) décrit un graphe en COUCHES :
#   - les phases d'une même couche touchent des fichiers disjoints et tournent EN PARALLÈLE,
#     chacune dans son propre worktree et sur sa propre branche ;
#   - une couche ne démarre qu'après l'intégration VERTE de la précédente.
#
# Chaque session de phase est validée par trois critères : code de sortie 0, au moins un
# nouveau commit au-delà du parent de couche, et worktree propre. Une couche est ensuite
# intégrée dans `$(WAVE_PREFIX)-<n>` : fusion `--no-ff` de chaque branche de phase dans
# l'ordre du plan, puis `bun install --frozen-lockfile`, Semgrep et `bun run gate` complet
# (build + stabilité de routeTree.gen.ts inclus) sur la base de test de la couche. Un
# marqueur `$LOGDIR/integrated-layer-<n>.ok` n'est écrit que si toutes les phases de la
# couche sont intégrées. Un marqueur `$LOGDIR/phase-<PHASE>.ok` acte une session validée
# pour la reprise.
#
# Gestion des sessions OpenCode : chaque session tourne dans son propre groupe de
# processus et est surveillée. Si la session est terminée côté service OpenCode (outcome
# renseigné ou session inactive stable) avec au moins un nouveau commit et un worktree
# propre, et qu'aucune question humaine n'est en attente, le CLI est arrêté proprement
# s'il reste vivant au lieu d'attendre SESSION_TIMEOUT pendant des heures.
#
# Rien n'est supprimé en cas d'échec : worktrees, journaux, état et fusion en cours restent
# en place pour l'inspection et la reprise (`--resume`). Les worktrees de phase sont
# conservés par défaut après succès ; `--cleanup` les retire (s'ils sont propres).
#
# Tous les `docker compose` portent `-p "$COMPOSE_PROJECT"` : lancés depuis un worktree,
# Compose dériverait sinon le nom du projet du nom du dossier et créerait une pile neuve.

set -Eeuo pipefail

SCRIPT_DIR=$(cd -- "$(dirname -- "$0")" && pwd)
ROOT=$(cd -- "$SCRIPT_DIR/../../.." && pwd)

PLAN=${PLAN:-"$SCRIPT_DIR/plan.tsv"}
PROMPTS=${PROMPTS:-"$SCRIPT_DIR/prompts"}
BASE=${BASE:-feat/vague-c-orchestration}
WAVE_PREFIX=${WAVE_PREFIX:-agents/vague-c}
WT_ROOT=${WT_ROOT:-"$ROOT/../hexamap-vague-c/worktrees"}
LOGDIR=${LOGDIR:-"$ROOT/../hexamap-vague-c-logs"}
STATE_FILE=${STATE_FILE:-"$LOGDIR/state.tsv"}
QA_DIR=${QA_DIR:-"$LOGDIR/questions"}
COMPOSE_PROJECT=${COMPOSE_PROJECT:-hexamap}
SESSION_TIMEOUT=${SESSION_TIMEOUT:-10800}
ASK_TIMEOUT=${ASK_TIMEOUT:-7200}
MAX_PARALLEL=${MAX_PARALLEL:-12}
LINGER_CHECK_SECONDS=${LINGER_CHECK_SECONDS:-5}
LINGER_GRACE_SECONDS=${LINGER_GRACE_SECONDS:-15}
LINGER_IDLE_SECONDS=${LINGER_IDLE_SECONDS:-120}
PG_USER=${POSTGRES_USER:-hexamap}
PG_PASS=${POSTGRES_PASSWORD:-hexamap}

if command -v realpath >/dev/null 2>&1; then
  WT_ROOT=$(realpath -m "$WT_ROOT" 2>/dev/null || printf '%s' "$WT_ROOT")
  LOGDIR=$(realpath -m "$LOGDIR" 2>/dev/null || printf '%s' "$LOGDIR")
  STATE_FILE=$(realpath -m "$STATE_FILE" 2>/dev/null || printf '%s' "$STATE_FILE")
  QA_DIR=$(realpath -m "$QA_DIR" 2>/dev/null || printf '%s' "$QA_DIR")
fi

DRY_RUN=0
RESUME=0
CLEANUP=0
ONLY_LAYER=""
ONLY_PHASE=""
OPENCODE_URL=""
OPENCODE_PASSWORD=""

log()  { printf '[vague-c] %s\n' "$*"; }
warn() { printf '[vague-c] ⚠ %s\n' "$*" >&2; }
die()  { printf '[vague-c] ✗ %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'TXT'
Usage : scripts/agents/vague-c/run.sh [options]

  --dry-run         Affiche couches, phases, branches, worktrees, bases de test et
                    commandes sans rien créer ni écrire (ni état, ni log, ni base).
  --resume          Reprend une exécution interrompue : une phase déjà livrée (marqueur
                    phase-<PHASE>.ok, branche avec commits au-delà du parent, worktree
                    propre ou absent) n'est pas relancée ; les worktrees/fusions
                    d'intégration existants sont réutilisés ; une couche marquée
                    intégrée (toutes ses phases fusionnées) est sautée.
  --layer N         Ne joue que la couche N (garder le parent cohérent : la couche N exige
                    que la couche N-1 soit déjà intégrée).
  --phase Cxx       Ne joue qu'une phase (implique sa couche).
  --keep-worktrees  Conserve les worktrees de phase après succès (défaut).
  --cleanup         Supprime les worktrees de phase du périmètre après succès total
                    (uniquement s'ils sont propres).
  -h, --help        Ce texte.

Variables d'environnement :
  PLAN (défaut scripts/agents/vague-c/plan.tsv), PROMPTS (défaut scripts/agents/vague-c/prompts),
  BASE (défaut feat/vague-c-orchestration), WAVE_PREFIX (défaut agents/vague-c),
  WT_ROOT, LOGDIR, STATE_FILE, QA_DIR, COMPOSE_PROJECT (défaut hexamap),
  SESSION_TIMEOUT (défaut 10800), ASK_TIMEOUT (défaut 7200), MAX_PARALLEL (défaut 12),
  LINGER_CHECK_SECONDS (défaut 5), LINGER_GRACE_SECONDS (défaut 15),
  LINGER_IDLE_SECONDS (défaut 120),
  POSTGRES_USER/POSTGRES_PASSWORD (défaut hexamap/hexamap).

Format du plan (TSV) : layer <TAB> phase <TAB> slug <TAB> branch <TAB> migration <TAB>
status <TAB> note (7e colonne optionnelle). Lignes `#` ignorées. Une ligne `skipped`
(sans couche ni branche) est signalée dans l'état et le bilan, sans session.
TXT
}

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run)        DRY_RUN=1; shift ;;
    --resume)         RESUME=1; shift ;;
    --layer)          ONLY_LAYER=${2:?}; shift 2 ;;
    --phase)          ONLY_PHASE=${2:?}; shift 2 ;;
    --keep-worktrees) CLEANUP=0; shift ;;
    --cleanup)        CLEANUP=1; shift ;;
    -h|--help)        usage; exit 0 ;;
    *)                die "option inconnue : $1" ;;
  esac
done

case "$MAX_PARALLEL" in
  ''|*[!0-9]*|0) die "MAX_PARALLEL invalide : '$MAX_PARALLEL'" ;;
esac
case "$SESSION_TIMEOUT" in
  ''|*[!0-9]*|0) die "SESSION_TIMEOUT invalide : '$SESSION_TIMEOUT'" ;;
esac
case "$LINGER_IDLE_SECONDS" in
  ''|*[!0-9]*) die "LINGER_IDLE_SECONDS invalide : '$LINGER_IDLE_SECONDS'" ;;
esac
if [ -n "$ONLY_LAYER" ]; then
  case "$ONLY_LAYER" in
    *[!0-9]*) die "couche invalide : '$ONLY_LAYER' (entier attendu)" ;;
  esac
fi

dc() { docker compose -p "$COMPOSE_PROJECT" "$@" </dev/null; }

phase_worktree()     { printf '%s/phase-%s' "$WT_ROOT" "$1"; }
integration_branch() { printf '%s-%s' "$WAVE_PREFIX" "$1"; }
phase_parent() {
  if [ "$1" -eq 1 ]; then
    printf '%s' "$BASE"
  else
    printf '%s-%s' "$WAVE_PREFIX" "$(( $1 - 1 ))"
  fi
}
phase_db() { printf 'hexamap_test_%s' "$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')"; }
layer_db() { printf 'hexamap_test_vague_c_%s' "$1"; }
db_url()   { printf 'postgres://%s:%s@db:5432/%s' "$PG_USER" "$PG_PASS" "$1"; }

# ---------------------------------------------------------------- état (append-only)

# state.tsv est un journal d'ajout pur : epoch<TAB>phase<TAB>step<TAB>status<TAB>detail.
# Le détail ne peut contenir ni tabulation ni saut de ligne, sinon une transition compterait
# pour deux lignes et le tableau de bord lirait des colonnes décalées.
emit_state() {
  local phase=$1 step=$2 status=$3 detail=${4:-}
  [ -n "${STATE_FILE:-}" ] || return 0
  mkdir -p "$(dirname -- "$STATE_FILE")" 2>/dev/null || true
  detail=$(printf '%s' "$detail" | tr '\t\r\n' '   ')
  printf '%s\t%s\t%s\t%s\t%s\n' "$(date +%s)" "$phase" "$step" "$status" "$detail" \
    >>"$STATE_FILE" 2>/dev/null || true
}

# ---------------------------------------------------------------- plan

declare -A P_LAYER=() P_SLUG=() P_BRANCH=() P_MIGRATION=() P_STATUS=() P_NOTE=()
declare -A LAYER_PHASES=()
PLAN_ORDER=()
LAYER_ORDER=()
SKIPPED_PHASES=()
declare -A SCOPED_PHASES=()
SCOPED_LAYERS=()
declare -a RESULTS=()

parse_plan() {
  local layer phase slug branch migration status note
  while IFS=$'\t' read -r layer phase slug branch migration status note || [ -n "${layer:-}" ]; do
    [ -n "${layer:-}" ] || continue
    case "$layer" in '#'*) continue ;; esac
    [ -n "${phase:-}" ] || continue

    P_LAYER[$phase]=$layer
    P_SLUG[$phase]=${slug:-}
    P_BRANCH[$phase]=${branch:-}
    P_MIGRATION[$phase]=${migration:-}
    P_STATUS[$phase]=${status:-}
    P_NOTE[$phase]=${note:-}
    PLAN_ORDER+=("$phase")

    if [ "${status:-}" = "skipped" ] || [ "$layer" = "-" ]; then
      SKIPPED_PHASES+=("$phase")
      continue
    fi

    case "$layer" in
      *[!0-9]*)
        warn "phase $phase : couche '$layer' invalide, ligne ignorée"
        continue
        ;;
    esac
    if [ "$status" != "ready" ]; then
      warn "phase $phase : statut '$status' non géré, ignorée"
      continue
    fi
    if [ -z "${LAYER_PHASES[$layer]:-}" ]; then
      LAYER_ORDER+=("$layer")
    fi
    LAYER_PHASES[$layer]+="$phase"$'\n'
  done <"$PLAN"
}

compute_scope() {
  local layer p
  local -a selected=()
  for layer in "${LAYER_ORDER[@]}"; do
    if [ -n "$ONLY_LAYER" ] && [ "$layer" != "$ONLY_LAYER" ]; then continue; fi
    selected=()
    while IFS= read -r p; do
      [ -n "$p" ] || continue
      if [ -n "$ONLY_PHASE" ] && [ "$p" != "$ONLY_PHASE" ]; then continue; fi
      selected+=("$p")
    done <<<"${LAYER_PHASES[$layer]}"
    if [ "${#selected[@]}" -eq 0 ]; then continue; fi
    SCOPED_LAYERS+=("$layer")
    SCOPED_PHASES[$layer]=$(printf '%s\n' "${selected[@]}")
  done
}

scoped_phase_count() {
  local layer=$1 p n=0
  while IFS= read -r p; do
    [ -n "$p" ] || continue
    n=$(( n + 1 ))
  done <<<"${SCOPED_PHASES[$layer]}"
  printf '%s' "$n"
}

layer_phase_count() {
  local layer=$1 p n=0
  while IFS= read -r p; do
    [ -n "$p" ] || continue
    n=$(( n + 1 ))
  done <<<"${LAYER_PHASES[$layer]}"
  printf '%s' "$n"
}

# ---------------------------------------------------------------- préalables

resolve_opencode_api() {
  OPENCODE_URL=""
  OPENCODE_PASSWORD=""
  local status_url password_file
  status_url=$(opencode service status 2>/dev/null | grep -Eo 'https?://[^[:space:]]+' | head -n 1 || true)
  if [ -z "$status_url" ]; then
    return 0
  fi
  password_file="${HOME}/.config/opencode/service.json"
  if [ -f "$password_file" ] && command -v jq >/dev/null 2>&1; then
    OPENCODE_PASSWORD=$(jq -r '.password // empty' "$password_file" 2>/dev/null || true)
  fi
  if [ -n "$OPENCODE_PASSWORD" ]; then
    OPENCODE_URL=$status_url
  fi
  return 0
}

preflight() {
  local missing=0 bin
  for bin in git docker opencode jq timeout curl; do
    if ! command -v "$bin" >/dev/null 2>&1; then
      warn "binaire absent : $bin"
      missing=1
    fi
  done
  [ "$missing" -eq 0 ] || die "installe les binaires manquants avant de relancer."

  [ -f "$ROOT/.env" ] || die ".env absent à la racine : copie .env.example puis renseigne-le."
  [ -f "$PLAN" ]     || die "plan introuvable : $PLAN"

  git -C "$ROOT" show-ref --verify --quiet "refs/heads/$BASE" \
    || die "la branche de base '$BASE' n'existe pas."

  if [ "$DRY_RUN" -eq 0 ]; then
    dc exec -T db pg_isready -U "$PG_USER" -q >/dev/null 2>&1 \
      || die "PostgreSQL ne répond pas : docker compose -p $COMPOSE_PROJECT up -d db."
  else
    dc exec -T db pg_isready -U "$PG_USER" -q >/dev/null 2>&1 \
      || warn "PostgreSQL ne répond pas (dry-run : on continue sans vérifier la base)."
  fi

  resolve_opencode_api
  if ! opencode service status >/dev/null 2>&1; then
    warn "opencode service status en échec : vérifie le service OpenCode avant de lancer."
  elif [ -z "$OPENCODE_URL" ]; then
    warn "API locale OpenCode inaccessible (mot de passe introuvable) : la détection de fin de session se rabat sur le journal."
  fi
}

check_prompts() {
  local layer p missing=0
  if [ ! -f "$PROMPTS/_commun.md" ]; then
    if [ "$DRY_RUN" -eq 1 ]; then
      warn "préambule absent, prompt non composé ($PROMPTS/_commun.md)"
    else
      warn "préambule commun introuvable : $PROMPTS/_commun.md"
      missing=1
    fi
  fi
  for layer in "${SCOPED_LAYERS[@]}"; do
    while IFS= read -r p; do
      [ -n "$p" ] || continue
      if [ ! -f "$PROMPTS/$p.md" ]; then
        if [ "$DRY_RUN" -eq 1 ]; then
          warn "phase $p : brief absent, prompt non composé ($PROMPTS/$p.md)"
        else
          warn "phase $p : brief introuvable, chemin attendu : $PROMPTS/$p.md"
          missing=1
        fi
      fi
    done <<<"${SCOPED_PHASES[$layer]}"
  done
  if [ "$DRY_RUN" -eq 0 ] && [ "$missing" -ne 0 ]; then
    die "briefs manquants : écris-les dans $PROMPTS avant de lancer (ou utilise --dry-run)."
  fi
}

# ---------------------------------------------------------------- bases de test

ensure_db() {
  local name=$1
  [ "$DRY_RUN" -eq 0 ] || return 0
  if dc exec -T db psql -U "$PG_USER" -d postgres -tAc \
      "select 1 from pg_database where datname = '$name'" 2>/dev/null | grep -qx 1; then
    log "base de test existante : $name"
    return 0
  fi
  log "création de la base de test : $name"
  if ! dc exec -T db createdb -U "$PG_USER" "$name" >/dev/null 2>&1; then
    warn "création de la base de test impossible : $name"
    return 1
  fi
  return 0
}

# ---------------------------------------------------------------- worktrees

# `.env` et `node_modules` sont gitignored : sans eux, Docker crée des dossiers vides
# appartenant à root dans le worktree, et la session échoue en permission.
seed_worktree() {
  local wt=$1
  [ "$DRY_RUN" -eq 0 ] || return 0
  [ -f "$wt/.env" ] || cp "$ROOT/.env" "$wt/.env"
  mkdir -p "$wt/node_modules"
  if [ ! -e "$wt/node_modules/.bin/biome" ]; then
    log "installation des dépendances dans $wt"
    if ! ( cd "$wt" && dc --profile tools run --rm dev bun install --frozen-lockfile ) \
          >>"$LOGDIR/install.log" 2>&1; then
      warn "bun install --frozen-lockfile a échoué dans $wt (voir $LOGDIR/install.log)."
      return 1
    fi
  fi
  return 0
}

prepare_worktree() {
  local phase=$1 branch=$2 parent=$3 wt head
  wt=$(phase_worktree "$phase")

  if git -C "$ROOT" show-ref --verify --quiet "refs/heads/$branch"; then
    if [ "$RESUME" -ne 1 ]; then
      warn "phase $phase : la branche '$branch' existe déjà — relance avec --resume (ou supprime la branche/le worktree)."
      return 1
    fi
    if [ -d "$wt" ]; then
      head=$(git -C "$wt" rev-parse --abbrev-ref HEAD 2>/dev/null || true)
      if [ "$head" = "$branch" ]; then
        # Réutilisation : on garde les fichiers non commités pour que l'humain puisse corriger.
        log "worktree existant réutilisé : $wt ($branch)"
      else
        warn "worktree $wt sur '$head' au lieu de '$branch' : recréation"
        git -C "$ROOT" worktree remove --force "$wt" >/dev/null 2>&1 || true
        rm -rf "$wt"
        if ! git -C "$ROOT" worktree add -q "$wt" "$branch"; then
          warn "impossible de monter le worktree $wt sur $branch"
          return 1
        fi
      fi
    else
      if ! git -C "$ROOT" worktree add -q "$wt" "$branch"; then
        warn "impossible de monter le worktree $wt sur $branch"
        return 1
      fi
    fi
  else
    if [ -d "$wt" ]; then
      # Branche inexistante : dossier orphelin d'un lancement interrompu avant sa création.
      git -C "$ROOT" worktree remove --force "$wt" >/dev/null 2>&1 || true
      rm -rf "$wt"
    fi
    if ! git -C "$ROOT" worktree add -q -b "$branch" "$wt" "$parent"; then
      warn "impossible de créer le worktree $wt (branche $branch depuis $parent)"
      return 1
    fi
  fi

  seed_worktree "$wt"
}

# Une phase est déjà livrée si la session a été validée (marqueur phase-<id>.ok), que sa
# branche existe avec >0 commit au-delà du parent et que son worktree est absent ou propre.
phase_delivered() {
  local phase=$1 branch=$2 parent=$3 wt=$4 count head marker
  marker="$LOGDIR/phase-$phase.ok"
  [ -f "$marker" ] || return 1
  git -C "$ROOT" show-ref --verify --quiet "refs/heads/$branch" || return 1
  count=$(git -C "$ROOT" rev-list --count "$parent..$branch" 2>/dev/null || printf '0')
  [ "${count:-0}" -gt 0 ] || return 1
  if [ -d "$wt" ]; then
    head=$(git -C "$wt" rev-parse --abbrev-ref HEAD 2>/dev/null || true)
    [ "$head" = "$branch" ] || return 1
    [ -z "$(git -C "$wt" status --porcelain 2>/dev/null || true)" ] || return 1
  fi
  return 0
}

# ---------------------------------------------------------------- prompt

esc_sed() { printf '%s' "$1" | sed -e 's/[\\&|]/\\&/g'; }

substitute_prompt() {
  local file=$1 phase=$2 slug=$3 branch=$4 layer=$5 parent=$6 migration=$7 url=$8 wt=$9
  sed \
    -e "s|{{PHASE}}|$(esc_sed "$phase")|g" \
    -e "s|{{SLUG}}|$(esc_sed "$slug")|g" \
    -e "s|{{BRANCH}}|$(esc_sed "$branch")|g" \
    -e "s|{{LAYER}}|$(esc_sed "$layer")|g" \
    -e "s|{{BASE}}|$(esc_sed "$parent")|g" \
    -e "s|{{MIGRATION}}|$(esc_sed "$migration")|g" \
    -e "s|{{TEST_DB_URL}}|$(esc_sed "$url")|g" \
    -e "s|{{WORKTREE}}|$(esc_sed "$wt")|g" \
    "$file"
}

build_prompt() {
  local phase=$1 slug=$2 branch=$3 layer=$4 parent=$5 migration=$6 db_name=$7 wt=$8
  local out=$9 brief=${10}
  local url
  url=$(db_url "$db_name")

  {
    substitute_prompt "$PROMPTS/_commun.md" \
      "$phase" "$slug" "$branch" "$layer" "$parent" "$migration" "$url" "$wt"
    printf '\n---\n\n'
    substitute_prompt "$brief" \
      "$phase" "$slug" "$branch" "$layer" "$parent" "$migration" "$url" "$wt"
    cat <<PARAMS

---

## Paramètres de ta session

- Phase : $phase ($slug)
- Branche : \`$branch\`
- Base parente : \`$parent\`
- Couche : $layer
- Migration réservée : \`$migration\` — tu n'en prends aucune autre.
- Base de test : \`$url\`
- Worktree : \`$wt\` — tu y es déjà, ne sors pas.
- Journal : \`$LOGDIR/session-$phase.log\`
- Questions humaines (QA_DIR) : \`$QA_DIR\`
- Pour poser une question à l'humain : \`scripts/agents/vague-c/ask.sh $phase "ta question"\` (ou sur stdin).
PARAMS
  } >"$out"
}

# ---------------------------------------------------------------- session de phase

opencode_session_state() {
  local phase=$1 wt=$2 title json
  if [ -z "$OPENCODE_URL" ] || [ -z "$OPENCODE_PASSWORD" ]; then
    printf 'NONE'
    return 0
  fi
  title="Hexamap · Vague C · $phase ·"
  json=$(curl -sf --max-time 2 -u "opencode:$OPENCODE_PASSWORD" \
    -H 'Accept: application/json' "$OPENCODE_URL/api/session" 2>/dev/null) || {
    printf 'NONE'
    return 0
  }
  printf '%s' "$json" | jq -r --arg title "$title" --arg wt "$wt" '
    [.data[]? | select(((.title // "") | startswith($title)) and ((.location.directory // "") == $wt))]
    | sort_by(.time.created // 0) | last
    | if . == null then "NONE" else "\(.outcome // "")\t\(.time.busy // 0)\t\(.time.idle // 0)\t\(.id // "")" end' \
    2>/dev/null || printf 'NONE'
}

phase_has_pending_question() {
  local phase=$1 pending_dir="$QA_DIR/pending" file id qphase
  [ -d "$pending_dir" ] || return 1
  for file in "$pending_dir"/*.json; do
    [ -f "$file" ] || continue
    id=${file##*/}
    id=${id%.json}
    [ -f "$QA_DIR/answers/$id.txt" ] && continue
    qphase=$(jq -r '.phase // empty' "$file" 2>/dev/null || true)
    if [ "$qphase" = "$phase" ]; then
      return 0
    fi
  done
  return 1
}

kill_descendants() {
  local parent=$1 sig=$2 child
  if command -v pgrep >/dev/null 2>&1; then
    for child in $(pgrep -P "$parent" 2>/dev/null || true); do
      kill_descendants "$child" "$sig"
    done
  fi
  kill "-$sig" "$parent" 2>/dev/null || true
}

# Exécutée en arrière-plan : émet elle-même ses événements d'état. Retourne 0 ssi la phase
# est valide (code de sortie 0, nouveaux commits au-delà du parent, worktree propre).
run_phase_session() {
  local phase=$1 slug=$2 branch=$3 layer=$4 parent=$5 migration=$6 db_name=$7 wt=$8
  local prompt="$LOGDIR/prompt-$phase.md"
  local logfile="$LOGDIR/session-$phase.log"
  local brief="$PROMPTS/$phase.md"
  local before after start end duration rc reasons dirty pid
  local outcome="" busy="0" idle="0" sid="" state_line="NONE"
  local terminated=0 linger=0 non_success=0 finished=0 candidate_idle=0
  local cli_override=0 log_sig="" log_same_since=0 now elapsed g sig

  if [ ! -f "$brief" ]; then
    warn "phase $phase : brief introuvable ($brief)"
    emit_state "$phase" session failed "raison=brief_absent branch=$branch log=$logfile worktree=$wt"
    return 1
  fi

  build_prompt "$phase" "$slug" "$branch" "$layer" "$parent" "$migration" "$db_name" "$wt" "$prompt" "$brief"

  before=$(git -C "$ROOT" rev-list --count "$parent..$branch" 2>/dev/null || printf '0')
  emit_state "$phase" session running "branch=$branch slug=$slug log=$logfile"
  log "session $phase ($slug) → $logfile"

  (
    cd "$wt"
    export VAGUE_C_QA_DIR="$QA_DIR" VAGUE_C_PHASE="$phase" ASK_TIMEOUT="$ASK_TIMEOUT"
    exec opencode run --archived \
      --title "Hexamap · Vague C · $phase · $slug" --auto "$(cat "$prompt")"
  ) >"$logfile" 2>&1 &
  pid=$!

  start=$(date +%s)
  log_sig=$(stat -c '%s:%Y' "$logfile" 2>/dev/null || printf '0:0')
  log_same_since=$start

  while kill -0 "$pid" 2>/dev/null; do
    now=$(date +%s)
    elapsed=$(( now - start ))

    if [ "$elapsed" -ge "$SESSION_TIMEOUT" ]; then
      warn "phase $phase : délai de session dépassé (${SESSION_TIMEOUT}s) — arrêt du CLI"
      kill_descendants "$pid" TERM
      sleep 2
      if kill -0 "$pid" 2>/dev/null; then
        kill_descendants "$pid" KILL || true
      fi
      wait "$pid" 2>/dev/null || true
      rc=124
      terminated=1
      break
    fi

    sleep "$LINGER_CHECK_SECONDS"
    kill -0 "$pid" 2>/dev/null || break

    state_line=$(opencode_session_state "$phase" "$wt")
    finished=0
    non_success=0

    if [ "$state_line" != "NONE" ]; then
      IFS=$'\t' read -r outcome busy idle sid <<<"$state_line"
      if [ -n "${outcome:-}" ]; then
        finished=1
        if [ "${outcome:-}" != "succeeded" ]; then
          non_success=1
        fi
      elif [ "${busy:-0}" -le "${idle:-0}" ] && [ "${idle:-0}" -gt 0 ]; then
        # Session inactive : confirmer par stabilité du journal avant de conclure.
        sig=$(stat -c '%s:%Y' "$logfile" 2>/dev/null || printf '0:0')
        if [ "$sig" = "$log_sig" ]; then
          if [ $(( now - log_same_since )) -ge "$LINGER_IDLE_SECONDS" ]; then
            finished=1
          fi
        else
          log_sig=$sig
          log_same_since=$now
        fi
      else
        log_same_since=$now
      fi
    elif [ -z "$OPENCODE_URL" ]; then
      # API OpenCode indisponible : repli sur un journal stable et une phase déjà commitée.
      sig=$(stat -c '%s:%Y' "$logfile" 2>/dev/null || printf '0:0')
      if [ "$sig" = "$log_sig" ]; then
        if [ $(( now - log_same_since )) -ge "$LINGER_IDLE_SECONDS" ] && [ "$elapsed" -ge "$LINGER_IDLE_SECONDS" ]; then
          candidate_idle=1
        fi
      else
        log_sig=$sig
        log_same_since=$now
        candidate_idle=0
      fi
      [ "$candidate_idle" -eq 1 ] && finished=1
    else
      log_same_since=$now
    fi

    if [ "$finished" -eq 1 ]; then
      after=$(git -C "$ROOT" rev-list --count "$parent..$branch" 2>/dev/null || printf '0')
      dirty=$(git -C "$wt" status --porcelain 2>/dev/null || true)
      if [ "${after:-0}" -gt "${before:-0}" ] && [ -z "$dirty" ] && ! phase_has_pending_question "$phase"; then
        log "phase $phase : session terminée côté OpenCode, vérification du CLI…"
        g=0
        while [ "$g" -lt "$LINGER_GRACE_SECONDS" ] && kill -0 "$pid" 2>/dev/null; do
          sleep 1
          g=$(( g + 1 ))
        done
        if kill -0 "$pid" 2>/dev/null; then
          warn "phase $phase : CLI opencode encore vivant après fin de session — arrêt propre"
          linger=1
          kill_descendants "$pid" TERM
          sleep 2
          if kill -0 "$pid" 2>/dev/null; then
            kill_descendants "$pid" KILL || true
          fi
        fi
        wait "$pid" 2>/dev/null || true
        if [ "$non_success" -eq 1 ]; then
          rc=1
        else
          rc=0
        fi
        terminated=1
        break
      fi
    fi
  done

  if [ "$terminated" -eq 0 ]; then
    rc=0
    wait "$pid" || rc=$?
  fi

  # Le CLI peut sortir avec un code non nul après une session pourtant terminée avec
  # succès côté service (nettoyage/processus résiduel). Dans ce cas, on valide sur les
  # preuves de livraison (outcome succeeded + nouveau commit + worktree propre).
  if [ "$rc" -ne 0 ]; then
    state_line=$(opencode_session_state "$phase" "$wt")
    if [ "$state_line" != "NONE" ]; then
      IFS=$'\t' read -r outcome busy idle sid <<<"$state_line"
      if [ "${outcome:-}" = "succeeded" ]; then
        warn "phase $phase : CLI sorti avec code $rc mais session OpenCode succeeded — validation sur commits et worktree"
        cli_override=1
        rc=0
      fi
    fi
  fi
  end=$(date +%s)
  duration=$(( end - start ))

  after=$(git -C "$ROOT" rev-list --count "$parent..$branch" 2>/dev/null || printf '0')

  reasons=""
  if [ "$rc" -ne 0 ]; then
    reasons="code_de_sortie=$rc"
  fi
  if [ "${after:-0}" -le "${before:-0}" ]; then
    reasons="${reasons:+$reasons }aucun_nouveau_commit(parent=$parent,avant=$before,apres=$after)"
  fi
  dirty=$(git -C "$wt" status --porcelain 2>/dev/null || true)
  if [ -n "$dirty" ]; then
    warn "phase $phase : worktree non propre, ce travail serait perdu à la fusion :"
    printf '%s\n' "$dirty" >&2
    reasons="${reasons:+$reasons }worktree_non_propre"
  fi

  if [ -n "$reasons" ]; then
    emit_state "$phase" session failed \
      "raison=${reasons// /+} branch=$branch log=$logfile worktree=$wt commits=$after"
    warn "phase $phase en échec : $reasons"
    warn "  worktree : $wt"
    warn "  journal  : $logfile"
    return 1
  fi

  : >"$LOGDIR/phase-$phase.ok"
  emit_state "$phase" session done \
    "commits=$after branch=$branch log=$logfile duration=${duration}s linger=${linger} cli_override=${cli_override}"
  log "phase $phase : $after commit(s) au-delà de $parent, worktree propre (${duration}s$([ "$linger" -eq 1 ] && printf ', CLI arrêté après fin de session' || true))"
  return 0
}

# Joue toutes les phases d'une couche, par lots de MAX_PARALLEL, en attendant CHAQUE session
# du lot avant de conclure. Un échec n'interrompt pas les sessions sœurs.
run_layer_phases() {
  local layer=$1 parent=$2
  local -a phases=()
  local p total offset=0 failed=0

  while IFS= read -r p; do
    [ -n "$p" ] || continue
    phases+=("$p")
  done <<<"${SCOPED_PHASES[$layer]}"
  total=${#phases[@]}

  local i end j
  while [ "$offset" -lt "$total" ]; do
    end=$(( offset + MAX_PARALLEL ))
    if [ "$end" -gt "$total" ]; then end=$total; fi

    # Bases de test préparées AVANT de lancer le moindre job en arrière-plan.
    local batch_ok=1
    for (( i = offset; i < end; i++ )); do
      p=${phases[$i]}
      local db_name
      db_name=$(phase_db "$p")
      if ! ensure_db "$db_name"; then
        emit_state "$p" session failed \
          "raison=creation_base_test base=$db_name log=$LOGDIR/session-$p.log worktree=$(phase_worktree "$p")"
        RESULTS+=("phase $p|échec (base de test)")
        batch_ok=0
        failed=1
      fi
    done
    if [ "$batch_ok" -eq 0 ]; then
      return 1
    fi

    local -a pids=() pid_phases=()
    for (( i = offset; i < end; i++ )); do
      p=${phases[$i]}
      local slug=${P_SLUG[$p]} branch=${P_BRANCH[$p]} migration=${P_MIGRATION[$p]}
      local db_name wt count
      db_name=$(phase_db "$p")
      wt=$(phase_worktree "$p")

      if [ "$RESUME" -eq 1 ] && phase_delivered "$p" "$branch" "$parent" "$wt"; then
        count=$(git -C "$ROOT" rev-list --count "$parent..$branch" 2>/dev/null || printf '0')
        log "phase $p : déjà livrée ($count commit(s) au-delà de $parent), pas de nouvelle session"
        emit_state "$p" session done \
          "commits=$count branch=$branch log=$LOGDIR/session-$p.log duration=0 deja_livree=1"
        RESULTS+=("phase $p|déjà livrée ($count commit(s))")
        continue
      fi

      if ! prepare_worktree "$p" "$branch" "$parent"; then
        warn "phase $p : préparation du worktree impossible ($wt)"
        emit_state "$p" session failed \
          "raison=preparation_worktree branch=$branch log=$LOGDIR/session-$p.log worktree=$wt"
        RESULTS+=("phase $p|échec (worktree)")
        failed=1
        continue
      fi

      log "phase $p ($slug) : branche $branch depuis $parent, worktree $wt"
      run_phase_session "$p" "$slug" "$branch" "$layer" "$parent" "$migration" "$db_name" "$wt" &
      pids+=("$!")
      pid_phases+=("$p")
    done
    offset=$end

    local pid
    for (( j = 0; j < ${#pids[@]}; j++ )); do
      pid=${pids[$j]}
      p=${pid_phases[$j]}
      if wait "$pid"; then
        RESULTS+=("phase $p|session ok")
      else
        RESULTS+=("phase $p|échec")
        warn "phase $p en échec — worktree $(phase_worktree "$p"), journal $LOGDIR/session-$p.log"
        failed=1
      fi
    done

    if [ "$failed" -ne 0 ]; then
      return 1
    fi
  done
  return 0
}

# ---------------------------------------------------------------- intégration de couche

layer_fully_merged() {
  local layer=$1 wt=$2 p branch
  while IFS= read -r p; do
    [ -n "$p" ] || continue
    branch=${P_BRANCH[$p]}
    git -C "$wt" merge-base --is-ancestor "$branch" HEAD 2>/dev/null || return 1
  done <<<"${LAYER_PHASES[$layer]}"
  return 0
}

# Fusionne les branches de phase de la couche dans `$(WAVE_PREFIX)-<n>`, installe les
# dépendances fusionnées puis joue la gate complète (Semgrep + `bun run gate`) sur la
# base de test de la couche.
integrate_layer() {
  local layer=$1 parent=$2
  local branch wt db_name logfile marker pseudo
  branch=$(integration_branch "$layer")
  wt="$WT_ROOT/integration-layer-$layer"
  db_name=$(layer_db "$layer")
  logfile="$LOGDIR/integration-layer-$layer.log"
  marker="$LOGDIR/integrated-layer-$layer.ok"
  pseudo="layer-$layer"

  local -a branches=()
  local p
  while IFS= read -r p; do
    [ -n "$p" ] || continue
    branches+=("${P_BRANCH[$p]}")
  done <<<"${SCOPED_PHASES[$layer]}"

  emit_state "$pseudo" integration running "layer=$layer branch=$branch parent=$parent"

  if ! ensure_db "$db_name"; then
    emit_state "$pseudo" integration failed \
      "layer=$layer branch=$branch raison=creation_base_test base=$db_name log=$logfile worktree=$wt"
    return 1
  fi

  if git -C "$ROOT" show-ref --verify --quiet "refs/heads/$branch"; then
    if [ "$RESUME" -eq 1 ]; then
      local head
      head=$(git -C "$wt" rev-parse --abbrev-ref HEAD 2>/dev/null || true)
      if [ -d "$wt" ] && [ "$head" = "$branch" ]; then
        log "worktree d'intégration réutilisé : $wt ($branch)"
      else
        git -C "$ROOT" worktree remove --force "$wt" >/dev/null 2>&1 || true
        rm -rf "$wt"
        if ! git -C "$ROOT" worktree add -q "$wt" "$branch"; then
          emit_state "$pseudo" integration failed "layer=$layer branch=$branch raison=worktree log=$logfile worktree=$wt"
          return 1
        fi
      fi
    else
      # Lancement neuf : on repart du parent pour ne jamais empiler deux fois.
      git -C "$ROOT" worktree remove --force "$wt" >/dev/null 2>&1 || true
      rm -rf "$wt"
      if ! git -C "$ROOT" worktree add -q -B "$branch" "$wt" "$parent"; then
        emit_state "$pseudo" integration failed "layer=$layer branch=$branch raison=worktree log=$logfile worktree=$wt"
        return 1
      fi
    fi
  else
    git -C "$ROOT" worktree remove --force "$wt" >/dev/null 2>&1 || true
    rm -rf "$wt"
    if ! git -C "$ROOT" worktree add -q -b "$branch" "$wt" "$parent"; then
      emit_state "$pseudo" integration failed "layer=$layer branch=$branch raison=worktree log=$logfile worktree=$wt"
      return 1
    fi
  fi

  if ! seed_worktree "$wt"; then
    emit_state "$pseudo" integration failed "layer=$layer branch=$branch raison=install_initial log=$logfile worktree=$wt"
    return 1
  fi

  local b conflicted
  for b in "${branches[@]}"; do
    if git -C "$wt" merge-base --is-ancestor "$b" HEAD 2>/dev/null; then
      log "branche $b déjà intégrée dans $branch"
      continue
    fi

    if git -C "$wt" merge --no-ff --no-edit \
        -m "vague C : intégrer $b dans $branch" "$b" >>"$logfile" 2>&1; then
      log "fusionné : $b → $branch"
      continue
    fi

    conflicted=$(git -C "$wt" diff --name-only --diff-filter=U 2>/dev/null || true)
    if [ "$conflicted" = "apps/web/src/routeTree.gen.ts" ]; then
      warn "conflit généré sur routeTree.gen.ts dans $branch : résolution par régénération"
      if ! git -C "$wt" checkout --ours -- apps/web/src/routeTree.gen.ts; then
        emit_state "$pseudo" integration failed "layer=$layer branch=$branch raison=checkout_routetree log=$logfile worktree=$wt"
        return 1
      fi
      if ! ( cd "$wt" && dc --profile tools run --rm dev bun run --cwd apps/web generate ) \
            >>"$logfile" 2>&1; then
        warn "régénération de routeTree.gen.ts impossible (voir $logfile)"
        emit_state "$pseudo" integration failed "layer=$layer branch=$branch raison=regeneration_routetree log=$logfile worktree=$wt"
        return 1
      fi
      git -C "$wt" add apps/web/src/routeTree.gen.ts
      if ! git -C "$wt" commit --no-edit >>"$logfile" 2>&1; then
        emit_state "$pseudo" integration failed "layer=$layer branch=$branch raison=commit_routetree log=$logfile worktree=$wt"
        return 1
      fi
      log "conflit routeTree.gen.ts résolu par régénération dans $branch"
      continue
    fi

    if [ -z "$conflicted" ]; then
      warn "fusion de $b dans $branch impossible sans fichier en conflit (fusion déjà en cours ou erreur git) :"
    else
      warn "conflit réel en intégrant $b dans $branch :"
      printf '%s\n' "$conflicted" >&2
    fi
    emit_state "$pseudo" integration failed \
      "layer=$layer branch=$branch raison=conflit fichiers=$(printf '%s' "${conflicted:-MERGE_HEAD}" | tr '\n' ',') log=$logfile worktree=$wt"
    warn "rien n'est résolu automatiquement. Corrige dans $wt, termine la fusion (git add + git commit),"
    warn "puis relance avec --resume pour continuer l'intégration."
    return 1
  done

  log "installation des dépendances fusionnées dans $wt"
  if ! ( cd "$wt" && dc --profile tools run --rm dev bun install --frozen-lockfile ) \
        >>"$logfile" 2>&1; then
    warn "bun install --frozen-lockfile échoue après fusion (voir $logfile)"
    emit_state "$pseudo" integration failed "layer=$layer branch=$branch raison=install log=$logfile worktree=$wt"
    return 1
  fi

  log "Semgrep sur $branch"
  if command -v semgrep >/dev/null 2>&1; then
    if ! ( cd "$wt" && semgrep scan --config p/nodejs --config p/react --config p/secrets \
          --error --metrics=off --disable-version-check --quiet ) >>"$logfile" 2>&1; then
      warn "Semgrep en échec sur $branch : worktree conservé ($wt)"
      tail -n 120 "$logfile" >&2 || true
      emit_state "$pseudo" integration failed "layer=$layer branch=$branch raison=semgrep log=$logfile worktree=$wt"
      return 1
    fi
  elif ! ( cd "$wt" && dc --profile tools run --rm -T semgrep \
        semgrep scan --config p/nodejs --config p/react --config p/secrets \
          --exclude .bun --exclude node_modules --exclude dist --exclude coverage \
          --exclude .git --error --metrics=off --disable-version-check --quiet ) >>"$logfile" 2>&1; then
    warn "Semgrep en échec sur $branch : worktree conservé ($wt)"
    tail -n 120 "$logfile" >&2 || true
    emit_state "$pseudo" integration failed "layer=$layer branch=$branch raison=semgrep log=$logfile worktree=$wt"
    return 1
  fi

  # Stabilise la mesure perf/atlas-load : la suite complète génère beaucoup de tuples
  # morts et déclenche l'autovacuum pendant la mesure sur la base de test partagée.
  # On prépare le schéma puis on coupe l'autovacuum uniquement sur les tables de la
  # base de test de la couche (base jetable), le temps de la gate.
  log "préparation de la base de test $db_name (autovacuum suspendu pour la mesure perf)"
  if ( cd "$wt" && dc --profile tools run --rm -T \
        -e "DATABASE_URL=$(db_url "$db_name")" \
        dev bun run --cwd packages/db db:prepare ) >>"$logfile" 2>&1; then
    if ! dc exec -T db psql -U "$PG_USER" -d "$db_name" -v ON_ERROR_STOP=1 -c \
        "DO \$\$ DECLARE r record; BEGIN FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP EXECUTE format('ALTER TABLE public.%I SET (autovacuum_enabled = false)', r.tablename); END LOOP; END \$\$;" \
        >>"$logfile" 2>&1; then
      warn "impossible de suspendre l'autovacuum sur $db_name (la mesure perf peut être bruitée)"
    fi
  else
    warn "db:prepare préalable a échoué sur $db_name (la gate retentera)"
  fi

  log "gate complète sur $branch (base de test $db_name)"
  if ! ( cd "$wt" && dc --profile tools run --rm -T \
        -e GATE_SEMGREP_DONE=1 \
        -e "TEST_DATABASE_URL=$(db_url "$db_name")" \
        dev bun run gate ) >>"$logfile" 2>&1; then
    warn "gate en échec sur $branch : worktree conservé ($wt)"
    tail -n 200 "$logfile" >&2 || true
    emit_state "$pseudo" integration failed "layer=$layer branch=$branch raison=gate log=$logfile worktree=$wt"
    return 1
  fi

  if layer_fully_merged "$layer" "$wt"; then
    : >"$marker"
    emit_state "$pseudo" integration done "branch=$branch log=$logfile gate=ok marqueur=$marker"
    log "couche $layer intégrée dans $branch (marqueur $marker)"
    RESULTS+=("couche $layer|intégrée dans $branch (gate verte)")
  else
    emit_state "$pseudo" integration done "branch=$branch log=$logfile gate=ok partiel=1"
    log "couche $layer : intégration partielle dans $branch (gate verte, marqueur non écrit)"
    RESULTS+=("couche $layer|intégration partielle dans $branch (gate verte)")
  fi

  git -C "$ROOT" worktree remove --force "$wt" >/dev/null 2>&1 || true
  rm -rf "$wt"
  return 0
}

# ---------------------------------------------------------------- dry-run et bilan

dry_run_report() {
  local layer parent p slug branch wt dbp dbl branches
  printf '\n'
  log "[dry-run] plan : $PLAN"
  log "[dry-run] base : $BASE — worktrees : $WT_ROOT — journaux : $LOGDIR"
  log "[dry-run] état : $STATE_FILE — QA : $QA_DIR — projet Compose : $COMPOSE_PROJECT"
  log "[dry-run] lancement : (cd \$wt && VAGUE_C_QA_DIR=$QA_DIR VAGUE_C_PHASE=<Cxx> ASK_TIMEOUT=$ASK_TIMEOUT opencode run --archived --title \"Hexamap · Vague C · <Cxx> · <slug>\" --auto \"\$(cat \$LOGDIR/prompt-<Cxx>.md)\") > \$LOGDIR/session-<Cxx>.log 2>&1"
  log "[dry-run] surveillance CLI : check=${LINGER_CHECK_SECONDS}s grace=${LINGER_GRACE_SECONDS}s idle=${LINGER_IDLE_SECONDS}s session_timeout=${SESSION_TIMEOUT}s"

  for p in "${SKIPPED_PHASES[@]}"; do
    log "[dry-run] phase $p (${P_SLUG[$p]}) ignorée (${P_STATUS[$p]}) : ${P_NOTE[$p]:--}"
  done

  for layer in "${SCOPED_LAYERS[@]}"; do
    parent=$(phase_parent "$layer")
    dbl=$(layer_db "$layer")
    if ! git -C "$ROOT" show-ref --verify --quiet "refs/heads/$parent"; then
      warn "couche $layer : branche parente '$parent' absente (elle sera requise au lancement)"
    fi
    log "[dry-run] couche $layer — parent $parent — $(scoped_phase_count "$layer")/$(layer_phase_count "$layer") phase(s) dans le périmètre"
    log "[dry-run]   intégration : branche $(integration_branch "$layer") (depuis $parent), worktree $WT_ROOT/integration-layer-$layer"
    log "[dry-run]   base de test couche : $dbl ($(db_url "$dbl"))"
    if [ -f "$LOGDIR/integrated-layer-$layer.ok" ]; then
      log "[dry-run]   marqueur présent : $LOGDIR/integrated-layer-$layer.ok (couche sautée en --resume)"
    fi

    branches=""
    while IFS= read -r p; do
      [ -n "$p" ] || continue
      slug=${P_SLUG[$p]}
      branch=${P_BRANCH[$p]}
      wt=$(phase_worktree "$p")
      dbp=$(phase_db "$p")
      branches="${branches:+$branches }$branch"
      log "[dry-run]   phase $p ($slug)"
      log "[dry-run]     branche : $branch — worktree : $wt — migration réservée : ${P_MIGRATION[$p]}"
      log "[dry-run]     base de test : $dbp ($(db_url "$dbp"))"
      log "[dry-run]     prompt : $LOGDIR/prompt-$p.md — journal : $LOGDIR/session-$p.log"
      log "[dry-run]     commande : git -C $ROOT worktree add -q -b $branch $wt $parent"
      log "[dry-run]     commande : (cd $wt && docker compose -p $COMPOSE_PROJECT --profile tools run --rm dev bun install --frozen-lockfile)"
      log "[dry-run]     commande : (cd $wt && VAGUE_C_QA_DIR=$QA_DIR VAGUE_C_PHASE=$p ASK_TIMEOUT=$ASK_TIMEOUT opencode run --archived --title \"Hexamap · Vague C · $p · $slug\" --auto \"\$(cat $LOGDIR/prompt-$p.md)\") > $LOGDIR/session-$p.log 2>&1"
    done <<<"${SCOPED_PHASES[$layer]}"
    log "[dry-run]   fusion --no-ff --no-edit [${branches}] dans $(integration_branch "$layer")"
    log "[dry-run]   vérification : (cd $WT_ROOT/integration-layer-$layer && docker compose -p $COMPOSE_PROJECT --profile tools run --rm dev bun install --frozen-lockfile)"
    log "[dry-run]   vérification : Semgrep (service compose) puis (cd $WT_ROOT/integration-layer-$layer && docker compose -p $COMPOSE_PROJECT --profile tools run --rm -T -e GATE_SEMGREP_DONE=1 -e TEST_DATABASE_URL=$(db_url "$dbl") dev bun run gate) >> $LOGDIR/integration-layer-$layer.log 2>&1"
  done

  log "[dry-run] bases de test : docker compose -p $COMPOSE_PROJECT exec -T db createdb -U $PG_USER <nom>"
  log "[dry-run] aucune modification effectuée (ni état, ni log, ni base, ni worktree)."
}

report() {
  local failed=$1 layer p row branch count cleaned=${2:-0}
  printf '\n'
  log "Bilan"
  for row in "${RESULTS[@]}"; do
    printf '  %-58s %s\n' "${row%%|*}" "${row#*|}"
  done

  if [ "${#SKIPPED_PHASES[@]}" -gt 0 ]; then
    printf '\n'
    log "Phases ignorées :"
    for p in "${SKIPPED_PHASES[@]}"; do
      printf '  %-8s %-30s %s\n' "$p" "${P_SLUG[$p]}" "${P_NOTE[$p]:--}"
    done
  fi

  printf '\n'
  log "Branches de phase :"
  for p in "${PLAN_ORDER[@]}"; do
    branch=${P_BRANCH[$p]}
    [ -n "$branch" ] && [ "$branch" != "-" ] || continue
    if git -C "$ROOT" show-ref --verify --quiet "refs/heads/$branch"; then
      count=$(git -C "$ROOT" rev-list --count "$branch" 2>/dev/null || printf '?')
      printf '  %-40s %s commit(s)\n' "$branch" "$count"
    fi
  done

  printf '\n'
  log "Branches d'intégration ($WAVE_PREFIX-*) :"
  git -C "$ROOT" branch --list "${WAVE_PREFIX}-*" --format='  %(refname:short)' || true

  printf '\n'
  for layer in "${SCOPED_LAYERS[@]}"; do
    log "couche $layer : branche $(integration_branch "$layer") — base $(layer_db "$layer") — worktree $WT_ROOT/integration-layer-$layer"
  done
  log "Journaux : $LOGDIR"
  if [ "$CLEANUP" -eq 1 ] && [ "$failed" -eq 0 ] && [ "$cleaned" -eq 1 ]; then
    log "Worktrees : $WT_ROOT (phases du périmètre supprimées par --cleanup)"
  else
    log "Worktrees : $WT_ROOT (conservés)"
  fi

  if [ "$failed" -ne 0 ]; then
    printf '\n'
    warn "État : ÉCHEC — inspecte les worktrees et journaux ci-dessus, corrige, puis relance avec --resume."
  else
    printf '\n'
    log "État : OK — toutes les couches demandées sont intégrées et vertes."
  fi
}

cleanup_phase_worktrees() {
  local layer p wt cleaned=0 dirty
  for layer in "${SCOPED_LAYERS[@]}"; do
    while IFS= read -r p; do
      [ -n "$p" ] || continue
      wt=$(phase_worktree "$p")
      [ -d "$wt" ] || continue
      dirty=$(git -C "$wt" status --porcelain 2>/dev/null || true)
      if [ -n "$dirty" ]; then
        warn "worktree non propre conservé : $wt"
        continue
      fi
      git -C "$ROOT" worktree remove --force "$wt" >/dev/null 2>&1 || true
      rm -rf "$wt"
      cleaned=1
    done <<<"${SCOPED_PHASES[$layer]}"
    wt="$WT_ROOT/integration-layer-$layer"
    if [ -d "$wt" ]; then
      git -C "$ROOT" worktree remove --force "$wt" >/dev/null 2>&1 || true
      rm -rf "$wt"
      cleaned=1
    fi
  done
  CLEANED_WORKTREES=$cleaned
}

# ---------------------------------------------------------------- boucle principale

main() {
  preflight
  parse_plan

  if [ "${#PLAN_ORDER[@]}" -gt 0 ] && [ -n "$ONLY_PHASE" ] \
     && [ -z "${P_LAYER[$ONLY_PHASE]:-}" ]; then
    die "phase inconnue dans le plan : $ONLY_PHASE"
  fi
  if [ -n "$ONLY_PHASE" ] && [ "${P_STATUS[$ONLY_PHASE]:-}" = "skipped" ]; then
    log "phase $ONLY_PHASE : statut skipped (${P_NOTE[$ONLY_PHASE]:--}), rien à lancer."
    exit 0
  fi
  if [ -n "$ONLY_LAYER" ] && [ -z "${LAYER_PHASES[$ONLY_LAYER]:-}" ]; then
    die "couche inconnue ou vide dans le plan : $ONLY_LAYER"
  fi

  compute_scope
  if [ "${#SCOPED_LAYERS[@]}" -eq 0 ]; then
    die "aucune phase à lancer pour ce périmètre."
  fi
  check_prompts

  if [ "$DRY_RUN" -eq 1 ]; then
    dry_run_report
    exit 0
  fi

  mkdir -p "$LOGDIR" "$WT_ROOT" "$QA_DIR/pending" "$QA_DIR/answers"
  git -C "$ROOT" worktree prune >/dev/null 2>&1 || true

  local layer parent p
  for layer in "${SCOPED_LAYERS[@]}"; do
    while IFS= read -r p; do
      [ -n "$p" ] || continue
      emit_state "$p" session queued \
        "layer=$layer branch=${P_BRANCH[$p]} slug=${P_SLUG[$p]} migration=${P_MIGRATION[$p]} log=$LOGDIR/session-$p.log"
    done <<<"${SCOPED_PHASES[$layer]}"
  done
  for p in "${SKIPPED_PHASES[@]}"; do
    emit_state "$p" session skipped "note=${P_NOTE[$p]:-} statut=${P_STATUS[$p]}"
  done

  local aborted=0
  for layer in "${SCOPED_LAYERS[@]}"; do
    if [ -f "$LOGDIR/integrated-layer-$layer.ok" ] \
       && git -C "$ROOT" show-ref --verify --quiet "refs/heads/$(integration_branch "$layer")"; then
      log "couche $layer déjà intégrée ($LOGDIR/integrated-layer-$layer.ok) : sautée"
      RESULTS+=("couche $layer|déjà intégrée")
      continue
    fi

    parent=$(phase_parent "$layer")
    if [ "$layer" -ne 1 ] \
       && ! git -C "$ROOT" show-ref --verify --quiet "refs/heads/$parent"; then
      warn "couche $layer : branche parente '$parent' absente — intègre d'abord la couche $(( layer - 1 ))."
      aborted=1
      break
    fi

    log "couche $layer — parent $parent — $(scoped_phase_count "$layer") phase(s)"
    if ! run_layer_phases "$layer" "$parent"; then
      warn "couche $layer : au moins une session en échec — arrêt sans rien intégrer ni supprimer."
      aborted=1
      break
    fi

    if ! integrate_layer "$layer" "$parent"; then
      warn "couche $layer : intégration en échec — arrêt sans rien supprimer."
      aborted=1
      break
    fi
  done

  local cleaned=0
  CLEANED_WORKTREES=0
  if [ "$CLEANUP" -eq 1 ] && [ "$aborted" -eq 0 ]; then
    cleanup_phase_worktrees
    cleaned=$CLEANED_WORKTREES
  fi
  report "$aborted" "$cleaned"
  if [ "$aborted" -ne 0 ]; then
    exit 1
  fi
  exit 0
}

main "$@"
