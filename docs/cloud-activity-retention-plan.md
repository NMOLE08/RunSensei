# Cloud activity storage and seven-day phone cache

## Scope

- Keep the complete active training plan, its progress markers, compact workout outcome facts, the runner profile, and current settings on the phone for offline use. These records are also backed up to Supabase.
- Keep saved run/walk activities and GPS evidence from the most recent seven days on the phone. Older activities remain in Supabase and load when History or an activity detail is opened.
- Keep an active, interrupted, or unsynced recording on the phone regardless of age. Never evict a recording with pending feedback.
- Account identity is the Supabase Auth user ID. Every cloud row uses owner-only RLS.

## Migration and rollout

1. Add account-owned activity archive metadata and chunk tables. Chunks hold raw GPS points and other per-activity evidence; metadata provides a small, paged History listing. Publish an activity only after every expected chunk is present. Deletion is account-scoped.
2. Add an app archive service. It uploads a complete saved activity with stable IDs, reads back the published metadata and chunk counts, then marks that activity safe to evict. Repeated uploads are idempotent.
3. Migrate existing saved activities on the phone into the archive. The old whole-account backup remains available during this transition. Never prune solely because a backup manifest exists.
4. Evict activities whose end time is earlier than the seven-day cutoff only after archive verification. Remove GPS points, metric edges, splits, diagnostics, and the saved session together in one local transaction. Skip unfinished recordings and pending check-ins. Run SQLite maintenance after a meaningful batch so the database file actually shrinks.
5. Load History from recent local rows plus paged cloud archive metadata. Fetch a selected older activity's details on demand. Show a clear retry/offline state when cloud history cannot be reached. Make deletion remove both local and cloud copies without allowing a later backup to resurrect it.
6. Keep compact manual workout outcome facts and plan resolutions locally as part of the offline active plan. Their account backup also lives in Supabase. The seven-day eviction applies to saved tracker sessions and their GPS evidence.
7. Change whole-account snapshot backup and reinstall restore to include only the recent activity cache while preserving archived activities independently. A reinstall must load the active plan/profile plus the recent week; older activity remains available through History.

## Verification gates

- Test account A cannot read, write, or delete account B's archive.
- Test first upload, retry, duplicate upload, incomplete chunk, and network loss before publish.
- Test seven-day boundary, midnight/timezone edge, active and interrupted runs, pending check-in, and no eviction before verified cloud persistence.
- Test old History pagination, detail and GPS completeness, offline state, account switch, deletion, reinstall, and recovery after logging.
- Compare phone database size before and after archiving a GPS-heavy run. Verify the active plan and profile remain usable offline.
- Run TypeScript, focused tests, lint, full tests, and `git diff --check`. Automatic eviction must preserve the phone copy whenever upload, readback, or account backup fails. Before release, exercise a GPS-heavy activity and reinstall on a signed-in device.
