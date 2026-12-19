#!/usr/bin/env bash
# Pose une question humaine à l'orchestrateur de la vague B et attend la réponse.
#
# Usage :
#   scripts/agents/vague-b/ask.sh B16 "Quelle fourchette de prix pour l'atelier ?"
#   printf 'Question…\n' | scripts/agents/vague-b/ask.sh B23
#
# Le runner fournit VAGUE_B_QA_DIR et VAGUE_B_PHASE. La question est déposée dans
# $QA_DIR/pending/<id>.json de façon atomique (tmp + mv) ; le tableau de bord la
# présente à l'humain, qui écrit sa réponse dans $QA_DIR/answers/<id>.txt. Le script
# attend l'apparition de ce fichier (poll 1 s), puis affiche sur stdout
# « Réponse humaine : » suivi du contenu de la réponse.

set -Eeuo pipefail

die() { printf '[vague-b] ✗ %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'TXT'
Usage : scripts/agents/vague-b/ask.sh <PHASE> "<question>"
        printf '...' | scripts/agents/vague-b/ask.sh <PHASE>

Variables :
  VAGUE_B_QA_DIR  dossier QA fourni par le runner (défaut de secours :
                  <racine-du-dépôt>/../hexamap-vague-b-logs/questions)
TXT
}

case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  '') usage >&2; die "numéro de phase requis (exemple : B16)" ;;
esac

phase=$1
shift

# Le nom de phase sert à construire l'identifiant et le nom des fichiers.
case "$phase" in
  *[!A-Za-z0-9_.-]*) die "phase invalide : '$phase' (attendu : B11, B16, …)" ;;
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

# Le runner exporte VAGUE_B_QA_DIR ; hors runner on retombe sur le dossier logs par défaut.
if [ -n "${VAGUE_B_QA_DIR:-}" ]; then
  QA_DIR=$VAGUE_B_QA_DIR
else
  toplevel=$(git rev-parse --show-toplevel 2>/dev/null) \
    || die "VAGUE_B_QA_DIR absent et racine git introuvable."
  QA_DIR="$toplevel/../hexamap-vague-b-logs/questions"
  printf '[vague-b] ⚠ VAGUE_B_QA_DIR absent : dossier de secours %s\n' "$QA_DIR" >&2
fi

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

printf '[vague-b] question envoyée au tableau de bord : %s (phase %s)\n' "$id" "$phase" >&2
printf '[vague-b] en attente de la réponse humaine dans %s …\n' "$answers" >&2

while [ ! -f "$answers" ]; do
  sleep 1
done

printf 'Réponse humaine :\n'
cat "$answers"
