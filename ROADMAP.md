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

- [ ] **Dependency & Vulnerability Sweep**
  - Audit `launchpad/package.json` & `package-lock.json` (`npm audit`), review outdated packages (`next`, `react`, `convex`, `@workos-inc/authkit-nextjs`, etc.), and remediate high/critical advisories.
- [ ] **Local & Production End-to-End Verification**
  - Sync Convex schema & functions (`npx convex dev --once` / `npx convex deploy`).
  - Verify `npm run build` in a networked environment.
  - Test Google/GitHub OAuth sign-in on Windows (`$env:NODE_OPTIONS="--use-system-ca"`), clickwrap consent, JSON data export, and account deletion on a test account.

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
