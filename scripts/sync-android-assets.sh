#!/bin/sh
# Αντιγραφή web/ → android/app/src/main/assets/www/ (πριν από build / Run στο Studio)
set -e
cd "$(dirname "$0")/.."
DEST="android/app/src/main/assets/www"
rm -rf "$DEST"
mkdir -p "$DEST"
rsync -a --delete \
  --exclude '.git' \
  web/ "$DEST/"
echo "✓ web/ → $DEST ($(find "$DEST" -type f | wc -l) αρχεία)"
