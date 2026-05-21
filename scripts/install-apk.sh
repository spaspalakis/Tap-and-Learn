#!/bin/sh
# Εγκατάσταση debug APK στο συνδεδεμένο κινητό (USB debugging).
set -e
cd "$(dirname "$0")/.."
. "$(dirname "$0")/adb-path.sh"

APK="android/app/build/outputs/apk/debug/app-debug.apk"
if [ ! -f "$APK" ]; then
  echo "Δεν υπάρχει APK. Τρέξε πρώτα: npm run android:debug"
  exit 1
fi

if ! command -v adb >/dev/null 2>&1; then
  echo "Το adb δεν βρέθηκε."
  echo "Εγκατάστησε Android SDK Platform-Tools από Android Studio:"
  echo "  Settings → Languages & Frameworks → Android SDK → SDK Tools → Android SDK Platform-Tools"
  echo ""
  echo "Ή εγκατέστησε χειροκίνητα το APK:"
  echo "  $APK"
  echo "  (αντιγραφή στο κινητό → άνοιγμα αρχείου)"
  exit 1
fi

echo "Συσκευές:"
adb devices
echo ""
echo "→ Εγκατάσταση $APK"
adb install -r "$APK"
echo "✓ Έτοιμο"
