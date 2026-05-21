#!/bin/sh
# Άνοιγμα android/ στο Android Studio (ίδια ροή με MyApplication).
set -e
cd "$(dirname "$0")/.."

./scripts/sync-android-assets.sh

STUDIO="${ANDROID_STUDIO_HOME:-/home/stavros/android-studio}/bin/studio.sh"
if [ ! -x "$STUDIO" ]; then
  echo "Δεν βρέθηκε: $STUDIO"
  exit 1
fi

if [ -d "$HOME/Android/Sdk" ]; then
  export ANDROID_HOME="$HOME/Android/Sdk"
  export PATH="$ANDROID_HOME/platform-tools:$PATH"
fi

echo "Άνοιγμα Android Studio → $(pwd)/android"
exec "$STUDIO" "$(pwd)/android"
