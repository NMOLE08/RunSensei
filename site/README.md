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
