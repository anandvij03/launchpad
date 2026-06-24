# LAUNCHPAD — Iteration Scope & Build Plan

For agent implementation (Antigravity/Gemini CLI). Work phases in order — each phase should be fully functional and usable before moving to the next, consistent with the spec-first / one-task-at-a-time philosophy used for APEX.

## Phase 1 — Core Data + Manual Tracking (MVP)

Goal: replace the "spreadsheet/notes" status quo with a working, manually-populated tracker for both tracks. No automation yet.

| Task | Description | Acceptance Criteria |
|---|---|---|
| 1.1 | Set up Convex schema for Person, Organization, Opportunity, Application, Program, GradApplication (doc 01) | All tables exist, CRUD via Convex functions, no UI yet |
| 1.2 | Industry Kanban board UI | Create/edit/move Opportunities + Applications through pipeline states (doc 03); board renders correctly |
| 1.3 | Academia program list UI | Create/edit Programs, assign tier (reach/match/safety), basic table view (doc 04) |
| 1.4 | Contacts view | List/filter Person records by role and linked track; create Person inline from Opportunity/Program forms |
| 1.5 | Seed import script | Bulk-import the existing 86-entry list into Organization + Opportunity/Program records (one-time script, not a recurring UI feature) |

## Phase 2 — Deadlines, Urgency, Calendar

| Task | Description | Acceptance Criteria |
|---|---|---|
| 2.1 | DeadlineEvent table + sigmoid urgency scoring function (doc 06) | Given days-remaining + stage, returns a score; unit-testable in isolation |
| 2.2 | "Today" dashboard | Single sorted list across both tracks by urgency_score, links back to source records |
| 2.3 | Google Calendar two-way sync | DeadlineEvents push to Calendar with track-based color; manual calendar edits reflect back |
| 2.4 | Momentum penalty logic | Entities with no logged activity in N days get urgency boost; configurable N per entity type |

## Phase 3 — Documents & Ingestion

| Task | Description | Acceptance Criteria |
|---|---|---|
| 3.1 | Document table + versioning UI | Upload/link documents to Opportunity/Program/master_template; version history visible |
| 3.2 | SOP master template + diff workflow (doc 05) | Clone master into per-program version, diff_summary field populated/editable |
| 3.3 | Vision-API ingestion service (doc 06) | Single endpoint, screenshot/PDF in → structured fields out; wired to Opportunity sourcing first |
| 3.4 | Draft review queue (doc 02) | Ingested items land as drafts; accept/edit/discard flow before entering main pipeline |

## Phase 4 — Fit Scoring

| Task | Description | Acceptance Criteria |
|---|---|---|
| 4.1 | Keyword-match scorer for Opportunities (doc 02) | Profile keyword set configurable; score + rationale string generated per Opportunity |
| 4.2 | Embedding-based scorer, blended with keyword score | Catches paraphrased JD requirements; blend weight configurable |
| 4.3 | Advisor research-fit scorer (doc 04) | Same scoring engine applied to pasted publication text, surfaced per-advisor and rolled up to Program |
| 4.4 | Dedup detection for new Opportunities (doc 02) | Fuzzy match on org + title within 60-day window, surfaces as a merge prompt |

## Phase 5 — Outreach & Reminders

| Task | Description | Acceptance Criteria |
|---|---|---|
| 5.1 | Outreach log + follow-up cadence (doc 03) | Logging an outreach entry proposes a follow_up_due date per channel rules |
| 5.2 | Follow-up draft generation | Given outreach history, generates a draft follow-up email (never auto-sent) |
| 5.3 | LOR-by-recommender grouped view (doc 05) | Single view aggregating LORStatus across all GradApplications per recommender |
| 5.4 | Ghosted-state nudge | After 2 follow-ups + cadence window elapsed, surfaces a suggestion to mark Ghosted |

## Phase 6 — Comparison & Decision Views

| Task | Description | Acceptance Criteria |
|---|---|---|
| 6.1 | Program comparison matrix (doc 04) | Side-by-side table of shortlisted programs across all scoring criteria |
| 6.2 | Decision log UI (doc 04) | Timestamped entries attachable to any Program; visible in program detail view |
| 6.3 | Grad decision comparison view (doc 05) | Side-by-side funding/location/fit_score once multiple admits exist |
| 6.4 | Source health panel (doc 02) | For any scraped sources built in this phase or later, surfaces last-successful-run status |

## Explicit Deferral Notes

- Static-page scraping (doc 02, channel 3) is **not** a Phase 1–3 task — manual/vision ingestion covers real usage first; only build scrapers against a proven allowlist once the manual flow's pain points are clear.
- Funding/cost structured breakdown (doc 04 open question) deferred to Phase 6 or later — ship single estimate field earlier.
- APEX merge is explicitly out of scope for all phases above — tracked separately once both apps are independently stable (doc 00).

## Build Order Rationale

Phase 1 ships something immediately usable (manual tracking beats a spreadsheet) before any "smart" feature exists. Phases 2–3 add the infrastructure that makes the tool sustainable under deadline pressure rather than just a database. Phases 4–6 add intelligence and polish on top of a foundation that already works — consistent with shipping value early and iterating, rather than front-loading the hardest (scoring/automation) work before anything is usable.
