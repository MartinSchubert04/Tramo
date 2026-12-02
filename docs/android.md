# Android

Tramo ships as an APK built with Tauri 2: the web interface (`src/`) inside Android's WebView, plus
three plugins for what the WebView lacks. Same approach as GymTrack and Haze's mobile app.

| Need | In the browser (`npm run dev`) | In the APK |
|---|---|---|
| Calling the direct sites and rate APIs (no CORS) | Vite's proxy (`/proxy/<api>/…`) | `plugin-http`, allowed only to the hosts in `capabilities/default.json` |
| Opening a booking link | `window.open` | `plugin-opener` (the phone's browser) |
| Price alerts | The browser's `Notification` (if allowed) | `plugin-notification`: asks for `POST_NOTIFICATIONS` (Android 13+) the first time an alert is saved or from Ajustes, then shows a local notification when a watched search drops below its alert. Checked on open, on coming back and every 30 min while the app is alive; there is no background job with the app closed |
| Sites behind anti-bots (Turismo City, Aerolíneas, Despegar) | Not available | `Scraper.kt` (`window.TramoScraper`): a hidden WebView per site behind the app, with `src/lib/sites/hook.ts` injected at document start (`WebViewCompat.addDocumentStartJavaScript`) to capture the JSON the page receives; `show()` brings it to the front with a Done bar to solve a captcha or sign in once (cookies persist). See docs/sources.md |
| Updates | — | `Updater.kt` (exposed to the WebView as `window.TramoUpdater`): reads `latest-android.json` from the latest Release, downloads the APK, checks its sha256 and installs it with `PackageInstaller` (`REQUEST_INSTALL_PACKAGES`). `src/lib/updater.svelte.ts` drives it like Haze: on start it checks quietly and downloads a new version on its own (a toast says when it's ready); Settings → Update checks, follows the download and installs |
| Storage | The browser's localStorage | The WebView's localStorage, inside the app's data |

`src/lib/native.ts` decides which path to take (`isApp()`).

## Layout

```
src-tauri/
  Cargo.toml, build.rs   crate tramo (lib tramo_lib), only plugins, no logic
  src/lib.rs             registers plugin-http, plugin-opener and plugin-notification and opens the window
  tauri.conf.json        id app.tramo, CSP, version
  capabilities/          what the WebView may call: HTTP to Frankfurter, the BCRA, JetSMART and
                         Almundo; open URLs; notifications
  icons/, app-icon.svg   generated with `npx tauri icon src-tauri/app-icon.svg`
  gen/android/           the Android Studio project (committed). Edited by hand:
                         app/build.gradle.kts (release signing, no lint on release),
                         AndroidManifest.xml (REQUEST_INSTALL_PACKAGES, POST_NOTIFICATIONS,
                         InstallResult, adjustResize),
                         MainActivity.kt (edge to edge, TramoUpdater, TramoScraper), Updater.kt (from
                         GymTrack), Scraper.kt (the WebView sites),
                         values*/themes.xml and tramo_colors.xml (dark window and splash),
                         ic_launcher_background (black adaptive icon)
```

## Build on the PC

Needs the Android SDK and NDK (Android Studio), Java 21 and Rust with the Android targets
(`rustup target add aarch64-linux-android x86_64-linux-android`).

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:NDK_HOME = "$env:ANDROID_HOME\ndk\30.0.14904198"
npm run android:apk                                     # arm64, for a phone
npx tauri android build --debug --target x86_64 --apk   # for the emulator
```

On Windows `tauri android build` needs developer mode (it symlinks the library into `jniLibs`).
After testing, `cargo clean` in `src-tauri/` so `target/` doesn't fill the disk.

## CI

`.github/workflows/android.yml` (from GymTrack):

- Every push to `main` and every PR: debug APK for arm64, kept 7 days as the run's artifact.
- A `vX.Y.Z` tag: release APK signed with the keystore, uploaded to that version's Release as
  `Tramo-X.Y.Z-android.apk`, then `latest-android.json` (version, url, sha256) for the in-app
  updater. Without the keystore secrets it uploads the debug APK, warns and skips the JSON.

`.github/workflows/ci.yml`: check, tests with coverage and web build on every push; on `main` it
publishes the coverage badge to the `badges` branch.

## Signing

Every version has to be signed with the same key, or Android refuses to install it over the
previous one.

| Secret (Settings → Secrets and variables → Actions) | Value |
|---|---|
| `ANDROID_KEYSTORE` | `tramo.jks` in base64 |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | `tramo` |
| `ANDROID_KEY_PASSWORD` | the key's password (same as the keystore's) |

The keystore lives outside the repo on the dev PC, in `~/.android-keys/tramo/` (`tramo.jks`,
`password.txt`, `LEEME.txt`). Keep a second copy somewhere else: losing it means every installed
copy has to be uninstalled to update. `*.jks` is ignored by git.
