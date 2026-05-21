#!/bin/sh
# Sync web → build → εγκατάσταση στο συνδεδεμένο κινητό (αντικαθιστά χειροκίνητο re-install APK).
# Απαιτεί: USB debugging, συσκευή "device" στο adb devices.
set -e
cd "$(dirname "$0")/.."
. "$(dirname "$0")/adb-path.sh"

if ! command -v adb >/dev/null 2>&1; then
  echo "Το adb δεν βρέθηκε. Τρέξε:  source scripts/adb-path.sh"
  echo "Ή πρόσθεσε στο ~/.zshrc (βλ. README)."
  exit 1
fi

echo "→ 1/2 sync web/ → android assets"
./scripts/sync-android-assets.sh
python3 << 'PY' 2>/dev/null || true
import json
from pathlib import Path
try:
    data = json.loads(Path("web/lesson.json").read_text())
    for page in data["pages"]:
        n = len(page.get("hotspots", []))
        print(f"   {page['id']}: {n} hotspots στο αρχείο (αυτό μπαίνει στο κινητό)")
except Exception as e:
    print(f"   (δεν διαβάστηκε lesson.json: {e})")
PY

echo ""
echo "→ 2/3 καθαρισμός παλιών δεδομένων εφαρμογής στο κινητό"
if command -v adb >/dev/null 2>&1; then
  adb shell pm clear com.tapandlearn.app 2>/dev/null && echo "   (localStorage/cache εφαρμογής σβήστηκαν)" || echo "   (παράλειψη — χωρίς συσκευή)"
else
  echo "   (παράλειψη — χωρίς adb)"
fi

echo ""
echo "→ 3/3 build + install (gradlew installDebug)"
cd android
./gradlew installDebug

if command -v adb >/dev/null 2>&1; then
  echo ""
  echo "→ Άνοιγμα εφαρμογής"
  adb shell am start -n com.tapandlearn.app/.MainActivity 2>/dev/null || true
fi

echo ""
echo "✓ Έτοιμο — η ενημερωμένη έκδοση είναι στο κινητό (χωρίς χειροκίνητο APK)."
