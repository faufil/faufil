#!/usr/bin/env bash
# Checks the queue of the Mesures du téléphone, PhoneMeasureQueue.kt (Android)
# and PhoneMeasureQueue.swift (iPhone), with the same cases.
#   apps/field/native-tests/phone-measures/run.sh            both; or swift, or kotlin
#
# Same compiler lookup as native-tests/motion/run.sh. Swift needs swiftc (Xcode command-line
# tools). Kotlin uses kotlinc when it is on PATH,
# otherwise the Kotlin compiler Gradle downloaded for the Android build (any Android build
# of App Terrain puts it in ~/.gradle). No dependency is added to the app for this.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
field="$(cd "$here/../.." && pwd)"
build="$(mktemp -d)"
trap 'rm -rf "$build"' EXIT
only="${1:-all}"

run_swift() {
  cp "$here/PhoneMeasureQueueCheck.swift" "$build/main.swift"
  swiftc -O -o "$build/queue-check" "$field/ios/NavisField/PhoneMeasureQueue.swift" "$build/main.swift"
  "$build/queue-check"
}

gradle_jar() {
  find "$HOME/.gradle/caches/modules-2/files-2.1/$1" -name "$2" 2>/dev/null | sort | tail -1
}

run_kotlin() {
  local sources=("$field/android/app/src/main/java/com/navisfield/phonemeasures/PhoneMeasureQueue.kt" "$here/PhoneMeasureQueueCheck.kt")
  local version stdlib
  version="$(sed -n 's/.*kotlinVersion = "\(.*\)".*/\1/p' "$field/android/build.gradle")"
  stdlib="$(gradle_jar "org.jetbrains.kotlin/kotlin-stdlib/$version" "kotlin-stdlib-$version.jar")"
  if command -v kotlinc >/dev/null; then
    kotlinc "${sources[@]}" -d "$build/kotlin" 2>&1 | grep -v '^warning' || true
    stdlib="${stdlib:-$(dirname "$(command -v kotlinc)")/../lib/kotlin-stdlib.jar}"
  else
    local compiler
    compiler="$(gradle_jar "org.jetbrains.kotlin/kotlin-compiler-embeddable/$version" '*.jar')"
    if [[ -z "$compiler" || -z "$stdlib" ]]; then
      echo "Kotlin $version not found: install kotlinc, or build App Terrain for Android once." >&2
      return 1
    fi
    local cp="$compiler:$stdlib"
    cp+=":$(gradle_jar "org.jetbrains.kotlin/kotlin-script-runtime/$version" '*.jar')"
    cp+=":$(gradle_jar "org.jetbrains.kotlin/kotlin-daemon-embeddable/$version" '*.jar')"
    cp+=":$(gradle_jar org.jetbrains.kotlin/kotlin-reflect 'kotlin-reflect-*.jar')"
    cp+=":$(gradle_jar org.jetbrains.intellij.deps/trove4j 'trove4j-*.jar')"
    cp+=":$(gradle_jar org.jetbrains.kotlinx/kotlinx-coroutines-core-jvm 'kotlinx-coroutines-core-jvm-*.jar')"
    cp+=":$(gradle_jar org.jetbrains/annotations 'annotations-*.jar')"
    java -cp "$cp" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-reflect -no-stdlib -nowarn \
      -cp "$stdlib" "${sources[@]}" -d "$build/kotlin"
  fi
  java -cp "$build/kotlin:$stdlib" PhoneMeasureQueueCheckKt
}

status=0
if [[ "$only" == all || "$only" == swift ]]; then run_swift || status=1; fi
if [[ "$only" == all || "$only" == kotlin ]]; then run_kotlin || status=1; fi
exit "$status"
