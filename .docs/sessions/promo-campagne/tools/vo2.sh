#!/usr/bin/env bash
# Révision des lignes de voix off (v2) après retours.
set -euo pipefail
cd "$(dirname "$0")/.."
gen() {
  local id="$1" voice="$2" rate="$3" text="$4"
  uvx edge-tts --voice "$voice" --rate="$rate" --text "$text" \
    --write-media "audio/vo/$id.mp3" >/dev/null 2>&1
  local d; d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "audio/vo/$id.mp3")
  printf '%s\t%s\n' "$id" "$d"
}
# Film 1 — la rareté en question (transition vers le film 2)
gen f1_l3 fr-FR-YvetteNeural -6% "Mais sais-tu à quel point elle est rare ?"
# Film 2 — la rareté inversée ne concerne que les rues
gen f2_l4 fr-FR-YvesNeural +4% "Pour les rues, la rareté est inversée."
gen f2_l5 fr-FR-YvesNeural +2% "Plus une rue est unique, plus elle vaut cher."
# Film 3 — viser le classement, les récompenses, les amis
gen f3_l5 fr-FR-YvesNeural +2% "Compose le tableau au plus haut score."
gen f3_l6 fr-FR-YvesNeural +2% "Grimpe au classement. Gagne des récompenses. Bats tes amis."
# Film 4 — aucune rue : seules les entités de l'Atlas
gen f4_l2 fr-FR-YvetteNeural -2% "Dix-huit régions. Cent un départements."
