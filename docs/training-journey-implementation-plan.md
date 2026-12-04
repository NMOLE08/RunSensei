# Active plan training journey

## Goal and visual direction

Make the approved active Plan screen answer: where the runner is, what is due today or next, and what the workout requires. The reference video uses a winding route, emphasized current stop, and attached detail. Translate that rhythm into a compact week course and a vertical workout trail. Follow this request's ivory Plan canvas, ink workout text, moss completed markers, and restrained coral selection outline. Keep this screen-specific treatment scoped to Plan; other tabs retain the recently requested app-wide olive background. The video is not a source of copy, rewards, or training facts. The course's small rises are decoration, never measured elevation or intensity.

## Existing contracts

- Active branch remains gated by `usePlanAvailability`, `useActivePlan`, and `recommendationState`. Available event-plan previews now use the same route layout; blocker and safety branches keep their existing gates.
- URL `date` query parameter remains the only selected-date source. `router.replace('/plan?date=...')` updates overview, day strip, and trail together.
- `assignmentsForWeek`, `sessionsForDate`, and `weekProgressSummary` supply chronology and progress. `SessionCard` and `presentAuthoredWorkout` retain titles, targets, effort, status, workout route, and logging route.
- Published weeks come from distinct Monday week starts in saved assignments. Show only those weeks; do not invent unpublished weeks, phases, finish milestones, or completion.

## Small implementation parts

1. **Journey model.** Add pure helpers to derive published week stops, the week containing a selected date, and the next scheduled assignment. Keep multiple assignments on one date separate. Unit tests cover a one-week plan, sparse weeks, recovery dates, and same-day assignments.
2. **Program overview.** Replace the redundant schedule overview with a compact horizontally scrollable course. Use React Native views for a gently changing line and a 44-pixel-or-larger stop per published week. Label selected and current weeks separately; show selected week date range and saved completion count. Bring the selected stop into view without dragging. Keep the line decorative for screen readers.
3. **Weekly trail and top summary.** Keep previous/next controls and the seven-day strip. Show today or next workout information near the top; on recovery days provide a direct link to the next workout and an action to select its day. In the chronological list, add one leading-edge rail, one status marker per session, and quieter recovery rows. Reuse `SessionCard` with its full detail and logging action. Outline selected-date cards in coral without changing their completion state.
4. **Selection and refresh.** Keep route-selected date synchronized across all controls. Scroll a selected day into view when selected or deep-linked. Respect reduced motion for scroll behavior. Keep `useFocusEffect` reload, so returning after logging updates markers and counts.
5. **Verification.** Run TypeScript, focused tests, lint on changed files, and staged diff checks. Inspect narrow emulator width and enlarged text. Exercise active week, recovery day, direct date link, and return from logging when available. For data states unavailable in the emulator, verify pure model and UI logic with focused tests and report the gap.

## Acceptance checks

- Loading, offline, empty, review, and health-hold branches retain their gates. Available plan previews use the workout route.
- A screen reader hears week and day labels, selected/current states, session status, and workout details; decorative line and markers are hidden.
- Completed, partial, skipped, upcoming, and check-in-needed remain distinct; skipped never gates future sessions.
- One tap opens the full workout and the existing Log result action remains visible.
- One-week and out-of-range selections are represented honestly.

## Verification result

- TypeScript and ESLint on changed files passed. The journey model, execution view model, and workout presentation tests passed.
- The full Jest run passed 161 of 163 suites. Two older suites still assert retired rollout copy and the former global color palette; those expectations predate this journey work.
- The Android emulator is 360 dp wide and currently displays a saved half-marathon preview. This account has no active approved plan, so active resolution states and return from logging could not be inspected visually without changing account data.
- No workouts or activity results were logged during verification.

## Route-first correction after emulator review

The earlier active-only screen left the user's half-marathon preview on its old calendar. The follow-up implementation uses one workout route for every available event-plan preview (beginner 5K, 10K, half marathon, marathon) and for saved active assignments. Each authored workout is a numbered stop on a vertical winding course. The selected stop has a coral outline and an attached detail panel with its real target, pace guidance when present, and authored steps. Preview stops are never shown as completed. Active stops use saved resolution states and retain direct full-workout and result-logging actions. Blocked, loading, offline, health-hold, and foundation-only branches remain separate.

The Pixel emulator displayed the half-marathon route and confirmed that tapping stop 2 changed the detail panel and opened its steps. The Plan route was also inspected at 1.3× system font scale: the week controls, selected stop, target, pace, and step action remained readable. The font scale was restored to 1.0. Development-build native-module/sign-in warnings appeared during intermediate reloads, then the saved account and Plan view restored on relaunch.
