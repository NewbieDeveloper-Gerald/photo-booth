# Booth Screen (Android)

Full-screen landscape guest screen for Android phones and tablets that connects to Boothwright **by scanning a QR code**—no USB cable, no ADB, and no IP addresses to type.

## How to connect
1. Connect your PC and Android phone/tablet to the **same Wi-Fi**.
2. On your PC, open Boothwright → **Sharing** → switch **Tablet guest screen** **on** (a QR code appears automatically, and also shows on the Kiosk Start screen).
3. Open **Booth Screen** on Android and point the camera at the QR code.
4. Tap the subtle **Scan QR** button in the top-right corner anytime to pair to a different PC or link.

## Building from source
```bash
cd apps/android-screen
gradle :app:assembleDebug
```
The compiled APK is also built automatically via `.github/workflows/build-android-apk.yml` on every push to `main`.
