# Dynamic distance v4.2: approved release

The coach approved all four exact v4.2 packets on 6 December 2026. Their matching server release records are present. New 5K, 10K, 21K, and 42K calendars use this policy. Existing v4.1 plans retain their completed workouts and offer a future-only revision in Plan Review.

## Proposed rule

- Use the newest two independent completed GPS easy runs from the previous 30 days when their measured paces agree within 15%. Corrected, skipped, manual, partial, and health-concern runs do not count.
- Calculate the new easy pace as the mean seconds per kilometre of that pair. Keep the easy workout at easy effort; update future pace ranges from this measured easy anchor.
- Recalculate the remaining number of weeks using the updated easy pace and latest completed long-run duration. Keep the runner's original recorded results and past prescriptions.
- Grow both the long-run peak and easy-run peak by 8% on build weeks. Every fourth recovery week uses 80% of the current peak, and the taper uses 75%. Quality workout duration retains its existing progression.
- Keep two weekly workouts for Finish (easy + long) and three for Improve Performance (easy + quality + long).
- For a new established-runner plan, start the first long run between the comfortable running duration and the longest recent session: `round(min(sqrt(comfortable × longest), 1.25 × comfortable))`. Do not exceed the longest session when the two answers conflict. For example, 30/60 minutes starts at 38; 60/200 starts at 75. First-time runners still start with the prescribed 20-minute run/walk.

The Pixel 8 example currently stores 60 comfortable minutes and a 200-minute longest session; its existing v4.1 plan copied 200 minutes into week one. Under this v4.2 draft, the same inputs produce a 75-minute opening long run and a longer build. The saved v4.1 assignment is not silently edited.

## Review files

The generated JSON packets in `artifacts/coach-review/dynamic-distance-v4.2/` contain every week and workout for six synthetic examples per distance: four completed-run pace continuations plus new-plan inputs of 30/60 and 60/200 comfortable/longest minutes. Regenerate with `node scripts/build-dynamic-distance-v42-review-packets.cjs`.

The four exact v4.2 packets are stored in Supabase for the coach account. In the app, open **Settings → Coach policy review**, expand each distance, read **Opening long run**, then select the two **Initial plan** examples and their week-by-week workouts. Each packet has one recorded coach approval. Release authorization is recorded separately in `dynamic_distance_pace_releases`.

## Known limitations

The v4.2 generator does not enforce weekly-volume balance or minimum rest spacing. An 8% easy-run progression can produce very long easy sessions on long programmes. The marathon rule also aims for a full race-distance training run that can exceed five hours. A faster measured easy pace alone does not prove readiness for those durations. These limitations remain visible in each approved coach packet.

## Release boundary

The coach approved each exact packet in Coach policy review, and the owner inserted matching rows into `dynamic_distance_pace_releases`. The database verifies the packet approval and calendar digest. If an unopened v4.1 plan's first long run exceeds the new comfort-based start, Plan Review offers the correction. The runner applies it explicitly; no saved plan is silently overwritten.
