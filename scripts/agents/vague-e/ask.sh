#!/usr/bin/env bash
# Pose une question humaine à l'orchestrateur de la vague E et attend la réponse.
#
# Usage :
#   scripts/agents/vague-e/ask.sh E37 "Question avec 2–3 options et une recommandation ?"
#   printf 'Question…\n' | scripts/agents/vague-e/ask.sh E38
#
# Le runner fournit VAGUE_E_QA_DIR et VAGUE_E_PHASE. La question est déposée dans
# $QA_DIR/pending/<id>.json de façon atomique (tmp + mv) ; le tableau de bord la
# présente à l'humain, qui écrit sa réponse dans $QA_DIR/answers/<id>.txt. Le script
# attend l'apparition de ce fichier (poll 1 s), puis affiche sur stdout
# « Réponse humaine : » suivi du contenu de la réponse.
#
# Si la question est retirée de pending/ (annulée) ou si ASK_TIMEOUT expire, le script
# sort en erreur au lieu de bloquer indéfiniment.
#
# Variables :
#   VAGUE_E_QA_DIR  dossier QA fourni par le runner (défaut de secours :
#                   <racine-du-dépôt>/../hexamap-vague-e-logs/questions)
#   ASK_TIMEOUT     délai maximal d'attente en secondes (défaut 7200 ; 0 = illimité)

set -Eeuo pipefail

die() { printf '[vague-e] ✗ %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'TXT'
Usage : scripts/agents/vague-e/ask.sh <PHASE> "<question>"
        printf '...' | scripts/agents/vague-e/ask.sh <PHASE>

Variables :
  VAGUE_E_QA_DIR  dossier QA fourni par le runner (défaut de secours :
                  <racine-du-dépôt>/../hexamap-vague-e-logs/questions)
  ASK_TIMEOUT     délai maximal d'attente en secondes (défaut 7200 ; 0 = illimité)
TXT
}

case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  '') usage >&2; die "numéro de phase requis (exemple : E37)" ;;
esac

phase=$1
shift

# Le nom de phase sert à construire l'identifiant et le nom des fichiers.
case "$phase" in
  *[!A-Za-z0-9_.-]*) die "phase invalide : '$phase' (attendu : E37, E38, …)" ;;
esac

# La question vient du second argument ou, à défaut, de stdin (heredoc/pipe).
if [ $# -gt 0 ]; then
  question="$*"
else
  question=$(cat)
fi

if [ -z "$(printf '%s' "$question" | tr -d '[:space:]')" ]; then
  die "question vide : passe-la en argument ou sur stdin."
fi

command -v jq >/dev/null 2>&1 || die "jq est requis pour écrire la question."

# Le runner exporte VAGUE_E_QA_DIR ; hors runner on retombe sur le dossier logs par défaut.
if [ -n "${VAGUE_E_QA_DIR:-}" ]; then
  QA_DIR=$VAGUE_E_QA_DIR
else
  toplevel=$(git rev-parse --show-toplevel 2>/dev/null) \
    || die "VAGUE_E_QA_DIR absent et racine git introuvable."
  QA_DIR="$toplevel/../hexamap-vague-e-logs/questions"
  printf '[vague-e] ⚠ VAGUE_E_QA_DIR absent : dossier de secours %s\n' "$QA_DIR" >&2
fi

timeout_seconds=${ASK_TIMEOUT:-7200}
case "$timeout_seconds" in
  ''|*[!0-9]*) die "ASK_TIMEOUT invalide : '$timeout_seconds' (entier attendu)" ;;
esac

mkdir -p "$QA_DIR/pending" "$QA_DIR/answers"

id="$(date +%s%N)-${phase}-$$"
pending="$QA_DIR/pending/$id.json"
answers="$QA_DIR/answers/$id.txt"
tmp="$QA_DIR/pending/.$id.json.tmp.$$"
created=$(date +%s)

# Écriture atomique : le tableau de bord ne voit jamais un JSON partiel.
jq -n \
  --arg id "$id" \
  --arg phase "$phase" \
  --arg question "$question" \
  --argjson created "$created" \
  '{id: $id, phase: $phase, question: $question, created: $created}' >"$tmp"
mv -f "$tmp" "$pending"

printf '[vague-e] question envoyée au tableau de bord : %s (phase %s)\n' "$id" "$phase" >&2
printf '[vague-e] en attente de la réponse humaine dans %s …\n' "$answers" >&2

started=$created
while [ ! -f "$answers" ]; do
  if [ ! -f "$pending" ]; then
    die "question retirée/annulée avant réponse : $id"
  fi
  if [ "$timeout_seconds" -gt 0 ]; then
    now=$(date +%s)
    if [ $(( now - started )) -ge "$timeout_seconds" ]; then
      die "délai d'attente dépassé (${timeout_seconds}s) sans réponse pour $id"
    fi
  fi
  sleep 1
done

printf 'Réponse humaine :\n'
cat "$answers"
