# Launchpad — Auto-Updating Cache, Speed & AI Sourcing Architecture

A design and architecture blueprint for making Launchpad's ingestion fast, eliminating duplicate LLM work through shared caching, and evolving Smart Ingest into an end-to-end **Job & Grad-Program Discovery Engine**.

---

## 1. Core Design Principle: Global Public Cache vs. Private Workspace CRM

Right now, Launchpad runs extraction per request inside [`convex/ingestion.ts`](convex/ingestion.ts) and keeps every record strictly isolated per workspace (`workspaces`, `organizations`, `opportunities`, `programs`).

To get **sub-second UX**, **high storage efficiency**, and **minimal AI credit burn**, split public discovery data from private CRM data:

| Layer | Visibility | What Lives Here | Why |
| :--- | :--- | :--- | :--- |
| **Global Public Discovery Catalog** *(proposed)* | Shared read-only across workspaces | Public ATS postings (Greenhouse/Lever/Ashby), verified public career URLs, canonical company slugs, university program catalogs & public deadlines | Extracted and normalized **once**, refreshed automatically by background crons, served in `<50ms` with **0 AI credits**. |
| **Private Workspace CRM** *(existing)* | Strictly scoped to `workspace_id` | Saved Shortlist/Pipeline items, personal Fit Scores, notes, Contacts (`persons`), Faculty outreach, SOP drafts, test scores, BYOK keys | Full multi-tenant privacy isolation (`resolveTargetWorkspace`) and one-click GDPR purge intact. |

> **Privacy Boundary:** Never put user-pasted private text, screenshots (`_storage` blobs), internal notes, or recommender details into the global cache. Global caching applies strictly to **public URLs** and **public ATS/university feeds**.

---

## 2. How to Make It Fast & Storage-Efficient

### A. L1 — Canonical URL Extraction Cache (`public_ingest_cache`)
When a user pastes a public URL into Smart Ingest:
1. Canonicalize the URL (strip tracking params like `utm_*`, `gh_src`, `ref`, trailing slashes) and hash it (`url_hash`).
2. Look up `public_ingest_cache` via index (`by_url_hash`):
   - **Cache Hit (fresh, e.g. `< 24h` old):** Return the already-extracted structured JSON immediately (`0` HTTP fetches, `0` LLM calls, `0` credits deducted — or optionally 0–1 cached fast-fill).
   - **Cache Miss / Stale:** Fetch + extract once via [`runWorkspaceAiJson`](convex/aiClient.ts), store the normalized JSON + HTTP `etag`/`last_modified` + `content_hash`, and return it.
3. Also add an **in-workspace URL duplicate check** so Launchpad warns *"Already in your Shortlist / Pipeline"* before burning a credit re-ingesting an existing role.

### B. L2 — Incremental Delta-Sync (No Repeated Re-Writes or Duplicate Blobs)
When polling external ATS boards or university pages on a Convex Cron:
- Track each external item by `(source_type, source_slug, external_id)` plus a `payload_hash` (e.g. SHA-256 of title + location + updated_at + description).
- **Unchanged hash:** Touch only `last_seen_at` (or skip write completely if checked recently) — zero wasted storage churn or LLM re-parsing.
- **New `external_id`:** Run lightweight normalization once and insert into `public_discovery_items`.
- **Missing `external_id` on next full board poll:** Flip `is_active = false` / `closed_at = now`. No more dead "ghost jobs" wasting user time.

### C. L3 — Storage & Query Speed Optimizations in Convex
- **Keep large raw HTML/JD blobs out of hot list queries:** Store normalized fields + a short `summary_snippet` + `search_tags` on the main catalog table (and/or only store full JD text when a user promotes a role into their workspace `opportunities` table, or keep full text in a companion `public_discovery_bodies` table fetched only on detail view).
- **Convex Search Indexes + Compound Filters:** Define `searchIndex("search_discovery", { searchField: "search_blob", filterFields: ["track", "is_active", "remote_type"] })` alongside compound B-tree indexes (`by_track_active_updated`). Queries stay fast even at tens of thousands of cached roles.
- **Reuse existing Academia ROR caching pattern:** [`app/api/university-catalogs/route.ts`](app/api/university-catalogs/route.ts) already caches ROR institution lookups and catalog scans via `unstable_cache`; that same pattern extends naturally into a persisted Convex `public_programs_catalog`.

---

## 3. Sourcing Engine & Aggregator Options

### Option 1 — DIY Direct ATS Harvester + Search Grounding *(Lowest Cost, Highest Signal)*
Best suited if you want full control and very low recurring infrastructure bills:
- **Public ATS JSON APIs (No browser scraping needed):**
  - **Greenhouse:** `GET https://api.greenhouse.io/v1/boards/{slug}/jobs?content=true`
  - **Ashby:** `GET https://api.ashbyhq.com/posting-api/job-board/{slug}?includeCompensation=true`
  - **Lever:** `GET https://api.lever.co/v0/postings/{slug}?mode=json`
- **Seed Registry (`tracked_sources`):** Curate company slugs (YC startups, aerospace/robotics/AI companies, research institutes like CERN/MPI/DLR, university fellowship boards) + ROR university sites.
- **JS-Rendered Fallback & Search Grounding:**
  - When a user or cron encounters Workday, custom SPAs, or unstructured department pages where raw `fetch()` returns `< 60` chars, fall back to a managed Markdown reader (**Firecrawl `/scrape`** or **Jina Reader**).
  - For queries without URLs (e.g., *"funded robotics MS/PhD labs in Germany"*), use semantic web search (**Exa**, **Tavily**, or OpenRouter web-search plugin).

### Option 2 — Unified Job Infrastructure API *(Fastest Broad Coverage)*
Best suited if you want breadth across Workday, iCIMS, SmartRecruiters, and Fortune 500 career sites without building custom parsers:
- Connect an aggregator like **TheirStack** (cross-ATS normalized jobs + tech stack + remote/salary metadata + webhooks), **Adzuna**, or **Remotive/Arbeitnow** (for remote tech).
- Consume via scheduled incremental sync or webhooks straight into Convex's `public_discovery_items`.
- **Tradeoff:** Recurring API cost scales with volume, though shared caching means Launchpad only pays once per job regardless of how many users browse it.

### Option 3 — Recommended Hybrid: Shared Warehouse + Workspace AI Harness *(Best Fit for Launchpad)*
Combine **Option 1's free ATS feeds** + **optional Option 2 / Search APIs** + **Launchpad's CRM**:

1. **Global Harvester (Background, 0 User Credits):**
   - Polls curated Greenhouse/Lever/Ashby company slugs + academic program catalogs into `public_discovery_items`.
   - Keeps link health and open/closed state updated automatically.
2. **Pre-Filter First, AI Second (Fast & Cheap):**
   - Never run an LLM across 5,000 cached roles per user.
   - Each workspace defines lightweight **Target Watchlists** (track, keywords/skills, locations, degree types, remote preference).
   - Step A (0ms, $0): Convex index + search query narrows 5,000 active cached roles down to the top ~15–25 structural matches.
   - Step B (Optional, BYOK or 1–2 credits): Run workspace AI Fit Scoring & gap analysis *only* on those top matches against the user's real profile/projects/test scores.
3. **Modern AI Harness for Edge Cases:**
   - **Link & Deadline Drift Verifier:** Before an approaching deadline, verify the live posting URL (`200 OK`, still open, deadline unchanged) and alert the user in Today/Status.
   - **Optional Browser Harness (Stagehand / Browser Use):** Run as an external worker *only* when a targeted university or career portal requires interactive pagination/dropdown clicks that static HTTP + readers cannot reach.
   - **Logged-In Chrome Bookmarklet / Extension:** One-click *"Send to Launchpad"* from already-logged-in LinkedIn, Handshake, or university applicant tabs.

---

## 4. Proposed Convex Data Model Additions (Draft)

> These are proposed additions to [`convex/schema.ts`](convex/schema.ts) for when we implement this system.

- **`tracked_sources`** — Registry of curated/requested public feeds:
  - `kind`: `"greenhouse" | "lever" | "ashby" | "university_catalog" | "aggregator"`
  - `slug_or_url`, `organization_name`, `organization_type`, `last_synced_at`, `etag`, `sync_status`, `consecutive_failures`
- **`public_discovery_items`** — Auto-updated shared catalog (0 PII):
  - `track`: `"industry" | "academia"`
  - `source_id` (`tracked_sources`), `external_id`, `canonical_url`, `url_hash`, `content_hash`
  - `title`, `organization_name`, `location`, `remote_type`, `role_or_degree_type`, `deadline_iso`, `tags`, `summary_snippet`, `search_blob`
  - `is_active`, `first_seen_at`, `last_seen_at`, `last_verified_at`
  - Indexes: `by_url_hash`, `by_source_external`, `by_track_active_seen`, plus `searchIndex` on `search_blob`.
- **`public_ingest_cache`** — Fast URL extraction memoization:
  - `url_hash`, `target_mode` (`"opportunity" | "program"`), `extracted_json`, `http_status`, `fetched_at`, `expires_at`
- **`workspace_watchlists`** — Per-workspace saved sourcing criteria (scoped + GDPR-deletable):
  - `workspace_id`, `track`, `query_text`, `keywords`, `locations`, `degree_or_opp_types`, `auto_score_top_n`, `last_digest_at`

---

## 5. Step-by-Step Implementation Plan

### Phase 1 — Instant Wins on Existing Stack (No New Paid APIs)
1. Add **Greenhouse / Lever / Ashby direct JSON detection** inside [`convex/ingestion.ts`](convex/ingestion.ts) so pasted ATS links extract cleanly with zero HTML fragility.
2. Add **`public_ingest_cache`** (canonical URL hash lookup) + **in-workspace URL dedupe warning** in `AddOpportunityDialog` / `AddProgramDialog` so repeat URLs are instant and free.
3. Add a **"Verify Link / Re-check"** action on Opportunity & Program detail pages that checks live URL status and updates freshness.

### Phase 2 — Web Reader Fallback + Auth-Wall Companion
1. Add an optional **Web Reader provider key** (e.g., **Firecrawl** or **Jina Reader**) in platform config / `workspace_ai_settings` as a fallback inside `fetchPublicUrlContent` when static `fetch()` hits JS-rendered portals (Workday, Taleo, SPA grad sites).
2. Build a lightweight **Chrome Bookmarklet / Extension** that reads the open tab's DOM on logged-in portals (LinkedIn, Handshake) and posts straight to Launchpad's extraction modal.

### Phase 3 — Shared Auto-Updating Catalog & "Discover" Tab
1. Add `tracked_sources` + `public_discovery_items` + a **Convex Cron** that incrementally syncs curated ATS boards and ROR/university catalogs using `payload_hash` delta checks.
2. Build a **Discover** view in **Industry** and **Academia** powered by Convex `searchIndex` + saved **Watchlists** with 1-click *"Add to Shortlist"* (and 1-click Contact/Faculty auto-matching against your existing CRM).

### Phase 4 — Agentic Research & Proactive Alerts
1. Plug in semantic search (**Exa** or **OpenRouter web search**) for natural-language watchlist queries not covered by static ATS slugs (e.g., newly funded labs or specific professor openings).
2. Run **Pre-Deadline Verification** (e.g. 7 days before saved deadlines) to verify portals are still open and flag requirement or date changes automatically.
