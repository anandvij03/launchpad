<div align="center">
  <img src="public/launchpad-logo.png" alt="Launchpad Logo" width="76" />
  <h1>LAUNCHPAD</h1>
  <p><strong>Two-Track Career &amp; Graduate Admissions CRM</strong></p>
  <p>
    Unify MS/PhD shortlists, Statements of Purpose, recommender portals, and industry job &amp; internship pipelines inside one private, real-time workspace.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=next.js" alt="Next.js 15" />
    <img src="https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5" />
    <img src="https://img.shields.io/badge/Convex-Real--Time_DB-EE342F?style=flat-square" alt="Convex" />
    <img src="https://img.shields.io/badge/WorkOS-AuthKit-6363F1?style=flat-square" alt="WorkOS AuthKit" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  </p>

  <p>
    <a href="#why-launchpad">Why Launchpad</a> ·
    <a href="#core-features">Core Features</a> ·
    <a href="#architecture">Architecture</a> ·
    <a href="#quick-start">Quick Start</a> ·
    <a href="./TECH_STACK_AND_SETUP.md">Setup &amp; CI/CD Guide</a>
  </p>
</div>

---

## Why Launchpad?

Applying to **graduate programs** and **industry roles** at the same time usually collapses into fragmented spreadsheets, buried recruiter emails, duplicated essay docs, and missed recommender deadlines.

**Launchpad** replaces that sprawl with one purpose-built mission control where every deadline, essay draft, test cutoff, referral contact, and recommender link stays structured and cross-linked across both tracks—inside your own isolated workspace.

---

## Core Features

### Dual-Track Mission Control

| Academia Track (`MS / PhD`) | Industry Track (`Jobs & Internships`) |
| :--- | :--- |
| **University Shortlists & Tiers:** Organize Reach / Match / Safety targets with bulk CSV import and side-by-side comparison. | **Opportunity Drafts & Shortlists:** Capture roles, deadlines, job descriptions, and priority rankings before moving to active applications. |
| **Academia Kanban Pipeline:** Track every program from shortlisting and checklist mapping through submission and admission outcomes. | **Industry Pipeline Kanban:** Drag-and-drop opportunities across Outreach/Submitted, Online Assessments (OA), Interviews, Offers, and Outcomes. |
| **SOP Studio:** Prompt-scoped Statement of Purpose editor with versioned drafts, structured outliner, faculty alignment rail, and AI critique. | **Season Sankey Flow:** Visualize application conversion across discovery, screening, interviews, and offers in a live flow diagram. |
| **Tests & Scholarships:** Log GRE, TOEFL, and IELTS scores against program requirements, plus scholarship funding deadlines. | **AI Role-Fit & Interviews:** Track multi-round interviews, OA deadlines, recruiter follow-ups, and optional AI role-fit scoring against your profile. |
| **Public Recommender Portal (`/portal/recommender/[token]`):** Share revocable per-recommender links so faculty can view assigned program deadlines and submit LOR updates without creating an account. | **Outreach & Contacts Spine:** Link recruiters, referrals, and hiring managers directly to opportunities with scheduled follow-up reminders. |

### Shared Operational Spine
- **Today System Map (`/`):** Real-time horizon timeline, imminent deadline & overdue follow-up bottlenecks, pending decision tracker, and visual Decision Map funnel.
- **Post-Submission Status Hub (`/status`):** Automatically unlocks once applications are submitted—manage application portals, score verification, interview stages, and final outcomes across both tracks.
- **Documents Vault (`/documents`) & Notes Log (`/notes`):** Store CVs, transcripts, and master essay drafts alongside track-linked decision logs.
- **Automated Background Scoring (`convex/crons.ts`):** Hourly urgency recomputation for upcoming deadlines and daily contact follow-up reminder checks.

### Multi-Tenant Isolation, Collaboration & Privacy
- **Open Sign-Ups with Blank Private Workspaces:** Sign in directly via **Google**, **GitHub**, **Password**, or **6-Digit Email Code** (powered by WorkOS). Every new account receives an isolated personal workspace immediately.
- **Collaborator Whitelisting (`Settings → Workspace Access`):** Share a workspace by email with granular **Viewer** (read-only) or **Editor** (read & write) permissions across all 14 workspace-scoped Convex tables.
- **Full Data Portability & Account Deletion:** Export workspaces as complete or redacted JSON backups, re-import backups (including stored document blobs), or permanently delete your workspace and authentication account from Settings.

---

## Architecture

Launchpad separates **identity** (WorkOS AuthKit), **tenant-isolated real-time data** (Convex), **optional AI assistance** (OpenRouter), and **edge-protected UI** (Next.js App Router on Vercel):

```mermaid
flowchart LR
    User["Applicant / Collaborator"] -->|Google, GitHub, Password, Email Code| Next["Next.js 15 App Router + Middleware"]
    Recommender["Recommender (No Account)"] -->|/portal/recommender/token| Next
    Next -->|WorkOS User Management + AuthKit Session| WorkOS["WorkOS AuthKit"]
    Next -->|Verified JWT + Queries / Mutations| Convex["Convex Real-Time DB + File Storage + Crons"]
    Convex -->|Optional SOP Critique & Fit Scoring| OpenRouter["OpenRouter LLM API"]
```

For a deep dive into database schemas, environment variables, Vercel Preview/Production scoping, and the `dev` → `main` CI/CD workflow, see **[TECH_STACK_AND_SETUP.md](./TECH_STACK_AND_SETUP.md)**.

---

## Quick Start

> **Note:** Full environment setup (Convex, WorkOS AuthKit keys, JWT templates, and optional OpenRouter AI) is documented in [TECH_STACK_AND_SETUP.md](./TECH_STACK_AND_SETUP.md).

```bash
# 1. Clone and install dependencies
git clone https://github.com/anandvij03/launchpad.git
cd launchpad
npm install

# 2. Configure environment variables
cp .env.example .env.local

# 3. Start Convex dev backend (in terminal 1)
npx convex dev

# 4. Start Next.js dev server (in terminal 2)
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## Project Layout

```text
launchpad/
├── app/
│   ├── (main)/                 # Authenticated shell (Today, Academia, Industry, Status, Notes, Contacts, Documents, Settings)
│   ├── api/                    # Direct OAuth, Password, Magic Code, and Account Deletion handlers
│   ├── portal/recommender/     # Token-gated public recommender portal
│   ├── privacy/ & terms/       # Public Privacy Policy and Terms of Service
│   └── sign-in/ & sign-up/     # Custom in-app authentication pages
├── components/                 # Track UIs, SOP Studio, Kanban boards, Sankey flow, Auth, Settings
├── convex/                     # Multi-tenant schema, role-checked queries/mutations, AI actions, crons
└── lib/                        # Auth session/PKCE helpers, redirect sanitization, status normalization
```

---

## Privacy & Legal
- [Privacy Policy](./app/privacy/page.tsx) (`/privacy`)
- [Terms of Service](./app/terms/page.tsx) (`/terms`)
