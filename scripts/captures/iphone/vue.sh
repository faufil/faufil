#!/bin/zsh
xcrun simctl io $UDID screenshot --type=png /tmp/vue-$$.png 2>/dev/null; sips -Z ${2:-1000} /tmp/vue-$$.png --out ${1:-$RAW_DIR/../a.png} >/dev/null; rm /tmp/vue-$$.png
