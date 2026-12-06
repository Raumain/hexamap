#!/bin/sh
# Montage du pilote TikTok « Le terroir ». Sorties : segments/ puis le mp4 final.
# Aucun son : la piste se choisit dans TikTok au moment de publier.
set -e

DIR=/home/raumain/Documents/code/scratch-game/hexamap/.docs/sessions/tiktok
RAW=$DIR/raw
SEG=$DIR/segments
TXT=/tmp/opencode/txt
FONT=/usr/share/fonts/google-noto/NotoSerif-Bold.ttf
INK=0xF3EAD6
BOX=0x0c1210@0.45
ENC="-c:v libopenh264 -b:v 10M"

rm -rf "$SEG" "$TXT"
mkdir -p "$SEG" "$TXT"

ACCUEIL=$RAW/page@e1ead6b1a4501b6a29b47e09feed7122.webm
RELEVE=$RAW/page@c11915440c589c656e192023d43636d4.webm

printf 'Ta rue existe' > "$TXT/t1a.txt"
printf 'depuis 1823.' > "$TXT/t1b.txt"
printf 'Tu ne l’as jamais' > "$TXT/t2a.txt"
printf 'vue en carte.' > "$TXT/t2b.txt"
printf 'Un ticket.' > "$TXT/t3a.txt"
printf 'Seize cases.' > "$TXT/t3b.txt"
printf 'Gratte.' > "$TXT/t4.txt"
printf 'Locronan' > "$TXT/t5a.txt"
printf '900 pts' > "$TXT/t5b.txt"
printf 'Gratuit · sans téléchargement · sans publicité' > "$TXT/t6.txt"

# Un segment : source, début, durée, puis une ou deux lignes de texte.
seg() {
  out=$1; src=$2; start=$3; dur=$4; a=$5; b=$6; size=${7:-76}
  band="drawbox=x=0:y=1140:w=iw:h=310:color=0x0c1210@0.58:t=fill"
  if [ -n "$b" ]; then
    filt="scale=1080:1920:flags=lanczos,$band,drawtext=fontfile=$FONT:textfile=$TXT/$a.txt:fontsize=$size:fontcolor=$INK:x=(w-text_w)/2:y=1200,drawtext=fontfile=$FONT:textfile=$TXT/$b.txt:fontsize=$size:fontcolor=$INK:x=(w-text_w)/2:y=$((1200+size+30))"
  else
    filt="scale=1080:1920:flags=lanczos,$band,drawtext=fontfile=$FONT:textfile=$TXT/$a.txt:fontsize=$size:fontcolor=$INK:x=(w-text_w)/2:y=1225"
  fi
  ffmpeg -v error -ss "$start" -t "$dur" -i "$src" -vf "$filt,fps=30,format=yuv420p" \
    -an $ENC -movflags +faststart "$SEG/$out.mp4" -y
}

seg 01-hook      "$ACCUEIL" 0.3 3.4 t1a t1b 78
seg 02-question  "$ACCUEIL" 3.4 2.5 t2a t2b 78
seg 03-ticket    "$RELEVE"  4.0 2.4 t3a t3b 78
seg 04-gratte    "$RELEVE"  6.6 3.3 t4 ""  112
seg 05-locronan  "$RELEVE"  9.8 2.8 t5a t5b 84

# Carton final : l'image de partage centrée sur le fond du cabinet, sans recadrage.
OG=/home/raumain/Documents/code/scratch-game/hexamap/apps/web/public/og/hexamap-1200x630.jpg
ffmpeg -v error -f lavfi -i "color=c=0x0c1210:s=1080x1920:r=30:d=2.7" -i "$OG" \
  -filter_complex "[1:v]scale=1040:-1[og];[0:v][og]overlay=(W-w)/2:520,drawtext=fontfile=/usr/share/fonts/google-noto/NotoSerif-Regular.ttf:textfile=/tmp/opencode/txt/t6.txt:fontsize=40:fontcolor=0xE8E0CF:x=(w-text_w)/2:y=1300,format=yuv420p" \
  -an $ENC -movflags +faststart "$SEG/06-fin.mp4" -y

: > "$SEG/list.txt"
for f in 01-hook 02-question 03-ticket 04-gratte 05-locronan 06-fin; do
  echo "file '$SEG/$f.mp4'" >> "$SEG/list.txt"
done

ffmpeg -v error -f concat -safe 0 -i "$SEG/list.txt" -c copy -movflags +faststart \
  "$DIR/hexamap-terroir-1080x1920.mp4" -y

ffprobe -v error -show_entries format=duration,size -show_entries stream=width,height,r_frame_rate \
  -of default=nw=1 "$DIR/hexamap-terroir-1080x1920.mp4"
