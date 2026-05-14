#!/bin/sh
# Tap and Learn — local web server
# Usage: ./serve.sh
# Πριν την πρώτη εκτέλεση (ή μετά από αλλαγή στο draft.docx):
#   ./scripts/render-doc-pages.sh
# Έπειτα: http://localhost:8080

cd "$(dirname "$0")/web" && exec python3 -m http.server 8080
