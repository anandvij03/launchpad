# LAUNCHPAD — Application Tracking Module (Industry Track)

## Purpose

Once an Opportunity is accepted from the sourcing queue, it needs a managed lifecycle: outreach, follow-up cadence, interview scheduling, and outcome — without anything quietly going stale.

## Pipeline States

```
Identified → Researching → Preparing Materials → Applied/Outreach Sent
   → Awaiting Response → Interview Scheduled → Interview Complete
   → Offer / Rejected / Withdrawn / Ghosted
```

- `Ghosted` is a distinct terminal state from `Rejected` — no response after the follow-up cadence is exhausted (see below). This matters for honest record-keeping and for not re-pinging dead leads.
- States are linear but not strictly forced — a user can move an application backward (e.g. Interview Scheduled → Researching if it's rescheduled to a much later round requiring re-prep) without the app blocking the edit.

## Views

- **Kanban board** (default): columns = pipeline states, cards = Applications, card shows org name, role title, fit_score, days-to-deadline.
- **Table view**: sortable/filterable by status, deadline, fit_score, organization — for bulk triage sessions.
- **Calendar view**: deadlines and interview dates plotted, synced to Google Calendar (see doc 06).

## Outreach & Follow-Up Cadence

Each Application carries an `outreach_log` (see data model). Rules:

- After an outreach entry with no response, app proposes a `follow_up_due` date: **+7 days** for cold emails, **+4 days** for warm intros, configurable per entry.
- Maximum **2 follow-ups** before the app suggests (not auto-sets) marking the application `Ghosted` — this is a nudge, Anderson confirms the transition.
- Drafting assistance: app can generate a follow-up email draft from the original outreach + elapsed time, but **never sends automatically** (non-goal, see doc 00).

## Urgency Scoring (shared engine, see doc 06)

Each Application's deadline (or, for rolling/no-deadline roles, the follow_up_due date) feeds the shared sigmoid urgency engine. Two additional factors specific to this track:

- **Momentum penalty**: an Application sitting in `Preparing Materials` for >5 days without a document update gets a momentum-loss boost to its urgency score — same psychological pattern as APEX's momentum/avoidance penalties for academic deadlines.
- **Pipeline-stage weight**: `Interview Scheduled` applications get a flat urgency floor regardless of days-out, since interview prep can't be left to the last 48 hours.

## Document Attachment

Each Application links to one or more Document records (CV version, cover letter) via `document_ids`. The UI should make it trivial to clone the most recent CV/cover-letter version as a starting point for a new application rather than starting blank — most applications are 90% reused content with targeted edits.

## Dashboard Widget: "Today"

A cross-cutting view (lives in shared infrastructure, doc 06, but primarily populated by this module in practice): everything with urgency above a threshold today — overdue follow-ups, approaching deadlines, upcoming interviews — across both tracks, single sorted list.

## Iteration Notes

This module is the highest-frequency-touch part of the Industry track and should ship early (see doc 07, Phase 1–2) even before fit-scoring is fully built — a working Kanban + deadline tracker with manually-entered Opportunities is already a major upgrade over the status quo.
