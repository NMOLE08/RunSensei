# Torto privacy pages

These pages ship as a small static site, separate from the signed-in Expo app. The privacy policy is readable without JavaScript or an account. The deletion page uses the same Supabase Google sign-in and authenticated deletion function as Torto. It uses PKCE, verifies the signed-in identity, and requires explicit confirmation before submitting deletion.

## Preview

From the repository root, with the existing Node dependencies installed:

```sh
node scripts/build-privacy-site.mjs --preview
python3 -m http.server 8126 --directory dist-privacy
```

Visit `http://localhost:8126/privacy/` and `http://localhost:8126/delete-account/`. Preview mode disables sign-in and deletion so the pages can be reviewed without using a real account.

## Publish

1. Review the policy against the production data flows, processor arrangements, backup retention and published Google Play listing. Configure `TORTO_PRIVACY_CONTACT_EMAIL` with a monitored address. Use the production public Supabase URL and publishable or anon key via the existing `EXPO_PUBLIC_SUPABASE_*` variables.
2. Run `node scripts/build-privacy-site.mjs` and serve `dist-privacy/` from an HTTPS static host that resolves directory indexes. The generated config contains only public settings. The build does not deploy.
3. Add the exact public `/delete-account/` URL to the Supabase Auth redirect allow list. Deploy the updated `delete-account` Edge Function to the same project and apply the account data and coach-report migrations. Keep the service-role key in the function environment.
4. Verify Google sign-in, the identity confirmation, and deletion with a disposable account. Confirm that associated active cloud records are gone and that signing in with a different Google account never deletes the intended account by mistake.
5. Set `EXPO_PUBLIC_PRIVACY_POLICY_URL` and `EXPO_PUBLIC_ACCOUNT_DELETION_URL` in the mobile release and configure the two public URLs in Google Play Console. Verify both public URLs from a logged-out browser.

## Android production sign-in

Set `EXPO_PUBLIC_ANDROID_AUTH_CALLBACK_URL` to the verified HTTPS Android callback URL ending in `/auth/callback/` in both the Android build and any production Expo updates. Add the exact URL to the Supabase Auth redirect allowlist. Keep the existing tester redirect for installed tester builds.

Serve `/.well-known/assetlinks.json` at the root of the callback hostname over HTTPS. Associate `app.runtorto.android` with the SHA-256 fingerprint shown under **App signing key certificate** in Play Console. With a GitHub Pages project site, the association lives at the root of the owner’s Pages hostname, outside the `/RunSensei/` project path. Use the owner’s root Pages site or a dedicated domain to publish that file. Serve the generated `auth/callback/` page at the chosen callback path.

Before release, verify domain association on an Android device running a Play-distributed build using `adb shell pm get-app-links app.runtorto.android`. Test first-time sign-in and cancellation, including when the app is restarted during sign-in. The production Android flow uses authorization codes with S256 PKCE. For an Android Expo update on the `production` channel, use `TORTO_ANDROID_PLAY_BUILD=true` to export the `torto-android-play-2` runtime and Play package.

The Play build registers `runtorto://` for other custom links so the installed tester build can continue to receive `aisensei://` callbacks. If Strava is enabled in the Play build, include `runtorto://integrations/strava-complete` in its redirect configuration.
