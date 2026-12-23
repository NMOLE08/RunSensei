# Fix branch changes beyond main

Branch: `fix/play-audit-0c17b85`
Compared with: `origin/main` at `89b55f7`

This branch contains four commits beyond main:

- `bc99857` Address Google Play audit and add Torto privacy pages
- `e5dfa57` Deploy Torto privacy pages with GitHub Actions
- `b82d8aa` Wire live privacy pages and prepare verified Android sign-in
- `4a440d0` Return deleted accounts to Torto sign-in
- `03a81ef` Redesign coach chat and distinct personalities

## Google Play audit and Android privacy

- Added Android 12+ splash-screen assets and configuration, updated notification permission and reminder behavior, and moved notification wording to a small centred prompt.
- Added Android backup and device-transfer exclusion rules for account-scoped app data.
- Added a Play-specific Android manifest and updated application IDs, build configuration, release scripts, and environment examples for Play builds.
- Added a prominent workout location disclosure before GPS permission. The disclosure explains why foreground and background location are requested and links to the public privacy policy.
- Added account deletion and privacy links in Settings, Android verified links, and the OAuth callback route used to clear browser auth state.
- Added the GitHub Actions workflow and site build script for publishing the privacy and deletion pages.

## Privacy policy and account deletion

- Created the Torto-styled public privacy policy and account deletion pages with mascot artwork and a public contact address.
- Added the account deletion form, secure request handling, Supabase linkage, completion and error states, and callback cleanup page.
- Updated the in-app account deletion function to handle the deletion flow and its required authenticated checks.
- Exercised deletion end to end against the production Torto account, and verified its associated cloud account data was removed.
- Updated Android sign-in handoff and verified-app-link handling for installed builds.

## Sign-in recovery

- Verify cached Supabase sessions before using their saved profile. Detect deleted or invalid sessions and retire the local session.
- Send deleted-account users to the themed Torto sign-in page. A temporary connection failure stays on that page with an inline retry; the legacy connection screen and offline continuation are removed.
- Secure an active GPS recording and clear local account ownership before a signed-out transition.
- Added regression coverage for deleted-account recovery and temporary auth failures.

## Chat and coaches

- Rebuilt the text-chat screen with Torto’s cream and peach styling, mascot illustrations, conversation history, consent controls, evidence cards, composer, export, deletion, and reply reporting.
- Added the chat route. The Home Talk to Moss or Jett bar opens text chat, the separate chat icon is removed, and the microphone remains the live voice entry.
- Added coach reply reporting and its Supabase database migration.
- Defined Moss and Jett separately for text and live conversation. Moss is dry and observant, with a precise, restrained tease. Jett is quick-witted and attentive to the detail behind the numbers. Both follow the runner’s language, register, and natural code-switching.
- Updated their onboarding descriptions, opening lines, text examples, and saved-workout responses.
- Cache a validated running-history snapshot for each authenticated live session. Live voice requests the relevant plan, latest run, trends, or older activities when needed. The unlocked workout is supplied when safe, and a health hold blocks workout recommendations.

## Deployment and device verification

- Deployed Supabase `coach-chat` with JWT verification enabled.
- Deployed the updated live relay to Cloud Run and confirmed its health endpoint.
- Built and installed the ARM64 APK on the USB-connected Samsung. The installed APK hash matched the build artifact.
- Verified Moss and Jett live voice replies on the Samsung.
- The focused chat, coach personality, and mentor-presentation suites passed with 56 tests. TypeScript and targeted lint passed for the chat and screen changes.
