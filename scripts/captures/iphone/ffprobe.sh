#!/bin/zsh
# ffmpeg de Homebrew attend une ancienne libx265, encore présente dans le Cellar.
export DYLD_LIBRARY_PATH=/opt/homebrew/Cellar/x265/4.2/lib; exec /opt/homebrew/bin/ffprobe "$@"
