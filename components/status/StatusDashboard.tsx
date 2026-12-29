"use client";

import React, { useState, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspace, useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { useNow } from "@/lib/hooks";
import { useFeedback } from "@/components/ui/feedback";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Award,
  Banknote,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  FileCheck2,
  GitFork,
  GraduationCap,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  Pencil,
  Search,
  Sparkles,
  Trophy,
  UserCheck,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog } from "@/components/ui/dialog";
import { cn, formatDate, toSafeExternalUrl, toDateInputValue, fromDateInputValue } from "@/lib/utils";
import { AcademiaHeaderNav } from "@/components/academia/AcademiaHeaderNav";
import {
  buildSubmittedApplications,
  computeSubmittedCounts,
  LocalPostSubOverride,
  NormalizedPostStage,
  SubmittedApplicationItem,
  SubmittedTrack,
} from "@/lib/submittedApplications";

const LOCAL_OVERRIDE_KEY = "launchpad_grad_post_sub_overrides_v1";
const OVERRIDE_CHANGE_EVENT = "launchpad:post-sub-overrides";
const EMPTY_OVERRIDES: Record<string, LocalPostSubOverride> = {};
let cachedOverridesRaw: string | null = null;
let cachedOverridesVal: Record<string, LocalPostSubOverride> = EMPTY_OVERRIDES;

function subscribeOverrides(onStoreChange: () => void) {
  const handler = () => onStoreChange();
  window.addEventListener("storage", handler);
  window.addEventListener(OVERRIDE_CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(OVERRIDE_CHANGE_EVENT, handler);
  };
}

function getOverridesSnapshot(): Record<string, LocalPostSubOverride> {
  try {
    const raw = localStorage.getItem(LOCAL_OVERRIDE_KEY);
    if (!raw) {
      cachedOverridesRaw = null;
      cachedOverridesVal = EMPTY_OVERRIDES;
      return EMPTY_OVERRIDES;
    }
    if (raw === cachedOverridesRaw) {
      return cachedOverridesVal;
    }
    cachedOverridesRaw = raw;
    cachedOverridesVal = JSON.parse(raw);
    return cachedOverridesVal;
  } catch {
    return EMPTY_OVERRIDES;
  }
}

type TrackViewFilter = "all" | "academia_group" | "academia" | "scholarship" | "industry";

function resolveTrackParam(param?: string | null): TrackViewFilter {
  if (param === "academia") return "academia_group";
  if (param === "scholarship") return "scholarship";
  if (param === "industry") return "industry";
  return "all";
}

export function StatusDashboard({
  defaultTrack,
}: {
  defaultTrack?: "all" | SubmittedTrack;
}) {
  const { toast } = useFeedback();
  const { useCaseConfig } = useWorkspace();
  const allowAcademia = useCaseConfig.tracks.academia;
  const allowIndustry = useCaseConfig.tracks.industry;
  const allowBothTracks = allowAcademia && allowIndustry;
  const now = useNow();
  const router = useRouter();
  const searchParams = useSearchParams();

  const gradApps = useWorkspaceQuery(api.gradApplications.getPipeline);
  const programs = useWorkspaceQuery(api.programs.listWithOrg);
  const scholarships = useWorkspaceQuery(api.scholarships.listAll);
  const applications = useWorkspaceQuery(api.applications.listWithDetails);
  const testPreps = useWorkspaceQuery(api.testPreps.listAll);
  const persons = useWorkspaceQuery(api.persons.listWithOrg);

  const updateGradStatus = useWorkspaceMutation(api.gradApplications.updateStatus);
  const updatePostSubmission = useWorkspaceMutation(api.gradApplications.updatePostSubmission);
  const updateProgram = useWorkspaceMutation(api.programs.update);
  const updateScholarship = useWorkspaceMutation(api.scholarships.update);
  const updateIndustryTracking = useWorkspaceMutation(api.applications.updateTracking);
  const toggleScoreSent = useWorkspaceMutation(api.testPreps.toggleScoreSent);
  const seedTestsFromRequirements = useWorkspaceMutation(api.testPreps.seedFromRequirements);
  const saveTestPrep = useWorkspaceMutation(api.testPreps.saveTestPrep);
  const [isSeedingTests, setIsSeedingTests] = useState(false);

  const urlTrackParam = searchParams?.get("track");

  const initialTrack: TrackViewFilter = defaultTrack
    ? resolveTrackParam(defaultTrack)
    : resolveTrackParam(urlTrackParam);

  const [trackOverride, setTrackOverride] = useState<{
    urlParam: string | null;
    value: TrackViewFilter;
  } | null>(null);
  const rawTrackFilter: TrackViewFilter =
    !defaultTrack && urlTrackParam !== null
      ? trackOverride?.urlParam === urlTrackParam
        ? trackOverride.value
        : initialTrack
      : trackOverride?.value ?? initialTrack;
  const trackFilter: TrackViewFilter = !allowBothTracks
    ? allowAcademia
      ? rawTrackFilter === "academia" || rawTrackFilter === "scholarship"
        ? rawTrackFilter
        : "academia_group"
      : "industry"
    : rawTrackFilter;
  const setTrackFilter = (value: TrackViewFilter) =>
    setTrackOverride({ urlParam: urlTrackParam, value });

  const [stageState, setStageState] = useState<{
    urlParam: string | null;
    value: "all" | NormalizedPostStage | "loose_ends";
  }>({ urlParam: urlTrackParam, value: "all" });
  const stageFilter =
    !defaultTrack && urlTrackParam !== null && stageState.urlParam !== urlTrackParam
      ? "all"
      : stageState.value;
  const setStageFilter = (value: "all" | NormalizedPostStage | "loose_ends") =>
    setStageState({ urlParam: urlTrackParam, value });

  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<
    "attention" | "submitted_desc" | "decision_asc" | "alpha" | "preference"
  >("attention");
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [hideLooseBanner, setHideLooseBanner] = useState(false);

  // Local fallback overrides for post-submission metadata if backend updatePostSubmission is not yet pushed
  const localOverrides = useSyncExternalStore(
    subscribeOverrides,
    getOverridesSnapshot,
    () => EMPTY_OVERRIDES
  );

  const saveLocalOverride = (id: string, patch: LocalPostSubOverride) => {
    const prev = getOverridesSnapshot();
    const next = {
      ...prev,
      [id]: { ...(prev[id] || {}), ...patch },
    };
    try {
      localStorage.setItem(LOCAL_OVERRIDE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(OVERRIDE_CHANGE_EVENT));
    } catch {
      // ignore
    }
  };

  // Modal state for editing status / outcome / portal info
  const [editingItem, setEditingItem] = useState<SubmittedApplicationItem | null>(
    null
  );
  const [isSavingModal, setIsSavingModal] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [modalForm, setModalForm] = useState({
    status: "",
    outcome: "",
    submittedAt: "",
    decisionAt: "",
    oaAt: "",
    followUpAt: "",
    portalUrl: "",
    statusPortalUrl: "",
    portalUsername: "",
    notes: "",
  });

  // Inline quick editor state for college-specific status link
  const [inlineLinkEditId, setInlineLinkEditId] = useState<string | null>(null);
  const [inlineLinkValue, setInlineLinkValue] = useState("");
  const [isSavingInlineLink, setIsSavingInlineLink] = useState(false);

  const normalizeUrl = (raw: string): string => {
    return toSafeExternalUrl(raw) || "";
  };

  const isCloudSchemaMismatch = (err: any): boolean => {
    const msg = String(err?.message || "");
    return (
      msg.includes("Could not find public function") ||
      msg.includes("ArgumentValidationError") ||
      msg.includes("Object contains extra field") ||
      msg.includes("status_portal_url")
    );
  };

  const persistStatusPortalLink = async (
    item: SubmittedApplicationItem,
    rawUrl: string
  ) => {
    const cleanUrl = normalizeUrl(rawUrl);
    const valOrNull = cleanUrl || null;
    let fellBackLocally = false;

    if (item.track === "academia") {
      if (item.programId) {
        try {
          await updateProgram({
            id: item.programId as Id<"programs">,
            status_portal_url: valOrNull,
          });
        } catch (err: any) {
          if (isCloudSchemaMismatch(err)) {
            fellBackLocally = true;
          } else {
            throw err;
          }
        }
      }
      if (item.gradAppId) {
        try {
          await updatePostSubmission({
            id: item.gradAppId as Id<"grad_applications">,
            status_portal_url: valOrNull,
          });
        } catch (err: any) {
          if (isCloudSchemaMismatch(err)) {
            fellBackLocally = true;
          } else {
            throw err;
          }
        }
      }
    } else if (item.track === "scholarship") {
      try {
        await updateScholarship({
          id: item.entityId as Id<"scholarships">,
          status_portal_url: valOrNull,
        });
      } catch (err: any) {
        if (isCloudSchemaMismatch(err)) {
          fellBackLocally = true;
        } else {
          throw err;
        }
      }
    } else if (item.track === "industry") {
      try {
        await updateIndustryTracking({
          id: item.entityId as Id<"applications">,
          status_portal_url: valOrNull,
        });
      } catch (err: any) {
        if (isCloudSchemaMismatch(err)) {
          fellBackLocally = true;
        } else {
          throw err;
        }
      }
    }

    // Always keep local override aligned when cleared or when backend schema is not yet synced
    if (fellBackLocally) {
      saveLocalOverride(item.id, {
        status_portal_url: cleanUrl || undefined,
      });
    } else if (localOverrides[item.id]?.status_portal_url !== undefined) {
      saveLocalOverride(item.id, { status_portal_url: undefined });
    }

    return { cleanUrl, fellBackLocally };
  };

  const isLoading =
    gradApps === undefined ||
    programs === undefined ||
    scholarships === undefined ||
    applications === undefined;

  const counts = useMemo(() => {
    return computeSubmittedCounts({
      gradApps: gradApps ?? [],
      programs: programs ?? [],
      scholarships: scholarships ?? [],
      applications: applications ?? [],
    });
  }, [gradApps, programs, scholarships, applications]);

  const allItems = useMemo(() => {
    if (isLoading) return [];
    return buildSubmittedApplications({
      gradApps: gradApps ?? [],
      programs: programs ?? [],
      scholarships: scholarships ?? [],
      applications: applications ?? [],
      testPreps: testPreps ?? [],
      persons: persons ?? [],
      localOverrides,
    });
  }, [
    isLoading,
    gradApps,
    programs,
    scholarships,
    applications,
    testPreps,
    persons,
    localOverrides,
  ]);

  // Segregate items strictly by active track filter BEFORE computing KPIs, banners, and stage counts
  const trackScopedItems = useMemo(() => {
    return allItems.filter((item) => {
      if (trackFilter === "all") return true;
      if (trackFilter === "academia_group") {
        return item.track === "academia" || item.track === "scholarship";
      }
      return item.track === trackFilter;
    });
  }, [allItems, trackFilter]);

  const isAcademiaMode =
    trackFilter === "academia_group" ||
    trackFilter === "academia" ||
    trackFilter === "scholarship";
  const academiaGroupCount = counts.academiaCount + counts.scholarshipCount;

  // Metrics (strictly scoped to selected track)
  const stats = useMemo(() => {
    const awaiting = trackScopedItems.filter((i) => i.stage === "submitted").length;
    const interviews = trackScopedItems.filter(
      (i) => i.stage === "interview_action"
    ).length;
    const decisions = trackScopedItems.filter(
      (i) => i.stage === "decision_received"
    ).length;
    const positive = trackScopedItems.filter((i) => i.isPositiveOutcome).length;
    const closed = trackScopedItems.filter(
      (i) => i.stage === "decision_received" && !i.isPositiveOutcome
    ).length;
    const withLooseEnds = trackScopedItems.filter((i) => i.looseEnds.length > 0).length;
    return {
      total: trackScopedItems.length,
      awaiting,
      interviews,
      decisions,
      positive,
      closed,
      withLooseEnds,
    };
  }, [trackScopedItems]);

  const positiveOffers = useMemo(
    () => trackScopedItems.filter((i) => i.isPositiveOutcome),
    [trackScopedItems]
  );

  const looseEndItems = useMemo(
    () => trackScopedItems.filter((i) => i.looseEnds.length > 0),
    [trackScopedItems]
  );

  const hasUnseededTests = useMemo(
    () => trackScopedItems.some((item) => item.tests.some((t) => !t.testPrepId)),
    [trackScopedItems]
  );

  const handleSeedMissingTests = async () => {
    setIsSeedingTests(true);
    try {
      await seedTestsFromRequirements({});
    } catch (err: any) {
      if (err?.message?.includes("Could not find public function")) {
        // Fallback: seed discovered unseeded exams using existing saveTestPrep mutation
        const unseededNames = new Set<string>();
        trackScopedItems.forEach((item) =>
          item.tests.forEach((t) => {
            if (!t.testPrepId) unseededNames.add(t.exam);
          })
        );
        const targetDate = Date.now() + 1000 * 60 * 60 * 24 * 60;
        for (const examName of unseededNames) {
          await saveTestPrep({
            test_type: examName,
            status: "planned",
            target_date: targetDate,
            score_target: "TBD",
          });
        }
      } else {
        toast.error("Failed to seed tests: " + (err?.message || "Unknown error"));
      }
    } finally {
      setIsSeedingTests(false);
    }
  };

  // Filtered & sorted list
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = trackScopedItems.filter((item) => {
      if (stageFilter === "loose_ends") {
        if (item.looseEnds.length === 0) return false;
      } else if (stageFilter !== "all" && item.stage !== stageFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          item.title,
          item.subtitle,
          item.location || "",
          item.statusLabel,
          item.fundingNotes || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "attention") {
        // Positive decisions -> interviews -> items with loose ends -> submitted -> rejected
        const rankItem = (it: SubmittedApplicationItem) => {
          if (it.isPositiveOutcome) return 0;
          if (it.stage === "interview_action") return 1;
          if (it.looseEnds.length > 0 && !it.isNegativeOutcome) return 2;
          if (it.stage === "submitted") return 3;
          return 4;
        };
        const rDiff = rankItem(a) - rankItem(b);
        if (rDiff !== 0) return rDiff;
        return (a.decisionAt || Number.MAX_SAFE_INTEGER) - (b.decisionAt || Number.MAX_SAFE_INTEGER);
      }
      if (sortBy === "submitted_desc") {
        return (b.submittedAt || 0) - (a.submittedAt || 0);
      }
      if (sortBy === "decision_asc") {
        return (
          (a.decisionAt || Number.MAX_SAFE_INTEGER) -
          (b.decisionAt || Number.MAX_SAFE_INTEGER)
        );
      }
      if (sortBy === "preference") {
        return (a.preferenceRank ?? 9999) - (b.preferenceRank ?? 9999);
      }
      return a.title.localeCompare(b.title);
    });
  }, [trackScopedItems, stageFilter, searchQuery, sortBy]);

  const handleCopyUsername = (id: string, username: string) => {
    navigator.clipboard?.writeText(username);
    setCopiedId(id);
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1500);
  };

  const openEditModal = (item: SubmittedApplicationItem) => {
    setEditingItem(item);
    setSyncNotice(null);
    setModalForm({
      status: item.rawStatus,
      outcome: item.outcome || "",
      submittedAt: toDateInputValue(item.submittedAt),
      decisionAt: toDateInputValue(item.decisionAt),
      oaAt: toDateInputValue(item.oaDate),
      followUpAt: toDateInputValue(item.followUpAt),
      portalUrl: item.portalUrl || "",
      statusPortalUrl: item.statusPortalUrl || "",
      portalUsername: item.portalUsername || "",
      notes: item.fundingNotes || item.followUpNotes || "",
    });
  };

  const handleSaveInlineLink = async (item: SubmittedApplicationItem) => {
    setIsSavingInlineLink(true);
    try {
      await persistStatusPortalLink(item, inlineLinkValue);
      setInlineLinkEditId(null);
      setInlineLinkValue("");
    } catch (err: any) {
      toast.error("Failed to save status link: " + (err?.message || "Unknown error"));
    } finally {
      setIsSavingInlineLink(false);
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setIsSavingModal(true);
    setSyncNotice(null);

    const normalizedStatusPortalUrl = normalizeUrl(modalForm.statusPortalUrl);
    const statusLinkChanged =
      normalizedStatusPortalUrl !== (editingItem.statusPortalUrl || "");

    try {
      if (editingItem.track === "academia") {
        const nextStatus = modalForm.status as any;
        const submittedTs = fromDateInputValue(modalForm.submittedAt);
        const decisionTs = fromDateInputValue(modalForm.decisionAt);
        const nextOutcome = modalForm.outcome
          ? (modalForm.outcome as "admit_funded" | "admit_unfunded" | "waitlist" | "reject")
          : null;

        // 1. Update Portal info on Program if modified
        if (editingItem.programId) {
          const portalChanged =
            (modalForm.portalUrl || "") !== (editingItem.portalUrl || "") ||
            (modalForm.portalUsername || "") !== (editingItem.portalUsername || "");
          if (portalChanged) {
            await updateProgram({
              id: editingItem.programId as Id<"programs">,
              portal_url: modalForm.portalUrl.trim() || undefined,
              portal_username: modalForm.portalUsername.trim() || undefined,
            });
          }
        }

        // 2. Update GradApplication post-submission state
        if (editingItem.gradAppId) {
          try {
            await updatePostSubmission({
              id: editingItem.gradAppId as Id<"grad_applications">,
              status: nextStatus,
              submitted_at: submittedTs,
              decision_at: decisionTs,
              outcome: nextOutcome,
              funding_offer_notes: modalForm.notes.trim() || null,
            });
          } catch (err: any) {
            if (isCloudSchemaMismatch(err)) {
              await updateGradStatus({
                id: editingItem.gradAppId as Id<"grad_applications">,
                status: nextStatus,
              });
              saveLocalOverride(editingItem.gradAppId, {
                status: nextStatus,
                submitted_at: submittedTs ?? undefined,
                decision_at: decisionTs ?? undefined,
                outcome: nextOutcome ?? undefined,
                funding_offer_notes: modalForm.notes.trim() || undefined,
              });
              setSyncNotice(
                "Status updated cleanly! Extended decision fields were saved locally (run `npx convex dev` when ready to sync them to cloud)."
              );
            } else {
              throw err;
            }
          }
        }
      } else if (editingItem.track === "scholarship") {
        await updateScholarship({
          id: editingItem.entityId as Id<"scholarships">,
          status: modalForm.status as any,
          applied_at: fromDateInputValue(modalForm.submittedAt),
          decision_date: fromDateInputValue(modalForm.decisionAt),
          follow_up_date: fromDateInputValue(modalForm.followUpAt),
          application_portal: modalForm.portalUrl.trim() || undefined,
          notes: modalForm.notes.trim() || undefined,
        });
      } else if (editingItem.track === "industry") {
        const appliedTs = fromDateInputValue(modalForm.submittedAt);
        await updateIndustryTracking({
          id: editingItem.entityId as Id<"applications">,
          status: modalForm.status as any,
          applied_at: appliedTs,
          submitted_at: appliedTs,
          oa_date: fromDateInputValue(modalForm.oaAt),
          follow_up_date: fromDateInputValue(modalForm.followUpAt),
          decision_date: fromDateInputValue(modalForm.decisionAt),
          portal_url: modalForm.portalUrl.trim() || null,
          follow_up_notes: modalForm.notes.trim() || null,
        });
      }

      if (statusLinkChanged) {
        await persistStatusPortalLink(editingItem, normalizedStatusPortalUrl);
      }

      setEditingItem(null);
    } catch (err: any) {
      toast.error("Failed to update status: " + (err?.message || "Unknown error"));
    } finally {
      setIsSavingModal(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col h-full overflow-hidden bg-background text-foreground">
        <header className="flex-none border-b border-border/50 bg-card px-6 py-4">
          <div className="h-6 w-56 bg-secondary/50 rounded animate-pulse" />
        </header>
        <main className="flex-1 p-6 space-y-6 max-w-7xl w-full mx-auto animate-pulse">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-24 bg-card border border-border/50 rounded-xl" />
            ))}
          </div>
          <div className="h-64 bg-card border border-border/50 rounded-xl" />
        </main>
      </div>
    );
  }

  // Gate view if 0 applications are submitted in the allowed track(s)
  const scopedSubmittedTotal =
    allowAcademia && allowIndustry
      ? counts.totalCount
      : allowAcademia
      ? counts.academiaCount + counts.scholarshipCount
      : counts.industryCount;
  if (scopedSubmittedTotal === 0) {
    return (
      <div className="flex flex-col h-full overflow-hidden bg-background text-foreground">
        <header className="flex-none border-b border-border/50 bg-card px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.push("/")}
              className="h-8 w-8"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-lg font-bold tracking-tight">Application Status</h1>
              <p className="text-xs text-muted-foreground">
                Post-submission tracking, loose-ends audit & decision hub
              </p>
            </div>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-card border border-border/60 rounded-2xl p-8 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-secondary/70 border border-border/60 flex items-center justify-center mx-auto">
              <Activity className="w-6 h-6 text-muted-foreground" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-bold text-foreground">
                Status Tracker Unlocks After Submission
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                This page automatically appears in your navigation once at least one
                academic program, scholarship, or industry application has been marked as
                submitted.
              </p>
            </div>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
              {allowAcademia && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => router.push("/academia")}
                  className="text-xs"
                >
                  <GraduationCap className="w-3.5 h-3.5 mr-1.5 text-academia" />
                  Academia Pipeline
                </Button>
              )}
              {allowIndustry && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => router.push("/industry")}
                  className="text-xs"
                >
                  <Briefcase className="w-3.5 h-3.5 mr-1.5 text-industry" />
                  Industry Track
                </Button>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background text-foreground">
      {/* Header */}
      <header className="flex-none border-b border-border/50 bg-card px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.push("/")}
            className="h-8 w-8 shrink-0"
            title="Back to Today"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold tracking-tight">Application Status</h1>
              <span className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 text-[11px] font-bold px-2 py-0.5 rounded-full">
                {stats.total} Submitted
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Post-submission command center: portals, LOR & score verification, interviews, and decisions
            </p>
          </div>
        </div>

        {allowAcademia ? (
          <AcademiaHeaderNav
            primaryAction={
              allowIndustry && counts.industryCount > 0 ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => router.push("/industry")}
                  className="h-9 text-xs"
                >
                  <Briefcase className="w-3.5 h-3.5 mr-1.5 text-industry" />
                  Industry Track
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/industry")}
            className="h-9 text-xs"
          >
            <Briefcase className="w-3.5 h-3.5 mr-1.5 text-industry" />
            Industry Track
          </Button>
        )}
      </header>

      <main className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-7xl mx-auto space-y-6 pb-10">
          {syncNotice && (
            <div className="bg-blue-500/10 border border-blue-500/25 text-blue-600 dark:text-blue-400 text-xs rounded-xl px-4 py-2.5 flex items-center justify-between gap-2">
              <span>{syncNotice}</span>
              <button
                onClick={() => setSyncNotice(null)}
                className="text-xs font-semibold hover:underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Top Track Segregator: Academia Track vs 8th Sem Track vs All */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1.5 bg-secondary/50 p-1 rounded-xl border border-border/60 text-xs w-fit flex-wrap">
              {allowAcademia && (academiaGroupCount > 0 || isAcademiaMode) && (
                <button
                  onClick={() => {
                    setTrackFilter("academia_group");
                    setStageFilter("all");
                  }}
                  className={cn(
                    "px-3.5 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5",
                    isAcademiaMode
                      ? "bg-academia text-white shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Academia Track</span>
                  <span
                    className={cn(
                      "px-1.5 py-0.2 rounded-full text-[10px] font-bold",
                      isAcademiaMode ? "bg-white/20 text-white" : "bg-secondary text-foreground"
                    )}
                  >
                    {academiaGroupCount}
                  </span>
                </button>
              )}

              {allowIndustry && (counts.industryCount > 0 || trackFilter === "industry") && (
                <button
                  onClick={() => {
                    setTrackFilter("industry");
                    setStageFilter("all");
                  }}
                  className={cn(
                    "px-3.5 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5",
                    trackFilter === "industry"
                      ? "bg-industry text-white shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>Industry Track</span>
                  <span
                    className={cn(
                      "px-1.5 py-0.2 rounded-full text-[10px] font-bold",
                      trackFilter === "industry" ? "bg-white/20 text-white" : "bg-secondary text-foreground"
                    )}
                  >
                    {counts.industryCount}
                  </span>
                </button>
              )}

              {allowBothTracks && academiaGroupCount > 0 && counts.industryCount > 0 && (
                <button
                  onClick={() => {
                    setTrackFilter("all");
                    setStageFilter("all");
                  }}
                  className={cn(
                    "px-3.5 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5",
                    trackFilter === "all"
                      ? "bg-card text-foreground shadow-xs font-semibold border border-border/50"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span>All Tracks</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-secondary text-foreground">
                    {counts.totalCount}
                  </span>
                </button>
              )}
            </div>

            <div className="text-xs text-muted-foreground">
              Showing{" "}
              <strong className="text-foreground">
                {trackFilter === "industry"
                  ? "Industry Track"
                  : trackFilter === "academia"
                  ? "Academia Programs"
                  : trackFilter === "scholarship"
                  ? "Academia Scholarships"
                  : trackFilter === "academia_group"
                  ? "Academia Track (Programs & Scholarships)"
                  : "All Submitted Tracks"}
              </strong>
            </div>
          </div>

          {/* 1. Executive KPI Strip (Segregated to active track) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            <div
              onClick={() => setStageFilter("all")}
              role="button"
              tabIndex={0}
              className={cn(
                "bg-card border rounded-xl p-4 cursor-pointer transition-all hover:border-foreground/30",
                stageFilter === "all" ? "border-foreground/30 shadow-xs" : "border-border/60"
              )}
            >
              <div className="text-xs text-muted-foreground font-medium flex items-center justify-between">
                <span>Total Submitted</span>
                <FileCheck2 className="w-3.5 h-3.5 text-foreground/70" />
              </div>
              <div className="text-2xl font-bold mt-1.5">{stats.total}</div>
              <div className="text-[11px] text-muted-foreground mt-1 truncate">
                {trackFilter === "industry"
                  ? `${counts.industryCount} Role${counts.industryCount === 1 ? "" : "s"}`
                  : trackFilter === "academia"
                  ? `${counts.academiaCount} Program${counts.academiaCount === 1 ? "" : "s"}`
                  : trackFilter === "scholarship"
                  ? `${counts.scholarshipCount} Scholarship${counts.scholarshipCount === 1 ? "" : "s"}`
                  : trackFilter === "academia_group"
                  ? [
                      counts.academiaCount > 0 ? `${counts.academiaCount} Prog` : null,
                      counts.scholarshipCount > 0 ? `${counts.scholarshipCount} Sch` : null,
                    ]
                      .filter(Boolean)
                      .join(" • ")
                  : [
                      academiaGroupCount > 0 ? `${academiaGroupCount} Academia` : null,
                      counts.industryCount > 0 ? `${counts.industryCount} Industry` : null,
                    ]
                      .filter(Boolean)
                      .join(" • ")}
              </div>
            </div>

            <div
              onClick={() => setStageFilter("submitted")}
              role="button"
              tabIndex={0}
              className={cn(
                "bg-card border rounded-xl p-4 cursor-pointer transition-all hover:border-blue-500/50",
                stageFilter === "submitted"
                  ? "border-blue-500/50 bg-blue-500/[0.03]"
                  : "border-border/60"
              )}
            >
              <div className="text-xs text-muted-foreground font-medium flex items-center justify-between">
                <span>Awaiting Decision</span>
                <Clock className="w-3.5 h-3.5 text-blue-500" />
              </div>
              <div className="text-2xl font-bold mt-1.5 text-blue-500">
                {stats.awaiting}
              </div>
              <div className="text-[11px] text-muted-foreground mt-1">
                Submitted & under review
              </div>
            </div>

            <div
              onClick={() => setStageFilter("interview_action")}
              role="button"
              tabIndex={0}
              className={cn(
                "bg-card border rounded-xl p-4 cursor-pointer transition-all hover:border-amber-500/50",
                stageFilter === "interview_action"
                  ? "border-amber-500/50 bg-amber-500/[0.03]"
                  : "border-border/60"
              )}
            >
              <div className="text-xs text-muted-foreground font-medium flex items-center justify-between">
                <span>Interviews / Action</span>
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              </div>
              <div className="text-2xl font-bold mt-1.5 text-amber-500">
                {stats.interviews}
              </div>
              <div className="text-[11px] text-muted-foreground mt-1">
                OA, interviews or info req.
              </div>
            </div>

            <div
              onClick={() => setStageFilter("decision_received")}
              role="button"
              tabIndex={0}
              className={cn(
                "bg-card border rounded-xl p-4 cursor-pointer transition-all hover:border-emerald-500/50",
                stageFilter === "decision_received"
                  ? "border-emerald-500/50 bg-emerald-500/[0.03]"
                  : "border-border/60"
              )}
            >
              <div className="text-xs text-muted-foreground font-medium flex items-center justify-between">
                <span>Decisions & Offers</span>
                <Trophy className="w-3.5 h-3.5 text-emerald-500" />
              </div>
              <div className="text-2xl font-bold mt-1.5 text-emerald-500">
                {stats.decisions}
              </div>
              <div className="text-[11px] text-muted-foreground mt-1">
                {stats.positive > 0 && stats.closed > 0
                  ? `${stats.positive} positive • ${stats.closed} closed`
                  : stats.positive > 0
                  ? `${stats.positive} admit / offer${stats.positive > 1 ? "s" : ""}`
                  : stats.closed > 0
                  ? `${stats.closed} closed / not selected`
                  : "No final outcomes logged"}
              </div>
            </div>

            <div
              onClick={() => setStageFilter("loose_ends")}
              role="button"
              tabIndex={0}
              className={cn(
                "bg-card border rounded-xl p-4 cursor-pointer transition-all col-span-2 sm:col-span-1",
                stats.withLooseEnds > 0
                  ? "hover:border-rose-500/50"
                  : "hover:border-emerald-500/50",
                stageFilter === "loose_ends" && "border-rose-500/50 bg-rose-500/[0.03]"
              )}
            >
              <div className="text-xs text-muted-foreground font-medium flex items-center justify-between">
                <span>Post-Sub Loose Ends</span>
                <AlertTriangle
                  className={cn(
                    "w-3.5 h-3.5",
                    stats.withLooseEnds > 0 ? "text-rose-500" : "text-emerald-500"
                  )}
                />
              </div>
              <div
                className={cn(
                  "text-2xl font-bold mt-1.5",
                  stats.withLooseEnds > 0 ? "text-rose-500" : "text-emerald-500"
                )}
              >
                {stats.withLooseEnds}
              </div>
              <div className="text-[11px] text-muted-foreground mt-1">
                {stats.withLooseEnds > 0
                  ? "Pending LORs / scores / portals"
                  : "All post-sub items verified"}
              </div>
            </div>
          </div>

          {/* 2. Post-Submission Loose Ends Attention Banner */}
          {looseEndItems.length > 0 && !hideLooseBanner && (
            <div className="bg-amber-500/[0.07] border border-amber-500/25 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Post-Submission Verification ({looseEndItems.length})</span>
                  <span className="text-[11px] font-normal text-muted-foreground hidden md:inline">
                    Submitted applications that still have pending LORs, un-sent scores, or missing portal links
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {hasUnseededTests && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isSeedingTests}
                      onClick={handleSeedMissingTests}
                      className="h-7 text-[11px] px-2.5 border-amber-500/40 bg-background hover:bg-amber-500/10"
                    >
                      {isSeedingTests && <Loader2 className="w-3 h-3 mr-1 animate-spin" />}
                      Seed Required Tests to DB
                    </Button>
                  )}
                  <button
                    onClick={() => setHideLooseBanner(true)}
                    className="text-[11px] text-muted-foreground hover:text-foreground shrink-0"
                  >
                    Hide
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {looseEndItems.slice(0, 6).map((item) => (
                  <div
                    key={`loose_${item.id}`}
                    className="bg-card/90 border border-border/60 rounded-xl p-3 flex flex-col justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground truncate">
                          {item.title}
                        </span>
                        <span className="text-[10px] uppercase font-bold text-muted-foreground shrink-0">
                          {item.track}
                        </span>
                      </div>
                      <ul className="mt-1.5 space-y-1 text-[11px] text-amber-600 dark:text-amber-400">
                        {item.looseEnds.map((le, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <span>•</span>
                            <span>{le}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-2 border-t border-border/40 flex items-center justify-between gap-2">
                      {item.track === "academia" &&
                      item.lors &&
                      item.lors.pendingRecommenders.length > 0 ? (
                        <Link
                          href="/academia/recommenders"
                          className="text-[11px] font-semibold text-academia hover:underline"
                        >
                          Check Recommenders &rarr;
                        </Link>
                      ) : (
                        <button
                          onClick={() => openEditModal(item)}
                          className="text-[11px] font-semibold text-primary hover:underline"
                        >
                          Resolve / Update
                        </button>
                      )}
                      <Link
                        href={item.detailUrl}
                        className="text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Open Record
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. Decisions & Offers Comparison Spotlight */}
          {positiveOffers.length > 0 && (
            <div className="bg-gradient-to-br from-emerald-500/10 via-card to-background border border-emerald-500/30 rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border/50">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-500 border border-emerald-500/25">
                    <Trophy className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-bold text-base text-foreground">
                      Admits, Awards & Offers ({positiveOffers.length})
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Compare your released admissions, funding packages, and job offers side by side
                    </p>
                  </div>
                </div>
                {counts.academiaCount >= 2 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => router.push("/academia/comparison")}
                    className="h-8 text-xs self-start sm:self-auto"
                  >
                    Full Program Matrix <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {positiveOffers.map((offer) => (
                  <div
                    key={`offer_${offer.id}`}
                    className="bg-card border border-emerald-500/30 rounded-xl p-4 flex flex-col justify-between gap-3 shadow-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                          {offer.outcomeLabel || offer.statusLabel}
                        </span>
                        {offer.tier && (
                          <span className="text-[10px] font-semibold uppercase text-muted-foreground">
                            {offer.tier}
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-sm text-foreground">{offer.title}</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {offer.subtitle}
                      </p>

                      <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                        {offer.location && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-secondary text-muted-foreground">
                            <MapPin className="w-3 h-3" /> {offer.location}
                          </span>
                        )}
                        {offer.qsRanking && (
                          <span className="px-2 py-0.5 rounded bg-secondary text-muted-foreground">
                            QS #{offer.qsRanking}
                          </span>
                        )}
                        {offer.fundingType && (
                          <span className="px-2 py-0.5 rounded bg-secondary text-muted-foreground capitalize">
                            {offer.fundingType.replace(/_/g, " ")}
                          </span>
                        )}
                        {offer.amount && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
                            <Banknote className="w-3 h-3" /> {offer.amount}
                          </span>
                        )}
                      </div>

                      {offer.fundingNotes && (
                        <p className="mt-2.5 text-xs bg-secondary/40 border border-border/50 rounded-lg p-2 text-foreground/90">
                          {offer.fundingNotes}
                        </p>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-border/40 flex items-center justify-between text-xs">
                      <span className="text-[11px] text-muted-foreground">
                        {offer.decisionAt
                          ? `Decided ${formatDate(offer.decisionAt)}`
                          : "Decision recorded"}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openEditModal(offer)}
                          className="text-[11px] font-medium text-muted-foreground hover:text-foreground"
                        >
                          Edit Offer
                        </button>
                        <Link
                          href={offer.detailUrl}
                          className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                        >
                          Details &rarr;
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. Filter, Search, Sort & View Controls */}
          <div className="bg-card border border-border/60 rounded-2xl p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Sub-type Tabs (when in Academia or All Tracks) */}
              <div className="flex items-center gap-1.5 bg-secondary/40 p-1 rounded-lg border border-border/50 text-xs overflow-x-auto">
                {isAcademiaMode ? (
                  <>
                    <button
                      onClick={() => setTrackFilter("academia_group")}
                      className={cn(
                        "px-3 py-1.5 rounded-md font-medium transition-all shrink-0",
                        trackFilter === "academia_group"
                          ? "bg-card text-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      All Academia ({academiaGroupCount})
                    </button>
                    {(counts.academiaCount > 0 || trackFilter === "academia") && (
                      <button
                        onClick={() => setTrackFilter("academia")}
                        className={cn(
                          "px-3 py-1.5 rounded-md font-medium transition-all flex items-center gap-1.5 shrink-0",
                          trackFilter === "academia"
                            ? "bg-academia text-white shadow-xs font-semibold"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <GraduationCap className="w-3.5 h-3.5" />
                        Programs ({counts.academiaCount})
                      </button>
                    )}
                    {(counts.scholarshipCount > 0 || trackFilter === "scholarship") && (
                      <button
                        onClick={() => setTrackFilter("scholarship")}
                        className={cn(
                          "px-3 py-1.5 rounded-md font-medium transition-all flex items-center gap-1.5 shrink-0",
                          trackFilter === "scholarship"
                            ? "bg-emerald-600 text-white shadow-xs font-semibold"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <Award className="w-3.5 h-3.5" />
                        Scholarships ({counts.scholarshipCount})
                      </button>
                    )}
                  </>
                ) : trackFilter === "industry" ? (
                  <div className="px-3 py-1.5 rounded-md font-semibold bg-industry text-white flex items-center gap-1.5 shrink-0">
                    <Briefcase className="w-3.5 h-3.5" />
                    Industry Applications ({counts.industryCount})
                  </div>
                ) : (
                  <>
                    <button
                      onClick={() => setTrackFilter("all")}
                      className={cn(
                        "px-3 py-1.5 rounded-md font-medium transition-all shrink-0",
                        trackFilter === "all"
                          ? "bg-card text-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      All ({counts.totalCount})
                    </button>
                    {counts.academiaCount > 0 && (
                      <button
                        onClick={() => setTrackFilter("academia")}
                        className={cn(
                          "px-3 py-1.5 rounded-md font-medium transition-all flex items-center gap-1.5 shrink-0",
                          "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <GraduationCap className="w-3.5 h-3.5" />
                        Programs ({counts.academiaCount})
                      </button>
                    )}
                    {counts.scholarshipCount > 0 && (
                      <button
                        onClick={() => setTrackFilter("scholarship")}
                        className={cn(
                          "px-3 py-1.5 rounded-md font-medium transition-all flex items-center gap-1.5 shrink-0",
                          "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <Award className="w-3.5 h-3.5" />
                        Scholarships ({counts.scholarshipCount})
                      </button>
                    )}
                    {counts.industryCount > 0 && (
                      <button
                        onClick={() => setTrackFilter("industry")}
                        className={cn(
                          "px-3 py-1.5 rounded-md font-medium transition-all flex items-center gap-1.5 shrink-0",
                          "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <Briefcase className="w-3.5 h-3.5" />
                        Industry ({counts.industryCount})
                      </button>
                    )}
                  </>
                )}
              </div>

              {/* Search, Sort & View Toggle */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative flex-1 sm:w-56">
                  <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter university, role, status..."
                    className="h-8 pl-8 text-xs bg-background"
                  />
                </div>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="attention">Sort: Attention Needed</option>
                  <option value="submitted_desc">Sort: Recently Submitted</option>
                  <option value="decision_asc">Sort: Decision Date</option>
                  <option value="preference">Sort: Preference Rank</option>
                  <option value="alpha">Sort: Name (A–Z)</option>
                </select>

                <div className="flex items-center bg-secondary/50 p-0.5 rounded-md border border-border/50">
                  <button
                    onClick={() => setViewMode("cards")}
                    className={cn(
                      "p-1.5 rounded transition-colors",
                      viewMode === "cards"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                    title="Detailed Cards"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setViewMode("table")}
                    className={cn(
                      "p-1.5 rounded transition-colors",
                      viewMode === "table"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                    title="Portal Check-in Table"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Stage Filter Pills */}
            <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-border/40 text-xs">
              <span className="text-[11px] text-muted-foreground mr-1">Stage:</span>
              {[
                { key: "all", label: `All Submitted (${stats.total})` },
                { key: "submitted", label: `Under Review (${stats.awaiting})` },
                { key: "interview_action", label: `Interview / Action (${stats.interviews})` },
                { key: "decision_received", label: `Decisions Received (${stats.decisions})` },
                { key: "loose_ends", label: `Loose Ends (${stats.withLooseEnds})` },
              ].map((pill) => (
                <button
                  key={pill.key}
                  onClick={() => setStageFilter(pill.key as any)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors",
                    stageFilter === pill.key
                      ? "bg-foreground text-background border-foreground"
                      : "bg-secondary/40 text-muted-foreground border-border/50 hover:text-foreground"
                  )}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {/* 5. Main Content: Cards or Portal Check-in Table */}
          {filteredItems.length === 0 ? (
            <div className="bg-card border border-dashed border-border/70 rounded-2xl p-10 text-center space-y-2">
              <GitFork className="w-8 h-8 text-muted-foreground/40 mx-auto" />
              <p className="text-sm font-semibold text-foreground">
                No submitted applications match these filters
              </p>
              <p className="text-xs text-muted-foreground">
                Try clearing the search query or switching stage filters.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-2 text-xs"
                onClick={() => {
                  setStageFilter("all");
                  setSearchQuery("");
                }}
              >
                Reset Filters
              </Button>
            </div>
          ) : viewMode === "cards" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredItems.map((item) => {
                const daysSinceSubmitted = item.submittedAt
                  ? Math.max(0, Math.floor((now - item.submittedAt) / (1000 * 60 * 60 * 24)))
                  : null;
                const decisionDays = item.decisionAt
                  ? Math.ceil((item.decisionAt - now) / (1000 * 60 * 60 * 24))
                  : null;

                return (
                  <div
                    key={item.id}
                    className={cn(
                      "bg-card border rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all shadow-xs",
                      item.isPositiveOutcome
                        ? "border-emerald-500/40 bg-emerald-500/[0.02]"
                        : item.isNegativeOutcome
                        ? "border-border/50 opacity-85"
                        : item.stage === "interview_action"
                        ? "border-amber-500/40"
                        : "border-border/70 hover:border-border"
                    )}
                  >
                    {/* Card Top */}
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={cn(
                                "text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border",
                                item.track === "academia"
                                  ? "bg-academia/10 text-academia border-academia/20"
                                  : item.track === "scholarship"
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                  : "bg-industry/10 text-industry border-industry/20"
                              )}
                            >
                              {item.track === "academia"
                                ? "Program"
                                : item.track === "scholarship"
                                ? "Scholarship"
                                : "Industry"}
                            </span>
                            {item.tier && (
                              <span
                                className={cn(
                                  "text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border",
                                  item.tier === "reach"
                                    ? "bg-rose-500/10 text-rose-500 border-rose-500/20"
                                    : item.tier === "match"
                                    ? "bg-amber-500/10 text-amber-500 border-amber-500/20"
                                    : "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                                )}
                              >
                                {item.tier}
                              </span>
                            )}
                            {item.preferenceRank !== undefined && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">
                                #{item.preferenceRank}
                              </span>
                            )}
                          </div>

                          <Link
                            href={item.detailUrl}
                            className="block font-bold text-base text-foreground hover:underline truncate"
                          >
                            {item.title}
                          </Link>
                          <p className="text-xs text-muted-foreground line-clamp-1">
                            {item.subtitle}
                            {item.location ? ` • ${item.location}` : ""}
                          </p>
                        </div>

                        {/* Status Badge */}
                        <span
                          className={cn(
                            "text-[11px] font-semibold px-2.5 py-1 rounded-full border shrink-0",
                            item.isPositiveOutcome
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                              : item.isNegativeOutcome
                              ? "bg-secondary text-muted-foreground border-border/60"
                              : item.stage === "interview_action"
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                              : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25"
                          )}
                        >
                          {item.statusLabel}
                        </span>
                      </div>

                      {/* Dates Row */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground bg-secondary/25 border border-border/40 rounded-lg px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span>
                            Submitted:{" "}
                            <strong className="text-foreground">
                              {item.submittedAt ? formatDate(item.submittedAt) : "Marked Submitted"}
                            </strong>
                            {daysSinceSubmitted !== null && (
                              <span className="text-[11px] ml-1 opacity-75">
                                ({daysSinceSubmitted === 0 ? "today" : `${daysSinceSubmitted}d ago`})
                              </span>
                            )}
                          </span>
                        </div>

                        {item.decisionAt && (
                          <div className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span>
                              {item.stage === "decision_received" ? "Decided:" : "Expected Result:"}{" "}
                              <strong className="text-foreground">
                                {formatDate(item.decisionAt)}
                              </strong>
                              {item.stage !== "decision_received" && decisionDays !== null && (
                                <span
                                  className={cn(
                                    "text-[11px] ml-1 font-medium",
                                    decisionDays <= 7 ? "text-amber-500" : "opacity-75"
                                  )}
                                >
                                  (
                                  {decisionDays < 0
                                    ? `${Math.abs(decisionDays)}d overdue`
                                    : decisionDays === 0
                                    ? "today"
                                    : `in ${decisionDays}d`}
                                  )
                                </span>
                              )}
                            </span>
                          </div>
                        )}

                        {item.oaDate && (
                          <div className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                            <span>
                              OA: <strong className="text-foreground">{formatDate(item.oaDate)}</strong>
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Post-Submission Verification Strip (Academia LORs, Test Scores, Docs) */}
                      {item.track === "academia" && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          {/* LOR status pill */}
                          {item.lors && (item.lors.totalRequired > 0 || item.lors.assigned > 0) && (
                            <Link
                              href="/academia/recommenders"
                              className={cn(
                                "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-medium transition-colors",
                                item.lors.pendingRecommenders.length === 0 &&
                                  item.lors.submitted >= item.lors.totalRequired
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25 hover:bg-amber-500/20"
                              )}
                              title={
                                item.lors.pendingRecommenders.length > 0
                                  ? `Pending: ${item.lors.pendingRecommenders.map((r) => r.name).join(", ")}`
                                  : "All LORs submitted"
                              }
                            >
                              <UserCheck className="w-3 h-3" />
                              <span>
                                LORs: {item.lors.submitted}/
                                {Math.max(item.lors.totalRequired, item.lors.assigned)}
                              </span>
                            </Link>
                          )}

                          {/* Test Score Sent interactive pills */}
                          {item.tests.map((t) => (
                            <button
                              key={t.exam}
                              type="button"
                              onClick={async () => {
                                if (!t.testPrepId || !item.programId) {
                                  router.push("/academia/tests");
                                  return;
                                }
                                try {
                                  await toggleScoreSent({
                                    testPrepId: t.testPrepId as Id<"test_preps">,
                                    programId: item.programId as Id<"programs">,
                                  });
                                } catch (err: any) {
                                  toast.error("Failed to toggle score status: " + err.message);
                                }
                              }}
                              className={cn(
                                "inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-medium transition-colors",
                                t.sent
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20"
                                  : "bg-rose-500/10 text-rose-500 border-rose-500/25 hover:bg-rose-500/20"
                              )}
                              title={
                                t.testPrepId
                                  ? "Click to toggle whether official score is sent to this program"
                                  : "Open Tests Hub to configure this exam"
                              }
                            >
                              {t.sent ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <AlertTriangle className="w-3 h-3" />
                              )}
                              <span>
                                {t.exam}: {t.sent ? "Sent" : "Not Sent"}
                              </span>
                            </button>
                          ))}

                          {/* Checklist summary */}
                          {item.checklist && item.checklist.total > 0 && (
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-medium",
                                item.checklist.done === item.checklist.total
                                  ? "bg-secondary/60 text-foreground border-border/50"
                                  : "bg-secondary/30 text-muted-foreground border-border/40"
                              )}
                            >
                              <FileCheck2 className="w-3 h-3" />
                              Docs: {item.checklist.done}/{item.checklist.total}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Notes / Funding notes */}
                      {(item.fundingNotes || item.followUpNotes) && (
                        <div className="text-xs bg-secondary/30 border border-border/40 rounded-lg px-3 py-2 text-foreground/90">
                          <span className="font-semibold text-muted-foreground mr-1.5">
                            Notes:
                          </span>
                          {item.fundingNotes || item.followUpNotes}
                        </div>
                      )}
                    </div>

                    {/* Card Footer: Status Link + Portal + Actions */}
                    <div className="pt-3 border-t border-border/50 space-y-2.5">
                      {inlineLinkEditId === item.id && (
                        <div className="flex items-center gap-1.5 bg-secondary/40 p-2 rounded-lg border border-border/60">
                          <Input
                            type="text"
                            autoFocus
                            value={inlineLinkValue}
                            onChange={(e) => setInlineLinkValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleSaveInlineLink(item);
                              } else if (e.key === "Escape") {
                                setInlineLinkEditId(null);
                              }
                            }}
                            placeholder="Paste college status portal URL (https://...)"
                            className="h-7 text-xs bg-background flex-1"
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={isSavingInlineLink}
                            onClick={() => handleSaveInlineLink(item)}
                            className="h-7 text-xs px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            {isSavingInlineLink ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              "Save"
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={isSavingInlineLink}
                            onClick={() => setInlineLinkEditId(null)}
                            className="h-7 text-xs px-2"
                          >
                            Cancel
                          </Button>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {toSafeExternalUrl(item.statusPortalUrl) ? (
                            <div className="inline-flex items-center rounded-lg border border-emerald-500/35 bg-emerald-500/10 overflow-hidden">
                              <a
                                href={toSafeExternalUrl(item.statusPortalUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15 transition-colors"
                              >
                                <span>Open Status Link</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                              <button
                                type="button"
                                onClick={() => {
                                  setInlineLinkEditId(item.id);
                                  setInlineLinkValue(item.statusPortalUrl || "");
                                }}
                                className="px-1.5 py-1.5 border-l border-emerald-500/25 text-emerald-600/80 dark:text-emerald-400/80 hover:text-emerald-600 hover:bg-emerald-500/15 transition-colors"
                                title="Edit status link"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setInlineLinkEditId(item.id);
                                setInlineLinkValue("");
                              }}
                              className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-dashed border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                            >
                              + Add Status Link
                            </button>
                          )}

                          {toSafeExternalUrl(item.portalUrl) && item.portalUrl !== item.statusPortalUrl && (
                            <a
                              href={toSafeExternalUrl(item.portalUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 text-muted-foreground hover:text-foreground border border-border/50 transition-colors"
                              title="Open application portal"
                            >
                              <span>App Portal</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}

                          {item.portalUsername && (
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyUsername(item.id, item.portalUsername!)
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-1 rounded-md bg-secondary/50 hover:bg-secondary text-muted-foreground hover:text-foreground border border-border/40 transition-colors"
                              title="Copy portal username"
                            >
                              <span>
                                {copiedId === item.id ? "Copied!" : item.portalUsername}
                              </span>
                              {copiedId === item.id ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openEditModal(item)}
                            className="h-8 text-xs font-semibold"
                          >
                            <Pencil className="w-3 h-3 mr-1.5" />
                            Update Status
                          </Button>
                          <Link
                            href={item.detailUrl}
                            className="text-xs font-semibold text-academia hover:underline inline-flex items-center gap-0.5 px-1.5"
                          >
                            Details <ChevronRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Portal Check-In Table View */
            <div className="bg-card border border-border/60 rounded-2xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-secondary/50 border-b border-border/50 text-xs text-muted-foreground uppercase">
                    <tr>
                      <th className="px-4 py-3 font-medium">Application</th>
                      <th className="px-4 py-3 font-medium">Track</th>
                      <th className="px-4 py-3 font-medium">Status / Outcome</th>
                      <th className="px-4 py-3 font-medium">Submitted</th>
                      <th className="px-4 py-3 font-medium">Decision</th>
                      <th className="px-4 py-3 font-medium">Verification</th>
                      <th className="px-4 py-3 font-medium text-right">Portal & Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {filteredItems.map((item) => (
                      <tr
                        key={`tbl_${item.id}`}
                        className="hover:bg-secondary/20 transition-colors"
                      >
                        <td className="px-4 py-3">
                          <Link
                            href={item.detailUrl}
                            className="font-semibold text-foreground hover:underline block"
                          >
                            {item.title}
                          </Link>
                          <span className="text-xs text-muted-foreground">
                            {item.subtitle}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "text-[10px] font-bold uppercase px-2 py-0.5 rounded border",
                              item.track === "academia"
                                ? "bg-academia/10 text-academia border-academia/20"
                                : item.track === "scholarship"
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                : "bg-industry/10 text-industry border-industry/20"
                            )}
                          >
                            {item.track}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "text-xs font-semibold px-2 py-0.5 rounded-full border inline-block",
                              item.isPositiveOutcome
                                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                                : item.isNegativeOutcome
                                ? "bg-secondary text-muted-foreground border-border/60"
                                : item.stage === "interview_action"
                                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                                : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25"
                            )}
                          >
                            {item.statusLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                          {item.submittedAt ? formatDate(item.submittedAt) : "Submitted"}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                          {item.decisionAt ? formatDate(item.decisionAt) : "—"}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {item.looseEnds.length === 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Clean
                            </span>
                          ) : (
                            <span
                              className="text-amber-500 font-medium inline-flex items-center gap-1"
                              title={item.looseEnds.join(" • ")}
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />{" "}
                              {item.looseEnds.length} issue
                              {item.looseEnds.length > 1 ? "s" : ""}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {toSafeExternalUrl(item.statusPortalUrl) ? (
                              <a
                                href={toSafeExternalUrl(item.statusPortalUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs font-semibold px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 inline-flex items-center gap-1"
                              >
                                Status Link <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="text-[11px] font-medium px-2 py-1 rounded border border-dashed border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                              >
                                + Status Link
                              </button>
                            )}
                            {toSafeExternalUrl(item.portalUrl) && item.portalUrl !== item.statusPortalUrl && (
                              <a
                                href={toSafeExternalUrl(item.portalUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs font-medium px-2 py-1 rounded bg-secondary hover:bg-secondary/80 text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                                title="Application portal"
                              >
                                Portal <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEditModal(item)}
                              className="h-7 text-xs px-2.5"
                            >
                              Update
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Unified Update Status / Record Decision Modal */}
      <Dialog
        open={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        title={
          editingItem
            ? `Update Status: ${editingItem.title}`
            : "Update Application Status"
        }
        description={editingItem?.subtitle}
        className="sm:max-w-[520px]"
      >
        {editingItem && (
          <form onSubmit={handleSaveModal} className="space-y-4 mt-2">
            {/* Stage Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Current Stage
              </label>
              {editingItem.track === "academia" ? (
                <select
                  value={modalForm.status}
                  onChange={(e) =>
                    setModalForm((prev) => ({ ...prev, status: e.target.value }))
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="submitted">Submitted (Under Review)</option>
                  <option value="interview_additional_requested">
                    Interview / Additional Materials Requested
                  </option>
                  <option value="decision_received">Decision Received</option>
                  <option value="materials_complete">
                    Move Back: Materials Complete
                  </option>
                </select>
              ) : editingItem.track === "scholarship" ? (
                <select
                  value={modalForm.status}
                  onChange={(e) =>
                    setModalForm((prev) => ({ ...prev, status: e.target.value }))
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="applied">Applied & Awaiting Result</option>
                  <option value="awarded">Awarded</option>
                  <option value="rejected">Not Selected / Rejected</option>
                  <option value="exploring">Move Back: Exploring</option>
                </select>
              ) : (
                <select
                  value={modalForm.status}
                  onChange={(e) =>
                    setModalForm((prev) => ({ ...prev, status: e.target.value }))
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="submitted_or_outreach">Submitted / Outreach Sent</option>
                  <option value="oa_or_initial_chat">OA / Initial Screening</option>
                  <option value="awaiting_response">Awaiting Response</option>
                  <option value="interview_or_proposal">Interview Stage</option>
                  <option value="offer_or_accepted">Offer Extended / Accepted</option>
                  <option value="rejected">Rejected</option>
                  <option value="withdrawn">Withdrawn</option>
                  <option value="ghosted">Ghosted</option>
                  <option value="declined">Declined</option>
                  <option value="preparing_materials">Move Back: Preparing</option>
                </select>
              )}
            </div>

            {/* Outcome for Academia when Decision Received */}
            {editingItem.track === "academia" &&
              modalForm.status === "decision_received" && (
                <div className="space-y-1.5 p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
                  <label className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Admission Outcome
                  </label>
                  <select
                    value={modalForm.outcome}
                    onChange={(e) =>
                      setModalForm((prev) => ({ ...prev, outcome: e.target.value }))
                    }
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="">Select outcome...</option>
                    <option value="admit_funded">Admit (Funded / Assistantship)</option>
                    <option value="admit_unfunded">Admit (Unfunded / Self-Funded)</option>
                    <option value="waitlist">Waitlisted</option>
                    <option value="reject">Not Selected / Rejected</option>
                  </select>
                </div>
              )}

            {/* Dates */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  Submitted Date
                </label>
                <Input
                  type="date"
                  value={modalForm.submittedAt}
                  onChange={(e) =>
                    setModalForm((prev) => ({
                      ...prev,
                      submittedAt: e.target.value,
                    }))
                  }
                  className="h-9 text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  {editingItem.stage === "decision_received"
                    ? "Decision Date"
                    : "Expected / Decision Date"}
                </label>
                <Input
                  type="date"
                  value={modalForm.decisionAt}
                  onChange={(e) =>
                    setModalForm((prev) => ({
                      ...prev,
                      decisionAt: e.target.value,
                    }))
                  }
                  className="h-9 text-xs bg-background"
                />
              </div>
            </div>

            {editingItem.track !== "academia" && (
              <div className="grid grid-cols-2 gap-3">
                {editingItem.track === "industry" && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">
                      OA Date
                    </label>
                    <Input
                      type="date"
                      value={modalForm.oaAt}
                      onChange={(e) =>
                        setModalForm((prev) => ({ ...prev, oaAt: e.target.value }))
                      }
                      className="h-9 text-xs bg-background"
                    />
                  </div>
                )}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Follow-Up Reminder
                  </label>
                  <Input
                    type="date"
                    value={modalForm.followUpAt}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        followUpAt: e.target.value,
                      }))
                    }
                    className="h-9 text-xs bg-background"
                  />
                </div>
              </div>
            )}

            {/* Status Portal Link (College-Specific) */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                Status Portal Link (College-Specific)
              </label>
              <Input
                type="text"
                placeholder="https://gradapply.../apply/status"
                value={modalForm.statusPortalUrl}
                onChange={(e) =>
                  setModalForm((prev) => ({
                    ...prev,
                    statusPortalUrl: e.target.value,
                  }))
                }
                className="h-9 text-xs bg-background border-emerald-500/30 focus-visible:ring-emerald-500"
              />
              <p className="text-[11px] text-muted-foreground">
                Direct applicant status / decision checker URL for this college.
              </p>
            </div>

            {/* Portal URL + Username */}
            <div
              className={cn(
                "grid gap-3",
                editingItem.track === "academia" ? "grid-cols-2" : "grid-cols-1"
              )}
            >
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  Application Portal URL
                </label>
                <Input
                  type="url"
                  placeholder="https://apply...."
                  value={modalForm.portalUrl}
                  onChange={(e) =>
                    setModalForm((prev) => ({ ...prev, portalUrl: e.target.value }))
                  }
                  className="h-9 text-xs bg-background"
                />
              </div>
              {editingItem.track === "academia" && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Portal Username (no passwords)
                  </label>
                  <Input
                    placeholder="e.g. applicant@university.edu"
                    value={modalForm.portalUsername}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        portalUsername: e.target.value,
                      }))
                    }
                    className="h-9 text-xs bg-background"
                  />
                </div>
              )}
            </div>

            {/* Funding / Follow-Up Notes */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">
                {editingItem.track === "academia"
                  ? "Funding / Interview / Portal Notes"
                  : "Status & Follow-up Notes"}
              </label>
              <Textarea
                rows={3}
                placeholder="e.g. Portal shows 'Under Faculty Review'; TA stipend details; accept-by deadline..."
                value={modalForm.notes}
                onChange={(e) =>
                  setModalForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                className="text-xs bg-background"
              />
            </div>

            <div className="pt-3 border-t border-border/50 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingItem(null)}
                disabled={isSavingModal}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSavingModal}
                className="bg-academia hover:bg-academia/90 text-white"
              >
                {isSavingModal && (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                )}
                Save Update
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
