#!/bin/sh
# Une planche d'images tirées de chaque vidéo, pour relire. Usage : planche-video.sh <dossier> <images par vidéo>
for v in "$1"/*.mp4; do d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$v"); ffmpeg -loglevel error -y -i "$v" -vf "fps=${2:-9}/$d,scale=640:-2,tile=3x3" -frames:v 1 "${v%.mp4}.jpg"; done
