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
