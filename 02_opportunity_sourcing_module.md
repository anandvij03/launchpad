# LAUNCHPAD — Opportunity Sourcing Module (Industry Track)

## Purpose

Get live, relevant internship/job/capstone/thesis postings into the Opportunity table with minimal friction, ranked by fit to Anderson's technical profile, without depending on scraping platforms that don't want to be scraped.

## Lesson from SWAYAM Plus

The SWAYAM Plus catalog is JS-rendered and skews away from his domain (electronics/IoT over classic aero/mechanical). The takeaway generalizes: **never build sourcing around a single platform's scrapability.** Treat scraping as a bonus path for the handful of sites with static HTML or public APIs; treat manual ingestion as the primary, always-works path.

## Sourcing Channels (v1 priority order)

1. **Manual paste** — paste a JD URL or raw text, app extracts structured fields via LLM call (title, org, deadline, requirements) and creates a draft Opportunity for review.
2. **Screenshot/PDF ingestion (vision API)** — same pattern as APEX's file ingestion. Drop a screenshot of a LinkedIn post or an emailed PDF; vision API extracts structured fields.
3. **Static-page scraping** — for known-good sources only (a maintained allowlist of company career pages with stable, non-JS HTML or public job-board APIs e.g. Greenhouse/Lever-based career pages, which expose JSON endpoints). Build this as a scheduled job that only targets the allowlist — do not attempt general-purpose scraping.
4. **Seed list import** — bulk-import the existing 86-entry curated list (combustion/DNS labs, fellowships, national labs) as starting Organization + Opportunity records, so the tool launches with a populated graph instead of empty.
5. **Professor/PI outreach** — these don't come from a "posting" at all. Manual entry: create an Opportunity of type `undergrad_thesis` or `capstone` directly from a Person record (a PI you're cold-emailing), with no JD text required.

## Fit Scoring

A 0–100 score computed per Opportunity, used purely for sorting/triage — never shown as a guarantee.

**Profile keyword set** (configurable, seeded from known background): compressible CFD, combustion, DNS, PeleLM, AMReX, turbulent reacting flows, MPI, HPC, SLURM, Python, machine learning, propulsion, aerodynamics, CFD solver development.

**Scoring approach:**
- Keyword/phrase match against `jd_text` (weighted — exact technical terms like "PeleLM" or "AMReX" weighted higher than generic terms like "engineering").
- Embedding similarity between `jd_text` and a profile summary paragraph, blended with keyword score (e.g. 50/50) to catch paraphrased requirements that don't hit exact keywords.
- Penalty for hard mismatches detected in text (e.g. JD requires a specific unrelated certification or visa status Anderson doesn't have) — flagged, not auto-scored down, since false positives are costly here.

**Output:** `fit_score` plus a short generated rationale string ("Strong match: DNS, combustion, PeleLM mentioned directly") shown next to the score so it's auditable, not a black box.

## Draft Review Flow

Every ingestion method (paste, screenshot, scrape, seed import) lands as a **draft** Opportunity, not directly into the active pipeline. Anderson reviews drafts in a single queue, accepts/edits/discards, and only accepted drafts get a DeadlineEvent created and become visible in the main board (doc 03). This keeps noisy scrape/import results from cluttering the real pipeline.

## Deduplication

Before creating a new Opportunity, check for an existing one with matching `organization_id` + similar `title` (fuzzy match) within a 60-day window. Surface as "possible duplicate — merge or create new?" rather than silently blocking, since re-postings of the same role do legitimately happen.

## UI Requirements

- **Inbox/Drafts view**: queue of pending ingested opportunities awaiting review, with fit_score and rationale visible for fast triage.
- **Quick-add**: a single text box that accepts a pasted URL or raw JD text and a separate drop zone for screenshots/PDFs.
- **Source health panel**: for scraped sources, last successful run date — surfaces silently broken scrapers instead of letting them fail invisibly.

## Open Questions for Build Phase

- Which specific career-page sources have stable Greenhouse/Lever-style JSON endpoints worth allowlisting (ISRO/DRDO labs likely don't; some aerospace primes might)? Build this list incrementally rather than guessing upfront.
- Embedding model choice depends on what's available cheaply via the agent's chosen API — Phase 1 can ship keyword-only scoring and add embeddings in Phase 4 (see doc 07).
