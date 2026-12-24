# Coach and Play rollout status

## Shipped

- Merged nmole’s Android build 16, tester runtime 8, Play runtime 2 and Be Vietnam Pro typography.
- Updated Moss and Jett’s shared prompt with conditional humor for locked weeks and quitting, in-character replies, and separate store routes for refunds and cancellation. Rolled out the prompt-only change to Supabase `coach-chat` and Cloud Run revision `torto-coach-live-00004-fuw`. The deployment reused existing runtime behavior and did not change database quotas.
- Verified Cloud Run health and rejection of invalid WebSocket sessions, and Supabase rejection of unauthenticated chat. Real-model text smoke passed locked-week, quitting, Google Play refund, and Spanish Apple cancellation prompts. Authenticated live audio and the Expo-hosted chat path still need verification.

## Play Console

- The existing account opens the Create app form in Safari. The draft name is Torto. Create it with `com.aisensei.app`, as a paid Android app, in English (US). The account holder confirmed reviewing the creation declarations. The form was not submitted because Safari lost foreground during data entry.
- The hosted privacy and deletion pages return HTTP 200. Production Play App Links require publishing the association on the real HTTPS callback host using the Play app-signing certificate. An association at the root of the existing Pages host returned HTTP 404.
- Source currently blocks background location, opts out of Android backup, and uses the Play manifest to remove the alarm and overlay permissions from the Play variant. Validate the final upload-signed AAB’s merged manifest and production authentication. The scanner’s source finding for background location matched the Expo blocklist, and its R8 check expects a literal flag. These observations do not close final-artifact review.
- After draft creation, complete listing and screenshots, Data Safety, health declaration, ads, target age, content rating, review access and developer verification. Confirm testing requirements from the account’s Production page, then validate native billing and the production APK from Play. The [closed testing requirement](https://support.google.com/googleplay/android-developer/answer/14151465) applies to eligible new personal accounts. Obtain the owner’s paid download price before configuring it.

## Listing draft

- Display name: Torto
- Category: Health & Fitness
- Default language: English (US)
- Short description: Personalised coaching for your first half marathon or marathon.
- Full description: Train for your first half marathon or marathon with Torto. Follow a personalised running plan, record your workouts, and see how your running is changing. Ask Moss or Jett about your training and use reminders to stay on schedule. Torto Plus and Pro offer additional coach access through subscriptions.
- Website: https://runtorto.app
- Privacy policy: https://nmole08.github.io/RunSensei/privacy/
- Account deletion: https://nmole08.github.io/RunSensei/delete-account/
- Package: the current binary uses `com.aisensei.app`. Confirm the permanent package before creating the listing if a branded replacement is desired.

The description follows [Torto’s website](https://runtorto.app) and the features present in the app. Confirm the separate paid download price before entering pricing.

## Allowance changes

- Plus includes 65 live minutes per UTC month and 100 text messages per UTC day. Pro includes 150 live minutes per UTC month and unlimited text. Each live connection remains capped at five minutes.
- Focused tests and a local PostgreSQL exercise passed the tier thresholds, return of unused time, repeated finalization, permissions, and deletion cascade.
- The minutes-based rollout is separate from the prompt deployment. Apply the quota migration chain and configure the shared relay secret and server-side RevenueCat credentials before switching the relay and enabling enforcement. Verify purchases with real platform products first. See [quota setup](subscription-quota-setup.md) and [cost estimates](coach-membership-cost-estimate.md).
