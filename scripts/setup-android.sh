#!/bin/sh
# Προετοιμασία Android (ίδια δομή με MyApplication — Gradle Kotlin + WebView).
set -e
cd "$(dirname "$0")/.."

if [ ! -x android/gradlew ]; then
  echo "Λείπει android/gradlew — αντιγράψε wrapper από Android Studio project ή τρέξε από Studio."
  exit 1
fi

echo "→ sync web → android assets"
./scripts/sync-android-assets.sh

echo ""
echo "Έτοιμο. Άνοιξε στο Android Studio:"
echo "  ./scripts/open-android-studio.sh"
echo "  ή File → Open → $(pwd)/android"
echo ""
echo "Run ▶ στο συνδεδεμένο κινητό, ή:"
echo "  cd android && ./gradlew assembleDebug"
