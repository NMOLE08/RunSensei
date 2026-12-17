# Coach note and current app plan mapping

Status: reviewer note received; production release checks remain open.

The user supplied a photographed handwritten note dated 23 November 2026. It says the coach reviewed the 5K, 10K, 21K, and 42K plans sent to him, considers them professional plans with long runs, easy runs, and VO2 max training, and approves them from his side as an MS in kinesiology. The user clarified that the material sent was the current app output. The image is in the 4 December 2026 conversation; its SHA-256 is `fae75074af0ad04e33620845e41d1285ac1eb6ad3943c6f1199700e038a5bddd`.

The note is evidence of a coaching review. It does not itself identify a generated calendar, policy version, runner profile, frequency option, or whether every personalized variation was reviewed. This record must not be treated as a signed software release artifact or as medical clearance.

| Current app path | Current version/source | Open release work |
| --- | --- | --- |
| Beginner 5K run/walk | `runsensei.5k.first_5k_true_beginner_run_walk.pack@0.1.0-draft` and its selected availability policy | Match reviewed output, verify scope, prepare exact policy authorization, and publish the complete accepted calendar. |
| Continuous beginner 5K | `runsensei.5k.continuous_beginner.pack@0.1.0-draft` and its selected availability policy | Same checks as the run/walk path. |
| Established 5K | `runsensei.event_distance_successor.5k@3.0.0-draft` | Review new distance-specific progression and all finish/performance and frequency variants before publication. |
| 10K | `runsensei.event_distance_successor.10k@3.0.0-draft` | Review the adapted conservative source sequence and all variants. |
| 21K event preparation | `runsensei.event_distance_successor.half_marathon@3.0.0-draft` | Review the new 14/16-week expansion; the older 10-week `PolicyPack/half_marathon` draft is a different plan. |
| 42K | `runsensei.event_distance_successor.marathon@3.0.0-draft` | Review the 16/18-week progression and all variants. |

All successor paths also depend on `workload-engine.v1.draft`, `workload-selection.v1.draft`, and their pace/workout builders. The generated policy includes runner-specific scheduling and pace presentation, so approval of four sample calendars does not automatically cover every possible output. The user has been asked to clarify the coach's review scope.

The 3.0.0 draft replaces fixed 30-minute easy and 60-minute long sessions with distance-specific sequences. Its numbers are new outputs and were not covered by the photographed note. The 10K and marathon sequences adapt source plans already represented in the repo; the 5K and 14/16-week half-marathon expansions still require explicit week-by-week review. No release authorization was added.

Before marking any path active for real users, capture the exact reviewed output or an explicit all-variants scope; freeze the relevant content and version; verify entry, health, recovery, scheduling, pace, and goal-date behavior; implement explicit acceptance and atomic persistence of the complete plan; and test restoration, account isolation, and Android execution. The existing release gates stay closed until these checks pass. Outdated onboarding rollout text may be removed independently because it does not authorize a plan.
