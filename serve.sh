#!/bin/sh
# Tap and Learn — local web server (PC + κινητό στο ίδιο Wi‑Fi)
# Usage: ./serve.sh
# Πριν την πρώτη εκτέλεση (ή μετά από αλλαγή στο draft.docx):
#   ./scripts/render-doc-pages.sh
#
# Στο PC:  http://localhost:8080
# Από κινητό (ίδιο δίκτυο με τον υπολογιστή):
#   1) Τρέξε ./serve.sh
#   2) Βρες την τοπική IP του PC, π.χ.  hostname -I | awk '{print $1}'
#      ή  ip -br a  (ζήτα τη διεύθυνση στο wlan0 / enp… — συνήθως 192.168.x.x)
#   3) Στο κινητό άνοιξε  http://ΕΚΕΙΝΗ_Η_IP:8080
# Αν δεν φορτώνει: έλεγξε τείχος προστασίας (π.χ. ufw allow 8080/tcp).
#
# Αν το κινητό δείχνει παλιά hotspots: άνοιξε μία φορά
#   http://...:8080/?clearLs=1
# (σβήνει μόνο το localStorage του Tap and Learn για αυτό το site).

cd "$(dirname "$0")" && exec python3 scripts/serve-nocache.py
