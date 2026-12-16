# The Night Club beta release

The branch prepares an independent Vite deployment. Keep production on its current revision until staging passes. No paid plan, hosted runtime or external monitoring account is required to build.

## Set up staging

1. Use Node 22.12+ and npm. Run `npm ci`, `npm run test:run`, `npm run test:project-files`, `npm run test:entitlements`, `node scripts/check-room-joins.mjs`, the Deno checks in `.github/workflows/beta.yml`, `npm audit`, `npm run build` and `npm run preview`. The app uses one npm lockfile. Run `npm run lint -- --max-warnings=0` and both TypeScript checks in beta CI before publishing.
2. Override the repository's existing public values with **staging** values in an ignored local environment file or the host's environment settings. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_SITE_URL` (the full HTTPS origin without a path). Never put service-role credentials in a Vite variable. Build separately for each domain. Without a site URL, share links use the browser origin and social images are relative.
3. Start from a staging copy of the existing Supabase schema with synthetic accounts and no customer data. Check migration history and take a backup. Apply the pending migrations in order from `supabase/migrations`. Start with `20261213150000_project_files.sql`, then apply `20261213160000_server_entitlements.sql` then `20261214090000_room_join.sql` and `20261214100000_notification_realtime.sql`. Pause AI traffic until the matching edge functions are deployed. Check grants and policies with anonymous, owner and second-user sessions. Verify existing personal projects for any legacy file mappings before launch. This migration leaves collaboration files in place and creates no copies. The new personal editor requires this table.
4. Deploy matching `execute-code`, `delete-account` and `ai-chat` functions to staging. Configure `fetch-news` as described below. Align the server password policy with the client minimum of eight characters including uppercase, lowercase and a digit. AI chat still uses its existing server-side gateway. Check usage limits before enabling it for a larger audience. Keep any provider keys in Supabase secrets. Configure the Supabase site URL, email confirmation and reset-password redirect allowlist for that environment. Test email delivery with test inboxes.
5. For a Vercel preview, use the repository root, build command `npm run build`, output `dist` and the committed rewrites. Keep the preview private. Directly refresh /auth, /projects, /collaborate/join and a public profile. Check the initial HTML, browser tab, social card and loaded page in a signed-out private window. The existing hosted badge remains under the current host's control. Switch public traffic only after approval.

## Release checks

Use two separate browser profiles and a third signed-out session. Record the revision, browser, device and outcome for every check. Keep test accounts and invite codes out of logs.

| Area | Pass condition |
| --- | --- |
| Account | Sign up, confirm, claim a unique username, sign out, reset a password and sign in again. An invitation opened before sign-in returns to the same room preview. |
| Portfolio | Publish a profile and open its share link signed out. Update an avatar and GitHub link. Confirm unpublished information stays private. Repository import remains planned. |
| Projects | Create a project and two files. Type in both within two seconds, reload and compare the contents. Rename and delete a file. Confirm another account cannot read or modify project files. Test failed saves and retry. |
| Execution | Run JavaScript and TypeScript snippets, including syntax errors, input and a timeout. Python, compiled languages, SQL and shell have no live runtime. HTML, CSS, Markdown and JSON provide inspection or validation. |
| Rooms | Check invalid, expired, exhausted and valid invitations. Type concurrently, switch tabs rapidly, disconnect one browser, reconnect and compare both editors with a fresh session. Check removal and read-only access. Confirm room membership controls both persisted files and realtime delivery before testing private code. |
| Social | Create, join and leave groups. Verify owner transfer, posts, messaging, connection requests and notifications across accounts. Test shared snippets and broken links. |
| Operations | Check news refresh, free beta page, legal copy, support contact, data export and deletion of a disposable account. Verify backups, rate limits and error alerts. Test mobile Safari and Android Chrome with the keyboard open. |

Stop rollout for lost edits, inconsistent room contents, unauthorized access, broken redirects or unrecoverable sign-in failures. Automated unit tests do not certify deployed services.

## Launch and rollback

After release approval, back up production and apply the four tested migrations before promoting the client and functions. Point the custom domain to the approved deployment, verify TLS, configure auth redirects, rebuild with the public site URL and check the domain from a separate device. Update public profile links. Disable the old host badge through its publishing controls where available or retire that URL after migration.

Start with 10–20 invited developers using non-sensitive examples. Review function errors, save failures, authentication delivery and realtime disconnects daily. Set up host alerts and error reporting before widening access. Exclude code, access tokens, invitation links and message bodies from telemetry. Track sign-up completion, first saved project, first two-person session and return visits with consent. Expand only after resolving critical issues.

If a release breaks a core journey, pause invitations, preserve affected files and restore compatible frontend and function versions. Keep AI disabled if the previous handler cannot enforce server-side credit settlement. Preserve the restricted grants. Keep the additive project_files table and its data. Avoid dropping it during rollback. Confirm affected users can recover work before reopening.

## Invitation draft

> I'm inviting a small group to try The Night Club, a collaborative coding space for developers. Bring a friend, open a room and build a short JavaScript or TypeScript snippet together. Try switching files and sharing your portfolio. Please use sample code and tell me where you got stuck, which device you used and what you expected to happen. Join at [verified beta link].

For a short demo, show two browser windows editing one snippet, run the code, then show a public portfolio link. Share the demo with a developer club first. Adapt it for LinkedIn and developer communities after the pilot.

## Route and database verification

The sign-in page accepts an internal destination in the redirect query parameter. Allow the beta origin's /auth route including return queries in the Supabase redirect settings and verify this with a real confirmation email before release. For signed-out sessions, check /portfolio, /settings, /connections, /notifications, /collaborate, a room and an editor. Each should land on sign-in and resume at the original path after authentication. Keep /collaborate/join public so a visitor can enter a code before signing in.

Run `npm run test:project-files` to apply the migration to a disposable PostgreSQL instance in memory. It creates synthetic anonymous and authenticated roles and a minimal projects table. The check verifies file privacy between two owners, path uniqueness and deletion behavior. It cannot certify deployed grants or existing production data.

## Isolated route checks

Run `npx tsc -p tsconfig.app.json --noEmit` and build the frontend. Start `npm run preview -- --host 127.0.0.1 --port 3000 --strictPort`. From the repository root in another terminal, use Python 3 with Playwright 1.62.0 and Chromium or Google Chrome on PATH. Run `python3 scripts/check-routes.py`. Set PREVIEW_PORT to use a different local port. The script opens a fresh browser, intercepts external calls and supplies synthetic responses. It never needs a staging password. See the Beta checks workflow for reproducible setup.

## Room save conflicts

The editor compares the saved text with its known version before writing. If the file changed, the room shows a conflict and offers **Download my edits**. Download the local text before reloading. Reopen the saved version, compare the two copies and merge intentionally. Treat downloaded code as private. A download is a plain text copy of the active file, not a room backup. Do not send customer files to support.

In staging, confirm that the existing collaboration_files timestamp trigger runs on every update. Start two clients from the same file. Isolate one, save in the other and close that editor. Reconnect the first client. Verify the stored copy survives, then compare the local download. Repeat with both peers online and verify convergence and durable reload. Check the same flows after sign-out and membership removal. Stop rollout on silent loss, access after revocation or a missing timestamp trigger.

## Room invitation checks

The join migration depends on the existing app_private functions and the public invoker wrapper. Verify the schema history, table ownership, role grants and policies on staging first. Confirm authenticated clients can insert their own public membership and owners can join their own private room. Other private membership must use a valid invitation. Verify an existing member can reenter a full room. A new code lasts 24 hours. Existing unexpired codes retain their original use and expiry limits, including legacy codes without a deadline.

Run two independent clients against the last place in a disposable room, using different valid codes. Repeat with the same last-use code. Only one new membership should succeed and only the successful join should consume a use. Check expiration between preview and join. Do not log invitation URLs or code values. Confirm rate limiting before opening invitations to the public. On a regression pause joins and restore the reviewed database permissions and routines from the staging backup before retrying.

## Scheduled news ingestion

Deploy fetch-news with a unique, randomly generated NEWS_CRON_SECRET of at least 32 characters in Supabase Edge Function secrets. The handler rejects missing or incorrect secrets before contacting feeds. Never include it in Vite variables. The browser Refresh button reloads published database rows only.

For each environment, keep the matching secret in GitHub Actions secrets under NEWS_CRON_SECRET. Set the repository variable NEWS_PROJECT_REF to the 20-character Supabase project reference. Only enable NEWS_SCHEDULE_ENABLED=true after verifying the target and deploying the protected handler. The default branch workflow runs hourly at minute 17 UTC and supports manual execution. Check two successive runs, confirm published rows by source URL and compare the public feed with storage. Disable the variable to pause ingestion. Rotate the secret when switching projects.

## Deployment identity and public access

Keep the exact dist directory produced by the target build. With that artifact present, run `npm run check:deployment -- http://127.0.0.1:3000` for the local preview. After publication, run the same command with the actual HTTPS origin. Only use the public hostname configured in VITE_SITE_URL. The command performs unauthenticated reads, rejects redirects and access pages, checks six SPA entry points, and compares the main JavaScript, stylesheet and social image with the build. Hosted checks also require the social image origin and response security headers. A private preview may intentionally fail public access. Do not share it as a public release.

Follow with a clean signed-out browser and the account and recovery scenarios above. A matching app shell alone cannot prove that sign-in, persistence or realtime services work. Record the revision and test time alongside results. Restore a backup in an isolated instance before promotion and verify project file counts, room history and owner-only access. Verify alert delivery with a controlled staging failure before accepting traffic.

## Public review link

https://the-night-club-review.centeredkestrel128.chatgpt.site

This is a public review frontend using the repository's existing publishable Supabase settings. It has no separate staging database. Use non-sensitive examples. The host does not require ChatGPT sign-in. Private application routes still use the normal Night Club session.

For updates, build the approved production-beta revision with VITE_SITE_URL set to the review origin. Run `npm run build:review` after `npm run build`. Publish `dist-worker/server/index.js` as `dist/server/index.js` with the existing Site identity and Worker manifest. Keep the original dist for `npm run check:deployment -- https://the-night-club-review.centeredkestrel128.chatgpt.site`. The GitHub checks do not publish it automatically. Verify signed-out access to the root and deep links and compare the served entry bundle, CSS and social image with that build. Recheck allowed email redirect destinations before verifying sign-up or recovery with real accounts.

## Concurrent PostgreSQL and restore rehearsal

Run `PATH="$(pg_config --bindir):$PATH" npm run test:postgres` as a non-root user with PostgreSQL server and client binaries, Python 3 and Node installed. The script creates its own temporary cluster with TCP disabled, ignores inherited database connection settings and uses synthetic accounts. It copies selected schema definitions from the original migrations and applies all four pending migrations in order.

The test holds a transaction open until PostgreSQL reports that a second session is waiting for its lock. It checks room availability, invite accounting, rollback, duplicate requests, AI credit settlement and simultaneous file writes. It restores a custom-format dump into a separate database in the same cluster and checks file contents, ownership, private membership, grants, balances, history and notification visibility. Cluster roles are shared. The room snapshot test covers write isolation only.

Still rehearse against the hosted staging schema with independent clients. Check provider-managed roles, Storage objects, Auth, email, Realtime delivery and recovery time separately. This fixture does not include a full Supabase installation.

## GitHub workspace (opt-in, disabled by default)

The public Build 24 does not activate GitHub. The implementation is for an approved isolated staging environment first. Do not put tokens, signing material or app secrets into frontend configuration.

1. Create a GitHub App with expiring user tokens, mandatory metadata read, Contents read/write and Pull requests read/write. Install on selected synthetic repositories only. Keep workflow administration disabled. Set its OAuth callback to the HTTPS staging origin followed by /github.
2. Apply the base room migrations, 20261215060000_github_workspace.sql, 20261215110000_workspace_limits.sql and 20261215120000_room_repositories.sql in migration order. Verify anon and authenticated sessions cannot access the session table directly. Configure Edge secrets GITHUB_WORKSPACE_ORIGIN (exact HTTPS origin without trailing slash), GITHUB_WORKSPACE_CLIENT_ID, GITHUB_WORKSPACE_CLIENT_SECRET and GITHUB_WORKSPACE_KEY (32 random bytes encoded as base64). Store each environment's key separately. Rotating the key invalidates stored sessions.
3. Deploy github-workspace with JWT checks. The handler also authenticates each request against Supabase Auth. Build the staging client with VITE_GITHUB_WORKSPACE=true and the matching VITE_SITE_URL. Open GitHub workspace in the profile menu. Test consent, repository selection, tnc/ branch creation, text changes, review, push, PR and disconnect with disposable accounts. Revoke access mid-edit, change the head separately, and check that a rejected push preserves local text. Close and reconnect after expiry.
4. Do not promote until verified. Disable the flag and redeploy the client to hide the workspace. Disable the function and revoke grants in GitHub to end access. Disabling the client alone does not revoke access.

The server checks the user's installed repositories on each operation. Each page covers a single installation and up to 100 repositories. Additional pages traverse installations and repositories, skipping suspended installations. Branch pages contain up to 100 entries. Only existing regular UTF-8 files up to 250 KiB are supported. Keep changes to one file per commit. Review and push creates a non-force ref update. Remote code is never executed or sent into room files by this workflow. See Build 31 below for room access, activity, quotas and the limits of revocation. User sessions require reauthorization after at most eight hours. Ensure expired records are purged before production.

Run the GitHub scripts in the beta workflow for local-only testing. The Deno scripts replace network calls and run without network permission. The browser suite uses synthetic requests and a separate flag-enabled build.

## Community moderation candidate

Build 26 leaves VITE_COMMUNITY_REVIEW unset. Enable it only on a staging build after applying 20261215070000_community_review.sql to an isolated database with the earlier community policies and triggers. This migration is independent of the optional GitHub workspace. Before rollout, back up the database, audit current private memberships and privileged roles, check creator and ownership transfer triggers, and verify that the connected project matches these policies. Older clients will be unable to join private groups directly once the migration runs. Do not roll back by reopening private groups to self-service joins.

Use separate synthetic accounts for an owner, moderator, member and outsider. Verify the private application, withdrawal, approval, decline, duplicate and role-revocation cases. Check public joining, locked comments, reporting a reply, dismissing, and locking. The oldest 100 outstanding reports and latest 100 decisions are available per group. Report details are visible to moderators. Reporter IDs are excluded from queue results. Reports disappear when the underlying content is deleted. The queue is not a permanent audit log. Verify data retention requirements before production.

The migration intentionally preserves existing memberships. The privacy restrictions and moderation features are pending hosted verification. Run node scripts/check-moderation.mjs for isolated PostgreSQL coverage. Run the Chromium script scripts/check-moderation-ui.py against a feature-enabled local preview.

## Community publishing candidate

Keep VITE_COMMUNITY_PUBLISHING unset on the public site until staging verification. Run `node scripts/check-moderation.mjs` locally. Use a build with VITE_COMMUNITY_REVIEW=true and VITE_COMMUNITY_PUBLISHING=true for `PREVIEW_PORT=3000 python3 scripts/check-moderation-ui.py`.

In an isolated staging project, apply migrations through 20261215080000_community_publishing.sql in order. Confirm the migration owner can invoke public.publish_due_posts and authenticated and anonymous API roles cannot. With pg_cron enabled, run scripts/enable-community-scheduler.sql as the migration owner. Monitor cron.job_run_details for errors and scheduled_posts for overdue rows. Each run publishes up to 100 due posts. The job runs independently of browser sessions. Disabling the frontend flag leaves queued jobs running. To pause publishing, unschedule the named job before disabling the UI and preserve pending rows.

Use synthetic accounts to verify public and private result visibility, voting as a member, duplicate choice rejection, expiration, locking and vote changes. Verify another member cannot read or cancel a scheduled post. Confirm text publication after closing the tab, cancellation before the due time and cleanup on membership removal. Verify actual publication times across time zones. Polls start immediately and run for 1, 3 or 7 days. Text posts can be scheduled up to 90 days ahead. No hosted migration, cron installation or staging test has been performed for this release.

## Build 30 account features

The public frontend supports manual file import and export in Settings → Appearance. Files contain plaintext publisher, topic and keyword choices and two display switches. Handle files as personal information. Activity, saved links, history, drafts, account data and tracking consent are excluded. Imported preferences require review before replacement.

Account backup is optional and manual. In isolation, apply 20261215090000_feed_backups.sql and use VITE_FEED_BACKUP=true to enable explicit upload, restore and deletion. Test with two identities and two browsers. Verify that a stale revision cannot overwrite a newer copy and another account cannot read, update or delete it. Disabling the flag does not erase existing backups.

Keep VITE_ACCOUNT_MFA disabled on the public build. The synthetic flow covers enrolling an authenticator, rejecting an incorrect challenge, entering a valid code on a second device, returning to a protected link and removing the factor. Build with VITE_ACCOUNT_MFA=true and VITE_FEED_BACKUP=true for scripts/check-account-ui.py. Use synthetic accounts in a separate project before release.

1. Confirm Supabase TOTP enrollment and verification settings. Establish a verified lost-device recovery process and test password reset, account change, token refresh and revocation.
2. Apply 20261215100000_assurance.sql and deploy the matching AI, execution, deletion and GitHub handlers in staging. Confirm the function owner can inspect auth.mfa_factors. Review the existing PostgREST pre-request configuration before running scripts/enable-account-assurance.sql. Preserve any existing checks by composing the functions if required.
3. Check that enrolled first-factor sessions are denied on REST and Edge endpoints, second-factor sessions work, and non-enrolled users retain access. The REST hook does not cover Storage, Realtime, direct SQL or third-party sessions. Verify equivalent restrictions on these services and revocation during active rooms before enabling enrollment.
4. For rollback, preserve a functioning challenge route for enrolled accounts. Restore the previous PostgREST hook only after enforcing equivalent controls. Verify backup access and anonymous News reads after any change. No hosted account settings or database policies were changed in Build 30.

## Build 31 workspace verification

Keep VITE_GITHUB_WORKSPACE off in the public site. In a separate staging project deploy the matching workspace function with the migrations above. Issues and Actions read permissions are optional for read-only activity views. No workflow write permission is needed. GITHUB_WORKSPACE_REQUESTS_PER_MINUTE defaults to 60 workspace requests per authenticated member per fixed minute. The setting accepts 1–1000. Disconnect is exempt. In staging, run scripts/enable-workspace-cleanup.sql as the migration owner with pg_cron installed. Check that expired sessions and old counters are purged and active sessions survive.

Verify the room owner and two members in separate browser contexts with separate GitHub identities. In a private room use Room settings → Room repositories. The owner selects an installed repository and invites a specific current membership. Each recipient also needs their own GitHub access through the app. Test a member with only a room invitation, one with only GitHub access and one with both. Test permission loss during an unsaved edit, invitation revocation, leave and rejoin, a room becoming public, ownership changes, expired tokens and suspended installations. Verify that every operation fails closed when access is missing. A room invitation never grants GitHub permissions. Individual GitHub access remains available independently of the room.

Room repositories use Git branches for sharing. The application does not copy GitHub text into the ordinary realtime editor, runner, presence events or chat. The app rechecks the selected repository on visibility changes and every minute while visible. A failed check hides the editor and retains the local draft in memory for a verified retry. Already delivered content cannot be retracted. Instant push-based revocation and simultaneous private-file coediting remain outside this release. The isolated tests use synthetic GitHub responses and temporary PostgreSQL databases.
