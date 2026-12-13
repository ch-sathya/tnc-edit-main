# Enterprise readiness roadmap

- [ ] Phase 0 — inventory and verify every route, tab, and state; reproduce reported test failures.
- [ ] Phase 1 — verify deployed grants/RLS and harden credit, entitlement, AI, code-execution, and room-event boundaries.
- [ ] Phase 2 — repair sign-in return routing, username checks, profiles/projects, group/community controls, connections/DMs/notifications, room save/chat, and Settings.
- [ ] Phase 3 — test two-user realtime editing, presence, chat, reconnect, and durable recovery.
- [ ] Phase 4 — secure and schedule news ingestion, repair article routing/lookup, and verify observed refreshes.
- [ ] Phase 5 — refine monochrome identity and purposeful motion; inspect desktop/mobile and reduced-motion behavior.
- [ ] Phase 6 — validate free + paid plan hypotheses, enforce entitlements, and complete a tested billing lifecycle before charging.
- [ ] Phase 7 — release gates: accessibility, metadata, monitoring, backup/recovery, production-like end-to-end checks, publish decision.
- [ ] First implementation batch — fix news detail routing/lookup, auth return paths and username race/normalization, failed room save/chat handling, and project detail error recovery.
- [ ] Re-run the relevant test suites and verify public pages in the running preview; signed-in and deployed-backend checks remain subject to session/access.
- [x] Reproduced the 13 failing News API tests; the shared Supabase test mock lacked `.range()`. A signed-in session cannot be minted for this user-managed Supabase project.

See [the beta checkpoint](BUILD_REPORT.md) for locally verified work and the remaining staging gates.
