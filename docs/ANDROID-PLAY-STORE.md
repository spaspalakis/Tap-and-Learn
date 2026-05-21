# Tap and Learn — Android & Google Play

Η εφαρμογή είναι **WebView** μέσα σε Android project όπως το **MyApplication** (Gradle Kotlin, `settings.gradle.kts`, `libs.versions.toml`).

## Ροή ανάπτυξης

```bash
# 1) Άλλαξες web/ (lesson, sounds, JS…)
./scripts/sync-android-assets.sh

# 2) Build ή Run
cd android && ./gradlew assembleDebug
# ή Android Studio → Run ▶
```

## Άνοιγμα στο Android Studio

**File → Open** → `Tap-and-Learn/android` (όχι ο φάκελος `android-studio`).

Ή:

```bash
./scripts/open-android-studio.sh
```

## Debug APK

```bash
npm run android:debug
```

`android/app/build/outputs/apk/debug/app-debug.apk`

Εγκατάσταση: `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`

## Play Store (AAB)

1. Keystore (`keytool` — βλ. `android/keystore.properties.example`)
2. Ρύθμιση signing στο `app/build.gradle.kts`
3. `./gradlew bundleRelease`
4. Ανέβασμα `.aab` στο Play Console

## Σημείωση

Δεν χρησιμοποιείται πλέον Capacitor — μόνο `web/` + sync + Android Studio όπως στο MyApplication.
