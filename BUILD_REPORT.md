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

## 14 December 2026 • Phase 0 populated workspaces and Phase 1 client access checks

Continuation from `74b802e` ([Build 5 CI](https://github.com/ch-sathya/tnc-edit-main/actions/runs/49253567849)). All builds below were isolated preview candidates.

- **Build 6 compiled, browser validation failed.** RequireSession resets workspace state on identity change. CollaborationRoom delays file access and realtime subscriptions until membership is confirmed, stops after a failed read, and handles a reported membership removal. SharedSnippet selects the appropriate result tab. TypeScript, branding and 222 tests passed. The extended browser check caught blocked external editor scripts and a Playwright service-worker override error in the isolated snippet frame. The harness now uses the fresh browser's default worker policy while retaining HTTP and WebSocket interception. The snippet sandbox permissions are unchanged.
- **Build 7 compiled, editor validation failed.** Added localEditor, updated editor imports and configured Vite to copy versioned Monaco assets and license notices. TypeScript, 222 tests, branding and npm audit passed. The stronger editor assertion found a development-only asset path in the production bundle. The tracked environment file was forcing development mode.
- **Build 8 compiled, editor validation failed.** Removed the forced development environment so the production bundle uses production React and the versioned loader. Branding passed. Chromium loaded the local assets but the editor wrapper failed to initialize with Monaco 0.53.0. No rollout.
- **Build 9** pins Monaco 0.52.2, the version previously used by the wrapper's remote loader. The build serves approximately 14 MB of lazy editor assets locally. Verify the host serves /monaco/ assets before the SPA fallback. Keep development mode out of production settings.
  The editors rendered, but the complete browser run failed because the TypeScript worker could not resolve the root-relative asset path. The 222 unit tests, type check, audit and branding checks passed. This candidate was superseded.
- **Build 10** resolves the local editor path against the browser origin before worker initialization. No external editor host is required. The browser suite waits for the Monaco editor in both the personal and collaborative workspaces and collects uncaught exceptions through the last route.

**Build 10 passed locally.** The production build, TypeScript, branding, 222 tests and Chromium run succeeded. The worker URL served the packaged file. All 33 route declarations were exercised, including authentication, 11 account tabs and the two snippet result tabs. Populated project and room fixtures rendered Monaco. A private nonmember and rejected public join never requested room files. A failed file read created no default file and a retry recovered. JavaScript snippet success and thrown errors appeared in their respective panels. These checks do not establish deployed access control or working two-user synchronization. No database or hosting changes were made.

**Next checkpoint.** Per the owner's 14 December direction, keep using isolated local tests. Continue Phase 0 with populated group and messaging fixtures, room reconnect, concurrent-save and permission-loss scenarios. Verify the client handles expired sessions, loading failures and empty states without exposing prior account data. Phase 1 still needs effective backend grants, room event authorization and actual staging validation before sign-off. Lint remains at 199 errors and 42 warnings. Vite still flags large chunks. Do not use the restricted preview portal for invitations.

## 14 December 2026 • Build 11 • Session and collaboration recovery

Continued from `3f555ea` on `production-beta`. This advances the Phase 0 state inventory and Phase 1 client access checks, with local evidence for Phase 3. No full phase is signed off. No hosted service, database or deployment settings changed.

- `useAuth` gives newer auth events priority over an older session lookup and ends loading on a rejected lookup.
- `useYjsCollaboration` exchanges state vectors in both directions, including offline deletion markers. Dirty snapshots are rescheduled after reconnect or incoming edits. A prior save cannot clear an intervening edit. The hook cancels queued writes when the access signal is aborted.
- `CollaborationRoom` checks membership on channel subscription, focus, network recovery and every 30 seconds. Confirmed loss clears editor state and aborts pending writes. Ordinary file switches are blocked while offline edits are pending. Network errors alone do not establish revocation.
- `scripts/check-routes.py` now exercises membership removal on reconnect, group filtering and a rejected message followed by a successful retry. The two new hook suites use real Yjs documents with simulated channels, editor bindings, storage and auth.

**Local result.** Production build, branding, TypeScript, 229 tests, both isolated SQL suites and the full Chromium route suite passed. The dependency audit reported zero findings. The preview index matched the bundle. Lint still reports 199 errors and 42 warnings. Large chunk warnings remain.

**Limits and next checkpoint.** The browser suite blocks external services. A simulated peer exchange does not prove production realtime authorization. An already committed write cannot be undone by aborting a request. Independent clients can still race when writing full snapshots, especially if the only connected peer leaves during a partition. Offline edits remain in memory. Next, simulate competing persisted snapshots and delayed acknowledgments, add a conflict check before replacing newer text and test recovery without an active peer. Continue with isolated fixtures per owner direction. Staging verification of grants, room channels, token renewal, actual two-user delivery and backups remains open.

## 14 December 2026 • Build 12 • Competing room snapshots

Continued from `de5d1d2` ([Build 11 CI passed](https://github.com/ch-sathya/tnc-edit-main/actions/runs/49256095997)). Phase 0 recovery checks and Phase 3 durability work advanced. No public deployment or schema change.

- `roomSnapshot.ts` compares the saved text locally, skips identical writes and conditions updates on the precise database timestamp, room and file. File contents stay out of URL filters. Both a different starting version and a lost update race preserve the local document and report a conflict.
- `useYjsCollaboration` tracks the acknowledged text. `CollaborationRoom` offers a plain-text download when a save conflicts. BETA.md documents manual recovery.
- `check-project-files.mjs` loads the existing table and timestamp trigger into disposable PostgreSQL. A competing update with the old timestamp affected zero rows. The hook tests include delayed writes and duplicate saves. The browser fixture typed into Monaco after a simulated remote change, checked the downloaded contents and verified that no write was sent.

**Validation.** Build, branding, TypeScript, 231 tests across 29 suites, local PostgreSQL and the isolated Chromium suite passed. Lint remains at 199 errors and 42 warnings. Bundle size warnings remain. No package changes since the clean Build 11 audit.

**Continuation.** Keep tests isolated. Check room chat failure and retry, interrupted file switches, presence and invite expiration next. Verify real timestamp triggers and RLS in staging before release. This is client conflict detection, not a new database authorization rule. A different client can omit the timestamp filter. Saves require an additional read. Conflicting edits require manual reconciliation. Offline work is not guaranteed to persist across navigation. Cross-client realtime delivery, live expiry and actual membership revocation still require staging.

## 14 December 2026 • Builds 13–14 • Room access and interrupted edits

Continued from `b066f1d` on `production-beta`. This advances the Phase 0 state inventory, Phase 1 room access boundaries and Phase 3 local recovery tests. No production deployment, migration or provider changes.

**Build 13 compiled but failed the TypeScript gate.** The production bundle, 233 tests and branding check passed. TypeScript flagged a cast from the JSON invitation preview to the room type. The isolated database fixture passed. This candidate is superseded.

**Build 14.** JoinRoom now validates responses with Zod, ignores obsolete preview responses and clears the preview when a join is rejected. Collaborate and CollaborationRoom share invite selection and clipboard handling. Active legacy invitations are preserved. Only owners generate new eight-digit codes using Web Crypto, with a 24-hour default and collision retries. The owner menu exposes Share room. A full room still permits existing members to enter.

The pending room_join migration checks the authenticated actor, serializes joins against room capacity, locks the invitation before consuming a use, and restricts direct private joins and role selection. It keeps the existing invoker wrapper. The disposable database check uses the original schema fragments, a synthetic auth role and the migration. It covers role, identity, private room, expired, exhausted, repeat and capacity outcomes. It does not simulate parallel database sessions.

The editor waits for a confirmed current revision before switching, closing, creating or exiting through the room controls. Monaco binds to the selected file. Presence uses the roster and counts each member once across tabs. Stale subscriptions and visibility listeners are cleaned up. Room chat preserves a rejected draft and prevents edits while sending.

**Validation.** Build 14 passed the production build, TypeScript, branding, 234 tests across 30 suites, isolated join SQL checks and Chromium route suite. Browser cases include selecting a usable invitation among stale codes, expired join after a valid preview, chat retry, two-file round trip, attempted switch during conflict, local download and membership removal. The preview index matched dist. npm audit reported zero findings. ESLint still fails with 187 errors and 40 warnings. Bundle size warnings remain.

**Next checkpoint.** Keep using isolated tests. Continue with room message history beyond 100 entries, missed messages after reconnect, notification delivery, and navigation during in-flight saves. Review invitation rate limiting and simultaneous joins with separate database sessions before release. Presence is informational. The client cannot enforce server permissions. Host controls, realtime authorization, staging database and production verification remain open.

## Build 15 — 14 December 2026

Build 14 passed [branch CI](https://github.com/ch-sathya/tnc-edit-main/actions/runs/49261039717). This checkpoint advances Phase 2 room chat and Phase 3 reconnect coverage. It remains local and uses synthetic data.

Room chat now opens on the latest 100 messages, displays them chronologically and offers older history. It refreshes the requested pages when the browser comes online or the channel subscribes again. The client combines fetched rows, confirmed sends and incoming inserts by message ID. Failed history reads offer a retry. A confirmed send appears even without a realtime echo.

The production build, branding check, TypeScript, 234 tests in 30 suites and isolated Chromium checks passed. The local preview served the compiled index. Browser checks cover retrying failed history reads, 101 messages, loading older history, a missed reply on reconnect, duplicate prevention and retrying a rejected send. Repository lint still reports 187 errors and 40 warnings. Bundle size warnings remain.

Loading older history rereads the requested pages. A disconnect longer than that window may require loading more history. Next local checks cover notification delivery and navigation during in-flight saves. The release still needs independent multi-user realtime validation and database migration verification. No hosted deployment or database change was made.

## Build 16 — 14 December 2026

Phase 2 notification synchronization and Phase 3 recovery checks advanced. The bell refreshes the shared inbox on owner-filtered inserts and updates, subscription recovery, reconnect and return to a visible tab. A one-minute visible-tab check reconciles missed changes and deletes. The existing 50-item window still limits badge counts.

The pending notification publication migration passed twice on an isolated PGlite database with row security enabled. CI now includes that check. Chromium fixtures verified missed delivery, external read and deletion, plus Exit during a delayed file switch, the unload warning and local recovery after a conflicting save. The production build, branding, TypeScript, 234 tests in 30 suites and isolated route suite passed. The preview index matched dist. Targeted lint passed. Repository-wide lint debt remains.

No hosted database or deployment changed. Real Supabase event delivery and simultaneous sessions remain unverified. Next local work covers browser history navigation during edits and recovery across independent collaboration clients.

## Builds 17–18 — pre-release review, 14 December 2026

Phase 3. Switched to React Router's data router to guard in-app navigation from dirty project and room editors. A simulated browser Back during a pending room save preserves edits when the user cancels. Two independent Yjs models converge after alternating disconnects and duplicate reconnects. Real browser sessions against a deployed backend are still outstanding.

Phase 4. The existing fetch-news handler now requires a server secret and filters non-HTTPS story URLs. Its hourly GitHub workflow is opt-in. Isolated Deno checks verified rejection before outbound requests and valid synthetic ingestion. Browser refresh waits for query completion. A changed headline loaded and opened via keyboard. Scheduled runs have not been observed.

Phases 5 and 6. Reduced-motion mode skips the ambient layer, cursor and route entrance animation. Pricing explains credit consumption and the free editing path. Checked the signed-in call to action at 375 and 1280 pixels. The beta has no checkout. Paid billing remains deferred and unverified.

Review before Phase 7. The local test suite passed 235 tests. Dependency audit reported zero vulnerabilities. Bundle and repository lint findings remain. The local configuration has no public site URL. Staging evidence for migrations, RLS, realtime, email, recovery and monitoring is missing. Keep production on its existing revision.

## Build 19 — Phase 7 release checks, 14 December 2026

The release check compares the supplied origin with the local build on six entry routes and three assets. A synthetic access-denied portal returning HTTP 200 was rejected. Both cases now run in beta CI. Hosted targets additionally require HTTPS, matching social metadata and security headers.

Production build, TypeScript, 235 tests across 30 suites, branding, the Chromium route suite, isolated database checks, synthetic edge requests and local release identity checks passed. Repository lint remains open at 178 errors and 40 warnings. The largest collaboration bundle still exceeds the Vite warning threshold.

**Release decision — hold.** No hosted migrations, secrets, cron activation, payment processing or traffic changes. The staging rehearsal, data restore, alerts, public origin and release approval described in BETA.md remain outstanding. The access-denied test verifies detection only. It cannot grant access to a private portal.

## Build 20 — 14 December 2026

Cleared 178 ESLint errors and 40 warnings without disabling lint rules. Added strict lint and server compilation to CI. Scoped the older group file service types separately from room files, fixed group profile lookup and edit range comparisons, and cleaned up React subscriptions, timers and component exports. The server tests now use the existing Vitest runner.

Isolated checks cover 235 existing tests and two additional group access tests. Chromium verified sign-up validation, confirmation and reset destinations, recovery retry and the existing route and editor journeys. These checks simulate authentication and do not send email.

Public review uses the existing client configuration. Publishing the frontend does not deploy the database migrations or Edge Functions. Hosted authentication, RLS, multi-user tests, scheduled ingestion, alert delivery and recovery still require independent verification. Keep the production release on hold.

## Build 21 — 14 December 2026

The release checks now run concurrent PostgreSQL transactions and restore a synthetic backup. Local PostgreSQL 17.12 passed the four pending migrations, last-seat and last-use contention, duplicate joins, direct versus invited entry, rollback, competing AI credit reservations and competing file writes. The restored database retained synthetic records and access restrictions. The in-memory room checks and strict lint also passed.

The public review frontend remains Build 20. This checkpoint changes test infrastructure only. No hosted database, customer records, deployment settings or secrets changed. A hosted staging rehearsal remains open.

## Build 22 — 14 December 2026

The collaboration route now uses the Monaco instance already loaded by the local editor. Vite rejects an additional bundled Monaco editor runtime. The production room chunk fell from 2,415,431 bytes to 161,382 bytes (93.3% smaller, before compression). The separate editor assets still load on demand. The main entry chunk remains above Vite's warning threshold.

The mobile toolbar has two rows with named actions. Explorer and chat use the available width without unmounting the editor. File controls are keyboard accessible, the minimap is disabled on narrow screens and the viewport follows mobile browser height. Chromium fixtures check toolbar visibility at 320, 375 and 430 pixels, mobile file switching and chat, return to desktop and conflict recovery.

Added an HTML policy restricting base URLs and embedded objects, an explicit referrer policy and a static header file for supporting hosts. Frame restrictions and MIME sniffing protection require real HTTP response headers. Verify the target separately before production sign-off. No Supabase changes.

## Build 23 — Public beta delivery and availability

The review Site now serves the Build 22 frontend through a Worker generated from the Vite output. Local checks compared all 179 files and tested SPA fallback, missing assets, cache validation and request methods. The public origin passed the six-route release check including security headers and SHA-256 comparisons for JavaScript, CSS and the social image. No backend or database changes.

The public availability workflow checks anonymous access on beta pushes. Hourly runs require the workflow on the default branch. Its live mode discovers the deployed entry files and checks their availability without local build artifacts. Keep using the default hash comparison for release sign-off. Alert delivery, hosted account flows and staging recovery remain open.

## Build 24 — Personalized Home and first redesign release

Ordinary sign-in, signed-in root visits and the dashboard alias now open /home. Protected return links keep their validated path, query and fragment. The public landing page stays at /. Home combines recently opened workspaces, projects, joined groups, stories and public discussions. The community feed includes net-vote and time-decayed ordering, voting and direct post links. News adds a compact list, title/source/tag filters, follows, muting and bookmarks. Appearance preferences and recent workspace IDs are account-specific in local storage on the current device.

Also includes mobile shortcuts, contextual route loading, shorter transitions and room search. Ctrl/Cmd+Shift+P opens commands and Ctrl/Cmd+Shift+F searches loaded room files. Quick Open exposes both modes on mobile. Browser fixtures exercise the normal login, invitation return routing, populated Home, saved filter and room search.

This release is partial across the redesign milestones. Ranking runs over recent results in the browser. Saved filters apply to loaded items. No hosted database schema changes. Hosted identity, private repository access, full moderation, news threads, cross-device settings and production sign-off remain open.

## GitHub workspace candidate after Build 24

The protected /github route and profile menu entry are gated by VITE_GITHUB_WORKSPACE. A separate Edge Function exchanges one-time state and PKCE, stores an encrypted expiring user session, checks repository installation access, and supports branch creation, reading and editing one existing text file, non-force push and PR creation. The browser supports diff review, unsaved edit warnings and disconnect. No installation tokens reach the browser. Deployment prerequisites and limits are in BETA.md.

The isolated Deno checks cover OAuth, origin checks, session encryption, state replay, permission loss, unsupported paths, stale heads, commits, PRs and disconnect. PGlite checks session table permissions. Chromium with synthetic data checks a complete branch, edit, diff, push, PR and disconnect flow. This feature has not been authorized or tested against a hosted installation.

## Build 25 — Themes, shortcuts and article discussions

Home opens creation dialogs directly. Settings → Appearance now offers Dark, Light and System themes in this browser. The dedicated code room retains its dark workspace. Community adds tab-scoped draft saving, plain-text preview, comment ordering and collapsible reply branches. Published news stories list matching public discussions. Signed-in members can post a headline with a story link and their own text to a joined group. Votes and replies live on that group discussion. The story reference uses a validated internal path in existing post content and does not require a database migration.

The isolated browser suite checks theme changes, both creation shortcuts, public-only group filters and a private draft without publishing. The GitHub integration stays disabled on the public build. Hosted grants and real multi-user isolation remain unverified. Local fixtures are not a production sign-off.

## Build 26 — Reading lists and privacy

Saved, Hidden and History resolve references independently of the current feed in pages of 12. Home combines news and community. The separate feeds show their own type. Only references are saved per account in browser storage. History is opt-in and capped at 100. Pause it or forget individual items, or clear it from Appearance. Hiding removes items from standard feeds, while direct links and explicitly saved items remain available. Private posts are filtered by current membership when loading the list, and unavailable entries can be removed without displaying their title.

The synthetic browser run covers an older story, revoked membership, hide and restore, opt-in history, forgetting and pausing. All 241 tests across 33 suites passed locally. No migration is required for the reading lists.

## Build 27 candidate — Moderation and private group requests

Implemented post and comment reports, optional context, deduplication, submission limits, moderator review, thread locking, dismissal and resolved decisions. Private membership requests support withdrawal and moderator approval or decline. Restricted ordinary self-service joins to public groups. Added database checks for protected post fields and comment creation on locked threads.

The migration was exercised only with synthetic PostgreSQL records. Browser fixtures check the report, approve, lock and resolved screens at 375 pixels. The candidate requires VITE_COMMUNITY_REVIEW=true and the new migration. Production and the public Build 26 site have not enabled these controls. See BETA.md for hosted checks.

## Build 27 public frontend — Mobile reading controls and community directory

The public frontend keeps the moderation and GitHub flags off. The reading controls wrap on narrow screens. Browser checks require the final control to be visible at 320, 375 and 1280 pixels. The signed-in directory uses an aggregate count with the group query plus one membership lookup, replacing two extra requests per group. Group detail uses the count value instead of the number of rows in the aggregate response. These changes require no migration.

## Build 28 public frontend — News discovery

News supports topic filters and follows, publisher browsing, keyword muting in Settings → Appearance, and related articles. Category, topic and feed view survive an article round trip. Home uses the same topic and mute rules. Topic matches are inferred from the loaded headlines, summaries and tags. Counts cover the loaded selection. The 24-hour notice uses the newest article date and cannot establish importer health. Preferences stay in the current browser per account. Direct links and reading lists remain available.

No database or importer changes are needed. Hosted moderation, GitHub App integration and production verification remain subject to the checks in BETA.md.

## Build 29 — Community drafts and publishing

The public composer supports multiple named-by-title drafts per account and group in the current tab, including existing single drafts. Publishing removes only the selected draft. A confirmation protects unsaved edits when switching. The editor shows word and character counts.

The gated candidate adds member polls, aggregate results, vote changes, scheduled text posts and cancellation. Browser tests exercise these controls on a 375px viewport. The isolated PostgreSQL checks cover membership revocation, ballot privacy, locked polls, queue ownership and one-time publication. The public deployment leaves VITE_COMMUNITY_PUBLISHING disabled pending hosted checks in BETA.md.

## Build 30 — Loading, navigation, room tools and account controls

The public frontend uses motion-aware startup, route, session and request states. Placeholder layouts cover feeds, authentication, profiles, projects and code rooms. Slow route loads expose a reload action after ten seconds. Mobile News filters, active navigation, sign-in and global search were revised. Site search runs public queries concurrently and opens repository owners' repository sections. The editor provides active-file Monaco diagnostics, commands, and case and whole-word workspace search with multiple hits per line. Settings → Appearance transfers validated feed choices through a reviewed file.

Optional account backups and authenticator verification are separate candidates. They have synthetic browser and local database checks. The account backup uses revision checks. Edge handlers check enrolled users' assurance, and an optional REST guard is supplied separately. See BETA.md for remaining hosted checks. No GitHub App credentials, user data, billing, production schemas, cron jobs or hosted auth configuration were changed. The public frontend leaves account backups, MFA, GitHub, moderation and scheduled publishing off.

## Build 31 — Room editor preferences and repository invitations

The public editor adds browser-local font size, indentation, wrapping, line numbers, desktop minimap, sticky scope headers and format-on-paste controls. Open Room settings → Editor preferences, use the command palette, or press Ctrl/Command + comma. Reset restores defaults. The shortcut reference lives in the same dialog.

The gated GitHub implementation adds pagination, read-only issue and workflow activity, explicit private room repository invitations, active membership and individual GitHub checks, a usage limit and an optional cleanup job. Access checks also run when the tab becomes visible and once a minute while active. See BETA.md for the configuration, remaining limitations and staged checks. No hosted migrations, jobs, GitHub permissions or account settings were changed.

## Build 32 • Network and feeds

Network → Discover ranks up to 150 recently updated public profiles by shared skills and excludes existing and pending contacts. Connection acceptance now writes only the permitted status column. The discussion feed filters its latest 100 accessible posts by text and age. News has a shareable publisher filter within the loaded selection. A crescent conversation mark and compact action controls connect the feeds visually.

The open-source Lobsters JSON feed is integrated into the scheduled fetch-news function. A local check normalized 24 live public items. Deploy the function and verify the schedule in an approved Supabase environment before expecting new Lobsters rows. The site deployment alone does not activate this importer. Invitations and private visibility were tested with isolated fixtures.
