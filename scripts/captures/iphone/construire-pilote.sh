#!/bin/zsh
# construire-pilote.sh <dossier de build>
cd ${0:a:h}/pilote; python3 projet.py; xcodebuild build-for-testing -quiet -project Pilote.xcodeproj -scheme Pilote -destination "id=$UDID" -derivedDataPath $1 2>&1 | grep -E "error:" ; true
