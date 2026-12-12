# GPS distance and recording persistence

The original v3 filter required enough movement to exceed the uncertainty of two GPS fixes. Short steps and curved routes could undercount, especially in urban areas. The tracker now uses native speed and coordinates together when the fixes meet the current accuracy and timing checks.

- New Android recordings use metric v8. The patched Expo Location module starts from a fresh Android satellite fix and requests updates every second while recording. Android requires precise location for this path.
- New recordings on other platforms use metric v7. The live filter uses qualifying location speed and coordinate evidence. On save, the tracker can recalibrate distance and splits from qualifying uninterrupted sections of the route.
- Existing recordings keep their metric version. No historical distances are rewritten. Pauses, rejected jumps, and gaps still break continuity.
- SQLite writes for GPS, recording lifecycle, and diagnostics acquire the write lock before reading or updating the relevant rows. A failed transaction rolls back. A late checkpoint failure cannot change the UI for another recording.

Android requires a native rebuild for the Expo Location patch to take effect. Install dependencies with the repository’s pnpm lockfile before building. The GPS replay scripts and focused tests provide deterministic checks. Compare against a measured route on a physical phone to assess real-world distance accuracy.
