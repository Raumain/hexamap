#!/usr/bin/env bash
# Lanceur dédié à la vague B du roadmap Hexamap.
#
# Le plan (`plan.tsv`) décrit un graphe en COUCHES :
#   - les phases d'une même couche touchent des fichiers disjoints et tournent EN PARALLÈLE,
#     chacune dans son propre worktree et sur sa propre branche ;
#   - une couche ne démarre qu'après l'intégration VERTE de la précédente.
#
# Chaque session de phase est validée par trois critères : code de sortie 0, au moins un
# nouveau commit au-delà du parent de couche, et worktree propre. Une couche est ensuite
# intégrée dans `$(WAVE_PREFIX)-<n>` : fusion `--no-ff` de chaque branche de phase dans
# l'ordre du plan, puis `bun install --frozen-lockfile` et `ci:check` sur la base de test de
# la couche. Un marqueur `$LOGDIR/integrated-layer-<n>.ok` acte une couche verte.
#
# Rien n'est supprimé en cas d'échec : worktrees, journaux, état et fusion en cours restent
# en place pour l'inspection et la reprise (`--resume`). Les worktrees de phase sont
# conservés par défaut après succès ; `--cleanup` les retire.
#
# Tous les `docker compose` portent `-p "$COMPOSE_PROJECT"` : lancés depuis un worktree,
# Compose dériverait sinon le nom du projet du nom du dossier et créerait une pile neuve.

set -Eeuo pipefail

SCRIPT_DIR=$(cd -- "$(dirname -- "$0")" && pwd)
ROOT=$(cd -- "$SCRIPT_DIR/../../.." && pwd)

PLAN=${PLAN:-"$SCRIPT_DIR/plan.tsv"}
PROMPTS=${PROMPTS:-"$SCRIPT_DIR/prompts"}
BASE=${BASE:-feat/vague-b-orchestration}
WAVE_PREFIX=${WAVE_PREFIX:-agents/vague-b}
WT_ROOT=${WT_ROOT:-"$ROOT/../hexamap-vague-b/worktrees"}
LOGDIR=${LOGDIR:-"$ROOT/../hexamap-vague-b-logs"}
STATE_FILE=${STATE_FILE:-"$LOGDIR/state.tsv"}
QA_DIR=${QA_DIR:-"$LOGDIR/questions"}
COMPOSE_PROJECT=${COMPOSE_PROJECT:-hexamap}
SESSION_TIMEOUT=${SESSION_TIMEOUT:-10800}
MAX_PARALLEL=${MAX_PARALLEL:-12}
PG_USER=${POSTGRES_USER:-hexamap}
PG_PASS=${POSTGRES_PASSWORD:-hexamap}

DRY_RUN=0
RESUME=0
CLEANUP=0
ONLY_LAYER=""
ONLY_PHASE=""

log()  { printf '[vague-b] %s\n' "$*"; }
warn() { printf '[vague-b] ⚠ %s\n' "$*" >&2; }
die()  { printf '[vague-b] ✗ %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'TXT'
Usage : scripts/agents/vague-b/run.sh [options]

  --dry-run         Affiche couches, phases, branches, worktrees, bases de test et
                    commandes sans rien créer ni écrire (ni état, ni log, ni base).
  --resume          Reprend une exécution interrompue : une phase déjà livrée (branche
                    avec commits au-delà du parent, worktree propre ou absent) n'est pas
                    relancée ; les worktrees/works d'intégration existants sont réutilisés ;
                    une couche marquée intégrée est sautée.
  --layer N         Ne joue que la couche N (garder le parent cohérent : la couche 2 exige
                    que la couche 1 soit déjà intégrée).
  --phase Bxx       Ne joue qu'une phase (implique sa couche).
  --keep-worktrees  Conserve les worktrees de phase après succès (défaut).
  --cleanup         Supprime les worktrees de phase après succès total.
  -h, --help        Ce texte.

Variables d'environnement :
  PLAN (défaut scripts/agents/vague-b/plan.tsv), PROMPTS (défaut scripts/agents/vague-b/prompts),
  BASE (défaut feat/vague-b-orchestration), WAVE_PREFIX (défaut agents/vague-b),
  WT_ROOT, LOGDIR, STATE_FILE, QA_DIR, COMPOSE_PROJECT (défaut hexamap),
  SESSION_TIMEOUT (défaut 10800), MAX_PARALLEL (défaut 12),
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
if [ -n "$ONLY_LAYER" ]; then
  case "$ONLY_LAYER" in
    *[!0-9]*) die "couche invalide : '$ONLY_LAYER' (entier attendu)" ;;
  esac
fi

dc() { docker compose -p "$COMPOSE_PROJECT" "$@" </dev/null; }

phase_worktree()     { printf '%s/phase-%s' "$WT_ROOT" "$1"; }
integration_branch() { printf '%s-%s' "$WAVE_PREFIX" "$1"; }
# La couche 1 part de BASE ; les suivantes partent de l'intégration verte précédente.
phase_parent() {
  if [ "$1" -eq 1 ]; then
    printf '%s' "$BASE"
  else
    printf '%s-%s' "$WAVE_PREFIX" "$(( $1 - 1 ))"
  fi
}
phase_db() { printf 'hexamap_test_%s' "$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')"; }
layer_db() { printf 'hexamap_test_vague_b_%s' "$1"; }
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

# ---------------------------------------------------------------- préalables

preflight() {
  local missing=0 bin
  for bin in git docker opencode jq timeout; do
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

  if ! opencode service status >/dev/null 2>&1; then
    warn "opencode service status en échec : vérifie le service OpenCode avant de lancer."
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
      "select 1 from pg_database where datname = '$name'" | grep -qx 1; then
    log "base de test existante : $name"
    return 0
  fi
  log "création de la base de test : $name"
  dc exec -T db createdb -U "$PG_USER" "$name"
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

# Une phase est déjà livrée si sa branche existe avec >0 commit au-delà du parent et si
# son worktree est absent ou propre (et monté sur la bonne branche).
phase_delivered() {
  local branch=$1 parent=$2 wt=$3 count head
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
- Pour poser une question à l'humain : \`scripts/agents/vague-b/ask.sh $phase "ta question"\` (ou sur stdin).
PARAMS
  } >"$out"
}

# ---------------------------------------------------------------- session de phase

# Exécutée en arrière-plan : émet elle-même ses événements d'état. Retourne 0 ssi la phase
# est valide (code de sortie 0, nouveaux commits au-delà du parent, worktree propre).
run_phase_session() {
  local phase=$1 slug=$2 branch=$3 layer=$4 parent=$5 migration=$6 db_name=$7 wt=$8
  local prompt="$LOGDIR/prompt-$phase.md"
  local logfile="$LOGDIR/session-$phase.log"
  local brief="$PROMPTS/$phase.md"
  local before after start end duration rc reasons dirty

  if [ ! -f "$brief" ]; then
    warn "phase $phase : brief introuvable ($brief)"
    emit_state "$phase" session failed "raison=brief_absent branch=$branch log=$logfile worktree=$wt"
    return 1
  fi

  build_prompt "$phase" "$slug" "$branch" "$layer" "$parent" "$migration" "$db_name" "$wt" "$prompt" "$brief"

  before=$(git -C "$ROOT" rev-list --count "$parent..$branch" 2>/dev/null || printf '0')
  emit_state "$phase" session running "branch=$branch slug=$slug log=$logfile"
  log "session $phase ($slug) → $logfile"

  start=$(date +%s)
  rc=0
  ( cd "$wt" && VAGUE_B_QA_DIR="$QA_DIR" VAGUE_B_PHASE="$phase" \
      timeout "$SESSION_TIMEOUT" opencode run --archived \
        --title "Hexamap · Vague B · $phase · $slug" --auto "$(cat "$prompt")" ) \
    >"$logfile" 2>&1 || rc=$?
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

  emit_state "$phase" session done \
    "commits=$after branch=$branch log=$logfile duration=${duration}s"
  log "phase $phase : $after commit(s) au-delà de $parent, worktree propre (${duration}s)"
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

    local -a pids=() pid_phases=()
    for (( i = offset; i < end; i++ )); do
      p=${phases[$i]}
      local slug=${P_SLUG[$p]} branch=${P_BRANCH[$p]} migration=${P_MIGRATION[$p]}
      local db_name wt count
      db_name=$(phase_db "$p")
      wt=$(phase_worktree "$p")

      ensure_db "$db_name"

      if [ "$RESUME" -eq 1 ] && phase_delivered "$branch" "$parent" "$wt"; then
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

# Fusionne les branches de phase de la couche dans `$(WAVE_PREFIX)-<n>`, installe les
# dépendances fusionnées puis joue `ci:check` sur la base de test de la couche.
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

  ensure_db "$db_name"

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
    # Sur reprise, une branche déjà fusionnée (ou dont le commit est déjà ancêtre) est sautée.
    if git -C "$wt" merge-base --is-ancestor "$b" HEAD 2>/dev/null; then
      log "branche $b déjà intégrée dans $branch"
      continue
    fi

    if git -C "$wt" merge --no-ff --no-edit \
        -m "vague B : intégrer $b dans $branch" "$b" >>"$logfile" 2>&1; then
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

  log "ci:check sur $branch (base de test $db_name)"
  if ! ( cd "$wt" && dc --profile tools run --rm \
        -e "TEST_DATABASE_URL=$(db_url "$db_name")" \
        dev bun run ci:check ) >>"$logfile" 2>&1; then
    warn "ci:check en échec sur $branch : worktree conservé ($wt)"
    tail -n 200 "$logfile" >&2 || true
    emit_state "$pseudo" integration failed "layer=$layer branch=$branch raison=ci_check log=$logfile worktree=$wt"
    return 1
  fi

  : >"$marker"
  emit_state "$pseudo" integration done "branch=$branch log=$logfile"
  log "couche $layer intégrée dans $branch (marqueur $marker)"

  git -C "$ROOT" worktree remove --force "$wt" >/dev/null 2>&1 || true
  rm -rf "$wt"
  RESULTS+=("couche $layer|intégrée dans $branch (ci:check vert)")
  return 0
}

# ---------------------------------------------------------------- dry-run et bilan

dry_run_report() {
  local layer parent p slug branch wt dbp dbl branches
  printf '\n'
  log "[dry-run] plan : $PLAN"
  log "[dry-run] base : $BASE — worktrees : $WT_ROOT — journaux : $LOGDIR"
  log "[dry-run] état : $STATE_FILE — QA : $QA_DIR — projet Compose : $COMPOSE_PROJECT"
  log "[dry-run] lancement : (cd \$wt && VAGUE_B_QA_DIR=$QA_DIR VAGUE_B_PHASE=<Bxx> timeout $SESSION_TIMEOUT opencode run --archived --title \"Hexamap · Vague B · <Bxx> · <slug>\" --auto \"\$(cat \$LOGDIR/prompt-<Bxx>.md)\") > \$LOGDIR/session-<Bxx>.log 2>&1"

  for p in "${SKIPPED_PHASES[@]}"; do
    log "[dry-run] phase $p (${P_SLUG[$p]}) ignorée (${P_STATUS[$p]}) : ${P_NOTE[$p]:--}"
  done

  for layer in "${SCOPED_LAYERS[@]}"; do
    parent=$(phase_parent "$layer")
    dbl=$(layer_db "$layer")
    if ! git -C "$ROOT" show-ref --verify --quiet "refs/heads/$parent"; then
      warn "couche $layer : branche parente '$parent' absente (elle sera requise au lancement)"
    fi
    log "[dry-run] couche $layer — parent $parent — $(scoped_phase_count "$layer") phase(s)"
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
      log "[dry-run]     branche : $branch — worktree : $wt"
      log "[dry-run]     base de test : $dbp ($(db_url "$dbp"))"
      log "[dry-run]     prompt : $LOGDIR/prompt-$p.md — journal : $LOGDIR/session-$p.log"
      log "[dry-run]     commande : git -C $ROOT worktree add -q -b $branch $wt $parent"
      log "[dry-run]     commande : (cd $wt && docker compose -p $COMPOSE_PROJECT --profile tools run --rm dev bun install --frozen-lockfile)"
      log "[dry-run]     commande : (cd $wt && VAGUE_B_QA_DIR=$QA_DIR VAGUE_B_PHASE=$p timeout $SESSION_TIMEOUT opencode run --archived --title \"Hexamap · Vague B · $p · $slug\" --auto \"\$(cat $LOGDIR/prompt-$p.md)\") > $LOGDIR/session-$p.log 2>&1"
    done <<<"${SCOPED_PHASES[$layer]}"
    log "[dry-run]   fusion --no-ff --no-edit [${branches}] dans $(integration_branch "$layer")"
    log "[dry-run]   ci:check : (cd $WT_ROOT/integration-layer-$layer && docker compose -p $COMPOSE_PROJECT --profile tools run --rm -e TEST_DATABASE_URL=$(db_url "$dbl") dev bun run ci:check) >> $LOGDIR/integration-layer-$layer.log 2>&1"
  done

  log "[dry-run] bases de test : docker compose -p $COMPOSE_PROJECT exec -T db createdb -U $PG_USER <nom>"
  log "[dry-run] aucune modification effectuée (ni état, ni log, ni base, ni worktree)."
}

report() {
  local failed=$1 layer p row branch count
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
  if [ "$CLEANUP" -eq 1 ] && [ "$failed" -eq 0 ]; then
    log "Worktrees : $WT_ROOT (phases supprimées par --cleanup)"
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
  [ "$CLEANUP" -eq 1 ] || return 0
  local p wt
  for p in "${PLAN_ORDER[@]}"; do
    wt=$(phase_worktree "$p")
    [ -d "$wt" ] || continue
    git -C "$ROOT" worktree remove --force "$wt" >/dev/null 2>&1 || true
    rm -rf "$wt"
  done
  log "worktrees de phase supprimés (--cleanup)"
}

# ---------------------------------------------------------------- boucle principale

main() {
  preflight
  parse_plan

  if [ "${#PLAN_ORDER[@]}" -gt 0 ] && [ -n "$ONLY_PHASE" ] \
     && [ -z "${P_LAYER[$ONLY_PHASE]:-}" ]; then
    die "phase inconnue dans le plan : $ONLY_PHASE"
  fi
  if [ -n "$ONLY_LAYER" ] && [ -z "${LAYER_PHASES[$ONLY_LAYER]:-}" ]; then
    die "couche inconnue ou vide dans le plan : $ONLY_LAYER"
  fi

  compute_scope
  check_prompts

  if [ "$DRY_RUN" -eq 1 ]; then
    dry_run_report
    exit 0
  fi

  mkdir -p "$LOGDIR" "$WT_ROOT" "$QA_DIR"
  git -C "$ROOT" worktree prune >/dev/null 2>&1 || true

  # État initial : tout le périmètre sélectionné en `queued`, les phases hors code (B17)
  # en `skipped` avec leur note.
  local layer parent p
  for layer in "${SCOPED_LAYERS[@]}"; do
    while IFS= read -r p; do
      [ -n "$p" ] || continue
      emit_state "$p" session queued \
        "layer=$layer branch=${P_BRANCH[$p]} slug=${P_SLUG[$p]} log=$LOGDIR/session-$p.log"
    done <<<"${SCOPED_PHASES[$layer]}"
  done
  for p in "${SKIPPED_PHASES[@]}"; do
    emit_state "$p" session skipped "note=${P_NOTE[$p]:-} statut=${P_STATUS[$p]}"
  done

  local aborted=0
  for layer in "${SCOPED_LAYERS[@]}"; do
    # Couche déjà intégrée (marqueur + branche d'intégration présente) : on saute.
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

  report "$aborted"
  if [ "$aborted" -ne 0 ]; then
    exit 1
  fi
  cleanup_phase_worktrees
  exit 0
}

main "$@"
