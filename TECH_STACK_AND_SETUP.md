# LAUNCHPAD

A two-track personal & collaborative CRM for managing **graduate school applications** (MS/PhD shortlists, SOP Studio, test prep, scholarships, recommender portals) alongside **industry job / internship pipelines**, built with **Next.js**, **Convex**, and **WorkOS AuthKit**.

---

## Tech Stack at a Glance

| Layer | Technology | Why it's here |
| :--- | :--- | :--- |
| **Frontend Framework** | **Next.js 15** (`next ^15.5.29`, App Router) + **React 19** (`^19.3.1`) | File-based routing, route middleware, server/client boundaries, and fast production builds on Vercel. |
| **Language** | **TypeScript** (`^5`) | End-to-end static typing from Convex database schemas up through React UI components. |
| **Styling & UI** | **Tailwind CSS** (`^3.4.1`), **Radix UI Select** (`^2.3.1`), **Lucide Icons** (`^0.511.0`), **class-variance-authority** | Custom dark theme (`dark` class in `app/layout.tsx`) with dedicated Academia and Industry track accents. |
| **Drag & Drop** | **@dnd-kit** (`core ^6.3.1`, `sortable ^10.0.0`) | Interactive Kanban boards for **Industry Track** (`Jobs & Internships`) and **Academia** pipelines. |
| **Backend & Database** | **Convex** (`^1.24.5`) | Real-time reactive database, serverless queries/mutations/actions, scheduled cron jobs (`convex/crons.ts`), and file storage (`documents`). |
| **Authentication** | **WorkOS AuthKit** (`@workos-inc/authkit-nextjs ^4.6.4`) | Handles Email + Password, Magic Link / email codes, password resets, and OAuth (Google/GitHub) without requiring a custom domain. |
| **AI Features** | **OpenRouter API** (`openai/gpt-4o-mini` in `convex/ai.ts`) | Candidate-opportunity fit scoring, SOP outline generation, essay critique, and faculty alignment suggestions. |
| **Data Utilities** | **PapaParse** (`^5.7.1`), **date-fns** (`^4.1.0`) | CSV/bulk program import in Settings and local-timezone-safe date formatting. |
| **Hosting & CI/CD** | **Vercel** + **GitHub Actions** | `dev` branch deploys to Preview; merging `dev` → `main` (or clicking **Promote Dev to Production**) deploys Convex + Next.js to Production. |

---

## How Auth & Multi-Tenancy Work

Launchpad separates **who you are** (WorkOS AuthKit) from **what you can access** (Convex):

1. **Login (`WorkOS AuthKit`):**
   - Users sign in via Password, Magic Link / Email Code, or OAuth through `/sign-in` or `/sign-up` (handled via WorkOS AuthKit and `/callback`).
   - Next.js middleware (`middleware.ts`) protects all app routes while leaving `/sign-in`, `/sign-up`, `/callback`, `/error`, and `/portal/recommender/[token]` public.
   - `ConvexClientProvider.tsx` passes the WorkOS JWT to Convex via `ConvexProviderWithAuth`.
   - Convex verifies the JWT using `convex/auth.config.ts` and your `WORKOS_CLIENT_ID`.
2. **Workspaces & Whitelists (`convex/workspaces.ts` & `convex/authHelpers.ts`):**
   - Anyone can sign up and immediately get their own blank personal workspace (`ensurePersonalWorkspace`).
   - Workspace owners can whitelist collaborator emails in **Settings → Workspace Access & Whitelist** with two roles:
     - **Viewer (`viewer`)**: Read-only access across that workspace's data.
     - **Editor (`editor`)**: Read and write access.
   - All 14 data tables (`organizations`, `persons`, `opportunities`, `applications`, `programs`, `grad_applications`, `documents`, `deadline_events`, `test_preps`, `notes`, `userSettings`, `scholarships`, `recommender_messages`, `essay_drafts`) are scoped by `workspace_id` and indexed via `by_workspace`.
3. **Public Recommender Portal (`/portal/recommender/[token]`):**
   - Recommenders do **not** need an account. They use a revocable per-recommender `rec_...` link that is strictly scoped in `convex/recommenderPortal.ts` to that applicant's workspace.

---

## Project Structure

```text
launchpad/
├── app/
│   ├── (main)/                   # Authenticated app shell (Sidebar + WorkspaceProvider)
│   │   ├── page.tsx              # Today dashboard & timeline
│   │   ├── industry/             # Industry applications shortlist, Kanban pipeline, Sankey & details
│   │   ├── academia/             # Grad programs, comparison, tests, LORs, scholarships, SOP studio
│   │   ├── contacts/             # Network & faculty/recruiter contacts
│   │   ├── documents/            # Uploaded PDFs, CVs, and master SOP drafts
│   │   ├── notes/                # Track-linked decision & progress logs
│   │   ├── settings/             # AI profile, Salient export, CSV import, Workspace Whitelist
│   │   └── status/               # Unified submitted-applications status hub
│   ├── portal/recommender/[token]/ # Public token-gated recommender portal
│   ├── api/auth/login/route.ts   # Starts WorkOS AuthKit sign-in / sign-up PKCE flow
│   ├── callback/route.ts         # WorkOS OAuth/AuthKit callback handler
│   ├── sign-in/page.tsx          # Dark Launchpad sign-in welcome UI
│   └── sign-up/page.tsx          # Dark Launchpad create-account welcome UI
├── components/                   # Feature UI, shadcn-style primitives, and providers
├── convex/                       # Schema, queries, mutations, AI actions, crons, migrations
├── lib/                          # Utilities (`lib/utils.ts`), WorkOS redirect helper, hooks
├── .github/workflows/
│   ├── ci.yml                    # Runs tsc, ESLint, and Next.js build on `dev` & `main`
│   └── promote.yml               # Opens (and optionally merges) a verified `dev` -> `main` PR
├── .env.example                  # Template of required environment variables
└── middleware.ts                 # Route protection via WorkOS AuthKit
```

---

## Local Development Setup

### Prerequisites
- **Node.js 22+** and **npm**
- A **Convex** project (`npx convex dev`)
- A **WorkOS** project (free Staging + Production environments)
- *(Optional)* An **OpenRouter** API key for AI Fit Scoring & SOP Studio AI tools

### 1. Install dependencies
```powershell
cd launchpad
npm install
```

### 2. Configure WorkOS Dashboard (Staging for local & preview)
1. In **WorkOS Dashboard → Staging**:
   - Under **Authentication → Methods**, enable **Email + Password**, **Magic Auth**, and any OAuth providers (**Google**, **GitHub**, etc.).
   - Under **Redirects**, add:
     - `http://localhost:3000/callback`
     - `https://*.vercel.app/callback` *(allows Vercel Preview builds to sign in dynamically)*
   - Set **Sign-out redirect** to `http://localhost:3000/` (or your app URL).
   - Under **Authentication → Sessions → JWT Template**, include the standard email claim and its boolean verification status for workspace invitations. Use the unquoted WorkOS expression for the boolean. [WorkOS JWT templates](https://workos.com/docs/authkit/jwt-templates)
     ```text
     {
       "email": "{{ user.email }}",
       "email_verified": {{ user.email_verified }},
       "name": "{{ user.first_name }} {{ user.last_name }}"
     }
     ```
2. Copy your Staging **Client ID** (`client_...`) and **API Key** (`sk_test_...`).

### 3. Set environment variables
1. Copy `.env.example` to `.env.local` and fill in:
   - `WORKOS_CLIENT_ID` (Staging)
   - `WORKOS_API_KEY` (Staging)
   - `WORKOS_COOKIE_PASSWORD` (any random 32+ character secret string)
   - `NEXT_PUBLIC_WORKOS_REDIRECT_URI=http://localhost:3000/callback`
2. In your **Convex Dev** deployment (**Dashboard → Settings → Environment Variables** or CLI), set:
   - `WORKOS_CLIENT_ID` = your WorkOS **Staging** `client_...` ID
   - `OPENROUTER_API_KEY` = your OpenRouter key *(optional, for AI actions)*

### 4. Start Convex and Next.js locally
> **Windows note:** If Node fails TLS certificate verification against Convex or WorkOS (`UNABLE_TO_VERIFY_LEAF_SIGNATURE` / `fetch failed`), set `$env:NODE_OPTIONS="--use-system-ca"` in your PowerShell session first.

Terminal 1 (Convex Dev sync):
```powershell
$env:NODE_OPTIONS="--use-system-ca"
npx convex dev
```

Terminal 2 (Next.js frontend):
```powershell
$env:NODE_OPTIONS="--use-system-ca"
npm run dev
```

Open `http://localhost:3000` and sign in.

### Migrating Legacy Single-User Records (If Upgrading an Existing DB)
If your database has records created before multi-tenancy (`workspace_id` missing), sign in once so your personal workspace is created, then run:
```powershell
$env:NODE_OPTIONS="--use-system-ca"
npx convex run migrations:assignLegacyData '{\"ownerEmail\":\"you@example.com\"}'
```

---

## Dev → Production CI/CD Workflow

Launchpad uses a **two-branch, one-codebase** setup:

| Branch | Environment | Auth Keys | Convex Backend |
| :--- | :--- | :--- | :--- |
| **`dev`** | Local + Vercel **Preview** | WorkOS **Staging** | Convex **Dev** (local) / **Preview** (Vercel) |
| **`main`** | Vercel **Production** | WorkOS **Production** | Convex **Production** |

### One-Time Cloud Setup
1. **WorkOS Production:** Claim your free `*.authkit.app` domain, enable your auth methods, configure the JWT template (`email`, `name`, and the boolean `email_verified` from the WorkOS user's verified-email state), and set your Production Redirect URI (`https://<your-prod-url>/callback`) + Sign-out URI (`https://<your-prod-url>/`).
2. **Convex Dashboard & CLI:**
   - **Production deployment (`calm-hound-626`):** Set `WORKOS_CLIENT_ID` (WorkOS Production ID) and `OPENROUTER_API_KEY` (if used), and push schema/functions via `npx convex deploy`.
   - **Dev deployment:** Set `WORKOS_CLIENT_ID` (WorkOS Staging ID) and `OPENROUTER_API_KEY` (if used), and push via `npx convex dev --once`.
3. **Vercel Project Settings (default `npm run build`):**
   - **Preview scope (`dev` branch):** `NEXT_PUBLIC_CONVEX_URL` (Convex Dev URL), Staging `WORKOS_CLIENT_ID` & `WORKOS_API_KEY`, `WORKOS_COOKIE_PASSWORD`.
   - **Production scope (`main` branch):** `NEXT_PUBLIC_CONVEX_URL` (Convex Production URL), Production `WORKOS_CLIENT_ID` & `WORKOS_API_KEY`, `WORKOS_COOKIE_PASSWORD`, `NEXT_PUBLIC_WORKOS_REDIRECT_URI=https://<your-prod-url>/callback`.

### Day-to-Day Shipping
1. Develop and commit on **`dev`**. Pushing `dev` triggers GitHub Actions CI + a live Vercel Preview deployment.
2. When ready to release, open **GitHub → Actions → Promote Dev to Production → Run workflow** (or open a `dev → main` PR). This verifies TypeScript, ESLint, and Next.js build, opens a `dev → main` Pull Request (or merges immediately if `auto_merge` is checked), and triggers Vercel to deploy Production.
