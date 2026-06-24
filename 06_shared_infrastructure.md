# LAUNCHPAD — Shared Infrastructure

## Purpose

The spine both tracks sit on: contacts, documents, deadlines/urgency, calendar sync, and ingestion. Building this once, well, is what justifies a unified app over two separate tools.

## Unified Contact Graph (Person + Organization)

A single Person table serves recruiters, PIs, alumni, and recommenders (see doc 01). Practical implications:

- A PI cold-emailed for an undergrad thesis (Industry track) and later approached as a PhD advisor target (Academia track) is **one record**, not two — `linked_opportunity_ids` and `linked_program_ids` can both populate on the same Person.
- The contact's `relationship_type` and `last_contacted_at` are shared signals — useful when deciding how warm an ask can be regardless of which track prompted it.
- A "Contacts" view, filterable by role and track, gives a single place to see the full outreach graph rather than reconstructing it from two separate pipelines.

## Document Repository

- Versioned per `target_type` + `target_id` (doc 01). CVs, cover letters, SOPs, transcripts.
- A `master_template` document type (no target_id) supports the reuse pattern described in doc 05 — clone-and-diff rather than write-from-scratch each time.
- File storage: Convex file storage or equivalent, with `file_url` pointing to the stored asset; actual document editing happens externally (Google Docs, etc.) — LAUNCHPAD tracks versions and links, it is not a text editor.

## Deadline Engine & Urgency Scoring

Single sigmoid-based urgency model, carried over conceptually from APEX:

```
urgency_score = sigmoid(k * (deadline_pressure)) * stage_weight * (1 + momentum_penalty)
```

- `deadline_pressure`: a function of days-remaining, steepening as the deadline approaches (same sigmoid shape APEX uses, not a linear countdown — psychologically, urgency doesn't feel linear).
- `stage_weight`: per-track stage multipliers (e.g. `Interview Scheduled` has a higher floor than `Researching`, regardless of days-out — see doc 03).
- `momentum_penalty`: increases if an entity has gone N days without any logged activity (document update, status change, practice log entry) — directly reuses APEX's momentum/avoidance penalty concept, since the underlying human failure mode (avoidance under pressure) is the same whether the deadline is a course assignment or a grad app.
- Every `DeadlineEvent` carries a `track` field (`industry` / `academia`) purely for calendar color-coding and dashboard grouping — the scoring math itself is track-agnostic.

## "Today" Dashboard

Cross-cutting view, single sorted list by urgency_score, across both tracks: overdue follow-ups, approaching application deadlines, test prep that's gone stale, LOR reminders due. This is the daily-use entry point — everything else is for deeper sessions (sourcing review, shortlist comparison), this is the "what do I touch today" screen.

## Google Calendar Sync

- Two-way sync of `DeadlineEvent` records.
- Color-coded by `track`: industry = blue, academia = green (configurable).
- Same integration pattern as APEX — reuse rather than rebuild if APEX's calendar sync code is mergeable later (see doc 00, "mergeable later" principle).

## Vision-API Ingestion

Single shared ingestion service used by:
- Opportunity sourcing (doc 02) — screenshots/PDFs of postings
- Advisor research-fit (doc 04) — screenshots of publication lists
- Test score reports (TestPrep practice_log, doc 05) — score report PDFs

One ingestion pipeline, multiple entry points in the UI, rather than three separate implementations.

## Notification/Reminder Engine

- Surfaces in-app via the "Today" dashboard as the primary channel (v1).
- Optional: piggyback on Google Calendar's native reminder system for deadline events, since the calendar sync already exists — avoids building a separate notification delivery system in v1.

## What Explicitly Does NOT Live Here

- No automated outreach sending (doc 00 non-goal) — drafting only.
- No credential/password storage (doc 05) — links and usernames only.
- No collaboration/multi-user layer — single-user tool, no sharing/permissions model needed.
