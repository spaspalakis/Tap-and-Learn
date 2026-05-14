#!/bin/sh
# Αναπαράγει τις σελίδες του Word (.docx) ως PNG (ίδια διάταξη με το PDF).
# Προεπιλογή: draft.docx — override με DOC=άλλο.docx ./scripts/render-doc-pages.sh
# Απαιτείται: LibreOffice (soffice), pdftoppm (poppler-utils).

set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DOC_NAME="${DOC:-draft.docx}"
DOC="$ROOT/$DOC_NAME"
if [ ! -f "$DOC" ] && [ -f "$ROOT/pdf.docx" ]; then
  DOC="$ROOT/pdf.docx"
fi
OUT="$ROOT/web/assets/doc"
TMP="$(mktemp -d)"

if ! command -v soffice >/dev/null 2>&1; then
  echo "Λείπει το soffice (LibreOffice)." >&2
  exit 1
fi
if ! command -v pdftoppm >/dev/null 2>&1; then
  echo "Λείπει το pdftoppm (πακέτο poppler-utils)." >&2
  exit 1
fi

if [ ! -f "$DOC" ]; then
  echo "Δεν βρέθηκε έγγραφο: $DOC (ή pdf.docx ως fallback)." >&2
  exit 1
fi

mkdir -p "$OUT"
cp "$DOC" "$TMP/in.docx"
(cd "$TMP" && soffice --headless --nologo --convert-to pdf:writer_pdf_Export --outdir "$TMP" in.docx)
pdftoppm -png -r 144 "$TMP/in.pdf" "$TMP/page"
cp "$TMP"/page-*.png "$OUT/"
rm -rf "$TMP"
echo "Πηγή: $DOC"
echo "OK: $(ls -1 "$OUT"/page-*.png | wc -l) σελίδες → $OUT"
