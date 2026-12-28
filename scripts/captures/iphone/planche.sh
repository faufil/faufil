#!/bin/zsh
# planche.sh <vidéo> <sortie.png> [images par seconde] : une image toutes les deux secondes, côte à côte.
D=${0:a:h}; $D/ffmpeg.sh -v error -y -i $1 -vf "fps=${3:-0.5},scale=230:-1,tile=${4:-9}x${5:-1}:padding=6" -frames:v 1 $2
