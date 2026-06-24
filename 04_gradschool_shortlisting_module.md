# LAUNCHPAD — Grad School Shortlisting Module (Academia Track)

## Purpose

Turn "I'm still deciding between MS and PhD, and don't have a program list yet" into a structured, criteria-driven shortlist with an auditable decision log — applying the same NPTEL-style multi-dimension evaluation already used for course selection (relevance × ease-of-scoring) to a much higher-stakes decision.

## MS vs. PhD: Separate Criteria Set(s)

These are different decisions with different fit logic, and the module should not force one scoring rubric onto both.

**PhD-specific factors:**
- Advisor research-fit (heaviest weight) — overlap between advisor's recent publications and Anderson's keyword profile (combustion, DNS, PeleLM/AMReX, turbulent reacting flows, compressible CFD)
- Funding status (assistantship/fellowship availability — PhD without funding is a red flag, not a tradeoff)
- Lab size/output (advisor's recent grad rate, group size — too-large labs risk low advisor attention)
- Program reputation in the specific subfield, not just overall ranking

**MS-specific factors:**
- Program reputation / overall ranking
- Cost and self-funding feasibility (MS is rarely funded)
- Curriculum fit (coursework relevance to CFD/combustion/aero specialization)
- Career-outcome data (where MS grads land — industry vs. PhD continuation)
- Program length and thesis vs. non-thesis track options

**Shared factors (both tracks):** location/visa feasibility, application cost/effort, deadline timing relative to other applications.

## Advisor Research-Fit Scoring

Reuses the Person entity (`role: professor_pi`, `research_areas`). Workflow:

1. Add a candidate advisor as a Person linked to a Program.
2. Paste recent publication titles/abstracts (manual paste or vision-API from a lab website screenshot — same ingestion pattern as doc 02).
3. Score computed the same way as Opportunity fit_score (doc 02): keyword + embedding match against Anderson's profile, with a rationale string.
4. Score surfaces on the Program record as `fit_score`, with per-advisor breakdown visible (a program might have one strong-fit advisor and two weak-fit ones — average score alone would hide that).

## Shortlist Tiers

Programs are tagged `reach` / `match` / `safety` — a manual classification informed by, but not dictated by, the fit_score (numbers don't capture admit-rate reality; this stays a human judgment call with the score as input).

## Decision Log

Every Program carries a `decision_log`: timestamped entries recording why it was added, why a tier changed, or why it was dropped. Purpose: avoid re-litigating "wait, why did I rule out this program" six months later, and to build a reusable record of actual decision criteria for future reference (e.g. when advising juniors, or revisiting if a PhD application cycle needs a second round).

```
DecisionLogEntry {
  date: date
  action: "added" | "tier_changed" | "dropped" | "note"
  reason: text
}
```

## Comparison Matrix View

A table view across all shortlisted Programs: columns = the criteria above, rows = programs, with fit_score and tier visible — built for side-by-side comparison sessions, not just individual program pages.

## Workflow: From Undecided to Shortlist

1. **Seed phase**: bulk-add candidate programs/labs from existing research (the same instinct that produced the 86-entry internship/fellowship list applies here — start broad).
2. **Score phase**: attach advisors, paste publication data, get fit scores.
3. **Tier phase**: assign reach/match/safety tags, log reasoning.
4. **Narrow phase**: comparison matrix to cut down to a final application list (typically 6–10 programs is a sane target — the module doesn't enforce a number, but the comparison view should make over-broad lists visually obvious).

## Open Questions for Build Phase

- Whether MS and PhD get fully separate UI views/tabs or a shared view with a track filter — lean toward shared view + filter to avoid duplicating the comparison matrix UI twice.
- Whether to track funding/cost estimates as a single number or a structured breakdown (tuition, stipend, cost of living) — defer to Phase 3+ (doc 07), ship a single estimate field first.
