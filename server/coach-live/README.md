# Live coach relay

The Android Home stage uses the signed-in account and onboarding coach. It sends the existing recent-run analytics snapshot to this relay at session start. The snapshot includes up to 90 days or 200 saved activities, weekly trends, splits where available and the current plan. The relay keeps the snapshot in memory for that authenticated session. Gemini Live can request the unlocked plan, latest run, trends or older activities when the conversation calls for them. A health hold applies immediately. The relay verifies the Supabase session before it connects to Vertex Gemini Live. It does not write recordings or conversations.

## Local Android development

From this directory:

```sh
npm ci
node --env-file=../../.env server.mjs
```

The relay defaults to localhost on port 4798. It reads the Torto app Supabase URL and publishable key from its environment. Set `GCP_PROJECT`, `GCP_LIVE_MODEL` for an audio-capable Vertex Gemini Live model available in that project and region, and a server-only `GCP_API_KEY`. Optional settings include `GCP_REGION`, `HOST` and `PORT`.

Use `adb reverse tcp:4798 tcp:4798` for an Android emulator, and run Expo with `EXPO_PUBLIC_COACH_LIVE_URL=ws://127.0.0.1:4798/live`. Rebuild the Android app when changing its bundled stage, artwork, or reminder clips.

## Release configuration

Run the relay from the repository behind HTTPS with WebSocket upgrade support and set `EXPO_PUBLIC_COACH_LIVE_URL` to its `wss://…/live` address. The relay can bind to `0.0.0.0` inside a managed container using `HOST`. Keep the Google Cloud credential in the server environment.

## Session quota

After Google Cloud confirms the model setup, the relay reserves one live session through the `coach-voice` Supabase function before it sends `ready`, and closes the session after five minutes. Failed connects are never charged. Deploy the `coach-voice` function before rolling out this relay; `docs/subscription-quota-setup.md` lists the secrets and the rollout switch.
