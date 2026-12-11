# Live coach relay

The Android Home stage uses the signed-in account and onboarding coach. It sends the existing recent-run analytics snapshot to this relay at session start. The snapshot includes up to 90 days or 200 saved activities, weekly trends, splits where available and the current plan. The relay verifies the Supabase session before it connects to Vertex Gemini Live. It does not write recordings or conversations.

## Local Android development

From this directory:

```sh
npm ci
node --env-file=../../.env server.mjs
```

The relay defaults to localhost on port 4798. It reads the Torto app Supabase URL and publishable key from its environment. Set a server-only `GCP_API_KEY` or authenticate `gcloud` with permission to read the existing staging Vertex key. Optional server settings include `GCP_PROJECT`, `GCP_REGION`, `GCP_KEY_ID`, `GCP_LIVE_MODEL`, `HOST` and `PORT`.

Use `adb reverse tcp:4798 tcp:4798` for an Android emulator, and run Expo with `EXPO_PUBLIC_COACH_LIVE_URL=ws://127.0.0.1:4798/live`. Rebuild the Android app when changing its bundled stage, artwork, or reminder clips.

## Release configuration

Run the relay behind HTTPS with WebSocket upgrade support and set `EXPO_PUBLIC_COACH_LIVE_URL` to its `wss://…/live` address. The relay can bind to `0.0.0.0` inside a managed container using `HOST`. Keep the Google Cloud credential in the server environment. The app does not include it. The reminders use local audio on Android and need no relay connection.
