# Torto

Torto is an offline-first running app built with Expo and React Native. The repository is named RunSensei, and some identifiers still use AiSensei, including the app’s `aisensei://` links and `aisensei.db` database.

## What the app does

- **Home** shows the runner’s selected Moss or Jett and starts outdoor runs and walks. Android can also host a live coach conversation on Home when a relay is configured.
- **Tracker** records GPS and splits and saves the activity on the device.
- **Plan** displays the training journey for 5K, 10K, half marathon, and marathon goals. The next scheduled workout is yellow. Grey sessions show a blurred preview with the selected coach. A workout check-in can bring a pace or schedule adjustment into Plan Review. Applying a revision preserves past results.
- **History** shows saved activities and loads older activities from the signed-in account’s cloud archive.
- **Coaches** also appear in workout screens and optional Android reminders. The training planner and GPS tracker work independently of the live coach.

The planner uses deterministic rules. Real plans and plan revisions use the app’s coach-release checks. Demo and research content are labeled in the app.

## Local setup

Install Node.js and pnpm, then run from the repository root:

```sh
pnpm install --frozen-lockfile
cp .env.example .env
```

On PowerShell, use `Copy-Item .env.example .env` for the second command. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for your Supabase project. For Google sign-in, enable the Google provider in Supabase, register the project’s `/auth/v1/callback` URL in Google Cloud, and allow `aisensei://auth/callback` in Supabase Auth. Keep the Google client secret in Supabase.

Home opens text coaching through the existing HTTPS coach service. Android also offers live voice when `EXPO_PUBLIC_COACH_LIVE_URL` points to the deployed relay’s secure WebSocket URL. Expo embeds `EXPO_PUBLIC_*` values in the client bundle. Keep Google Cloud credentials in the relay environment. See the [live coach relay setup](server/coach-live/README.md) and [text coach deployment](docs/coach-chat-deployment.md).

### Android

Start an emulator in Android Studio or connect a device with USB debugging. Use a development build so GPS, Rive, and the native reminder module are available.

```sh
pnpm android
```

For subsequent JavaScript edits, use `pnpm exec expo start --dev-client` and open the installed build. If the emulator cannot reach Metro, try `adb reverse tcp:8081 tcp:8081`. Rebuild after changing native dependencies or Android configuration.

On Windows, [the Android build script](scripts/build-android.ps1) can install through a shorter build path:

```powershell
.\scripts\build-android.ps1 -Install
```

The script checks the Android SDK, JDK, NDK, CMake, and Ninja prerequisites. Its debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

### iOS

On macOS with Xcode and CocoaPods, run `pnpm ios`. The Android alarm-style reminder is implemented by the local `TortoReminders` module.

## Storage and sync

SQLite stores the active plan, profile, recent activities, and pending check-ins for offline use. Signed-in accounts back up training records to Supabase. Saved run and walk activities older than seven days can be moved to the account’s cloud archive. The app verifies the upload before removing local activity records. It retains unfinished recordings and pending or unsynced activities locally. Use **Back up now** in Settings before switching devices or reinstalling. Multi-device changes can produce a sync conflict that requires review.

## Development checks

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm run doctor
```

- `src/app` contains Expo Router routes. `src/features` contains screens and their supporting UI, and `src/design` holds shared components and tokens.
- `src/domain` contains planner and tracking rules. `src/application` connects those rules to the app, and `src/data` handles SQLite and migrations.
- `supabase` contains database migrations and Edge Functions. `modules/torto-reminders` contains the local Android reminder module.

See [workout feedback and personalization](docs/feedback-loop-and-personalization.md), [dynamic distance policy and coach review](docs/dynamic-distance-policy-and-coach-review-plan.md), and [Android reminder behavior](modules/torto-reminders/README.md).
