#!/usr/bin/env bash
# Génère la voix off neurale française (edge-tts) pour les 4 films.
# Sortie : audio/vo/<id>.mp3  +  audio/vo/durations.json
set -euo pipefail
cd "$(dirname "$0")/.."

gen() {
  local id="$1" voice="$2" rate="$3" text="$4"
  uvx edge-tts --voice "$voice" --rate="$rate" --text "$text" \
    --write-media "audio/vo/$id.mp3" >/dev/null 2>&1
  local d
  d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "audio/vo/$id.mp3")
  printf '%s\t%s\n' "$id" "$d"
}

# Film 1 — « Ta rue » (chaleureuse, posée)
gen f1_l1 fr-FR-YvetteNeural -4% "Ta rue existe depuis 1823."
gen f1_l2 fr-FR-YvetteNeural -4% "Des millions de personnes y sont passées."
gen f1_l3 fr-FR-YvetteNeural -6% "Et toi… tu ne l'as jamais vue en carte."
gen f1_l4 fr-FR-YvetteNeural -4% "Hexamap collectionne les vraies rues, les vrais villages, et les vrais départements de France."
gen f1_l5 fr-FR-YvetteNeural -2% "Gratte un ticket. Découvre ta rue."

# Film 2 — « Le village qui bat Paris » (masculine, mordante)
gen f2_l1 fr-FR-YvesNeural +2% "Ce village compte huit cents habitants."
gen f2_l2 fr-FR-YvesNeural +2% "Sa rue vaut trois mille points."
gen f2_l3 fr-FR-YvesNeural +2% "À Paris, la rue la plus banale en vaut moins de mille."
gen f2_l4 fr-FR-YvesNeural +4% "Sur Hexamap, la rareté est inversée."
gen f2_l5 fr-FR-YvesNeural +2% "Plus un lieu est unique, plus il vaut cher."

# Film 3 — « Le combo » (énergique, rythmée)
gen f3_l1 fr-FR-YvesNeural +6% "Région. Département. Commune. Rue."
gen f3_l2 fr-FR-YvesNeural +4% "Aligne les quatre."
gen f3_l3 fr-FR-YvesNeural +2% "Ton tableau vaut cinq fois plus."
gen f3_l4 fr-FR-YvesNeural +4% "C'est le combo parfait d'Hexamap."
gen f3_l5 fr-FR-YvesNeural +4% "À toi de composer le tableau qui bat la France."

# Film 4 — « La collection » (aspirationnelle, ample)
gen f4_l1 fr-FR-YvetteNeural -2% "Trente-quatre mille neuf cents communes."
gen f4_l2 fr-FR-YvetteNeural -2% "Quatre cent cinquante mille rues."
gen f4_l3 fr-FR-YvetteNeural -6% "Une seule France."
gen f4_l4 fr-FR-YvetteNeural -2% "Chaque lieu que tu collectionnes s'allume sur ta carte."
gen f4_l5 fr-FR-YvetteNeural -4% "Jusqu'où iras-tu ?"

# Signature commune, dite par les deux voix selon le film (générée une fois)
gen s_yvette fr-FR-YvetteNeural -2% "Hexamap. Gratuit, dans ton navigateur."
gen s_yves   fr-FR-YvesNeural   +2% "Hexamap. Gratuit, dans ton navigateur."
