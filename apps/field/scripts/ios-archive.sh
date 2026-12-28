#!/usr/bin/env bash
#
# Bump le numéro de build iOS puis produit une archive Release de NavisField,
# prête à distribuer via l'Organizer Xcode (Window → Organizer → Distribute App).
#
# Usage :
#   ./scripts/ios-archive.sh              # incrémente le build (ex. 2 → 3)
#   ./scripts/ios-archive.sh 5            # fixe le build à 5
#   MARKETING=1.1 ./scripts/ios-archive.sh  # change aussi la version marketing
#
# Prérequis : Xcode, CocoaPods installés (bundle exec pod install déjà fait),
# watchman (brew install watchman).

set -euo pipefail

# --- Chemins ---------------------------------------------------------------
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
IOS_DIR="$(cd "$SCRIPT_DIR/.." && pwd)/ios"
WORKSPACE="$IOS_DIR/NavisField.xcworkspace"
SCHEME="NavisField"
ARCHIVE_PATH="$IOS_DIR/build/NavisField-$(date +%Y%m%d-%H%M%S).xcarchive"

# Homebrew (Apple Silicon) n'est pas toujours sur le PATH selon d'où on lance :
# sans watchman, Metro retombe sur son crawler `find` et casse le bundle Release.
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

command -v watchman >/dev/null || {
  echo "⚠️  watchman introuvable sur le PATH — le bundle Release risque d'échouer."
  echo "   Installe-le : brew install watchman"
}

# --- Bump du build ---------------------------------------------------------
cd "$IOS_DIR"

OLD_BUILD="$(xcrun agvtool what-version -terse 2>/dev/null || echo '?')"

if [[ $# -ge 1 ]]; then
  xcrun agvtool new-version -all "$1" >/dev/null
else
  xcrun agvtool next-version -all >/dev/null
fi

PBXPROJ="$IOS_DIR/NavisField.xcodeproj/project.pbxproj"

# La version marketing vit dans le build setting MARKETING_VERSION du pbxproj —
# l'Info.plist n'y référence que $(MARKETING_VERSION). On l'édite donc là, pas
# via `agvtool new-marketing-version` (qui écrirait une valeur littérale dans
# l'Info.plist et casserait cette indirection).
if [[ -n "${MARKETING:-}" ]]; then
  sed -i '' "s/MARKETING_VERSION = [^;]*;/MARKETING_VERSION = $MARKETING;/g" "$PBXPROJ"
fi

NEW_BUILD="$(xcrun agvtool what-version -terse)"
MARKETING_VERSION="$(grep -m1 'MARKETING_VERSION' "$PBXPROJ" | sed 's/.*MARKETING_VERSION = //; s/;.*//')"

echo "──────────────────────────────────────────────"
echo "  Version marketing : ${MARKETING_VERSION:-1.0}"
echo "  Build             : $OLD_BUILD → $NEW_BUILD"
echo "  Archive           : $ARCHIVE_PATH"
echo "──────────────────────────────────────────────"

# --- Archive ---------------------------------------------------------------
xcodebuild \
  -workspace "$WORKSPACE" \
  -scheme "$SCHEME" \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$ARCHIVE_PATH" \
  -allowProvisioningUpdates \
  archive

echo ""
echo "✅ Archive créée : $ARCHIVE_PATH"
echo ""
echo "Prochaine étape — distribuer sur TestFlight :"
echo "  1. Xcode → Window → Organizer (⌥⌘⇧O)"
echo "  2. Sélectionne l'archive NavisField la plus récente"
echo "  3. Distribute App → TestFlight → Upload"
echo ""
echo "  (Si l'IPA échoue sur rsync : brew unlink rsync, puis réessaie.)"
