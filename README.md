# Tap and Learn

Διαδραστικό εκπαιδευτικό υλικό: σελίδες, hotspots, ήχοι.

## Browser (δοκιμή στο PC / κινητό Wi‑Fi)

```bash
./serve.sh
```

- PC: http://localhost:8080  
- Κινητό: **όχι** `localhost` — χρησιμοποίησε την IP που εμφανίζει το script, π.χ. `http://192.168.1.10:8080`  
- Homepage: `index.html` · ανάγνωση: `reader.html?lesson=lesson.json` (swipe αριστερά/δεξιά για σελίδες) · editor (μόνο dev): `reader.html?lesson=lesson.json&editor=1` · καθαρισμός cache: `?clearLs=1`
- Android: immersive — κρυφές μπάρες συστήματος (εμφανίζονται προσωρινά με swipe από άκρο οθόνης)  

### `adb: command not found`

Το `adb` είναι στο `~/Android/Sdk/platform-tools/` — λείπει από το PATH.

**Προσωρινά:**

```bash
source ~/Documents/Tap-and-Learn/scripts/adb-path.sh
adb devices
```

**Μόνιμα:** πρόσθεσε στο `~/.zshrc`:

```bash
export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
```

Μετά: `source ~/.zshrc`

## Android (όπως MyApplication)

Το `android/` είναι **κανονικό Android Studio project** (Gradle Kotlin 9.x, WebView) — ίδια λογική με το `MyApplication` που ήδη δουλεύει στο κινητό σου.

### Κάθε αλλαγή στο `web/` — αυτόματα στο κινητό (USB)

Κινητό συνδεδεμένο, USB debugging ON, `adb devices` → `device`.

```bash
npm run android:deploy
```

(συγχρονισμός + build + εγκατάσταση πάνω στην παλιά — **χωρίς** χειροκίνητο APK.)

Μόνο APK αρχείο (χωρίς κινητό): `npm run android:debug`

### Android Studio

```bash
./scripts/open-android-studio.sh
```

Ή **File → Open** → φάκελος `Tap-and-Learn/android` (όχι μόνο `android-studio`).

1. Gradle Sync  
2. Επίλεξε κινητό → **Run ▶**

### APK από terminal

```bash
npm run android:debug
```

APK: `android/app/build/outputs/apk/debug/app-debug.apk`

### Play Store

Δες [docs/ANDROID-PLAY-STORE.md](docs/ANDROID-PLAY-STORE.md)

## Περιεχόμενο

- `web/` — πηγή εφαρμογής (HTML, JS, `lesson.json`, `sounds/`, εικόνες)  
- `android/` — native shell (WebView)  
- `sounds/` — αντίγραφο· το build χρησιμοποιεί `web/sounds/`  
