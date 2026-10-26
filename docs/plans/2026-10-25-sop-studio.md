# Inbuilt SOP & Essay Studio Implementation Plan

> **Goal:** Build an end-to-end, distraction-free SOP & Essay Writing and Planning Studio directly inside Launchpad, enabling applicants to deconstruct university prompts, storyboard outlines, draft essays with live word-limit tracking, weave in shortlisted faculty context, and leverage AI co-piloting.

**Architecture:**
- **Backend**: Convex real-time database with an `essay_drafts` table supporting both university-specific essays and Master SOP templates, section-by-section storyboard data, versioning, and auto-save.
- **AI Co-pilot**: Convex serverless actions via OpenRouter for prompt breakdown, structured outline generation, faculty-fit alignment, and essay critique.
- **Frontend**: Full-screen dedicated Studio workspace at `/academia/[id]/sop` with dual writing modes (Storyboard vs Freeform), live word limit meters, faculty quick-insert rail, and seamless launch points from `ProgramSoPCard` and `/documents`.

**Tech Stack:** Next.js 14 App Router, Convex Real-time DB & Actions, Tailwind CSS, Lucide Icons, OpenRouter AI.

---

## Task Breakdown

### Task 1: Database Schema & Backend Mutations for SOP Drafts
**Files:**
- Modify: `convex/schema.ts` (Add `essay_drafts` table with indexes)
- Create: `convex/sopDrafts.ts` (CRUD queries, mutations, master template cloning)
- Test: Convex dev sync (`npx convex dev --once`)

**Detailed Steps:**
1. Define `essay_drafts` in `convex/schema.ts`:
   - `program_id`: optional `v.id("programs")` (null for Master templates)
   - `title`: `v.string()`
   - `essay_type`: `v.string()`
   - `prompt_index`: `v.optional(v.number())`
   - `prompt_text`: `v.optional(v.string())`
   - `word_limit`: `v.optional(v.union(v.number(), v.string()))`
   - `target_word_count`: `v.optional(v.number())`
   - `mode`: `v.union(v.literal("structured"), v.literal("freeform"))`
   - `sections`: `v.array(v.object({ id: v.string(), title: v.string(), target_words: v.optional(v.number()), notes: v.optional(v.string()), content: v.string(), completed: v.optional(v.boolean()) }))`
   - `content`: `v.string()`
   - `version`: `v.number()`
   - `status`: `v.union(v.literal("brainstorming"), v.literal("outlining"), v.literal("drafting"), v.literal("reviewing"), v.literal("final"))`
   - `target_faculty_ids`: `v.optional(v.array(v.id("persons")))`
   - `google_doc_url`: `v.optional(v.string())`
   - `created_at`: `v.number()`
   - `updated_at`: `v.number()`
2. In `convex/sopDrafts.ts`, implement:
   - `listByProgram({ program_id })`
   - `getDraft({ id })`
   - `listMasterTemplates()`
   - `createDraft(...)`: Seeds default 4-part academic outline (`Hook & Motivation`, `Academic & Research Experience`, `Why This University & Faculty`, `Long-term Goals`) if not provided.
   - `saveDraft(...)`: Atomically updates draft content, sections, and updated timestamp.
   - `deleteDraft({ id })`
   - `cloneFromMaster({ masterDraftId, programId, promptText, wordLimit })`
3. Run `npx convex dev --once` to push and verify backend deployment.

---

### Task 2: AI Co-Pilot Server Actions for Essays
**Files:**
- Modify: `convex/ai.ts` (Add AI generation actions for outline, critique, and faculty alignment)

**Detailed Steps:**
1. Implement `generateSopOutline`:
   - Inputs: `prompt`, `word_limit`, `university`, `degree_type`, `department`, `research_interests`, `faculty_profiles`.
   - Prompt engineering: Instructs LLM to return structured JSON containing 4-5 story sections with targeted word counts and talking point prompts.
2. Implement `critiqueSopDraft`:
   - Evaluates drafted text against the prompt rubric, academic tone, specificity of technical accomplishments, and word limit compliance.
3. Implement `suggestFacultyAlignment`:
   - Evaluates student's background + shortlisted advisor publications and suggests 2-3 natural sentences connecting the student's research to the faculty's ongoing work.

---

### Task 3: SOP Studio Workspace UI Component
**Files:**
- Create: `components/academia/sop/SopStudio.tsx`
- Create: `components/academia/sop/SopOutliner.tsx`
- Create: `components/academia/sop/SopEditor.tsx`
- Create: `components/academia/sop/SopAiAssistant.tsx`
- Create: `components/academia/sop/SopFacultyRail.tsx`

**Detailed Steps:**
1. **Header & Control Bar**:
   - Displays University name, degree, prompt type tabs, draft switcher, word count gauge with percentage progress bar, auto-save status indicator, and mode switcher (`Storyboard` vs `Continuous Editor`).
2. **Storyboard Outliner (`SopOutliner.tsx`)**:
   - Interactive section cards with section title, target word budget vs actual word count, talking point notes, and paragraph draft editor.
   - "Sync Sections to Full Draft" button.
3. **Continuous Editor (`SopEditor.tsx`)**:
   - Full-height markdown/prose canvas with live word & character stats, copy clean text button, and download `.md` or `.txt` button.
4. **Faculty & Program Context Rail (`SopFacultyRail.tsx`)**:
   - Collapsible panel showing shortlisted professors (`advisor_ids`), their titles, research keywords, and 1-click "Insert Name & Lab" into the active section.
5. **AI Assistant Panel (`SopAiAssistant.tsx`)**:
   - "Generate Outline from Prompt" button.
   - "Critique Draft" button.
   - "Polish Academic Tone" button.

---

### Task 4: Route Integration & Program Detail Launchers
**Files:**
- Create: `app/(main)/academia/[id]/sop/page.tsx` (The dedicated full-screen Studio page)
- Modify: `components/academia/ProgramSoPCard.tsx` (Add "Open in SOP Studio", display active drafts, word count badge)
- Modify: `app/(main)/documents/page.tsx` (Add Master SOP tab with link to Master SOP Studio)

**Detailed Steps:**
1. Build `app/(main)/academia/[id]/sop/page.tsx` pulling program details, shortlisted advisors, and drafts.
2. Update `ProgramSoPCard.tsx`:
   - Shows existing drafts with word count status badges (e.g. `Draft 1: 720 / 1000 words • Outlining`).
   - Prominent button: **"Open SOP Studio"** with sparkle/pen icon.
3. Update `app/(main)/documents/page.tsx` to display Master SOPs with the ability to edit in the Studio.

---

### Task 5: Testing & Verification
**Steps:**
1. Typecheck: Run `npx tsc --noEmit` to confirm 0 compilation errors.
2. Convex Sync: Run `$env:NODE_TLS_REJECT_UNAUTHORIZED = '0'; npx convex dev --once`.
3. Test Flow:
   - Navigate to `/academia/[id]`.
   - Click "Open SOP Studio".
   - Verify prompt deconstruction, word limit counter, faculty rail, auto-save, and AI outline generation.
