import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// ---------------------------------------------------------------------------
// Embedded object validators (used inside array fields — not top-level tables)
// ---------------------------------------------------------------------------

/**
 * OutreachEntry — embedded inside Application.outreach_log (doc 01, doc 03)
 * Tracks a single outreach action: channel, summary, and a follow-up date.
 */
const outreachEntry = v.object({
  date: v.number(),          // Unix ms timestamp — Convex has no native Date type
  channel: v.union(
    v.literal("email"),
    v.literal("linkedin"),
    v.literal("in_person"),
    v.literal("referral"),
  ),
  summary: v.string(),
  follow_up_due: v.optional(v.number()), // Unix ms timestamp
});

/**
 * LORStatus — embedded inside GradApplication.lor_status (doc 01, doc 05)
 * Tracks one recommender's letter status per GradApplication.
 * Spec says "LORStatus[3]" — stored as an array of up to 3 of these.
 */
const lorStatus = v.object({
  recommender_id: v.id("persons"),
  status: v.union(
    v.literal("not_requested"),
    v.literal("requested"),
    v.literal("in_progress"),
    v.literal("submitted"),
  ),
  reminder_at: v.optional(v.number()), // Unix ms timestamp
  letter_focus_points: v.optional(v.string()),
  submission_channel: v.optional(
    v.union(
      v.literal("email_invitation"),
      v.literal("portal_link"),
      v.literal("postal_or_other")
    )
  ),
  submitted_at: v.optional(v.number()),
  added_to_portal_at: v.optional(v.number()), // Unix ms timestamp when student added recommender to university application portal
  recommender_note: v.optional(v.string()),
});

/**
 * ChecklistItem — embedded inside GradApplication.required_docs_checklist (doc 01, doc 05)
 * Auto-populated from a Program template; editable per-program.
 */
const checklistItem = v.object({
  label: v.string(),
  done: v.boolean(),
  notes: v.optional(v.string()),
});

/**
 * DecisionLogEntry — embedded inside Program.decision_log (doc 01, doc 04)
 * Timestamped audit trail of why a program was added, tiered, or dropped.
 */
const decisionLogEntry = v.object({
  date: v.number(),          // Unix ms timestamp
  action: v.union(
    v.literal("added"),
    v.literal("tier_changed"),
    v.literal("dropped"),
    v.literal("note"),
  ),
  reason: v.string(),
});

const changelogEntry = v.object({
  date: v.number(),
  source: v.string(), // e.g. "QS CSV Import", "Vision API", "User"
  changes: v.string(), // e.g. "Updated qs_ranking, website"
});

/**
 * PracticeEntry — embedded inside TestPrep.practice_log (doc 01, doc 05)
 * One dated practice-test entry with score + optional notes.
 */
const practiceEntry = v.object({
  date: v.number(),          // Unix ms timestamp
  practice_score: v.string(),
  verbal: v.optional(v.string()),
  quant: v.optional(v.string()),
  writing: v.optional(v.string()),
  sections: v.optional(v.string()),
  source: v.optional(v.string()),
  notes: v.optional(v.string()),
});

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

export default defineSchema({
  // -------------------------------------------------------------------------
  // Organization — shared (doc 01)
  // Referenced by Person, Opportunity, and Program.
  // -------------------------------------------------------------------------
  organizations: defineTable({
    workspace_id: v.optional(v.id("workspaces")),
    name: v.string(),
    type: v.union(
      v.literal("company"),
      v.literal("university"),
      v.literal("research_lab"),
      v.literal("government"),
    ),
    location: v.string(),  // "city, country" — free-form per spec
    website: v.optional(v.string()),
    qs_ranking: v.optional(v.number()),
    metadata: v.optional(v.any()), // Extra CSV fields like scores, metrics
    changelog: v.optional(v.array(changelogEntry)),
  })
    .index("by_name", ["name"])
    .index("by_workspace", ["workspace_id"]),

  // -------------------------------------------------------------------------
  // Person — shared (doc 01, doc 06)
  // Unified contact graph: recruiters, PIs, alumni, recommenders — one record.
  // -------------------------------------------------------------------------
  persons: defineTable({
    workspace_id: v.optional(v.id("workspaces")),
    name: v.string(),
    role: v.union(
      v.literal("recruiter"),
      v.literal("professor_pi"),
      v.literal("alumnus"),
      v.literal("hr_contact"),
      v.literal("recommender"),
      v.literal("other"),
    ),
    organization_id: v.id("organizations"),
    email: v.string(),
    linkedin_url: v.optional(v.string()),
    relationship_type: v.union(
      v.literal("cold"),
      v.literal("warm_intro"),
      v.literal("met_in_person"),
      v.literal("existing_mentor"),
    ),
    research_areas: v.optional(v.array(v.string())), // for PIs only
    notes: v.string(),
    last_contacted_at: v.optional(v.number()),  // Unix ms timestamp
    follow_up_at: v.optional(v.number()),        // Unix ms timestamp — drives reminder engine
    linked_opportunity_ids: v.optional(v.array(v.id("opportunities"))),
    linked_program_ids: v.optional(v.array(v.id("programs"))),
    fit_score: v.optional(v.number()),
    fit_rationale: v.optional(v.string()),
    profile_url: v.optional(v.string()),
    is_starred: v.optional(v.boolean()),
    portal_token: v.optional(v.string()), // Legacy field. Never accepted for access.
    portal_digest: v.optional(v.string()),
    portal_expires_at: v.optional(v.number()),
    portal_token_created_at: v.optional(v.number()),
    portal_enabled: v.optional(v.boolean()),
    recommender_packet_notes: v.optional(v.string()),
  })
    .index("by_role", ["role"])
    .index("by_organization", ["organization_id"])
    .index("by_follow_up_at", ["follow_up_at"])
    .index("by_portal_digest", ["portal_digest"])
    .index("by_workspace", ["workspace_id"]),

  // -------------------------------------------------------------------------
  // Opportunity — Industry track (doc 01, doc 02, doc 03)
  // Status includes a leading "draft" state (doc 02: all ingestion lands as
  // draft first) plus the full application pipeline states from doc 03.
  // -------------------------------------------------------------------------
  opportunities: defineTable({
    workspace_id: v.optional(v.id("workspaces")),
    title: v.string(),
    organization_id: v.id("organizations"),
    type: v.union(
      v.literal("internship"),
      v.literal("job"),
      v.literal("capstone"),
      v.literal("undergrad_thesis"),
    ),
    source: v.union(
      v.literal("career_page"),
      v.literal("linkedin"),
      v.literal("professor_outreach"),
      v.literal("iaeste_daad_program"),
      v.literal("cold_email"),
      v.literal("manual_other"),
    ),
    posted_date: v.optional(v.number()),         // Unix ms timestamp
    application_deadline: v.optional(v.number()), // Unix ms; nullable — rolling admissions
    department: v.optional(v.string()),          // Program department
    website: v.optional(v.string()),             // Opportunity or program link
    jd_text: v.string(),
    /**
     * Opportunity lifecycle — deliberately narrow.
     *
     * "draft"    — ingested, awaiting review in the sourcing queue (doc 02)
     * "active"   — accepted from draft queue; an Application record exists
     * "archived" — ruled out before applying, or a terminal Application outcome
     *              has been logged and the opportunity is no longer actionable
     *
     * The full application pipeline state (identified → ... → offer/ghosted)
     * lives exclusively on Application.status. This separation avoids
     * duplicating state and keeps each table's responsibility clear.
     */
    status: v.union(
      v.literal("draft"),
      v.literal("active"),
      v.literal("archived"),
    ),
    preference_rank: v.optional(v.number()),
    fit_score: v.optional(v.number()),           // 0–100, computed (Phase 4)
    fit_rationale: v.optional(v.string()),        // short generated rationale (Phase 4)
    primary_contact_id: v.optional(v.id("persons")),
    application_id: v.optional(v.id("applications")),
    ingestion_method: v.union(
      v.literal("manual_paste"),
      v.literal("screenshot_vision_api"),
      v.literal("pdf_vision_api"),
      v.literal("scraped"),
      v.literal("csv_import"),
    ),
    changelog: v.optional(v.array(changelogEntry)),
  })
    .index("by_status", ["status"])
    .index("by_organization", ["organization_id"])
    .index("by_deadline", ["application_deadline"])
    .index("by_fit_score", ["fit_score"])
    .index("by_workspace", ["workspace_id"])
    .index("by_workspace_status", ["workspace_id", "status"]),

  // -------------------------------------------------------------------------
  // Application — Industry track (doc 01, doc 03)
  // Created when an Opportunity moves past "draft" into active pipeline.
  // -------------------------------------------------------------------------
  applications: defineTable({
    workspace_id: v.optional(v.id("workspaces")),
    opportunity_id: v.id("opportunities"),
    status: v.union(
      // Legacy statuses (for existing data compatibility)
      v.literal("identified"),
      v.literal("researching"),
      v.literal("applied_outreach_sent"),
      v.literal("awaiting_response"),
      v.literal("interview_scheduled"),
      v.literal("interview_complete"),
      v.literal("offer"),
      // New schema statuses
      v.literal("preparing_materials"),
      v.literal("submitted_or_outreach"),
      v.literal("oa_or_initial_chat"),
      v.literal("interview_or_proposal"),
      v.literal("offer_or_accepted"),
      v.literal("rejected"),
      v.literal("withdrawn"),
      v.literal("ghosted"),
      v.literal("declined"),
      v.literal("refused"),
      v.literal("not_proceeded"),
    ),
    document_ids: v.array(v.id("documents")), // CV + cover letter versions used
    submitted_at: v.optional(v.number()),      // Unix ms timestamp
    response_at: v.optional(v.number()),       // Unix ms timestamp
    interview_dates: v.optional(v.array(v.number())), // array of Unix ms timestamps
    outcome: v.optional(
      v.union(
        v.literal("offer_or_accepted"),
        v.literal("rejected"),
        v.literal("withdrawn"),
        v.literal("ghosted"),
        v.literal("declined"),
        v.literal("refused"),
        v.literal("not_proceeded"),
      ),
    ),
    outreach_log: v.array(outreachEntry),
    checklist: v.optional(v.array(checklistItem)),
    lor_status: v.optional(v.array(lorStatus)),
    applied_at: v.optional(v.number()),        // Unix ms timestamp of submission
    decision_date: v.optional(v.number()),     // Expected result/offer date
    follow_up_date: v.optional(v.number()),    // Scheduled follow-up check-in date
    follow_up_notes: v.optional(v.string()),   // Notes for follow-up
    oa_date: v.optional(v.number()),           // Scheduled online assessment (OA) date
    portal_url: v.optional(v.string()),        // Candidate portal login URL
    status_portal_url: v.optional(v.string()), // Post-submission applicant status portal URL
  })
    .index("by_opportunity", ["opportunity_id"])
    .index("by_status", ["status"])
    .index("by_workspace", ["workspace_id"]),

  // -------------------------------------------------------------------------
  // Program — Academia track (doc 01, doc 04)
  // A candidate grad program; may exist in shortlist before a GradApplication
  // is created.
  // -------------------------------------------------------------------------
  programs: defineTable({
    workspace_id: v.optional(v.id("workspaces")),
    university: v.string(),
    program_name: v.optional(v.string()), // e.g. "Master of Science in Computer Science"
    department: v.string(),
    degree_type: v.string(), // freeform text
    organization_id: v.id("organizations"),
    ranking_note: v.optional(v.string()),       // freeform QS rank or domain note
    funding_type: v.union(
      v.literal("funded_assistantship"),
      v.literal("self_funded"),
      v.literal("mixed_unclear"),
    ),
    application_opening_date: v.optional(v.number()), // Unix ms timestamp
    application_deadline: v.number(),           // required per spec (not nullable)
    scholarship_deadline: v.optional(v.number()), // Unix ms timestamp
    rolling_admissions: v.optional(v.boolean()),
    has_biyearly_intake: v.optional(v.boolean()),
    primary_intake_term: v.optional(v.string()),
    secondary_intake_term: v.optional(v.string()),
    secondary_intake_deadline: v.optional(v.number()),
    secondary_scholarship_deadline: v.optional(v.number()),
    secondary_opening_date: v.optional(v.number()),
    target_intake: v.optional(
      v.union(
        v.literal("primary"),
        v.literal("secondary"),
        v.literal("both")
      )
    ),
    website: v.string(),
    portal_url: v.optional(v.string()),         // per doc 05: portal URL on Program
    status_portal_url: v.optional(v.string()),  // Post-submission applicant status portal URL
    portal_username: v.optional(v.string()),    // per doc 05: username only, never password
    tier: v.union(
      v.literal("reach"),
      v.literal("match"),
      v.literal("safety"),
    ),
    preference_rank: v.optional(v.number()),
    fit_score: v.optional(v.number()),          // 0–100, computed (Phase 4)
    advisor_ids: v.array(v.id("persons")),      // candidate advisors — Person records
    decision_log: v.array(decisionLogEntry),
    changelog: v.optional(v.array(changelogEntry)),
    requirements: v.optional(v.object({
      gre_required: v.union(v.literal("yes"), v.literal("no"), v.literal("maybe"), v.literal("optional"), v.boolean()),
      toefl_required: v.union(v.literal("yes"), v.literal("no"), v.literal("maybe"), v.literal("optional"), v.boolean()),
      gmat_required: v.optional(v.union(v.literal("yes"), v.literal("no"), v.literal("maybe"), v.literal("optional"), v.boolean())),
      min_gmat_score: v.optional(v.string()),
      gate_required: v.optional(v.union(v.literal("yes"), v.literal("no"), v.literal("maybe"), v.literal("optional"), v.boolean())),
      min_gate_score: v.optional(v.string()),
      additional_exams: v.optional(v.array(v.object({
        id: v.optional(v.string()),
        name: v.string(),
        required: v.union(v.literal("yes"), v.literal("no"), v.literal("maybe"), v.literal("optional"), v.literal("recommended")),
        min_score: v.optional(v.string()),
        notes: v.optional(v.string()),
      }))),
      min_gre_verbal: v.optional(v.string()),
      min_gre_quant: v.optional(v.string()),
      min_gre_writing: v.optional(v.string()),
      min_toefl_score: v.optional(v.string()),
      min_ielts_score: v.optional(v.string()),
      lor_count: v.number(),
      sop_required: v.optional(v.boolean()),
      personal_statement_required: v.boolean(),
      writing_sample_required: v.boolean(),
      foreign_language_required: v.optional(v.boolean()),
    })),
    sop_prompts: v.optional(v.array(v.object({
      type: v.string(),
      prompt: v.string(),
      word_limit: v.optional(v.union(v.number(), v.string())),
    }))),
    application_fee: v.optional(v.object({
      amount: v.number(),
      currency: v.string(),
    })),
    course_fee: v.optional(v.object({
      amount: v.number(),
      currency: v.string(),
    })),
    requirements_checklist: v.optional(v.array(checklistItem)),
    /**
     * Status mirrors the GradApplication pipeline from doc 05 but lives on
     * Program so the shortlist view works before a GradApplication exists.
     */
    status: v.union(
      v.literal("under_consideration"),         // in shortlist, not yet applied
      v.literal("shortlisted"),
      v.literal("requirements_mapped"),
      v.literal("test_prep_in_progress"),
      v.literal("sop_drafting"),
      v.literal("lors_requested"),
      v.literal("materials_complete"),
      v.literal("submitted"),
      v.literal("interview_additional_requested"),
      v.literal("decision_received"),
      v.literal("dropped"),                     // ruled out before applying
    ),
  })
    .index("by_degree_type", ["degree_type"])
    .index("by_tier", ["tier"])
    .index("by_organization", ["organization_id"])
    .index("by_status", ["status"])
    .index("by_deadline", ["application_deadline"])
    .index("by_workspace", ["workspace_id"]),

  // -------------------------------------------------------------------------
  // GradApplication — Academia track (doc 01, doc 05)
  // Created when a Program moves from shortlist into active application prep.
  // -------------------------------------------------------------------------
  grad_applications: defineTable({
    workspace_id: v.optional(v.id("workspaces")),
    program_id: v.id("programs"),
    status: v.union(
      v.literal("shortlisted"),
      v.literal("requirements_mapped"),
      v.literal("application_started"),
      v.literal("materials_complete"),
      v.literal("submitted"),
      v.literal("interview_additional_requested"),
      v.literal("decision_received"),
    ),
    required_docs_checklist: v.array(checklistItem),
    sop_document_id: v.optional(v.id("documents")),
    lor_status: v.array(lorStatus),             // spec: LORStatus[3], max 3 entries
    test_scores_required: v.array(
      v.union(
        v.literal("GRE"),
        v.literal("TOEFL"),
        v.literal("IELTS"),
        v.literal("none"),
      ),
    ),
    submitted_at: v.optional(v.number()),       // Unix ms timestamp
    decision_at: v.optional(v.number()),        // Unix ms timestamp
    outcome: v.optional(
      v.union(
        v.literal("admit_funded"),
        v.literal("admit_unfunded"),
        v.literal("waitlist"),
        v.literal("reject"),
      ),
    ),
    funding_offer_notes: v.optional(v.string()),
    status_portal_url: v.optional(v.string()),
  })
    .index("by_program", ["program_id"])
    .index("by_status", ["status"])
    .index("by_workspace", ["workspace_id"])
    .index("by_workspace_program", ["workspace_id", "program_id"]),

  // -------------------------------------------------------------------------
  // Document — shared (doc 01, doc 05, doc 06)
  // Versioned; linked to an Opportunity, Program, or as a master template.
  // -------------------------------------------------------------------------
  documents: defineTable({
    workspace_id: v.optional(v.id("workspaces")),
    type: v.union(
      v.literal("cv"),
      v.literal("cover_letter"),
      v.literal("sop"),
      v.literal("transcript"),
      v.literal("test_score_report"),
      v.literal("other"),
    ),
    target_type: v.union(
      v.literal("opportunity"),
      v.literal("program"),
      v.literal("master_template"),
    ),
    // target_id is null when target_type === "master_template"
    target_id: v.optional(v.string()),          // doc 01: "ref? — null if master template"
    version: v.number(),
    title: v.optional(v.string()),
    file_name: v.optional(v.string()),
    mime_type: v.optional(v.string()),
    storage_id: v.optional(v.id("_storage")),
    file_url: v.string(),
    extracted_text: v.optional(v.string()),
    ai_summary: v.optional(v.string()),
    ai_skills: v.optional(v.array(v.string())),
    ai_highlights: v.optional(v.array(v.string())),
    ai_last_analyzed_at: v.optional(v.number()),
    is_primary: v.optional(v.boolean()),
    diff_summary: v.optional(v.string()),       // what changed from master (SOP reuse, doc 05)
    created_at: v.number(),                     // Unix ms timestamp
    shared_with_recommenders: v.optional(v.boolean()),
  })
    .index("by_target", ["target_type", "target_id"])
    .index("by_type", ["type"])
    .index("by_workspace", ["workspace_id"])
    .index("by_workspace_target", ["workspace_id", "target_type", "target_id"])
    .index("by_storage_id", ["storage_id"]),

  // Server-issued single-use upload tickets bound to caller workspace and identity
  upload_tickets: defineTable({
    token_hash: v.string(),
    workspace_id: v.id("workspaces"),
    uploaded_by: v.string(),
    expires_at: v.number(),
    consumed_at: v.optional(v.number()),
    storage_id: v.optional(v.id("_storage")),
  })
    .index("by_token_hash", ["token_hash"])
    .index("by_workspace", ["workspace_id"]),

  // Server-recorded ownership ledger for uploaded storage blobs
  storage_uploads: defineTable({
    storage_id: v.id("_storage"),
    workspace_id: v.id("workspaces"),
    uploaded_by: v.string(),
    created_at: v.number(),
    attached_at: v.optional(v.number()),
  })
    .index("by_storage_id", ["storage_id"])
    .index("by_workspace", ["workspace_id"]),

  // Explicit per-recommender, per-document-version sharing grants for recommender portal access
  recommender_document_shares: defineTable({
    workspace_id: v.id("workspaces"),
    recommender_id: v.id("persons"),
    document_id: v.id("documents"),
    shared_by: v.string(),
    shared_at: v.number(),
  })
    .index("by_workspace", ["workspace_id"])
    .index("by_workspace_recommender", ["workspace_id", "recommender_id"])
    .index("by_recommender_document", ["recommender_id", "document_id"])
    .index("by_document", ["document_id"]),

  // -------------------------------------------------------------------------
  // DeadlineEvent — shared (doc 01, doc 06)
  // One record per important deadline; drives urgency scoring + calendar sync.
  // -------------------------------------------------------------------------
  deadline_events: defineTable({
    workspace_id: v.optional(v.id("workspaces")),
    linked_entity_type: v.union(
      v.literal("opportunity"),
      v.literal("application"),
      v.literal("grad_application"),
      v.literal("test_prep"),
      v.literal("lor"),
      v.literal("person"),
    ),
    linked_entity_id: v.string(),               // ID of the referenced entity
    date: v.number(),                           // Unix ms timestamp
    label: v.string(),
    urgency_score: v.optional(v.number()),      // computed (Phase 2)
    track: v.union(
      v.literal("industry"),
      v.literal("academia"),
    ),
  })
    .index("by_track", ["track"])
    .index("by_date", ["date"])
    .index("by_entity", ["linked_entity_type", "linked_entity_id"])
    .index("by_workspace", ["workspace_id"]),

  // -------------------------------------------------------------------------
  // TestPrep — Academia track (doc 01, doc 05)
  // One record per test type (GRE/TOEFL/IELTS/GMAT/Custom) — shared across all programs.
  // -------------------------------------------------------------------------
  test_preps: defineTable({
    workspace_id: v.optional(v.id("workspaces")),
    test_type: v.string(),                      // e.g. "GRE", "TOEFL", "IELTS", "GMAT", or custom exam name
    title: v.optional(v.string()),              // e.g. "GMAT Focus Edition" or custom exam title
    category: v.optional(v.union(
      v.literal("general"),
      v.literal("language"),
      v.literal("business_management"),
      v.literal("engineering_technical"),
      v.literal("subject_specific"),
      v.literal("entrance_test")
    )),
    status: v.optional(v.union(
      v.literal("planned"),
      v.literal("registered"),
      v.literal("completed")
    )),
    target_date: v.number(),                    // Unix ms timestamp
    score_target: v.string(),
    registration_date: v.optional(v.number()),
    registration_deadline: v.optional(v.number()),
    registration_number: v.optional(v.string()),
    test_center: v.optional(v.string()),
    portal_url: v.optional(v.string()),
    actual_score: v.optional(v.string()),
    score_breakdown: v.optional(v.string()),
    score_valid_until: v.optional(v.number()),
    score_sent_programs: v.optional(v.array(v.id("programs"))),
    cleared_programs: v.optional(v.array(v.id("programs"))),
    notes: v.optional(v.string()),
    practice_log: v.array(practiceEntry),
  })
    .index("by_test_type", ["test_type"])
    .index("by_workspace", ["workspace_id"]),

  // -------------------------------------------------------------------------
  // Notes / Changelog
  // -------------------------------------------------------------------------
  notes: defineTable({
    workspace_id: v.optional(v.id("workspaces")),
    track: v.union(v.literal("8th_sem"), v.literal("masters")),
    type: v.union(
      v.literal("decision_change"),
      v.literal("detail_altered"),
      v.literal("general_log")
    ),
    content: v.string(),
    opportunity_id: v.optional(v.id("opportunities")),
    program_id: v.optional(v.id("programs")),
  })
    .index("by_track", ["track"])
    .index("by_workspace", ["workspace_id"])
    .index("by_workspace_track", ["workspace_id", "track"]),

  // -------------------------------------------------------------------------
  // User Settings (doc 04, Fit Scoring)
  // -------------------------------------------------------------------------
  userSettings: defineTable({
    workspace_id: v.optional(v.id("workspaces")),
    full_name: v.optional(v.string()),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    profile_keywords: v.array(v.string()),
    research_interests: v.optional(v.string()),
  }).index("by_workspace", ["workspace_id"]),

  // -------------------------------------------------------------------------
  // Scholarships (doc 05)
  // -------------------------------------------------------------------------
  scholarships: defineTable({
    workspace_id: v.optional(v.id("workspaces")),
    name: v.string(),
    provider: v.string(), // "Internal", "External", etc.
    amount: v.optional(v.string()),
    deadline: v.optional(v.number()),
    link: v.optional(v.string()),
    application_portal: v.optional(v.string()), // Added for portal link
    status_portal_url: v.optional(v.string()),  // Post-submission applicant status portal URL
    status: v.union(v.literal("exploring"), v.literal("applied"), v.literal("awarded"), v.literal("rejected")),
    applied_at: v.optional(v.number()),
    decision_date: v.optional(v.number()),
    follow_up_date: v.optional(v.number()),
    follow_up_notes: v.optional(v.string()),
    requirements: v.optional(v.string()),
    notes: v.optional(v.string()),
    program_id: v.optional(v.id("programs")),
  })
    .index("by_program", ["program_id"])
    .index("by_status", ["status"])
    .index("by_workspace", ["workspace_id"])
    .index("by_workspace_program", ["workspace_id", "program_id"]),

  // -------------------------------------------------------------------------
  // Recommender Messages (Feedback/Notes from Public Portal)
  // -------------------------------------------------------------------------
  recommender_messages: defineTable({
    workspace_id: v.optional(v.id("workspaces")),
    recommender_id: v.id("persons"),
    message: v.string(),
    created_at: v.number(),
    read: v.optional(v.boolean()),
  })
    .index("by_recommender", ["recommender_id"])
    .index("by_workspace", ["workspace_id"]),

  // -------------------------------------------------------------------------
  // Essay & SOP Drafts (SOP Studio)
  // -------------------------------------------------------------------------
  essay_drafts: defineTable({
    workspace_id: v.optional(v.id("workspaces")),
    program_id: v.optional(v.id("programs")), // null if Master SOP template
    title: v.string(), // e.g. "TU Delft - Statement of Purpose"
    essay_type: v.string(), // "Statement of Purpose", "Diversity Essay", "Personal History Statement", etc.
    prompt_index: v.optional(v.number()), // maps to program.sop_prompts[index]
    prompt_text: v.optional(v.string()), // snapshot of prompt description
    word_limit: v.optional(v.union(v.number(), v.string())),
    target_word_count: v.optional(v.number()),
    mode: v.union(v.literal("structured"), v.literal("freeform")),
    sections: v.array(v.object({
      id: v.string(),
      title: v.string(),
      target_words: v.optional(v.number()),
      notes: v.optional(v.string()),
      content: v.string(),
      completed: v.optional(v.boolean()),
    })),
    content: v.string(), // composite / freeform text
    version: v.number(),
    status: v.union(
      v.literal("brainstorming"),
      v.literal("outlining"),
      v.literal("drafting"),
      v.literal("reviewing"),
      v.literal("final")
    ),
    target_faculty_ids: v.optional(v.array(v.id("persons"))),
    google_doc_url: v.optional(v.string()),
    created_at: v.number(),
    updated_at: v.number(),
  })
    .index("by_program", ["program_id"])
    .index("by_status", ["status"])
    .index("by_workspace", ["workspace_id"])
    .index("by_workspace_program", ["workspace_id", "program_id"]),

  // -------------------------------------------------------------------------
  // Workspaces & Whitelist Access (Multi-Tenant Isolation)
  // -------------------------------------------------------------------------
  workspaces: defineTable({
    name: v.string(),
    owner_user_id: v.string(),
    owner_email: v.string(),
    owner_username: v.optional(v.string()),
    created_at: v.number(),
    terms_accepted_at: v.optional(v.number()),
    privacy_accepted_at: v.optional(v.number()),
    policy_version: v.optional(v.string()),
  })
    .index("by_owner_user", ["owner_user_id"])
    .index("by_owner_email", ["owner_email"]),

  workspace_members: defineTable({
    workspace_id: v.id("workspaces"),
    email: v.string(),
    user_id: v.optional(v.string()),
    display_name: v.optional(v.string()),
    role: v.union(v.literal("owner"), v.literal("editor"), v.literal("viewer")),
    advisor_type: v.optional(
      v.union(
        v.literal("admissions_counselor"),
        v.literal("job_agent"),
        v.literal("career_counselor"),
        v.literal("collaborator")
      )
    ),
    status: v.union(v.literal("active"), v.literal("revoked")),
    invited_by: v.string(),
    invited_at: v.number(),
    invite_expires_at: v.optional(v.number()),
    updated_at: v.number(),
  })
    .index("by_workspace", ["workspace_id"])
    .index("by_email", ["email"])
    .index("by_user", ["user_id"])
    .index("by_workspace_email", ["workspace_id", "email"]),

  // -------------------------------------------------------------------------
  // Workspace AI Config & Credits (Server-guarded BYOK + Included Credits)
  // -------------------------------------------------------------------------
  workspace_ai_settings: defineTable({
    workspace_id: v.id("workspaces"),
    mode: v.union(v.literal("credits"), v.literal("byok")),
    byok_provider: v.optional(
      v.union(
        v.literal("openrouter"),
        v.literal("openai"),
        v.literal("gemini"),
        v.literal("custom")
      )
    ),
    byok_api_key: v.optional(v.string()),
    byok_key_preview: v.optional(v.string()),
    byok_base_url: v.optional(v.string()),
    byok_model: v.optional(v.string()),
    byok_openrouter_zdr: v.optional(v.boolean()),
    credits_remaining: v.number(),
    credits_used: v.number(),
    updated_at: v.number(),
  }).index("by_workspace", ["workspace_id"]),

  // -------------------------------------------------------------------------
  // User Profiles — Per-user view mode / use-case preferences
  // Keyed by auth subject so an advisor's role follows them across workspaces.
  // -------------------------------------------------------------------------
  user_profiles: defineTable({
    user_id: v.string(),
    use_case: v.union(
      v.literal("personal"),
      v.literal("admissions_counselor"),
      v.literal("job_agent"),
      v.literal("career_counselor"),
    ),
    enabled_tracks: v.optional(
      v.union(
        v.literal("both"),
        v.literal("academia"),
        v.literal("industry")
      )
    ),
    default_view_scope: v.optional(
      v.union(v.literal("cohort"), v.literal("workspace"))
    ),
    onboarding_completed_at: v.optional(v.number()),
    updated_at: v.number(),
  }).index("by_user_id", ["user_id"]),

  // -------------------------------------------------------------------------
  // Public Community Trackers (Separate from private workspace_id tables)
  // Empty schema push is safe; daily cron stays disabled until staged sync verified.
  // -------------------------------------------------------------------------
  community_meta: defineTable({
    key: v.string(), // singleton "global"
    global_alias_revision: v.number(),
    updated_at: v.number(),
  }).index("by_key", ["key"]),

  community_trackers: defineTable({
    slug: v.string(),
    canonical_key: v.string(), // "<level>/<discipline_slug>/<degree_group>/<cycle>"
    name: v.string(),
    short_name: v.string(),
    level: v.union(v.literal("graduate"), v.literal("undergraduate")),
    discipline_slug: v.string(),
    discipline_label: v.string(),
    degree_group: v.string(),
    degree_label: v.string(),
    cycle: v.string(),
    description: v.string(),
    enabled_modules: v.array(v.string()),
    share_aliases: v.optional(v.array(v.string())),
    status: v.union(v.literal("active"), v.literal("archived")),
    owner_kind: v.union(v.literal("system_source"), v.literal("user")),
    owner_user_id: v.string(),
    program_count: v.number(),
    institution_count: v.number(),
    interviews_out_count: v.number(),
    verified_count: v.number(),
    counts_revision: v.number(),
    created_at: v.number(),
    updated_at: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_canonical_key", ["canonical_key"])
    .index("by_level_status", ["level", "status"])
    .index("by_owner", ["owner_user_id"]),

  // External public Google Sheets synced via staged per-source runs
  community_sources: defineTable({
    source_id: v.string(),
    title: v.string(),
    sheet_id: v.string(),
    url: v.string(),
    gid: v.optional(v.string()),
    tab_name: v.optional(v.string()),
    kind: v.union(
      v.literal("field_sheet"),
      v.literal("multi_field_master"),
      v.literal("directory")
    ),
    fixed_level: v.optional(v.union(v.literal("graduate"), v.literal("undergraduate"))),
    fixed_degree_group: v.optional(v.string()),
    default_level: v.union(v.literal("graduate"), v.literal("undergraduate")),
    default_degree_group: v.string(),
    default_discipline_slug: v.optional(v.string()),
    cycle: v.string(),
    date_semantics: v.union(
      v.literal("cohort_cycle"),
      v.literal("application_season"),
      v.literal("explicit_year_only")
    ),
    school_project_mode: v.union(
      v.literal("separate"),
      v.literal("combined_program_name")
    ),
    header_row: v.optional(v.number()),
    column_overrides: v.object({
      institution: v.optional(v.number()),
      program: v.optional(v.number()),
      field: v.optional(v.number()),
      degree: v.optional(v.number()),
      interviewsOut: v.optional(v.number()),
      prelimInterview: v.optional(v.number()),
      interviewVerified: v.optional(v.number()),
      inviteDate: v.optional(v.number()),
      interviewDatesText: v.optional(v.number()),
      interviewFormat: v.optional(v.number()),
      citizenship: v.optional(v.number()),
      contactMethod: v.optional(v.number()),
      timeline: v.optional(v.number()),
      notes: v.optional(v.number()),
    }),
    required_columns: v.array(v.string()),
    header_anchors: v.array(
      v.object({
        col: v.number(),
        matches: v.string(),
      })
    ),
    trust_verified_column: v.boolean(),
    config_revision: v.number(),
    sync_parser_version: v.number(),
    enabled: v.boolean(),
    // Lease & accepted-snapshot tracking
    active_run_id: v.optional(v.string()),
    lease_expires_at: v.optional(v.number()),
    accepted_run_id: v.optional(v.string()),
    accepted_hash: v.optional(v.string()),
    accepted_config_revision: v.optional(v.number()),
    accepted_alias_revision: v.optional(v.number()),
    accepted_parser_version: v.optional(v.number()),
    sync_status: v.union(
      v.literal("idle"),
      v.literal("running"),
      v.literal("ok"),
      v.literal("unchanged"),
      v.literal("quarantined"),
      v.literal("permission_locked"),
      v.literal("schema_changed"),
      v.literal("rate_limited"),
      v.literal("error")
    ),
    last_attempted_at: v.optional(v.number()),
    last_synced_at: v.optional(v.number()),
    last_raw_row_count: v.optional(v.number()),
    last_rejected_row_count: v.optional(v.number()),
    last_routed_row_count: v.optional(v.number()),
    last_unique_key_count: v.optional(v.number()),
    last_deduped_count: v.optional(v.number()),
    last_inserted_count: v.optional(v.number()),
    last_updated_count: v.optional(v.number()),
    last_error: v.optional(v.string()),
    created_at: v.number(),
    updated_at: v.number(),
  })
    .index("by_source_id", ["source_id"])
    .index("by_enabled", ["enabled"]),

  community_source_runs: defineTable({
    source_doc_id: v.id("community_sources"),
    source_id: v.string(),
    run_id: v.string(),
    status: v.union(
      v.literal("running"),
      v.literal("staged"),
      v.literal("quarantined"),
      v.literal("accepted"),
      v.literal("rejected"),
      v.literal("failed"),
      v.literal("permission_locked"),
      v.literal("rate_limited"),
      v.literal("schema_changed"),
      v.literal("unchanged")
    ),
    config_revision: v.number(),
    alias_revision: v.number(),
    parser_version: v.number(),
    csv_hash: v.optional(v.string()),
    raw_row_count: v.number(),
    rejected_row_count: v.number(),
    routed_row_count: v.number(),
    unique_key_count: v.number(),
    duplicate_within_source_count: v.number(),
    board_move_count: v.number(),
    missing_count: v.number(),
    added_count: v.number(),
    anomaly_reason: v.optional(v.string()),
    error: v.optional(v.string()),
    started_at: v.number(),
    lease_expires_at: v.number(),
    finished_at: v.optional(v.number()),
  })
    .index("by_source_run", ["source_doc_id", "run_id"])
    .index("by_source_status", ["source_doc_id", "status"]),

  // Reversible per-source evidence layer: program fields are derived from accepted observations + reviewed reports
  community_source_observations: defineTable({
    source_doc_id: v.id("community_sources"),
    source_id: v.string(),
    source_title: v.string(),
    source_url: v.string(),
    source_tab: v.optional(v.string()),
    sheet_id: v.optional(v.string()),
    cycle: v.string(),
    run_id: v.string(),
    tracker_canonical_key: v.string(),
    program_canonical_key: v.string(),
    institution_slug: v.string(),
    institution_raw: v.string(),
    program_raw: v.string(),
    degree_label: v.string(),
    degree_conflict: v.optional(v.boolean()),
    discipline_label: v.string(),
    sub_category: v.string(),
    program_id: v.optional(v.id("community_programs")),
    interviews_out: v.boolean(),
    interview_verified: v.boolean(),
    first_invite_date: v.optional(v.string()),
    latest_invite_date: v.optional(v.string()),
    invite_dates: v.array(v.string()),
    interview_dates_text: v.optional(v.string()),
    citizenship: v.union(
      v.literal("domestic_only"),
      v.literal("international_only"),
      v.literal("both"),
      v.literal("unknown")
    ),
    interview_format: v.union(
      v.literal("virtual"),
      v.literal("in_person"),
      v.literal("hybrid"),
      v.literal("unknown")
    ),
    interview_round: v.union(
      v.literal("round_1"),
      v.literal("final_single"),
      v.literal("unknown")
    ),
    contact_method: v.optional(v.string()),
    interview_excerpt: v.optional(v.string()),
    needs_review: v.optional(v.boolean()),
    review_reason: v.optional(v.string()),
    is_accepted_snapshot: v.boolean(),
    absence_streak: v.number(),
    observation_status: v.union(
      v.literal("active"),
      v.literal("absent"),
      v.literal("superseded")
    ),
    observed_at: v.number(),
  })
    .index("by_source_run", ["source_doc_id", "run_id"])
    .index("by_source_accepted", ["source_doc_id", "is_accepted_snapshot"])
    .index("by_source_accepted_key", [
      "source_doc_id",
      "is_accepted_snapshot",
      "tracker_canonical_key",
      "program_canonical_key",
    ])
    .index("by_program_source", ["program_id", "source_id"])
    .index("by_target_program", ["tracker_canonical_key", "program_canonical_key"]),

  community_board_citations: defineTable({
    tracker_id: v.id("community_trackers"),
    source_id: v.string(),
    source_title: v.string(),
    source_url: v.string(),
    source_tab: v.optional(v.string()),
    sheet_id: v.optional(v.string()),
    cycle: v.string(),
    active_observation_count: v.number(),
    is_active: v.boolean(),
    first_seen_at: v.number(),
    last_synced_at: v.number(),
  })
    .index("by_tracker", ["tracker_id"])
    .index("by_tracker_source", ["tracker_id", "source_id"]),

  // O(1) institution membership counter per board so institution_count stays bounded
  community_board_institutions: defineTable({
    tracker_id: v.id("community_trackers"),
    institution_slug: v.string(),
    program_count: v.number(),
  }).index("by_tracker_institution", ["tracker_id", "institution_slug"]),

  // Scoped alias table: global routing aliases require curator role; local aliases only apply inside tracker_id
  community_aliases: defineTable({
    scope: v.union(v.literal("global"), v.literal("tracker")),
    tracker_id: v.optional(v.id("community_trackers")),
    kind: v.union(v.literal("discipline"), v.literal("program"), v.literal("institution")),
    alias_normalized: v.string(),
    canonical_slug: v.string(),
    canonical_label: v.string(),
    status: v.union(v.literal("active"), v.literal("revoked")),
    revision: v.number(),
    created_by: v.string(),
    approved_by: v.optional(v.string()),
    created_at: v.number(),
    updated_at: v.number(),
  })
    .index("by_scope_kind_alias", ["scope", "kind", "alias_normalized"])
    .index("by_tracker_kind_alias", ["tracker_id", "kind", "alias_normalized"])
    .index("by_canonical_slug", ["canonical_slug"])
    .index("by_tracker", ["tracker_id"]),

  community_members: defineTable({
    tracker_id: v.id("community_trackers"),
    user_id: v.string(),
    role: v.union(v.literal("owner"), v.literal("moderator")),
    status: v.union(v.literal("active"), v.literal("revoked")),
    created_at: v.number(),
  })
    .index("by_tracker", ["tracker_id"])
    .index("by_tracker_user", ["tracker_id", "user_id"]),

  community_programs: defineTable({
    tracker_id: v.id("community_trackers"),
    slug: v.string(),
    institution_name: v.string(),
    institution_slug: v.string(),
    program_name: v.string(),
    program_canonical_key: v.string(),
    country_code: v.optional(v.string()),
    country: v.optional(v.string()),
    region: v.optional(v.string()),
    degree_level: v.string(),
    broad_category: v.string(),
    sub_category: v.string(),
    interviews_out: v.boolean(),
    interview_verified: v.boolean(),
    first_invite_date: v.optional(v.string()),
    latest_invite_date: v.optional(v.string()),
    interview_invite_date: v.optional(v.string()),
    citizenship: v.union(
      v.literal("domestic_only"),
      v.literal("international_only"),
      v.literal("both"),
      v.literal("unknown")
    ),
    interview_format: v.union(
      v.literal("virtual"),
      v.literal("in_person"),
      v.literal("hybrid"),
      v.literal("unknown")
    ),
    conflicting_formats: v.optional(v.array(v.string())),
    interview_round: v.union(
      v.literal("round_1"),
      v.literal("final_single"),
      v.literal("unknown")
    ),
    conflicting_rounds: v.optional(v.array(v.string())),
    interview_dates_text: v.optional(v.string()),
    contact_method: v.optional(v.string()),
    interview_excerpt: v.optional(v.string()),
    // Per-field moderator confirmations so confirming format never promotes an unverified sheet date
    mod_confirmed_fields: v.optional(
      v.object({
        verified: v.optional(v.boolean()),
        invite_date: v.optional(v.string()),
        format: v.optional(
          v.union(v.literal("virtual"), v.literal("in_person"), v.literal("hybrid"))
        ),
        round: v.optional(v.union(v.literal("round_1"), v.literal("final_single"))),
        dates_text: v.optional(v.string()),
        report_id: v.optional(v.id("community_reports")),
        confirmed_by: v.optional(v.string()),
        confirmed_at: v.optional(v.number()),
      })
    ),
    applied_count: v.number(),
    invite_count: v.number(),
    source_citations: v.array(
      v.object({
        source_id: v.string(),
        source_title: v.string(),
        source_url: v.string(),
        source_tab: v.optional(v.string()),
        sheet_id: v.optional(v.string()),
        cycle: v.string(),
        last_synced_at: v.optional(v.string()),
        active: v.boolean(),
      })
    ),
    created_by: v.optional(v.string()),
    created_at: v.number(),
    updated_at: v.number(),
  })
    .index("by_tracker", ["tracker_id"])
    .index("by_tracker_slug", ["tracker_id", "slug"])
    .index("by_tracker_program_key", ["tracker_id", "program_canonical_key"])
    .index("by_tracker_interviews", ["tracker_id", "interviews_out"])
    .index("by_tracker_institution", ["tracker_id", "institution_slug"]),

  community_reports: defineTable({
    tracker_id: v.id("community_trackers"),
    program_id: v.id("community_programs"),
    reporter_user_id: v.string(), // omitted from all public queries
    idempotency_key: v.optional(v.string()),
    report_type: v.union(
      v.literal("interview_invite"),
      v.literal("coordinator_update"),
      v.literal("schedule_update")
    ),
    citizenship: v.union(
      v.literal("domestic"),
      v.literal("international"),
      v.literal("unknown")
    ),
    interview_format: v.optional(
      v.union(v.literal("virtual"), v.literal("in_person"), v.literal("hybrid"))
    ),
    interview_round: v.optional(
      v.union(v.literal("round_1"), v.literal("final_single"))
    ),
    interview_dates_text: v.optional(v.string()),
    receipt_date: v.string(),
    notes: v.optional(v.string()),
    proof_storage_id: v.optional(v.id("_storage")),
    proof_uploaded_by: v.optional(v.string()),
    status: v.union(v.literal("pending"), v.literal("verified"), v.literal("rejected")),
    reviewed_by: v.optional(v.string()),
    reviewed_at: v.optional(v.number()),
    created_at: v.number(),
  })
    .index("by_tracker_status", ["tracker_id", "status"])
    .index("by_program", ["program_id"])
    .index("by_reporter_idempotency", ["reporter_user_id", "idempotency_key"])
    .index("by_reporter_created", ["reporter_user_id", "created_at"]),

  // -------------------------------------------------------------------------
  // Shared Discover Job Index (Global, non-workspace — synced via cron)
  // One shared database read per search instead of N client fetches per load.
  // -------------------------------------------------------------------------
  discover_boards: defineTable({
    url: v.string(),
    provider: v.union(
      v.literal("greenhouse"),
      v.literal("workday"),
      v.literal("lever"),
      v.literal("ashby"),
      v.literal("smartrecruiters"),
      v.literal("workable")
    ),
    label: v.string(),
    domain: v.optional(v.string()),
    source: v.union(
      v.literal("seed"),
      v.literal("auto_aerospace"),
      v.literal("hn"),
      v.literal("listings"),
      v.literal("search_probe")
    ),
    active: v.boolean(),
    last_synced_at: v.number(),
    last_sync_ok: v.boolean(),
    openings_count: v.number(),
    internship_count: v.optional(v.number()),
    fulltime_count: v.optional(v.number()),
    total_available: v.optional(v.number()),
    fail_count: v.number(),
  })
    .index("by_url", ["url"])
    .index("by_active_synced", ["active", "last_synced_at"]),

  discover_openings: defineTable({
    url: v.string(),
    external_id: v.string(),
    board_url: v.string(),
    provider: v.union(
      v.literal("greenhouse"),
      v.literal("workday"),
      v.literal("lever"),
      v.literal("ashby"),
      v.literal("smartrecruiters"),
      v.literal("workable")
    ),
    title: v.string(),
    employer: v.string(),
    location: v.string(),
    department: v.optional(v.string()),
    published: v.optional(v.string()),
    published_ts: v.number(),
    employer_domain: v.optional(v.string()),
    logo_url: v.optional(v.string()),
    compensation: v.optional(v.string()),
    employment_type: v.optional(v.string()),
    workplace_type: v.optional(v.string()),
    role_type: v.union(v.literal("internship"), v.literal("fulltime")),
    search_text: v.string(),
    is_active: v.boolean(),
    synced_at: v.number(),
  })
    .index("by_url", ["url"])
    .index("by_board", ["board_url"])
    .index("by_active_published", ["is_active", "published_ts"])
    .index("by_active_role_published", ["is_active", "role_type", "published_ts"])
    .index("by_active_employer_published", ["is_active", "employer", "published_ts"])
    .searchIndex("search_openings", {
      searchField: "search_text",
      filterFields: ["is_active", "role_type", "employer"],
    }),

  discover_sync_state: defineTable({
    key: v.literal("global"),
    last_sync_at: v.number(),
    last_discovery_at: v.number(),
    total_openings: v.number(),
    active_companies: v.number(),
    total_boards: v.number(),
    internship_count: v.number(),
    fulltime_count: v.number(),
    syncing: v.boolean(),
    sync_started_at: v.optional(v.number()),
  }).index("by_key", ["key"]),

  // -------------------------------------------------------------------------
  // Fix #8: Resumable cross-provider account deletion jobs (not workspace-scoped)
  // -------------------------------------------------------------------------
  account_deletion_jobs: defineTable({
    user_id: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("convex_deleted"),
      v.literal("completed"),
      v.literal("failed")
    ),
    convex_deleted_at: v.optional(v.number()),
    auth_deleted_at: v.optional(v.number()),
    completed_at: v.optional(v.number()),
    attempt_count: v.number(),
    last_error: v.optional(v.string()),
    created_at: v.number(),
    updated_at: v.number(),
  }).index("by_user_id", ["user_id"]),

  // -------------------------------------------------------------------------
  // Fix #10: Per-user & global AI budgets and concurrency guards
  // -------------------------------------------------------------------------
  ai_usage_guards: defineTable({
    scope_key: v.string(), // "global" or "user:<subject>"
    active_requests: v.number(),
    active_lock_expires_at: v.number(),
    day_key: v.string(), // YYYY-MM-DD (UTC)
    daily_requests: v.number(),
    updated_at: v.number(),
  }).index("by_scope_key", ["scope_key"]),
});
