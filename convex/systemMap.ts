import { query } from "./_generated/server";
import { v } from "convex/values";

export interface SystemMapItem {
  id: string;
  track: "academia" | "industry";
  category: "program_deadline" | "scholarship_deadline" | "test_date" | "test_registration" | "job_deadline" | "interview" | "follow_up" | "custom";
  title: string;
  subtitle: string;
  date: number;
  daysLeft: number;
  status?: string;
  tier?: "reach" | "match" | "safety";
  linkUrl: string;
  urgency: "critical" | "high" | "medium" | "low";
  horizon: "overdue" | "immediate_7d" | "active_30d" | "medium_90d" | "future";
  details?: Record<string, any>;
}

export interface ReadinessAlert {
  id: string;
  type: "warning" | "danger" | "info";
  title: string;
  description: string;
  linkUrl: string;
  track: "academia" | "industry";
}

export const getSystemMapData = query({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const timelineItems: SystemMapItem[] = [];
    const alerts: ReadinessAlert[] = [];

    // 1. Fetch All Relevant Tables
    const [
      programs,
      organizations,
      testPreps,
      scholarships,
      opportunities,
      applications,
      persons,
      customEvents,
    ] = await Promise.all([
      ctx.db.query("programs").collect(),
      ctx.db.query("organizations").collect(),
      ctx.db.query("test_preps").collect(),
      ctx.db.query("scholarships").collect(),
      ctx.db.query("opportunities").collect(),
      ctx.db.query("applications").collect(),
      ctx.db.query("persons").collect(),
      ctx.db.query("deadline_events").collect(),
    ]);

    const orgMap = new Map(organizations.map((org) => [org._id, org]));
    const programMap = new Map(programs.map((p) => [p._id, p]));
    const oppMap = new Map(opportunities.map((o) => [o._id, o]));
    const appMap = new Map(applications.map((a) => [a._id, a]));

    const oppAppMap = new Map<string, typeof applications[0]>();
    for (const app of applications) {
      oppAppMap.set(app.opportunity_id, app);
    }

    // Helper: Horizon determination
    const getHorizon = (days: number): SystemMapItem["horizon"] => {
      if (days < 0) return "overdue";
      if (days <= 7) return "immediate_7d";
      if (days <= 30) return "active_30d";
      if (days <= 90) return "medium_90d";
      return "future";
    };

    // Helper: Urgency determination
    const getUrgency = (days: number): SystemMapItem["urgency"] => {
      if (days <= 3) return "critical";
      if (days <= 10) return "high";
      if (days <= 30) return "medium";
      return "low";
    };

    // ─── A. Process Academia Programs ─────────────────────────────────────────
    for (const prog of programs) {
      if (prog.status === "dropped") continue;

      const org = orgMap.get(prog.organization_id);
      const univName = prog.university || org?.name || "University";
      const progName = prog.program_name || prog.department;

      const isAcademiaSubmitted = 
        prog.status === "submitted" || 
        prog.status === "interview_additional_requested" || 
        prog.status === "decision_received";

      const hasBiyearly = Boolean(prog.has_biyearly_intake);
      const targetIntake = prog.target_intake || "primary";
      const primaryTerm = prog.primary_intake_term || "Fall";
      const secondaryTerm = prog.secondary_intake_term || "Spring";

      // 1. Primary Application Deadline
      if (prog.application_deadline) {
        const days = Math.ceil((prog.application_deadline - now) / (1000 * 60 * 60 * 24));
        const isTarget = !hasBiyearly || targetIntake === "primary" || targetIntake === "both";
        
        // If already submitted in the past, not overdue
        if (days < 0 && isAcademiaSubmitted) {
          // Submitted past deadline
        } else {
          timelineItems.push({
            id: `prog_app_${prog._id}`,
            track: "academia",
            category: "program_deadline",
            title: univName,
            subtitle: hasBiyearly 
              ? `${progName} (${primaryTerm} ${isTarget ? "Target" : "Alternate"} Deadline)`
              : `${progName} (Application Deadline)`,
            date: prog.application_deadline,
            daysLeft: days,
            status: prog.status,
            tier: prog.tier,
            linkUrl: `/academia/${prog._id}`,
            urgency: isAcademiaSubmitted ? "low" : (isTarget ? getUrgency(days) : "low"),
            horizon: getHorizon(days),
            details: {
              portal_url: prog.portal_url,
              degree_type: prog.degree_type,
              term: primaryTerm,
              is_target_intake: isTarget,
            },
          });

          // Readiness Check: Deadline approaching but status early (only if active target and unsubmitted)
          if (isTarget && !isAcademiaSubmitted && days >= 0 && days <= 14 && (prog.status === "shortlisted" || prog.status === "under_consideration")) {
            alerts.push({
              id: `alert_prog_urgent_${prog._id}`,
              type: "danger",
              title: `Imminent Deadline: ${univName} (${primaryTerm})`,
              description: `${progName} ${primaryTerm} deadline is in ${days} days, but application status is still '${prog.status.replace('_', ' ')}'.`,
              linkUrl: `/academia/${prog._id}`,
              track: "academia",
            });
          }
        }
      }

      // 2. Secondary Application Deadline (if biyearly)
      if (hasBiyearly && prog.secondary_intake_deadline) {
        const days = Math.ceil((prog.secondary_intake_deadline - now) / (1000 * 60 * 60 * 24));
        const isTarget = targetIntake === "secondary" || targetIntake === "both";

        if (days < 0 && isAcademiaSubmitted) {
          // Submitted past deadline
        } else {
          timelineItems.push({
            id: `prog_sec_${prog._id}`,
            track: "academia",
            category: "program_deadline",
            title: univName,
            subtitle: `${progName} (${secondaryTerm} ${isTarget ? "Target" : "Alternate"} Deadline)`,
            date: prog.secondary_intake_deadline,
            daysLeft: days,
            status: prog.status,
            tier: prog.tier,
            linkUrl: `/academia/${prog._id}`,
            urgency: isAcademiaSubmitted ? "low" : (isTarget ? getUrgency(days) : "low"),
            horizon: getHorizon(days),
            details: {
              portal_url: prog.portal_url,
              degree_type: prog.degree_type,
              term: secondaryTerm,
              is_target_intake: isTarget,
            },
          });

          // Readiness Check for Secondary target
          if (isTarget && !isAcademiaSubmitted && days >= 0 && days <= 14 && (prog.status === "shortlisted" || prog.status === "under_consideration")) {
            alerts.push({
              id: `alert_prog_sec_urgent_${prog._id}`,
              type: "danger",
              title: `Imminent Deadline: ${univName} (${secondaryTerm})`,
              description: `${progName} ${secondaryTerm} deadline is in ${days} days, but application status is still '${prog.status.replace('_', ' ')}'.`,
              linkUrl: `/academia/${prog._id}`,
              track: "academia",
            });
          }
        }
      }

      // 3. Scholarship Deadlines
      // Primary Scholarship Deadline
      if (prog.scholarship_deadline && (!hasBiyearly || targetIntake === "primary" || targetIntake === "both")) {
        const days = Math.ceil((prog.scholarship_deadline - now) / (1000 * 60 * 60 * 24));
        if (days >= 0 || !isAcademiaSubmitted) {
          timelineItems.push({
            id: `prog_sch_${prog._id}`,
            track: "academia",
            category: "scholarship_deadline",
            title: univName,
            subtitle: `${progName} (${primaryTerm} Priority Scholarship Deadline)`,
            date: prog.scholarship_deadline,
            daysLeft: days,
            status: prog.status,
            tier: prog.tier,
            linkUrl: `/academia/${prog._id}`,
            urgency: isAcademiaSubmitted ? "low" : getUrgency(days),
            horizon: getHorizon(days),
            details: {
              term: primaryTerm,
            },
          });
        }
      }

      // Secondary Scholarship Deadline
      if (hasBiyearly && prog.secondary_scholarship_deadline && (targetIntake === "secondary" || targetIntake === "both")) {
        const days = Math.ceil((prog.secondary_scholarship_deadline - now) / (1000 * 60 * 60 * 24));
        if (days >= 0 || !isAcademiaSubmitted) {
          timelineItems.push({
            id: `prog_sec_sch_${prog._id}`,
            track: "academia",
            category: "scholarship_deadline",
            title: univName,
            subtitle: `${progName} (${secondaryTerm} Priority Scholarship Deadline)`,
            date: prog.secondary_scholarship_deadline,
            daysLeft: days,
            status: prog.status,
            tier: prog.tier,
            linkUrl: `/academia/${prog._id}`,
            urgency: isAcademiaSubmitted ? "low" : getUrgency(days),
            horizon: getHorizon(days),
            details: {
              term: secondaryTerm,
            },
          });
        }
      }
    }

    // ─── B. Process Test Preps ────────────────────────────────────────────────
    for (const test of testPreps) {
      const displayName = test.title || test.test_type;

      // 1. Target Exam Date
      if (test.target_date && test.status !== "completed") {
        const days = Math.ceil((test.target_date - now) / (1000 * 60 * 60 * 24));
        timelineItems.push({
          id: `test_target_${test._id}`,
          track: "academia",
          category: "test_date",
          title: `${displayName} Examination`,
          subtitle: `Target Score: ${test.score_target} (${test.status})`,
          date: test.target_date,
          daysLeft: days,
          status: test.status,
          linkUrl: `/academia/tests`,
          urgency: getUrgency(days),
          horizon: getHorizon(days),
          details: {
            test_center: test.test_center,
            portal_url: test.portal_url,
            mock_count: test.practice_log?.length || 0,
          },
        });

        // Test Readiness Alert: within 21 days but no practice mocks logged
        if (days >= 0 && days <= 21 && (!test.practice_log || test.practice_log.length === 0)) {
          alerts.push({
            id: `alert_test_nomocks_${test._id}`,
            type: "warning",
            title: `No Practice Mocks: ${displayName}`,
            description: `Exam is in ${days} days, but no diagnostic or practice scores have been logged yet.`,
            linkUrl: `/academia/tests`,
            track: "academia",
          });
        }
      }

      // 2. Registration Deadline
      if (test.registration_deadline && test.status === "planned") {
        const days = Math.ceil((test.registration_deadline - now) / (1000 * 60 * 60 * 24));
        timelineItems.push({
          id: `test_reg_${test._id}`,
          track: "academia",
          category: "test_registration",
          title: `${displayName} Registration Closes`,
          subtitle: `Slot Booking Deadline`,
          date: test.registration_deadline,
          daysLeft: days,
          status: "planned",
          linkUrl: `/academia/tests`,
          urgency: getUrgency(days),
          horizon: getHorizon(days),
          details: {
            portal_url: test.portal_url,
          },
        });
      }
    }

    // ─── C. Process Independent Scholarships ──────────────────────────────────
    for (const sch of scholarships) {
      if (sch.status === "rejected" || sch.status === "awarded") continue;
      if (sch.deadline) {
        const linkedProg = sch.program_id ? programMap.get(sch.program_id) : undefined;
        const days = Math.ceil((sch.deadline - now) / (1000 * 60 * 60 * 24));

        // If already applied and deadline passed, it was fulfilled, not overdue
        if (days < 0 && sch.status === "applied") {
          continue;
        }

        timelineItems.push({
          id: `sch_${sch._id}`,
          track: "academia",
          category: "scholarship_deadline",
          title: sch.name,
          subtitle: linkedProg ? `For: ${linkedProg.university} (${sch.provider})` : `${sch.provider} Scholarship`,
          date: sch.deadline,
          daysLeft: days,
          status: sch.status,
          linkUrl: `/academia/scholarships`,
          urgency: sch.status === "applied" ? "low" : getUrgency(days),
          horizon: getHorizon(days),
          details: {
            amount: sch.amount,
            portal: sch.application_portal || sch.link,
          },
        });
      }
    }

    // ─── D. Process Industry Opportunities & Applications ─────────────────────
    for (const opp of opportunities) {
      if (opp.status === "archived") continue;
      const org = orgMap.get(opp.organization_id);
      const companyName = org?.name || "Company";

      const app = (opp.application_id ? appMap.get(opp.application_id) : null) || oppAppMap.get(opp._id);
      const appStatus = app?.status;

      // Determine if application is already submitted or advanced past initial preparation
      const isIndustrySubmitted = app ? (
        app.status !== "preparing_materials" &&
        app.status !== "identified" &&
        app.status !== "researching"
      ) : false;

      // Application Deadline
      if (opp.application_deadline) {
        const days = Math.ceil((opp.application_deadline - now) / (1000 * 60 * 60 * 24));

        // If the application was ALREADY submitted or sent outreach:
        // A past deadline (days < 0) is COMPLETED and NOT overdue!
        // We do not treat it as an unfulfilled overdue action item.
        if (days < 0 && isIndustrySubmitted) {
          // Already submitted in the past, not overdue!
        } else {
          timelineItems.push({
            id: `opp_deadline_${opp._id}`,
            track: "industry",
            category: "job_deadline",
            title: companyName,
            subtitle: `${opp.title} (${opp.type})`,
            date: opp.application_deadline,
            daysLeft: days,
            status: appStatus || opp.status,
            linkUrl: `/8thsemapplications/${opp._id}`,
            urgency: isIndustrySubmitted ? "low" : getUrgency(days),
            horizon: getHorizon(days),
            details: {
              type: opp.type,
              department: opp.department,
            },
          });

          // Bottleneck Alert for Industry: deadline approaching (< 7 days) and still unsubmitted
          if (!isIndustrySubmitted && days >= 0 && days <= 7) {
            alerts.push({
              id: `alert_opp_urgent_${opp._id}`,
              type: "danger",
              title: `Imminent Deadline: ${companyName}`,
              description: `${opp.title} deadline is in ${days} days, but application has not been submitted yet.`,
              linkUrl: `/8thsemapplications/${opp._id}`,
              track: "industry",
            });
          }
        }
      }

      // Application active stages & scheduled interviews
      if (app && app.interview_dates && app.interview_dates.length > 0) {
        for (let i = 0; i < app.interview_dates.length; i++) {
          const intDate = app.interview_dates[i];
          const days = Math.ceil((intDate - now) / (1000 * 60 * 60 * 24));
          // Only show upcoming interviews or today's interviews (past interviews have already happened)
          if (days >= 0) {
            timelineItems.push({
              id: `int_${app._id}_${i}`,
              track: "industry",
              category: "interview",
              title: companyName,
              subtitle: `${opp.title} - Round ${i + 1} Interview`,
              date: intDate,
              daysLeft: days,
              status: app.status,
              linkUrl: `/8thsemapplications/${opp._id}`,
              urgency: getUrgency(days),
              horizon: getHorizon(days),
              details: {
                round: i + 1,
              },
            });
          }
        }
      }
    }

    // ─── E. Process Recruiter & Contact Follow-Ups ─────────────────────────────
    for (const p of persons) {
      if (p.follow_up_at) {
        const org = p.organization_id ? orgMap.get(p.organization_id) : undefined;
        const days = Math.ceil((p.follow_up_at - now) / (1000 * 60 * 60 * 24));
        timelineItems.push({
          id: `person_fu_${p._id}`,
          track: p.role === "professor_pi" || p.role === "recommender" ? "academia" : "industry",
          category: "follow_up",
          title: `Follow Up: ${p.name}`,
          subtitle: `${p.role.replace(/_/g, ' ')}${org ? ` @ ${org.name}` : ''}`,
          date: p.follow_up_at,
          daysLeft: days,
          linkUrl: `/contacts`,
          urgency: getUrgency(days),
          horizon: getHorizon(days),
          details: {
            email: p.email,
          },
        });

        if (days < 0) {
          alerts.push({
            id: `alert_person_overdue_${p._id}`,
            type: "info",
            title: `Overdue Follow-Up: ${p.name}`,
            description: `Scheduled check-in was due ${Math.abs(days)} day(s) ago.`,
            linkUrl: `/contacts`,
            track: p.role === "professor_pi" || p.role === "recommender" ? "academia" : "industry",
          });
        }
      }
    }

    // ─── F. Process Custom Deadline Events ────────────────────────────────────
    for (const ev of customEvents) {
      const days = Math.ceil((ev.date - now) / (1000 * 60 * 60 * 24));
      timelineItems.push({
        id: `event_${ev._id}`,
        track: ev.track,
        category: "custom",
        title: ev.label,
        subtitle: `Custom milestone (${ev.linked_entity_type.replace(/_/g, ' ')})`,
        date: ev.date,
        daysLeft: days,
        linkUrl: ev.track === "academia" ? "/academia" : "/8thsemapplications",
        urgency: getUrgency(days),
        horizon: getHorizon(days),
      });
    }

    // Sort timeline ascending by date (earliest upcoming first)
    timelineItems.sort((a, b) => a.date - b.date);

    // ─── G. Compute Decision Funnels & Decision Forks ──────────────────────────
    const nonDroppedPrograms = programs.filter(p => p.status !== "dropped");
    const academiaFunnel = {
      total: nonDroppedPrograms.length,
      byTier: {
        reach: nonDroppedPrograms.filter(p => p.tier === "reach").length,
        match: nonDroppedPrograms.filter(p => p.tier === "match").length,
        safety: nonDroppedPrograms.filter(p => p.tier === "safety").length,
      },
      byStatus: {
        shortlisted: nonDroppedPrograms.filter(p => p.status === "shortlisted" || p.status === "under_consideration").length,
        prepAndChecklist: nonDroppedPrograms.filter(p => 
          p.status === "requirements_mapped" || 
          p.status === "test_prep_in_progress" || 
          p.status === "sop_drafting" || 
          p.status === "lors_requested" || 
          p.status === "materials_complete"
        ).length,
        submitted: nonDroppedPrograms.filter(p => p.status === "submitted" || p.status === "interview_additional_requested").length,
        decisionReceived: nonDroppedPrograms.filter(p => p.status === "decision_received").length,
      },
    };

    const activeOpps = opportunities.filter(o => o.status !== "archived");
    const industryFunnel = {
      total: activeOpps.length,
      byStatus: {
        draft: activeOpps.filter(o => o.status === "draft").length,
        active: activeOpps.filter(o => o.status === "active").length,
        interviews: applications.filter(a => a.status === "oa_or_initial_chat" || a.status === "interview_or_proposal").length,
        offers: applications.filter(a => a.status === "offer_or_accepted").length,
      },
    };

    // Decision Forks (active decision forks: admitted programs or job offers)
    const admittedPrograms = nonDroppedPrograms.filter(p => p.status === "decision_received");
    const offersReceived = applications.filter(a => a.status === "offer_or_accepted");

    const decisionForks = {
      hasForks: admittedPrograms.length > 0 || offersReceived.length > 0,
      admittedProgramsCount: admittedPrograms.length,
      offersCount: offersReceived.length,
      items: [
        ...admittedPrograms.map(p => ({
          id: p._id,
          type: "academia_admit",
          title: p.university,
          subtitle: `${p.program_name || p.department} (${p.tier.toUpperCase()})`,
          linkUrl: `/academia/${p._id}`,
        })),
        ...offersReceived.map(a => {
          const opp = oppMap.get(a.opportunity_id);
          const org = opp ? orgMap.get(opp.organization_id) : undefined;
          return {
            id: a._id,
            type: "industry_offer",
            title: org?.name || "Company Offer",
            subtitle: opp?.title || "Role Offer",
            linkUrl: opp ? `/8thsemapplications/${opp._id}` : "/8thsemapplications",
          };
        }),
      ],
    };

    // ─── H. Summary Stats & Next Milestone ────────────────────────────────────
    const upcomingFutureItems = timelineItems.filter(item => item.daysLeft >= 0);
    const nextMilestone = upcomingFutureItems.length > 0 ? upcomingFutureItems[0] : null;
    const upcoming30dCount = timelineItems.filter(i => i.daysLeft >= 0 && i.daysLeft <= 30).length;
    const pendingDecisionsCount = 
      nonDroppedPrograms.filter(p => p.status === "submitted" || p.status === "interview_additional_requested" || p.status === "decision_received").length +
      applications.filter(a => 
        a.status === "submitted_or_outreach" || 
        a.status === "applied_outreach_sent" || 
        a.status === "oa_or_initial_chat" || 
        a.status === "awaiting_response" || 
        a.status === "interview_scheduled" || 
        a.status === "interview_or_proposal" || 
        a.status === "interview_complete" || 
        a.status === "offer" || 
        a.status === "offer_or_accepted"
      ).length;

    return {
      timeline: timelineItems,
      funnel: {
        academia: academiaFunnel,
        industry: industryFunnel,
      },
      decisionForks,
      alerts,
      stats: {
        nextMilestone,
        upcoming30dCount,
        pendingDecisionsCount,
        alertsCount: alerts.length,
        totalTrackedAcademia: nonDroppedPrograms.length,
        totalTrackedIndustry: activeOpps.length,
      },
    };
  },
});
