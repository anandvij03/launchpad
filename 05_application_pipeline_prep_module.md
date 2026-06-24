# LAUNCHPAD — Application Pipeline & Prep Module (Academia Track)

## Purpose

Once a Program is shortlisted (doc 04), execute the application: tests, SOP, LORs, required docs, submission, and decision tracking — without losing track of which of N programs needs what, by when.

## GradApplication Pipeline States

```
Shortlisted → Requirements Mapped → Test Prep In Progress
   → SOP Drafting → LORs Requested → Materials Complete
   → Submitted → Interview/Additional Materials Requested
   → Decision Received
```

`Decision Received` resolves to one of: `admit_funded`, `admit_unfunded`, `waitlist`, `reject` (see data model).

## Required Docs Checklist

Auto-populated per Program from a configurable template (transcripts, CV, SOP, LORs ×3, test scores, financial documents for visa purposes, application fee). Anderson can edit per-program since requirements genuinely vary (some programs skip GRE, some want a research statement separate from the SOP, etc.). Checklist items have a `done` boolean and optional `notes`.

## Test Prep Tracker

For GRE/TOEFL/IELTS (per Program's `test_scores_required`):

- Single TestPrep record per test type (not per program — a GRE score serves every program that needs one).
- `practice_log`: dated entries with practice score + notes, so progress is visible over time, not just a single target number.
- Urgency scoring (shared engine, doc 06) treats `target_date` like any other deadline, with the same momentum-penalty logic as APEX's academic domain — a study plan that goes 10 days without a logged practice entry should visibly escalate in urgency, not silently slip.

## SOP Management

This is the highest-leverage prep artifact and the one most prone to inconsistent quality across N versions, so it gets dedicated structure:

- **Master template**: one `Document` with `target_type: master_template` — the core narrative (background, research interests, why this path) that's genuinely reusable.
- **Per-program versions**: each Program's `sop_document_id` points to a version with a `diff_summary` describing what was customized (why-this-program paragraph, specific advisor mentions, program-specific fit points) relative to the master.
- This makes it fast to audit: "did I actually customize this one, or did I just swap the university name" — a real failure mode worth designing against.

## LOR Tracking

Three `LORStatus` entries per GradApplication, each linked to a recommender Person:

- States: `not_requested → requested → in_progress → submitted`
- `reminder_at` drives a polite, manually-sent nudge (drafting assistance available, never auto-sent — consistent with doc 00 non-goals) to recommenders who haven't moved state in a while.
- Cross-application visibility: a single recommender writing for 8 programs should be visible as one workload, not 8 disconnected reminders — a "by recommender" view groups LORStatus entries by `recommender_id` across all GradApplications.

## Portal & Submission Tracking

- Per-program portal URL and username stored on the Program or GradApplication record.
- **Explicit non-goal**: no password storage. A note field can hold "password manager: [reference]" but the app does not become a credentials store — security surface kept minimal.
- `submitted_at` timestamp marks the transition out of active prep into "waiting" — at which point urgency scoring for that GradApplication drops to a low baseline (nothing left to do) until a decision or interview request arrives.

## Decision Tracking & Funding Comparison

- On `Decision Received`, capture outcome + `funding_offer_notes`.
- A dedicated **decision comparison view** once multiple admits are in: side-by-side funding, location, advisor fit_score, program tier — the moment all the earlier shortlisting work pays off in an actual choice.

## Iteration Notes

This module depends on doc 04 (Program/advisor data) existing first, and shares the urgency engine and document versioning from doc 06. Build order: requirements checklist + pipeline states first (Phase 2), SOP versioning and LOR-by-recommender view next (Phase 3), decision comparison view last (Phase 6) since it's only useful once real decisions start arriving.
