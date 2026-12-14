# ISURU ENGINEERS Android app

The Android app is a Kotlin, Jetpack Compose application. It reuses the web app's authentication and protected APIs. Core screens provide dashboard metrics, job details, materials stock, and online customer/supplier directory management. The `More` module screen opens the remaining web-admin workflows inside an authenticated native WebView using the existing `isuru_session`, providing complete forms and server-side validation without duplicating auth or mutations. Room caches core business records and WorkManager refreshes them when a network connection is available. Inventory, cutting, scrap, payroll, invoice, and report mutations remain server-authoritative.

## Build and run

- Open `apps/android` in Android Studio, or run `.\gradlew.bat :app:assembleDebug` from that directory with Android SDK platform 37 installed.
- The default API URL targets the production Vercel deployment: `https://isuru-engineers.vercel.app/`.
- Start the Next.js server so the emulator can reach it, for example `npm run dev -- --hostname 0.0.0.0` from `apps/web`.
- For a physical device or another server, supply a base URL ending in `/`: `.\gradlew.bat :app:assembleDebug -PworkshopApiUrl=http://192.168.1.10:3000/`.
- Debug builds permit cleartext traffic for local development. Release builds require HTTPS.

The app stores the existing `isuru_session` cookie encrypted with an Android Keystore AES key. Cached business data is read-only and is cleared on sign-out or when the session is confirmed expired.

On Android 17 (API 37), the app requests the local-network runtime permission when the configured API URL points to a local or private network host. Grant it to connect to the development server or a workshop server on the LAN.
