#!/bin/zsh
# finir.sh <sortie> : H.264, 30 images par seconde constantes, sans son. Seule coupe : la fin fixe de 07, ramenée à 30 s.
# L'enregistreur n'écrit pas les images identiques de la fin : 05 et 09 gardent leur dernière image 2 s de plus.
D=${0:a:h}; mkdir -p $1
for f in $RAW_DIR/*.mov; do
  n=${f:t:r}; t=(); [[ $n == 07* ]] && t=(-t 30)
  v=fps=30,format=yuv420p; [[ $n == (05|09)* ]] && v=$v,tpad=stop_mode=clone:stop_duration=2
  $D/ffmpeg.sh -v error -y -i $f $t -an -vf $v -c:v libx264 -preset fast -crf 17 -movflags +faststart $1/$n.mp4 &
  while (( ${#jobstates} >= 3 )); do sleep 0.2; done
done; wait
