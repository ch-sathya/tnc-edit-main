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

## 14 December 2026 • Phase 0 browser coverage and Phase 2 fixes

Starting revision `402ef88`, branch `production-beta`. No database, production or provider changes.

**Build 4 compiled, browser validation failed.** Settings, Connections, Portfolio and Notifications adopted useRouteTab. NotificationBell and Notifications now share an owner-specific React Query list. Both request a refresh after confirmed changes. The inbox reports load failures and offers a retry. Single-item and bulk actions scope writes to the current owner. Bulk deletion asks for confirmation. Bell preferences are local to this account and browser, with history retained. Settings reports the availability of dark mode and delivery channels. Cookie information reflects local badge settings. Corrected the Vitest DOM matcher import. TypeScript, branding and 220 existing tests passed. Chromium found duplicate history entries after a tab click. This candidate was superseded.

**Build 5 compiled and passed local checks.** Suppressed duplicate tab activation in the same frame. Browser Back now restores the prior selection, preserving unrelated query parameters and the fragment. All 222 tests in 27 suites, app TypeScript, branding, both isolated SQL checks and the dependency audit passed. No npm advisories were reported. Repository lint still has 199 errors and 42 warnings. Large bundle warnings remain. CI now runs TypeScript and a browser smoke test alongside the existing security checks.

**Browser scope.** The isolated script exercises sign-in plus 32 other route declarations with synthetic data, including aliases and unmatched paths. It checks 11 tabs on four pages, mobile inbox width, delayed loads, denied reads, retries, rejected writes, preference persistence, mark read, deletion, bulk read, cancellation and confirmed clear. Some pages only have a render smoke check. Profile aliases may resolve to the same component. The fixture blocks external HTTP and does not connect to realtime. This run cannot validate actual login, live permissions, data delivery or two-user synchronization.

**Resume here.** Continue Phase 0 with populated project and room fixtures and shared snippet output/error tabs. Verify the signed-in transitions against an isolated staging backend once available. Follow BETA.md before enabling the matching database and function revisions. Phase 1 deployed permission checks and production rollout remain blocked by missing staging configuration. The preview uses the existing workspace settings. Use synthetic accounts only. The last 50 items determine the bell count, and the full inbox remains accessible from Settings. No email or browser push service is configured by these changes.
