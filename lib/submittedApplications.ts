export type SubmittedTrack = "academia" | "scholarship" | "industry";

export type NormalizedPostStage =
  | "submitted"
  | "interview_action"
  | "decision_received";

export interface LocalPostSubOverride {
  status?: string;
  submitted_at?: number;
  decision_at?: number;
  outcome?: "admit_funded" | "admit_unfunded" | "waitlist" | "reject";
  funding_offer_notes?: string;
  status_portal_url?: string;
}

export interface SubmittedLorSummary {
  totalRequired: number;
  assigned: number;
  submitted: number;
  pendingRecommenders: {
    id: string;
    name: string;
    status: string;
  }[];
}

export interface SubmittedTestSummary {
  exam: string;
  requiredLabel: string;
  sent: boolean;
  testPrepId?: string;
}

export interface SubmittedApplicationItem {
  id: string;
  entityId: string;
  gradAppId?: string;
  programId?: string;
  track: SubmittedTrack;
  title: string;
  subtitle: string;
  degreeType?: string;
  location?: string;
  tier?: "reach" | "match" | "safety";
  preferenceRank?: number;
  qsRanking?: number;
  fundingType?: string;

  rawStatus: string;
  stage: NormalizedPostStage;
  statusLabel: string;
  outcome?: string;
  outcomeLabel?: string;
  isPositiveOutcome: boolean;
  isNegativeOutcome: boolean;

  submittedAt?: number;
  deadlineAt?: number;
  decisionAt?: number;
  followUpAt?: number;
  followUpNotes?: string;
  oaDate?: number;

  portalUrl?: string;
  statusPortalUrl?: string;
  portalUsername?: string;
  detailUrl: string;

  fundingNotes?: string;
  amount?: string;

  lors?: SubmittedLorSummary;
  tests: SubmittedTestSummary[];
  checklist?: {
    done: number;
    total: number;
  };
  looseEnds: string[];
  rawRecord: any;
}

export function isAcademiaSubmittedStatus(status?: string): boolean {
  return (
    status === "submitted" ||
    status === "interview_additional_requested" ||
    status === "decision_received"
  );
}

export function isScholarshipSubmittedStatus(status?: string): boolean {
  return status === "applied" || status === "awarded" || status === "rejected";
}

export function isIndustrySubmittedStatus(status?: string): boolean {
  if (!status) return false;
  return !["preparing_materials", "identified", "researching"].includes(status);
}

export function computeSubmittedCounts(params: {
  gradApps?: any[];
  programs?: any[];
  scholarships?: any[];
  applications?: any[];
}) {
  const { gradApps = [], programs = [], scholarships = [], applications = [] } = params;

  const submittedProgramIds = new Set<string>();

  for (const g of gradApps) {
    if (isAcademiaSubmittedStatus(g.status)) {
      submittedProgramIds.add(String(g.program_id));
    }
  }
  for (const p of programs) {
    if (p.status !== "dropped" && isAcademiaSubmittedStatus(p.status)) {
      submittedProgramIds.add(String(p._id));
    }
  }

  const academiaCount = submittedProgramIds.size;
  const scholarshipCount = scholarships.filter((s) =>
    isScholarshipSubmittedStatus(s.status)
  ).length;
  const industryCount = applications.filter((a) =>
    isIndustrySubmittedStatus(a.status)
  ).length;

  return {
    academiaCount,
    scholarshipCount,
    industryCount,
    totalCount: academiaCount + scholarshipCount + industryCount,
  };
}

function getAcademiaOutcomeLabel(outcome?: string): {
  label?: string;
  positive: boolean;
  negative: boolean;
} {
  switch (outcome) {
    case "admit_funded":
      return { label: "Admit (Funded)", positive: true, negative: false };
    case "admit_unfunded":
      return { label: "Admit (Self-Funded)", positive: true, negative: false };
    case "waitlist":
      return { label: "Waitlisted", positive: false, negative: false };
    case "reject":
      return { label: "Not Selected", positive: false, negative: true };
    default:
      return { label: undefined, positive: false, negative: false };
  }
}

export function buildSubmittedApplications(params: {
  gradApps?: any[];
  programs?: any[];
  scholarships?: any[];
  applications?: any[];
  testPreps?: any[];
  persons?: any[];
  localOverrides?: Record<string, LocalPostSubOverride>;
}): SubmittedApplicationItem[] {
  const {
    gradApps = [],
    programs = [],
    scholarships = [],
    applications = [],
    testPreps = [],
    persons = [],
    localOverrides = {},
  } = params;

  const personMap = new Map<string, any>(persons.map((p) => [String(p._id), p]));
  const gradAppByProgramId = new Map<string, any>(
    gradApps.map((ga) => [String(ga.program_id), ga])
  );

  const items: SubmittedApplicationItem[] = [];

  // 1. Academia Programs
  for (const prog of programs) {
    if (prog.status === "dropped") continue;
    const gradApp = gradAppByProgramId.get(String(prog._id));
    const itemId = `acad_${prog._id}`;
    const itemOverride = localOverrides[itemId];
    const gradOverride = gradApp ? localOverrides[String(gradApp._id)] : undefined;
    const override = itemOverride || gradOverride ? { ...gradOverride, ...itemOverride } : undefined;

    const rawStatus =
      override?.status ||
      (isAcademiaSubmittedStatus(gradApp?.status) ? gradApp?.status : undefined) ||
      (isAcademiaSubmittedStatus(prog.status) ? prog.status : undefined);

    if (!rawStatus || !isAcademiaSubmittedStatus(rawStatus)) continue;

    const univName = prog.university || prog.organization?.name || "University";
    const progName = prog.program_name || prog.department;
    const outcome = override?.outcome ?? gradApp?.outcome;
    const outcomeMeta = getAcademiaOutcomeLabel(outcome);

    let stage: NormalizedPostStage = "submitted";
    let statusLabel = "Submitted & Under Review";
    if (rawStatus === "interview_additional_requested") {
      stage = "interview_action";
      statusLabel = "Interview / Action Requested";
    } else if (rawStatus === "decision_received") {
      stage = "decision_received";
      statusLabel = outcomeMeta.label || "Decision Received";
    }

    // LOR readiness
    const lorEntries = gradApp?.lor_status || [];
    const totalLorReq = prog.requirements?.lor_count ?? lorEntries.length ?? 0;
    const submittedLors = lorEntries.filter((l: any) => l.status === "submitted").length;
    const pendingRecommenders = lorEntries
      .filter((l: any) => l.status !== "submitted")
      .map((l: any) => {
        const p = personMap.get(String(l.recommender_id));
        return {
          id: String(l.recommender_id),
          name: p?.name || "Recommender",
          status: l.status || "not_requested",
        };
      });

    const lorSummary: SubmittedLorSummary = {
      totalRequired: totalLorReq,
      assigned: lorEntries.length,
      submitted: submittedLors,
      pendingRecommenders,
    };

    // Test delivery verification (driven dynamically by DB test_preps + program requirements)
    const req = prog.requirements;
    const testSummaries: SubmittedTestSummary[] = [];
    const matchedTestKeys = new Set<string>();

    // Check if any language-category test in DB was already sent to this program
    const hasAnyLanguageSent = testPreps.some(
      (tp) =>
        (tp.category === "language" ||
          tp.test_type?.trim().toLowerCase() === "toefl" ||
          tp.test_type?.trim().toLowerCase() === "ielts") &&
        tp.score_sent_programs?.includes(prog._id)
    );

    const isReqTrue = (val: unknown) => val === "yes" || val === true;

    for (const tp of testPreps) {
      const rawType = (tp.test_type || "").trim();
      const normKey = rawType.toUpperCase();
      const lowerKey = rawType.toLowerCase().replace(/[^a-z0-9]/g, "_");
      const isSent = Boolean(tp.score_sent_programs?.includes(prog._id));

      // Check program requirements dynamically by field key, additional_exams, category, or gradApp
      const reqFieldVal = req ? req[`${lowerKey}_required`] : undefined;
      const minFieldVal = req ? req[`min_${lowerKey}_score`] : undefined;
      const isLanguageMatch =
        (tp.category === "language" || lowerKey === "toefl" || lowerKey === "ielts") &&
        req &&
        isReqTrue(req.toefl_required);

      const additionalMatch = req?.additional_exams?.find((ae: any) => {
        const aeName = (ae.name || "").trim().toUpperCase();
        return (
          aeName === normKey ||
          (tp.title && aeName === tp.title.trim().toUpperCase())
        );
      });

      const gradAppMatch = (gradApp?.test_scores_required || []).some(
        (t: string) => t.toUpperCase() === normKey
      );

      const isExplicitlyRequired =
        isReqTrue(reqFieldVal) ||
        Boolean(minFieldVal) ||
        isLanguageMatch ||
        (additionalMatch && additionalMatch.required === "yes") ||
        gradAppMatch;

      // Avoid flagging an alternate language exam if another DB language test is already sent
      if (isLanguageMatch && !isSent && hasAnyLanguageSent && !isReqTrue(reqFieldVal) && !minFieldVal) {
        continue;
      }

      if (isSent || isExplicitlyRequired) {
        matchedTestKeys.add(normKey);
        testSummaries.push({
          exam: rawType,
          requiredLabel: isExplicitlyRequired ? "Required" : "Sent",
          sent: isSent,
          testPrepId: tp._id,
        });
      }
    }

    // Surface any required additional_exams or gradApp.test_scores_required not yet seeded in test_preps
    if (req?.additional_exams && Array.isArray(req.additional_exams)) {
      for (const ae of req.additional_exams) {
        const name = (ae.name || "").trim();
        if (!name || ae.required !== "yes") continue;
        if (!matchedTestKeys.has(name.toUpperCase())) {
          matchedTestKeys.add(name.toUpperCase());
          testSummaries.push({
            exam: name,
            requiredLabel: "Required (Unseeded)",
            sent: false,
          });
        }
      }
    }

    for (const reqExam of gradApp?.test_scores_required || []) {
      if (!reqExam || reqExam === "none") continue;
      const upper = String(reqExam).trim().toUpperCase();
      if (!matchedTestKeys.has(upper)) {
        // If it's a language test and any language test was already sent, skip warning
        if ((upper === "TOEFL" || upper === "IELTS") && hasAnyLanguageSent) continue;
        matchedTestKeys.add(upper);
        testSummaries.push({
          exam: String(reqExam),
          requiredLabel: "Required (Unseeded)",
          sent: false,
        });
      }
    }

    // Also inspect any `*_required: "yes"` fields in prog.requirements not yet seeded in test_preps
    if (req && typeof req === "object") {
      for (const [k, v] of Object.entries(req)) {
        if (!k.endsWith("_required") || !isReqTrue(v)) continue;
        const prefix = k.slice(0, -"_required".length).toUpperCase();
        // Only treat standard test-score keys (`*_required` that aren't non-exam flags)
        if (["PERSONAL_STATEMENT", "WRITING_SAMPLE", "FOREIGN_LANGUAGE"].includes(prefix)) {
          continue;
        }
        if (prefix === "TOEFL" && (hasAnyLanguageSent || matchedTestKeys.has("IELTS"))) {
          continue;
        }
        if (!matchedTestKeys.has(prefix)) {
          matchedTestKeys.add(prefix);
          testSummaries.push({
            exam: prefix,
            requiredLabel: "Required (Unseeded)",
            sent: false,
          });
        }
      }
    }

    // Checklist completion
    const rawChecklist =
      prog.requirements_checklist && prog.requirements_checklist.length > 0
        ? prog.requirements_checklist
        : gradApp?.required_docs_checklist || [];
    const checklistDone = rawChecklist.filter((c: any) => Boolean(c.done)).length;

    // Loose ends (actionable post-submission checks)
    const looseEnds: string[] = [];
    if (pendingRecommenders.length > 0) {
      looseEnds.push(
        `${pendingRecommenders.length} LOR${pendingRecommenders.length > 1 ? "s" : ""} pending (${pendingRecommenders.map((r: any) => r.name).join(", ")})`
      );
    } else if (totalLorReq > 0 && submittedLors < totalLorReq) {
      looseEnds.push(`${totalLorReq - submittedLors} LOR slot${totalLorReq - submittedLors > 1 ? "s" : ""} unassigned/pending`);
    }

    for (const t of testSummaries) {
      if (!t.sent) {
        looseEnds.push(`${t.exam} score not marked sent`);
      }
    }

    const resolvedStatusPortalUrl =
      override?.status_portal_url ??
      gradApp?.status_portal_url ??
      prog.status_portal_url;

    if (!prog.portal_url && !resolvedStatusPortalUrl) {
      looseEnds.push("Missing portal URL");
    }

    if (rawStatus === "interview_additional_requested") {
      looseEnds.push("Interview / additional materials requested");
    }

    const activeDeadline =
      prog.has_biyearly_intake &&
      prog.target_intake === "secondary" &&
      prog.secondary_intake_deadline
        ? prog.secondary_intake_deadline
        : prog.application_deadline;

    items.push({
      id: `acad_${prog._id}`,
      entityId: String(prog._id),
      gradAppId: gradApp?._id ? String(gradApp._id) : undefined,
      programId: String(prog._id),
      track: "academia",
      title: univName,
      subtitle: `${progName} (${prog.degree_type})`,
      degreeType: prog.degree_type,
      location: prog.organization?.location,
      tier: prog.tier,
      preferenceRank: prog.preference_rank,
      qsRanking: prog.organization?.qs_ranking,
      fundingType: prog.funding_type,

      rawStatus,
      stage,
      statusLabel,
      outcome,
      outcomeLabel: outcomeMeta.label,
      isPositiveOutcome:
        outcomeMeta.positive ||
        (rawStatus === "decision_received" && !outcomeMeta.negative && outcome !== "waitlist"),
      isNegativeOutcome: outcomeMeta.negative,

      submittedAt: override?.submitted_at ?? gradApp?.submitted_at,
      deadlineAt: activeDeadline,
      decisionAt: override?.decision_at ?? gradApp?.decision_at,

      portalUrl: prog.portal_url,
      statusPortalUrl: resolvedStatusPortalUrl,
      portalUsername: prog.portal_username,
      detailUrl: `/academia/${prog._id}`,

      fundingNotes: override?.funding_offer_notes ?? gradApp?.funding_offer_notes,

      lors: lorSummary,
      tests: testSummaries,
      checklist: {
        done: checklistDone,
        total: rawChecklist.length,
      },
      looseEnds,
      rawRecord: { program: prog, gradApp },
    });
  }

  // 2. Scholarships
  for (const sch of scholarships) {
    if (!isScholarshipSubmittedStatus(sch.status)) continue;
    const itemId = `sch_${sch._id}`;
    const schOverride = localOverrides[itemId];
    const resolvedStatusPortalUrl =
      schOverride?.status_portal_url ?? sch.status_portal_url;

    let stage: NormalizedPostStage = "submitted";
    let statusLabel = "Applied & Awaiting Result";
    let isPositiveOutcome = false;
    let isNegativeOutcome = false;

    if (sch.status === "awarded") {
      stage = "decision_received";
      statusLabel = "Awarded";
      isPositiveOutcome = true;
    } else if (sch.status === "rejected") {
      stage = "decision_received";
      statusLabel = "Not Selected";
      isNegativeOutcome = true;
    }

    const looseEnds: string[] = [];
    if (sch.status === "applied" && sch.follow_up_date && sch.follow_up_date <= Date.now()) {
      looseEnds.push("Follow-up check-in due");
    }
    if (!sch.application_portal && !sch.link && !resolvedStatusPortalUrl) {
      looseEnds.push("No portal/reference URL");
    }

    const linkedUniv = sch.program?.university
      ? `For ${sch.program.university}`
      : undefined;

    items.push({
      id: `sch_${sch._id}`,
      entityId: String(sch._id),
      programId: sch.program_id ? String(sch.program_id) : undefined,
      track: "scholarship",
      title: sch.name,
      subtitle: [sch.provider, sch.amount, linkedUniv].filter(Boolean).join(" • "),
      location: sch.organization?.location,

      rawStatus: sch.status,
      stage,
      statusLabel,
      outcome: sch.status === "awarded" ? "awarded" : sch.status === "rejected" ? "rejected" : undefined,
      outcomeLabel: sch.status === "awarded" ? "Awarded" : sch.status === "rejected" ? "Rejected" : undefined,
      isPositiveOutcome,
      isNegativeOutcome,

      submittedAt: sch.applied_at,
      deadlineAt: sch.deadline,
      decisionAt: sch.decision_date,
      followUpAt: sch.follow_up_date,
      followUpNotes: sch.follow_up_notes,

      portalUrl: sch.application_portal || sch.link,
      statusPortalUrl: resolvedStatusPortalUrl,
      detailUrl: "/academia/scholarships",
      amount: sch.amount,
      fundingNotes: sch.notes,

      tests: [],
      looseEnds,
      rawRecord: sch,
    });
  }

  // 3. 8th Sem Industry Track
  for (const app of applications) {
    if (!isIndustrySubmittedStatus(app.status)) continue;
    const itemId = `ind_${app._id}`;
    const indOverride = localOverrides[itemId];
    const resolvedStatusPortalUrl =
      indOverride?.status_portal_url ?? app.status_portal_url;

    const orgName = app.organization?.name || app.opportunity?.title || "Company";
    const roleTitle = app.opportunity?.title || "Internship Role";

    let stage: NormalizedPostStage = "submitted";
    let statusLabel = "Submitted & Under Review";
    let isPositiveOutcome = false;
    let isNegativeOutcome = false;

    if (app.status === "oa_or_initial_chat") {
      stage = "interview_action";
      statusLabel = "OA / Initial Screening";
    } else if (
      ["interview_or_proposal", "interview_scheduled", "interview_complete"].includes(
        app.status
      )
    ) {
      stage = "interview_action";
      statusLabel = "Interview Stage";
    } else if (app.status === "awaiting_response") {
      stage = "submitted";
      statusLabel = "Awaiting Response";
    } else if (app.status === "offer" || app.status === "offer_or_accepted") {
      stage = "decision_received";
      statusLabel = "Offer Extended";
      isPositiveOutcome = true;
    } else if (
      ["rejected", "withdrawn", "ghosted", "declined", "refused", "not_proceeded"].includes(
        app.status
      )
    ) {
      stage = "decision_received";
      statusLabel = app.status.replace(/_/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase());
      isNegativeOutcome = true;
    }

    const looseEnds: string[] = [];
    if (app.oa_date && app.oa_date >= Date.now() && app.status === "oa_or_initial_chat") {
      looseEnds.push("Upcoming Online Assessment");
    }
    if (app.follow_up_date && app.follow_up_date <= Date.now() && stage !== "decision_received") {
      looseEnds.push("Recruiter follow-up due");
    }

    items.push({
      id: `ind_${app._id}`,
      entityId: String(app._id),
      track: "industry",
      title: orgName,
      subtitle: roleTitle,
      location: app.organization?.location,
      preferenceRank: app.opportunity?.preference_rank,

      rawStatus: app.status,
      stage,
      statusLabel,
      outcome: app.outcome,
      outcomeLabel: stage === "decision_received" ? statusLabel : undefined,
      isPositiveOutcome,
      isNegativeOutcome,

      submittedAt: app.applied_at || app.submitted_at,
      deadlineAt: app.opportunity?.application_deadline,
      decisionAt: app.decision_date,
      followUpAt: app.follow_up_date,
      followUpNotes: app.follow_up_notes,
      oaDate: app.oa_date,

      portalUrl: app.portal_url || app.opportunity?.website,
      statusPortalUrl: resolvedStatusPortalUrl,
      detailUrl: app.opportunity ? `/8thsemapplications/${app.opportunity._id}` : "/8thsemapplications",

      tests: [],
      looseEnds,
      rawRecord: app,
    });
  }

  return items;
}
