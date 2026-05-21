#!/bin/sh
# Αντικαθιστά το web/lesson.json από το αρχείο που κατέβηκε με «Λήψη lesson.json».
# Usage: ./scripts/apply-lesson-export.sh ~/Downloads/lesson.json
set -e
cd "$(dirname "$0")/.."

SRC="${1:-}"
if [ -z "$SRC" ] || [ ! -f "$SRC" ]; then
  echo "Χρήση: ./scripts/apply-lesson-export.sh /path/to/lesson.json"
  echo "Παράδειγμα: ./scripts/apply-lesson-export.sh ~/Downloads/lesson.json"
  exit 1
fi

cp "$SRC" web/lesson.json
echo "✓ Αντικαταστάθηκε το web/lesson.json"
python3 << 'PY'
import json
from pathlib import Path
data = json.loads(Path("web/lesson.json").read_text())
for page in data["pages"]:
    print(f"  {page['id']}: {len(page.get('hotspots', []))} hotspots")
PY
echo ""
echo "Επόμενο: npm run android:deploy"
