# LAUNCHPAD — Overview & Vision

## Problem Statement

Anderson is approaching his 8th semester with two parallel, time-pressured decision pipelines:

1. **Industry Track** — Find and land an 8th-semester internship, job, capstone, or undergrad thesis placement in industry (or an industry-adjacent lab). This requires sourcing live opportunities, evaluating fit against a technical profile (compressible CFD, combustion DNS via PeleLM/AMReX, turbulent reacting flows, MPI/HPC, ML), and managing outreach/applications to closure.

2. **Academia Track** — Build and execute a grad school (MS/PhD) selection and application pipeline: shortlist programs and advisors, track requirements and deadlines, prepare materials (SOP, LORs, test scores), and manage the application-to-decision lifecycle.

These are not actually independent. The same person who could supervise a thesis at a German aerospace lab could also be a PhD advisor target two years from now. The same deadline-pressure psychology (sigmoid urgency, momentum loss) that governs job applications governs grad apps. Building two siloed tools means duplicating contact management, document versioning, and deadline tracking — and losing the compounding value of one growing contact graph.

**LAUNCHPAD is a single app with two tracks sharing one spine: contacts, documents, deadlines, and a decision log.**

## Design Principles (carried over from APEX)

- **Spec-first.** This document set is the source of truth. Agents (Antigravity/Gemini CLI) implement against iteration scope tables, one task at a time — not against vibes.
- **Standalone now, mergeable later.** LAUNCHPAD does not depend on APEX. Its data model is deliberately APEX-shaped (same entity philosophy: people, deadlines, urgency scoring, documents) so that a later merge is a schema migration, not a rewrite.
- **Real pain, not theoretical features.** Every module maps to something Anderson has already done manually: the 86-entry internship/fellowship list, the DLR FPTF multi-channel outreach, NPTEL course evaluation against ease-of-scoring, SWAYAM Plus's JS-rendering wall. Build for the workflow that already exists, don't invent a new one.
- **Two tracks, one spine.** Industry and Academia are distinct modules with distinct entities (Opportunity vs. Program) but share Person, Document, Deadline, and the urgency engine.
- **Manual-first sourcing, automation where cheap.** Scraping JS-heavy auth-walled platforms (the SWAYAM Plus problem) is a known dead end. Sourcing should default to fast manual ingestion (paste text, drop a screenshot, vision-API parse a PDF) with scraping only where a static/API path genuinely exists.

## High-Level Architecture

```
                        ┌─────────────────────────┐
                        │   Shared Infrastructure   │
                        │ ─────────────────────── │
                        │  Person (contacts)        │
                        │  Document (versioned)     │
                        │  DeadlineEvent + urgency   │
                        │  Google Calendar sync      │
                        │  Vision-API ingestion      │
                        └───────────┬───────────────┘
                       ┌────────────┴────────────┐
              ┌────────▼────────┐       ┌────────▼─────────┐
              │  Industry Track  │       │  Academia Track   │
              │ ──────────────  │       │ ───────────────── │
              │  Opportunity     │       │  Program           │
              │  Application     │       │  Advisor           │
              │  Outreach log    │       │  GradApplication    │
              │  Fit scoring     │       │  Shortlist tiers    │
              │                  │       │  Test prep tracker  │
              └──────────────────┘       └─────────────────────┘
```

## Tech Stack (consistent with APEX/xFOLIO precedent)

- **Frontend/Backend:** Next.js + Convex (real-time DB, matches xFOLIO/APEX precedent)
- **Auth:** Clerk
- **Calendar:** Google Calendar API, two-way sync, color-coded by track
- **Ingestion:** Vision API for screenshots/PDFs of postings, emails, score reports (same pattern as APEX file ingestion)
- **Hosting:** Vercel (matches xFOLIO precedent)

## Document Set

| # | Document | Covers |
|---|----------|--------|
| 00 | Overview & Vision (this doc) | Problem, principles, architecture |
| 01 | Data Model | All entities, fields, relationships |
| 02 | Opportunity Sourcing Module | Industry track — finding postings |
| 03 | Application Tracking Module | Industry track — pipeline/CRM |
| 04 | Grad School Shortlisting Module | Academia track — program/advisor selection |
| 05 | Application Pipeline & Prep Module | Academia track — execution |
| 06 | Shared Infrastructure | Contacts, documents, deadlines, calendar |
| 07 | Iteration Scope & Build Plan | Phased task tables for agent implementation |

## Non-Goals (v1)

- No automated emailing/outreach sending — drafting assistance only, human sends.
- No portal password storage — usernames/portal links only, with an explicit security note.
- No multi-user/collaboration features — single-user tool.
- No predictive admission-chance modeling — fit scoring is a sorting aid, not a probability claim.
