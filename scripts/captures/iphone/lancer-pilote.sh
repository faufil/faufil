#!/bin/zsh
# Usage : lancer-pilote.sh <dossier de build> ; s'arrête quand on crée $PILOTE_DIR/stop
rm -f $PILOTE_DIR/*; TEST_RUNNER_PILOTE_DIR=$PILOTE_DIR exec xcodebuild test-without-building -xctestrun $1/Build/Products/Pilote_*.xctestrun -destination "id=$UDID"
