# The Night Club • 13 December 2026

Continuation branch `production-beta` from `aff7cba`. Use the commit containing this checkpoint and its Beta checks run as the candidate identifier. Production has not been promoted. The existing https://the-night-club.lovable.app/ returned HTTP 200 with host badge markup. The cloud portal denied access. A workspace-only preview on port 3000 is unsuitable for invitations.

## Build history

1. **Policy and privacy candidate, built locally.** Added /about, /privacy, /terms, /security, /cookies and /data-rights via App, Information, LegalPage, config/information, footer and account links. About covers motto, mission, vision, agenda and principles. ProfileVisibility now confirms the owner update. Search history is scoped to a session and account. GlobalSearch filters private profiles. Two community form tests timed out during simulated typing. Changed the long-input fixture to a change event and corrected dialog accessibility metadata. Rerun passed 212 tests. Chromium passed 12 page and viewport combinations including keyboard navigation. Next gate was authentication and service protection.
2. **Authentication and service candidate, built locally.** Passed 218 tests and the branding check. Auth, ResetPassword and Settings share password validation without changing login requirements. Upgraded dependencies and lockfile. Local npm audit reported zero findings. Deno checked ai-chat, execute-code and delete-account. Simulated requests tested method and authentication failures, bounded input, safe errors and AI settlement behavior. PGlite checked project files and entitlement SQL including ownership, overlapping requests, rollback, expiry and replay. Server entitlements migration restricts account writes and couples credit settlement to saved chat messages. Tests use a partial schema and simulated providers. Next gate was upload feedback and mobile controls.
3. **Account and navigation candidate.** PhotoUpload checks file format, size and decoding, clears the legacy device copy on mount and waits for Settings to confirm the profile update. Avatar content still uses the existing profile data URL format. Navigation, ProfileDropdown, NotificationBell and Settings expose keyboard controls or accessible names. Sign Up requests signup mode. First test run failed because an image mock lacked DOM event support. Corrected the fixture to use a DOM image. All 220 tests across 26 suites then passed. Production build and branding check passed. Vite warned about chunks over 500 kB. Browser checks and the remote workflow are separate validation steps.

## Continuation and gates

No full roadmap phase has passed its exit criteria. For the original five workstreams, source branding cleanup is verified locally with a provider disclosure retained for privacy. Core workflows, security and interface validation are partial. Independent release remains pending. Follow the numbered roadmap in order.

| Phase | Evidence and next check |
| --- | --- |
| 0 | Partial route coverage. Finish the signed-in page, tab, loading, empty and error state inventory with isolated staging accounts. |
| 1 | Local SQL and handler checks passed. Verify effective grants, private profile exposure, room events, session expiry, server password enforcement, rate limits and direct API validation in staging. |
| 2 | Partial account, editor and search fixes. Test persistence, notification and appearance preferences, groups, messaging, username conflicts and recovery. |
| 3 | Two-user realtime, reconnect and conflict recovery remain open. |
| 4 | Verify news ingestion schedule, article lookup and stale feeds. |
| 5 | Identity pages added. Finish keyboard, screen reader, motion and real-device review. |
| 6 | Free beta only. Validate demand and billing lifecycle before charging. |
| 7 | Follow BETA.md. Confirm provider retention, support inbox, rights processing, legal review, encryption settings, backups, restore, alerts, audit logging and deployment access. |

Resume with the Phase 0 inventory and the staging setup in BETA.md. Keep customer data out of tests. No production migrations or provider changes were made. Repository-wide ESLint still fails with 202 errors and 42 warnings. Treat these as unresolved quality work. A clean dependency audit does not certify application security.
