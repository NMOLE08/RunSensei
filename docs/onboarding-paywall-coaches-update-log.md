# Torto update log

December 24, 2026 · `feat/onboarding-paywall-coaches` · based on nmole’s integrated commit `5474383`

## What changed

- Added a RevenueCat paywall at the end of first-time onboarding and a Membership entry in Settings. The onboarding flow preserves the runner’s selected Home or Profile destination after purchase, restore, or dismissal. Replaying onboarding and editing an existing profile are excluded from the first-time paywall.
- Uses the full Moss and Jett track artwork and a compact layout with monthly and annual pricing, tier details, purchase, restore, and dismissal. The app uses the store’s localized price once a package loads. It disables checkout when the store is unavailable and keeps a path into Torto.
- Configured the four Torto Test Store packages and mapped their products to the `plus` and `pro` entitlements. Checkout uses the signed-in account ID for RevenueCat operations. Release builds reject Test Store keys before initializing the SDK.
- Added server-side text and live voice allowances. The Supabase and Expo text handlers share the authenticated quota data, and the live relay reserves a session through the new `coach-voice` function. The relay caps live sessions at five minutes. Quota resets use UTC and tier enforcement is behind a rollout switch.
- Updated the shared Moss and Jett directions for text and live voice. Both coaches speak as part of Torto, match the runner’s language and code-switching, use saved running context for relevant answers, and give distinct responses when a week is locked or the runner wants to stop. Billing requests get the relevant store route without pressure to stay. Locked training details stay unavailable.
- Rethemed the full-screen and over-other-apps Android reminders with ivory and peach surfaces, dark text, and burnt-orange actions. The coach animations and Open workout, Snooze, and Dismiss actions remain available on both surfaces.
- Updated the Android tester runtime to `torto-android-tester-7` for the native purchases SDK and adjusted the activity launch mode for purchase flows.

| Plan | Monthly | Annual | Coach text per UTC day | Live sessions per UTC month |
| --- | ---: | ---: | ---: | ---: |
| Free | Free | Free | 3 | 0 |
| Plus | $4.99 | $50 | 20 | 3 |
| Pro | $9.99 | $100 | 60 | 12 |

Run tracking and training plans are included across tiers. See the [RevenueCat setup](paywall-setup.md) and [quota rollout notes](subscription-quota-setup.md).

## What was verified

- Built and installed the Android QA APK on the USB-connected Samsung. After the tester recreated their account, fresh onboarding reached the paywall. The full artwork, plan controls, and bottom actions fit without scrolling at the phone’s current text size. Dismissal returned to Torto.
- Triggered the new reminder over the launcher and while the Samsung was locked. Both surfaces showed the updated theme. Restored the tester’s original alarm-style preference afterward.
- Simulated all four sandbox purchases through RevenueCat’s receipt API. Each returned a sandbox receipt and the expected tier entitlement. These checks did not charge a payment method or exercise Google Play checkout on the phone.
- Verified localized ₹1.00 display and entitlement handling with a mocked package. An actual ₹1 purchase was unavailable. Safari showed that the RevenueCat Test Store accepts USD only, and Google Play lists ₹4 as India’s minimum subscription price. [RevenueCat Test Store](https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store) · [Google Play price ranges](https://play.google.com/supported-locations?hl=en)
- Exercised the quota migration locally in PostgreSQL, including tier boundaries, old chat callers, prior-month isolation, repeated reservations, and account deletion cascade.
- TypeScript and 67 focused tests passed. The full Jest suite still has the same 33 failures across 11 suites as the integrated baseline, in existing planning, rollout, routing, and design-token tests.

## Before rollout

- Link the Google Play and App Store products to the four RevenueCat packages, add platform SDK keys, and verify store-provided prices. Test native purchase, cancellation, restore after reinstall, expiration, and account isolation. Verify Google Play with a license tester at a supported INR price and confirm the Android and iPhone layouts.
- Verify both first-time onboarding destinations and cold-start recovery if the app exits between coach confirmation, paywall display, and dismissal. The first-time flow currently uses a device-local pending marker, and authenticated startup does not resume it automatically.
- Before enabling quotas, verify the staged Supabase and Expo text handlers and the live relay together. Test UTC resets, the five-minute live cutoff, a disconnect during reservation, and a malformed success response. The current relay reserves after upstream setup, so a disconnect during reservation can consume an allowance before the runner hears a reply.
- Verify the updated Moss and Jett prompts with real text and live audio across languages, including saved-run questions, locked weeks, quitting, and store refund guidance. The updated backend prompts and quota enforcement have not been rolled out.
- Confirm production OTA runtime compatibility before publishing a bundle that depends on the native purchases SDK. The tester runtime changed while the current production runtime remains `torto-android-play-1`.
