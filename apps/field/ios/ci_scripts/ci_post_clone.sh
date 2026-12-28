#!/bin/sh
# Xcode Cloud runs this after cloning the repo, before resolving dependencies.
# A React Native + CocoaPods monorepo needs its node deps and pods installed
# here, otherwise the build fails resolving the Pods xcconfig that
# License.local.xcconfig #includes (Pods-NavisField.release.xcconfig, which
# `pod install` generates) — the "could not find included file" error.
#
# Required secret on the Xcode Cloud workflow:
#   NAVIS_TRANSISTORSOFT_LICENSE_IOS  — the transistorsoft background-geolocation
#   license. License.local.xcconfig is gitignored (*.local.xcconfig) and
#   regenerated below from this secret, never committed.
# Optional:
#   NAVIS_SENTRY_DSN — the App Terrain's Sentry DSN. Written to the
#   gitignored apps/field/sentry-dsn.local, which the Metro bundling inlines.
#   Absent ⇒ the build ships with Sentry inactive.
set -e

export PATH="/opt/homebrew/bin:$PATH"

# 1. Toolchain — not preinstalled on the Xcode Cloud image.
#    - node@22 is keg-only, so link it into /opt/homebrew/bin: the RN "Bundle
#      React Native code" build phase finds node there via
#      apps/field/ios/.xcode.env (which prepends /opt/homebrew/bin to PATH).
#    - ruby@3.4 + bundler for CocoaPods, driven by the pinned apps/field/Gemfile.
#      NOT `brew install cocoapods`: that pulls Ruby 4.0.x + cocoapods 1.17.0 and
#      crashes pod install with "path name contains null byte" on this pnpm
#      monorepo. The Gemfile is the source of truth for the pod toolchain.
brew install node@22 ruby@3.4
brew link --overwrite --force node@22
export PATH="$(brew --prefix ruby@3.4)/bin:$PATH"
corepack enable
corepack prepare pnpm@9.15.0 --activate
gem install bundler --no-document

# 2. JS workspace deps at the monorepo root.
cd "$CI_PRIMARY_REPOSITORY_PATH"
pnpm install --frozen-lockfile

# 3. License.local.xcconfig from the secret (never committed). Same structure as
#    the local file documented in docs/install-ios.md.
if [ -z "$NAVIS_TRANSISTORSOFT_LICENSE_IOS" ]; then
  echo "error: NAVIS_TRANSISTORSOFT_LICENSE_IOS is not set on the Xcode Cloud workflow" >&2
  exit 1
fi
cat > apps/field/ios/License.local.xcconfig <<XCCONFIG
#include "Pods/Target Support Files/Pods-NavisField/Pods-NavisField.release.xcconfig"
NAVIS_TRANSISTORSOFT_LICENSE = ${NAVIS_TRANSISTORSOFT_LICENSE_IOS}
XCCONFIG

# 3b. Sentry DSN for the JS bundle — optional, never committed.
if [ -n "$NAVIS_SENTRY_DSN" ]; then
  printf '%s\n' "$NAVIS_SENTRY_DSN" > apps/field/sentry-dsn.local
fi

# 4. CocoaPods via the repo's pinned Gemfile (bundler), under the stable Ruby.
cd apps/field
bundle install
cd ios
bundle exec pod install
