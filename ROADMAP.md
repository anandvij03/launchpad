# Launchpad — Roadmap & Compliance Tracker

A living checklist tracking branding, legal compliance, security hardening, and upcoming product features.

---

## Completed

- [x] **Unified Brand Logo & Minimal UI**
  - Generated centered transparent PNG assets (`public/launchpad-logo.png`, `app/icon.png`, `app/apple-icon.png`) and removed the legacy `app/icon.svg`.
  - Created `components/brand/BrandLogo.tsx` and applied it across `Sidebar`, `PublicLandingView`, `AuthWelcomePage`, `LegalPageShell`, and `PortalShell`.
- [x] **Multi-Tenant Identity Cleanup**
  - Removed hardcoded personal fallbacks (`Anand Vij`) from Settings, Recommender Portal, Email Draft Modal, and Status Dashboard placeholders.
- [x] **Legal Policies & In-App Surface**
  - Updated `app/privacy/page.tsx` and `app/terms/page.tsx` (18+ age requirement, Google API Services Limited Use Policy, OpenRouter ZDR disclosures, cookies/localStorage disclosures, AI & deadline disclaimers, liability cap, indemnification, governing law, `technespark@gmail.com` contact).
  - Added `Privacy` and `Terms` links to `Sidebar`, `PortalShell`, `PublicLandingView`, and `AuthWelcomePage`.
- [x] **Enforceable Clickwrap Consent**
  - Added dual required consent checkboxes on `/sign-up` (`AuthCard.tsx`) gating Email & OAuth sign-ups.
  - Added a one-time `MainWorkspaceGate` policy acceptance modal for first-time workspaces created via `/sign-in` OAuth, storing acceptance timestamp & policy version in `workspaces`.
- [x] **Self-Serve Data Export & Account Deletion (GDPR Art. 17 & 20)**
  - Added `exportWorkspaceData` and cascading `deleteOwnedWorkspace` across all 14 workspace-scoped Convex tables + `_storage` blobs (`convex/workspaces.ts`).
  - Added `POST /api/account/delete` to delete the WorkOS user and clear session cookies.
  - Added **Settings → Data Ownership & Privacy** (`DataPrivacySection.tsx`).
- [x] **AI & Font Privacy Hardening**
  - Consolidated OpenRouter calls in `convex/ai.ts` with `provider: { data_collection: "deny", zdr: true }` and added inline AI disclaimers across SOP Studio, Faculty Rail, Opportunity Detail, and Linked Contacts.
  - Self-hosted `Inter` via `next/font/google` (eliminating runtime Google Fonts CDN requests).
- [x] **Public Homepage & Auth Modal + Security Headers**
  - Made `/` public (`PublicLandingView.tsx`) with an in-page Sign In / Create Account modal (`AuthCard.tsx`) so Google OAuth reviewers see a public homepage rather than a login redirect.
  - Marked `Vision Extract` in `AddOpportunityDialog.tsx` as **Coming Soon** (no mock uploads).
  - Added security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) and `Referrer-Policy: no-referrer` on `/portal/:path*` in `next.config.mjs`.

---

## Up Next

- [x] **Dependency & Toolchain Upgrades**
  - Upgraded to `next` 16.5.1, `react` / `react-dom` 19.3.1, `tailwindcss` + `@tailwindcss/postcss` 4.3.5, `typescript` 5.9.3, and `convex` 1.51.2 with clean builds.
- [x] **Security Hardening Fixes #1–#5 (`FIXES.md`)**
  - Completed WorkOS subject ownership + verified single-use invite redemption (#1), private SHA-256 recommender portal tokens & viewer field lists (#2), server-recorded upload grants + destination validation + global shared blob deletion (#3), unowned-row denial + cross-workspace link validation + provenance-checked migrations (#4), and explicit per-recommender/per-version sharing via revocable `GET /portal/document` (#5), all backed by `tests/workspaceAccess.test.mjs` and `tests/fixes3to5.test.mjs`.
- [x] **Speed, Query & UX Improvements**
  - Consolidated `TodayDashboard` from 5 live Convex queries down to `systemMap.getSystemMapData`, batched `Map` joins across backend list queries, avoided no-op cron writes in `deadline_events.recomputeUrgencyScores`, eliminated React Compiler lint warnings, and replaced native `alert()` / `confirm()` dialogs with accessible UI toasts & confirmation modals (`components/ui/feedback.tsx`).

---

## Up Next

- [x] **Security Checklist (`FIXES.md` Items #6–#12)**
  - Shareable allowlisted export + JSON preview (#6), archive schema/origin/redirect/byte/hash validation + staged blob cleanup (#7), resumable subject-bound account deletion jobs (#8), sealed-cookie verification resend cooldowns (#9), AI concurrency/budget/output validation + sanitized logging (#10), bounded catalog & subject crawl concurrency (#11), and read-only CI / SHA-pinned promotion without branch code execution (#12), backed by `tests/fixes6to12.test.mjs`.
- [ ] **Local & Production End-to-End Verification**
  - Sync Convex schema & functions (`npx convex deploy` for production) and verify upload tickets + revocable `/portal/document` links end-to-end in deployment.
  - Note: after rollout, retire legacy unrevoked direct Convex storage URLs distributed before Fix #5.

---

## Future / Post-Launch Backlog

- [ ] **Google OAuth Consent Screen Verification (Production)**
  - Upload `public/launchpad-logo.png` to Google Cloud Console OAuth Consent Screen.
  - Verify production domain in Google Search Console and link `/`, `/privacy`, and `/terms`.
  - Confirm `technespark@gmail.com` (or custom domain `NEXT_PUBLIC_CONTACT_EMAIL`) is actively monitored.
- [x] **Real Vision & Smart-Paste Ingestion (`convex/ingestion.ts`)**
  - Implemented `extractOpportunityFromInput`, `extractProgramFromInput`, and `processImage` via OpenRouter ZDR (`openai/gpt-4o-mini`), plus `upsertOpportunity` CSV dedupe in `convex/data_import.ts`.
  - Temporary `_storage` screenshots are deleted immediately inside a `finally` block after extraction, and Privacy Policy Section 4 updated.
- [ ] **Google Calendar Two-Way Sync (`06_shared_infrastructure.md`)**
  - Implement track color-coded `DeadlineEvent` sync.
  - Update `/privacy` and submit Google Calendar scope verification before requesting calendar permissions in production.
- [ ] **Trademark & Brand Clearance**
  - Conduct trademark clearance checks (Classes 9 & 42) before broader commercial marketing.
- [ ] **Automated Test Suite**
  - Add Playwright/Vitest coverage for auth redirects, workspace isolation, recommender portal token scoping, and account deletion.
