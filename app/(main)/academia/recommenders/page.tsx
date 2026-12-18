"use client";

import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Button, buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog } from "@/components/ui/dialog";
import { 
  ArrowLeft, 
  Users, 
  Mail, 
  Building, 
  Plus, 
  Pencil, 
  ChevronDown, 
  ChevronUp, 
  GraduationCap, 
  UserCheck, 
  Search, 
  FileText,
  Save,
  X,
  ExternalLink,
  BarChart3,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Send,
  Loader2,
  Trash2,
  UserMinus,
  Banknote
} from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { AddContactDialog } from "@/components/shared/AddContactDialog";
import { EditContactDialog } from "@/components/shared/EditContactDialog";
import { RecommenderPortalModal } from "@/components/academia/RecommenderPortalModal";
import { cn } from "@/lib/utils";
import { useFeedback } from "@/components/ui/feedback";

type ViewMode = "overview" | "recommenders" | "programs";

export default function RecommendersPage() {
  const { toast, confirm } = useFeedback();
  const persons = useWorkspaceQuery(api.persons.listWithOrg);
  const gradApps = useWorkspaceQuery(api.gradApplications.getPipeline);
  const programs = useWorkspaceQuery(api.programs.listWithOrg);
  const scholarshipsRaw = useWorkspaceQuery(api.scholarships.listAll);
  const orgsRaw = useWorkspaceQuery(api.organizations.list);
  const scholarships = useMemo(() => scholarshipsRaw ?? [], [scholarshipsRaw]);
  const orgs = useMemo(() => orgsRaw ?? [], [orgsRaw]);

  const assignRecommender = useWorkspaceMutation(api.gradApplications.assignRecommender);
  const unassignRecommender = useWorkspaceMutation(api.gradApplications.unassignRecommender);
  const updateLorStatus = useWorkspaceMutation(api.gradApplications.updateLorStatus);
  const updatePerson = useWorkspaceMutation(api.persons.update);
  const removePerson = useWorkspaceMutation(api.persons.remove);
  const unassignRecommenderRole = useWorkspaceMutation(api.persons.unassignRecommenderRole);
  const createProgram = useWorkspaceMutation(api.programs.create);
  const updateScholarship = useWorkspaceMutation(api.scholarships.update);

  const [viewMode, setViewMode] = useState<ViewMode>("overview");
  const [assignmentFilter, setAssignmentFilter] = useState<"all" | "assigned" | "unassigned">("all");
  const [targetTypeFilter, setTargetTypeFilter] = useState<"all" | "programs" | "scholarships">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [editingRecommender, setEditingRecommender] = useState<any>(null);
  const [portalModalRec, setPortalModalRec] = useState<any | null>(null);
  const [portalModalTab, setPortalModalTab] = useState<"link" | "packet_notes" | "focus_points" | "email_draft" | "messages">("link");

  // Modal State for Assigning
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [modalDefaultRecId, setModalDefaultRecId] = useState<string | undefined>();
  const [modalDefaultProgId, setModalDefaultProgId] = useState<string | undefined>();

  // Helper: ensures a target (either a degree program or a scholarship) is ready as a programId for LOR assignment
  const resolveTargetProgramId = useCallback(async (targetKey: string): Promise<Id<"programs"> | null> => {
    if (!targetKey) return null;

    if (targetKey.startsWith("scholarship:")) {
      const scholarshipId = targetKey.replace("scholarship:", "");
      const scholarship = scholarships.find((s: any) => s._id === scholarshipId);
      if (!scholarship) return null;

      // If the scholarship already has a program_id
      if (scholarship.program_id) {
        return scholarship.program_id;
      }

      // Standalone scholarship: create a program representation
      const defaultOrgId = (scholarship as any).organization?._id || orgs[0]?._id;
      if (!defaultOrgId) {
        throw new Error("Cannot assign scholarship: no organization found. Please add an organization first.");
      }

      const fallbackDeadline = Date.now() + 90 * 24 * 60 * 60 * 1000;
      const newProgId = await createProgram({
        university: scholarship.provider || "Scholarship Foundation",
        program_name: scholarship.name,
        department: "Scholarship & Funding",
        degree_type: "Scholarship",
        organization_id: defaultOrgId,
        funding_type: "funded_assistantship",
        application_deadline: scholarship.deadline || fallbackDeadline,
        website: scholarship.link || "https://scholarships.org",
        tier: "reach",
        lor_count: 2,
      });

      await updateScholarship({
        id: scholarship._id,
        program_id: newProgId,
      });

      return newProgId;
    }

    const progId = targetKey.startsWith("program:") ? targetKey.replace("program:", "") : targetKey;
    return progId as Id<"programs">;
  }, [createProgram, orgs, scholarships, updateScholarship]);

  if (persons === undefined || gradApps === undefined || programs === undefined) {
    return <div className="p-8 text-center animate-pulse">Loading recommenders pipeline...</div>;
  }

  const recommenders = persons.filter((p) => p.role === "recommender");

  const portalContact = recommenders.find(person => person._id === portalModalRec?._id);

  // Summary statistics calculation
  const totalAssignedSlots = gradApps.reduce((acc, app) => acc + (app.lor_status?.length || 0), 0);
  const totalLettersRequired = programs.reduce((acc, prog) => acc + (prog.requirements?.lor_count || 0), 0);
  
  const submittedCount = gradApps.reduce((acc, app) => {
    return acc + (app.lor_status?.filter((l: any) => l.status === "submitted").length || 0);
  }, 0);
  
  const inProgressCount = gradApps.reduce((acc, app) => {
    return acc + (app.lor_status?.filter((l: any) => l.status === "in_progress").length || 0);
  }, 0);

  const requestedCount = gradApps.reduce((acc, app) => {
    return acc + (app.lor_status?.filter((l: any) => l.status === "requested").length || 0);
  }, 0);

  const notRequestedCount = gradApps.reduce((acc, app) => {
    return acc + (app.lor_status?.filter((l: any) => l.status === "not_requested").length || 0);
  }, 0);

  const totalPending = inProgressCount + requestedCount + notRequestedCount;

  // Fully staffed programs count
  const fullyStaffedProgramsCount = programs.filter((p) => {
    const app = gradApps.find((a) => a.program_id === p._id);
    const assigned = app?.lor_status?.length || 0;
    const required = typeof p.requirements?.lor_count === "number" ? p.requirements.lor_count : null;
    if (required === 0) return true;
    if (required !== null && required > 0) return assigned >= required;
    return false;
  }).length;

  // Assigned vs Unassigned counts
  const assignedRecommendersCount = recommenders.filter((rec) =>
    gradApps.some((app) => app.lor_status?.some((lor: any) => lor.recommender_id === rec._id))
  ).length;
  const unassignedRecommendersCount = recommenders.length - assignedRecommendersCount;

  // Filtered recommenders
  const filteredRecommenders = recommenders.filter((rec) => {
    const q = searchQuery.toLowerCase();
    const nameMatch = rec.name.toLowerCase().includes(q);
    const emailMatch = rec.email.toLowerCase().includes(q);
    const orgMatch = rec.organization?.name?.toLowerCase().includes(q);
    const matchesSearch = nameMatch || emailMatch || orgMatch;
    if (!matchesSearch) return false;

    if (assignmentFilter === "assigned") {
      return gradApps.some((app) =>
        app.lor_status?.some((lor: any) => lor.recommender_id === rec._id)
      );
    }
    if (assignmentFilter === "unassigned") {
      return !gradApps.some((app) =>
        app.lor_status?.some((lor: any) => lor.recommender_id === rec._id)
      );
    }
    return true;
  });

  // Filtered programs and scholarships
  const filteredPrograms = programs.filter((prog) => {
    if (targetTypeFilter === "programs" && prog.degree_type === "Scholarship") return false;
    if (targetTypeFilter === "scholarships" && prog.degree_type !== "Scholarship") return false;

    const q = searchQuery.toLowerCase();
    const univMatch = prog.university.toLowerCase().includes(q);
    const progMatch = prog.program_name?.toLowerCase().includes(q);
    const deptMatch = prog.department?.toLowerCase().includes(q);
    return univMatch || progMatch || deptMatch;
  });

  const handleOpenAssignModal = (recId?: string, progId?: string) => {
    setModalDefaultRecId(recId);
    setModalDefaultProgId(progId);
    setAssignModalOpen(true);
  };

  const handleDeleteRecommender = async (rec: any) => {
    if (
      await confirm({
        title: `Permanently delete "${rec.name}"?`,
        description: "This will remove this contact from Launchpad and clean up any LOR assignments.",
        confirmLabel: "Delete Contact",
        destructive: true,
      })
    ) {
      try {
        await removePerson({ id: rec._id });
      } catch (err: any) {
        if (err?.message?.includes("Could not find public function")) {
          await updatePerson({ id: rec._id, role: "professor_pi" });
          toast.info(
            `"${rec.name}" has been unassigned as a recommender. Push the latest Convex functions to delete permanently.`
          );
        } else {
          toast.error("Failed to delete contact: " + err.message);
        }
      }
    }
  };

  const handleUnassignRecommenderRole = async (rec: any) => {
    if (
      await confirm({
        title: `Unassign "${rec.name}" as a recommender?`,
        description:
          "They will stay in your contacts graph as a Professor/PI, but will no longer appear on your Recommenders page.",
        confirmLabel: "Unassign",
      })
    ) {
      try {
        await unassignRecommenderRole({ id: rec._id, newRole: "professor_pi" });
      } catch (err: any) {
        // Fallback for when persons:unassignRecommenderRole is not yet pushed to Convex cloud
        // 1. Remove active LOR slots using the already deployed gradApplications:unassignRecommender
        const assignedApps = gradApps.filter((app) =>
          app.lor_status?.some((lor: any) => lor.recommender_id === rec._id)
        );
        for (const app of assignedApps) {
          try {
            await unassignRecommender({ program_id: app.program_id, recommender_id: rec._id });
          } catch (e) {
            console.warn("Failed to unassign from app", app._id, e);
          }
        }
        // 2. Change their role to professor_pi using the already deployed persons:update
        await updatePerson({ id: rec._id, role: "professor_pi" });
      }
    }
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      {/* Header */}
      <header className="flex-none border-b border-border/50 bg-card px-4 md:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/academia" className="text-muted-foreground hover:text-foreground">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <h1 className="text-lg font-bold tracking-tight">LAUNCHPAD</h1>
          </div>
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <Users className="h-4 w-4 text-academia" /> Recommender Pipeline & Management
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/academia/tests" className={buttonClassName({ variant: "outline", size: "sm" })}>
            Tests & Exams
          </Link>
          <Button
            size="sm"
            onClick={() => handleOpenAssignModal()}
            className="bg-primary/90 text-primary-foreground hover:bg-primary"
          >
            <Plus className="h-4 w-4 mr-1.5" /> Assign Letter
          </Button>
          <AddContactDialog defaultRole="recommender">
            <Button size="sm" className="bg-academia text-white hover:bg-academia/90">
              <Plus className="h-4 w-4 mr-1.5" /> Add Recommender
            </Button>
          </AddContactDialog>
        </div>
      </header>

      {/* Control Bar: View Toggle, Search & KPI Summary */}
      <div className="flex-none border-b border-border/50 bg-card/60 px-4 md:px-6 py-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          {/* View Mode Toggle: 3 Modes */}
          <div className="flex items-center bg-secondary/50 p-1 rounded-lg border border-border/50">
            <button
              onClick={() => setViewMode("overview")}
              className={cn(
                "px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5",
                viewMode === "overview" 
                  ? "bg-background text-foreground shadow-sm font-semibold" 
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <BarChart3 className="h-3.5 w-3.5 text-academia" /> 
              Overview & Stats
            </button>
            <button
              onClick={() => setViewMode("recommenders")}
              className={cn(
                "px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5",
                viewMode === "recommenders" 
                  ? "bg-background text-foreground shadow-sm font-semibold" 
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <UserCheck className="h-3.5 w-3.5 text-academia" /> 
              By Recommender ({recommenders.length})
            </button>
            <button
              onClick={() => setViewMode("programs")}
              className={cn(
                "px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5",
                viewMode === "programs" 
                  ? "bg-background text-foreground shadow-sm font-semibold" 
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <GraduationCap className="h-3.5 w-3.5 text-academia" /> 
              By Target ({programs.length})
            </button>
          </div>

          {/* Search Box & Assignment Filter */}
          {viewMode !== "overview" && (
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative w-full sm:w-60">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder={viewMode === "recommenders" ? "Search recommenders..." : "Search programs or scholarships..."}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 pl-8 text-xs bg-background"
                />
              </div>

              {viewMode === "recommenders" && (
                <div className="flex items-center bg-secondary/50 p-0.5 rounded-lg border border-border/50 text-xs">
                  <button
                    onClick={() => setAssignmentFilter("all")}
                    className={cn(
                      "px-2.5 py-1 rounded text-xs transition-colors",
                      assignmentFilter === "all"
                        ? "bg-background font-semibold text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    All ({recommenders.length})
                  </button>
                  <button
                    onClick={() => setAssignmentFilter("assigned")}
                    className={cn(
                      "px-2.5 py-1 rounded text-xs transition-colors",
                      assignmentFilter === "assigned"
                        ? "bg-background font-semibold text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Assigned ({assignedRecommendersCount})
                  </button>
                  <button
                    onClick={() => setAssignmentFilter("unassigned")}
                    className={cn(
                      "px-2.5 py-1 rounded text-xs transition-colors",
                      assignmentFilter === "unassigned"
                        ? "bg-background font-semibold text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Unassigned ({unassignedRecommendersCount})
                  </button>
                </div>
              )}

              {viewMode === "programs" && (
                <div className="flex items-center bg-secondary/50 p-0.5 rounded-lg border border-border/50 text-xs">
                  <button
                    onClick={() => setTargetTypeFilter("all")}
                    className={cn(
                      "px-2.5 py-1 rounded text-xs transition-colors",
                      targetTypeFilter === "all"
                        ? "bg-background font-semibold text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    All Targets
                  </button>
                  <button
                    onClick={() => setTargetTypeFilter("programs")}
                    className={cn(
                      "px-2.5 py-1 rounded text-xs transition-colors",
                      targetTypeFilter === "programs"
                        ? "bg-background font-semibold text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    🎓 Degree Programs
                  </button>
                  <button
                    onClick={() => setTargetTypeFilter("scholarships")}
                    className={cn(
                      "px-2.5 py-1 rounded text-xs transition-colors",
                      targetTypeFilter === "scholarships"
                        ? "bg-background font-semibold text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    💰 Scholarships
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Global Pipeline Summary Badges */}
        <div className="flex items-center gap-2 text-xs flex-wrap">
          <span className="px-2.5 py-1 rounded-full bg-secondary/60 border border-border/50 text-muted-foreground">
            Pool: <strong className="text-foreground">{recommenders.length}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-full bg-secondary/60 border border-border/50 text-muted-foreground">
            Assigned: <strong className="text-foreground">{totalAssignedSlots}</strong> / {totalLettersRequired} req
          </span>
          <span className="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400">
            Pending: <strong>{totalPending}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
            Submitted: <strong>{submittedCount}</strong>
          </span>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto p-4 md:p-6">
        {viewMode === "overview" ? (
          // ================= Overview & Stats View =================
          <OverviewStatsView
            recommenders={recommenders}
            programs={programs}
            gradApps={gradApps}
            onOpenAssignModal={handleOpenAssignModal}
            onOpenPortal={(rec) => setPortalModalRec(rec)}
            onUnassign={async (programId, recommenderId) => {
              await unassignRecommender({ program_id: programId, recommender_id: recommenderId });
            }}
            onStatusChange={async (programId, recommenderId, status) => {
              await updateLorStatus({ program_id: programId, recommender_id: recommenderId, status });
            }}
            onDeleteRecommender={handleDeleteRecommender}
            onUnassignRole={handleUnassignRecommenderRole}
          />
        ) : viewMode === "recommenders" ? (
          // ================= Recommender-wise View =================
          filteredRecommenders.length === 0 ? (
            <div className="text-center p-12 border border-border/50 border-dashed rounded-xl bg-card">
              <Users className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
              <h3 className="text-lg font-medium">No recommenders found</h3>
              <p className="text-sm text-muted-foreground mt-1 mb-4">
                {searchQuery || assignmentFilter !== "all"
                  ? "No recommenders match your current filters."
                  : "You haven't marked any contacts as recommenders yet."}
              </p>
              {!searchQuery && assignmentFilter === "all" && (
                <AddContactDialog defaultRole="recommender">
                  <Button className="bg-academia text-white hover:bg-academia/90">Add Recommender</Button>
                </AddContactDialog>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {filteredRecommenders.map((recommender) => {
                const assignedApps = gradApps.filter((app) =>
                  app.lor_status?.some((lor: any) => lor.recommender_id === recommender._id)
                );

                return (
                  <RecommenderCard
                    key={recommender._id}
                    recommender={recommender}
                    assignedApps={assignedApps}
                    allPrograms={programs}
                    allScholarships={scholarships}
                    onEdit={() => setEditingRecommender(recommender)}
                    onOpenPortal={() => {
                      setPortalModalRec(recommender);
                      setPortalModalTab("link");
                    }}
                    onOpenSubmissionMethod={() => {
                      setPortalModalRec(recommender);
                      setPortalModalTab("focus_points");
                    }}
                    onAssignAndSave={async (targetKey, status) => {
                      const targetProgramId = await resolveTargetProgramId(targetKey);
                      if (!targetProgramId) return;
                      await assignRecommender({ program_id: targetProgramId, recommender_id: recommender._id, status });
                    }}
                    onUnassign={async (programId) => {
                      await unassignRecommender({ program_id: programId, recommender_id: recommender._id });
                    }}
                    onStatusChange={async (programId, status) => {
                      await updateLorStatus({ program_id: programId, recommender_id: recommender._id, status });
                    }}
                    onSaveNotes={async (notes) => {
                      await updatePerson({ id: recommender._id, notes });
                    }}
                    onOpenModal={() => handleOpenAssignModal(recommender._id)}
                    onDelete={() => handleDeleteRecommender(recommender)}
                    onUnassignRole={() => handleUnassignRecommenderRole(recommender)}
                  />
                );
              })}
            </div>
          )
        ) : (
          // ================= Program-wise View =================
          filteredPrograms.length === 0 ? (
            <div className="text-center p-12 border border-border/50 border-dashed rounded-xl bg-card">
              <GraduationCap className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
              <h3 className="text-lg font-medium">No programs found</h3>
              <p className="text-sm text-muted-foreground mt-1">
                {searchQuery ? "No programs match your search criteria." : "No candidate programs available."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {filteredPrograms.map((program) => {
                const app = gradApps.find((a) => a.program_id === program._id);

                return (
                  <ProgramRecommendersCard
                    key={program._id}
                    program={program}
                    app={app}
                    allRecommenders={recommenders}
                    onAssignAndSave={async (recommenderId, status) => {
                      await assignRecommender({ program_id: program._id, recommender_id: recommenderId, status });
                    }}
                    onUnassign={async (recommenderId) => {
                      await unassignRecommender({ program_id: program._id, recommender_id: recommenderId });
                    }}
                    onStatusChange={async (recommenderId, status) => {
                      await updateLorStatus({ program_id: program._id, recommender_id: recommenderId, status });
                    }}
                    onOpenModal={() => handleOpenAssignModal(undefined, program._id)}
                  />
                );
              })}
            </div>
          )
        )}

        {/* Edit Contact Modal */}
        {editingRecommender && (
          <EditContactDialog
            contact={editingRecommender}
            open={!!editingRecommender}
            onOpenChange={(open) => !open && setEditingRecommender(null)}
          />
        )}

        {/* Recommender Portal Modal */}
        {portalContact && (
          <RecommenderPortalModal
            key={portalContact._id}
            open={!!portalModalRec}
            onClose={() => setPortalModalRec(null)}
            recommender={portalContact}
            initialTab={portalModalTab}
            assignedApps={gradApps.filter((app) =>
              app.lor_status?.some((lor: any) => lor.recommender_id === portalModalRec._id)
            )}
          />
        )}

        {/* Dedicated Assign & Save Dialog */}
        <AssignLORModal
          open={assignModalOpen}
          onClose={() => setAssignModalOpen(false)}
          recommenders={recommenders}
          programs={programs}
          scholarships={scholarships}
          gradApps={gradApps}
          defaultRecommenderId={modalDefaultRecId}
          defaultTargetId={modalDefaultProgId}
          onSave={async (targetKey, recommenderId, status) => {
            const targetProgramId = await resolveTargetProgramId(targetKey);
            if (!targetProgramId) {
              throw new Error("Could not resolve target program or scholarship.");
            }
            await assignRecommender({ program_id: targetProgramId, recommender_id: recommenderId, status });
          }}
        />
      </main>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Dedicated Assign & Save Modal Dialog
// ─────────────────────────────────────────────────────────────────────────────
function AssignLORModal({
  open,
  onClose,
  recommenders,
  programs,
  scholarships = [],
  gradApps,
  defaultRecommenderId,
  defaultTargetId,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  recommenders: any[];
  programs: any[];
  scholarships?: any[];
  gradApps: any[];
  defaultRecommenderId?: string;
  defaultTargetId?: string;
  onSave: (targetKey: string, recommenderId: Id<"persons">, status: any) => Promise<void>;
}) {
  const degreePrograms = useMemo(() => programs.filter((p) => p.degree_type !== "Scholarship"), [programs]);
  const defaultTargetValue = defaultTargetId
    ? defaultTargetId.startsWith("scholarship:") || defaultTargetId.startsWith("program:")
      ? defaultTargetId
      : `program:${defaultTargetId}`
    : degreePrograms[0]?._id
    ? `program:${degreePrograms[0]._id}`
    : scholarships[0]?._id
    ? `scholarship:${scholarships[0]._id}`
    : "";

  const formKey = `${open}-${defaultRecommenderId || ""}-${defaultTargetValue}`;
  const [selectedRecState, setSelectedRecState] = useState<{ key: string; value: string } | null>(null);
  const [selectedTargetState, setSelectedTargetState] = useState<{ key: string; value: string } | null>(null);
  const [statusState, setStatusState] = useState<{ key: string; value: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsgState, setErrorMsgState] = useState<{ key: string; value: string } | null>(null);

  const selectedRecId =
    selectedRecState?.key === formKey
      ? selectedRecState.value
      : defaultRecommenderId || (recommenders[0]?._id ?? "");
  const setSelectedRecId = (value: string) => setSelectedRecState({ key: formKey, value });

  const selectedTargetKey =
    selectedTargetState?.key === formKey ? selectedTargetState.value : defaultTargetValue;
  const setSelectedTargetKey = (value: string) =>
    setSelectedTargetState({ key: formKey, value });

  const status = statusState?.key === formKey ? statusState.value : "not_requested";
  const setStatus = (value: string) => setStatusState({ key: formKey, value });

  const errorMsg = errorMsgState?.key === formKey ? errorMsgState.value : "";
  const setErrorMsg = (value: string) => setErrorMsgState({ key: formKey, value });

  const handleSave = async () => {
    if (!selectedRecId) {
      setErrorMsg("Please select a recommender.");
      return;
    }
    if (!selectedTargetKey) {
      setErrorMsg("Please select a target program or scholarship.");
      return;
    }

    setIsSaving(true);
    setErrorMsg("");
    try {
      await onSave(selectedTargetKey, selectedRecId as Id<"persons">, status);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to assign recommender. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Assign Recommendation Letter"
      description="Link a recommender to a target college program or scholarship and set their initial status."
    >
      <div className="p-6 space-y-4">
        {errorMsg && (
          <div className="p-3 text-xs text-red-500 bg-red-500/10 border border-red-500/20 rounded-md">
            {errorMsg}
          </div>
        )}

        <div>
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1.5">
            Select Recommender
          </label>
          <select
            value={selectedRecId}
            onChange={(e) => setSelectedRecId(e.target.value)}
            className="w-full h-9 text-sm rounded-md border border-border bg-background px-3 outline-none focus:ring-1 focus:ring-academia"
          >
            <option value="">-- Choose Recommender --</option>
            {recommenders.map((rec) => (
              <option key={rec._id} value={rec._id}>
                {rec.name} — {rec.organization?.name || "No Organization"}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1.5">
            Target College, Program or Scholarship
          </label>
          <select
            value={selectedTargetKey}
            onChange={(e) => setSelectedTargetKey(e.target.value)}
            className="w-full h-9 text-sm rounded-md border border-border bg-background px-3 outline-none focus:ring-1 focus:ring-academia"
          >
            <option value="">-- Choose Target (Program or Scholarship) --</option>
            {degreePrograms.length > 0 && (
              <optgroup label="🎓 Degree Programs">
                {degreePrograms.map((prog) => (
                  <option key={prog._id} value={`program:${prog._id}`}>
                    {prog.university} — {prog.program_name || prog.department} ({prog.degree_type})
                  </option>
                ))}
              </optgroup>
            )}
            {scholarships.length > 0 && (
              <optgroup label="💰 Scholarships & Fellowships">
                {scholarships.map((s) => (
                  <option key={s._id} value={`scholarship:${s._id}`}>
                    {s.name} ({s.provider}{s.amount ? ` • ${s.amount}` : ""})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        <div>
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1.5">
            Initial Letter Status
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full h-9 text-sm rounded-md border border-border bg-background px-3 outline-none focus:ring-1 focus:ring-academia"
          >
            <option value="not_requested">Not Requested (Planning)</option>
            <option value="requested">Requested (Waiting on Response)</option>
            <option value="in_progress">In Progress (Writing)</option>
            <option value="submitted">Submitted (Completed)</option>
          </select>
        </div>

        <div className="pt-4 border-t border-border/50 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={isSaving || !selectedRecId || !selectedTargetKey}
            className="bg-academia text-white hover:bg-academia/90 flex items-center gap-1.5"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isSaving ? "Saving..." : "Assign & Save"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Overview & Stats Component (Who is assigned where, pending, gaps)
// ─────────────────────────────────────────────────────────────────────────────
function OverviewStatsView({
  recommenders,
  programs,
  gradApps,
  onOpenAssignModal,
  onOpenPortal,
  onUnassign,
  onStatusChange,
  onDeleteRecommender,
  onUnassignRole,
}: {
  recommenders: any[];
  programs: any[];
  gradApps: any[];
  onOpenAssignModal: (recId?: string, progId?: string) => void;
  onOpenPortal: (rec: any) => void;
  onUnassign: (progId: Id<"programs">, recId: Id<"persons">) => Promise<void>;
  onStatusChange: (progId: Id<"programs">, recId: Id<"persons">, status: any) => Promise<void>;
  onDeleteRecommender: (rec: any) => Promise<void>;
  onUnassignRole: (rec: any) => Promise<void>;
}) {
  const totalAssigned = gradApps.reduce((acc, app) => acc + (app.lor_status?.length || 0), 0);
  const totalRequired = programs.reduce((acc, p) => acc + (p.requirements?.lor_count || 0), 0);
  const coveragePercent = totalRequired > 0 ? Math.min(100, Math.round((totalAssigned / totalRequired) * 100)) : 100;

  // Flatten all pending action items (where status != submitted)
  const pendingLetters = useMemo(() => {
    const items: any[] = [];
    gradApps.forEach((app) => {
      app.lor_status?.forEach((lor: any) => {
        if (lor.status !== "submitted") {
          const rec = recommenders.find((r) => r._id === lor.recommender_id);
          items.push({
            programId: app.program_id,
            university: app.program?.university,
            programName: app.program?.program_name || app.program?.department,
            degree: app.program?.degree_type,
            deadline: app.program?.application_deadline,
            recommenderId: lor.recommender_id,
            recommenderName: rec?.name || "Unknown",
            recommenderEmail: rec?.email,
            recommenderOrg: rec?.organization?.name,
            status: lor.status,
          });
        }
      });
    });
    return items;
  }, [gradApps, recommenders]);

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card border border-border/50 rounded-xl p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recommenders Pool</span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-bold text-foreground">{recommenders.length}</span>
            <span className="text-xs text-muted-foreground">Active Contacts</span>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            {recommenders.filter((r) => gradApps.some((a) => a.lor_status?.some((l: any) => l.recommender_id === r._id))).length} assigned to at least 1 program
          </p>
        </div>

        <div className="bg-card border border-border/50 rounded-xl p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Letter Coverage</span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-bold text-foreground">{totalAssigned} / {totalRequired}</span>
            <span className="text-xs font-semibold text-academia">{coveragePercent}% Staffed</span>
          </div>
          <div className="w-full bg-secondary/60 h-1.5 rounded-full mt-3 overflow-hidden">
            <div className="bg-academia h-full rounded-full transition-all" style={{ width: `${coveragePercent}%` }} />
          </div>
        </div>

        <div className="bg-card border border-border/50 rounded-xl p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Pending Action</span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-bold text-amber-500">{pendingLetters.length}</span>
            <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">Letters Awaiting</span>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Needs request, follow-up, or submission
          </p>
        </div>

        <div className="bg-card border border-border/50 rounded-xl p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Submitted & Ready</span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-bold text-emerald-500">
              {gradApps.reduce((acc, a) => acc + (a.lor_status?.filter((l: any) => l.status === "submitted").length || 0), 0)}
            </span>
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Completed</span>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Safely received by universities
          </p>
        </div>
      </div>

      {/* Section 1: Who is Assigned Where (Recommender Workload Matrix) */}
      <section className="bg-card border border-border/50 rounded-xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-academia" />
              Recommender Workload & Assignments (Who is Assigned Where)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Overview of every recommender, the programs they are writing for, and submission statuses.
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => onOpenAssignModal()}
            className="bg-academia text-white hover:bg-academia/90 text-xs shrink-0"
          >
            <Plus className="h-3.5 w-3.5 mr-1" /> Quick Assign
          </Button>
        </div>

        {recommenders.length === 0 ? (
          <p className="text-sm text-muted-foreground italic py-4">No recommenders found in your pool.</p>
        ) : (
          <div className="divide-y divide-border/50 border border-border/50 rounded-lg overflow-hidden">
            {recommenders.map((rec) => {
              const assignedToThisRec = gradApps.filter((a) =>
                a.lor_status?.some((l: any) => l.recommender_id === rec._id)
              );

              return (
                <div key={rec._id} className="p-4 hover:bg-secondary/10 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="min-w-[200px] md:max-w-xs">
                    <div className="font-semibold text-sm text-foreground flex items-center gap-2">
                      {rec.name}
                      <span className="text-[10px] px-2 py-0.5 rounded-full border bg-secondary font-medium capitalize">
                        {rec.relationship_type.replace("_", " ")}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {rec.organization?.name || "No Organization"}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      <a href={`mailto:${rec.email}`} className="text-academia hover:underline">
                        {rec.email}
                      </a>
                    </div>
                  </div>

                  {/* Assigned Programs Badges */}
                  <div className="flex-1 flex flex-wrap items-center gap-2">
                    {assignedToThisRec.length === 0 ? (
                      <span className="text-xs text-muted-foreground italic">
                        Not assigned to any programs yet.
                      </span>
                    ) : (
                      assignedToThisRec.map((app) => {
                        const lor = app.lor_status?.find((l: any) => l.recommender_id === rec._id);
                        if (!lor) return null;

                        return (
                          <div
                            key={app._id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-border/60 bg-secondary/30 text-xs"
                          >
                            <Link href={`/academia/${app.program_id}`} className="font-medium hover:underline flex items-center gap-1">
                              {app.program?.university}
                              <ExternalLink className="h-2.5 w-2.5 text-muted-foreground" />
                            </Link>

                            <select
                              value={lor.status}
                              onChange={(e) => onStatusChange(app.program_id, rec._id, e.target.value)}
                              className={`text-[10px] h-5 rounded px-1.5 font-semibold outline-none cursor-pointer border
                                ${
                                  lor.status === "submitted"
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                                    : lor.status === "in_progress"
                                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                                    : lor.status === "requested"
                                    ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30"
                                    : "bg-secondary text-muted-foreground border-border/50"
                                }`}
                            >
                              <option value="not_requested">Not Requested</option>
                              <option value="requested">Requested</option>
                              <option value="in_progress">In Progress</option>
                              <option value="submitted">Submitted</option>
                            </select>

                            <button
                              onClick={() => onUnassign(app.program_id, rec._id)}
                              className="text-muted-foreground hover:text-red-500 transition-colors ml-0.5"
                              title="Unassign program"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Actions */}
                  <div className="shrink-0 flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onOpenPortal(rec)}
                      className="h-7 text-xs text-academia border-academia/30 hover:bg-academia/10 flex items-center gap-1"
                      title="Share or configure Recommender Portal"
                    >
                      <ExternalLink className="h-3 w-3" /> Portal
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onOpenAssignModal(rec._id, undefined)}
                      className="h-7 text-xs"
                    >
                      <Plus className="h-3 w-3 mr-1" /> Assign Program
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onUnassignRole(rec)}
                      className="h-7 w-7 text-muted-foreground hover:text-amber-500"
                      title="Unassign recommender role (keeps in Contacts)"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onDeleteRecommender(rec)}
                      className="h-7 w-7 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                      title="Delete contact completely"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Program Coverage & Gaps Matrix */}
      <section className="bg-card border border-border/50 rounded-xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-academia" />
              Program Letter Coverage & Gap Matrix
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Identify which programs are missing recommenders and track fulfillment.
            </p>
          </div>
        </div>

        {programs.length === 0 ? (
          <p className="text-sm text-muted-foreground italic py-4">No programs shortlisted yet.</p>
        ) : (
          <div className="divide-y divide-border/50 border border-border/50 rounded-lg overflow-hidden">
            {programs.map((prog) => {
              const app = gradApps.find((a) => a.program_id === prog._id);
              const assignedLors = app?.lor_status || [];
              const requiredCount = typeof prog.requirements?.lor_count === "number" ? prog.requirements.lor_count : null;
              const isZeroRequired = requiredCount === 0;
              const assignedCount = assignedLors.length;
              const isFullyStaffed = isZeroRequired || (requiredCount !== null && requiredCount > 0 && assignedCount >= requiredCount);
              const gap = isZeroRequired || requiredCount === null ? 0 : Math.max(0, requiredCount - assignedCount);

              return (
                <div key={prog._id} className="p-4 hover:bg-secondary/10 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="min-w-[220px] md:max-w-xs">
                    <div className="font-semibold text-sm text-foreground flex items-center gap-2">
                      <Link href={`/academia/${prog._id}`} className="hover:underline flex items-center gap-1">
                        {prog.university}
                        <ExternalLink className="h-3 w-3 text-muted-foreground" />
                      </Link>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-secondary font-medium">
                        {prog.degree_type}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {prog.program_name || prog.department}
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-bold border",
                          isFullyStaffed
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                            : assignedCount > 0
                            ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                            : "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30"
                        )}
                      >
                        {isZeroRequired
                          ? assignedCount > 0
                            ? `${assignedCount} Assigned (Optional - 0 req)`
                            : "0 Required (None needed)"
                          : `${assignedCount} / ${requiredCount ?? "?"} Letters`}
                      </span>
                      {gap > 0 && (
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" /> Needs {gap} more
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Assigned Recommenders */}
                  <div className="flex-1 flex flex-wrap items-center gap-2">
                    {assignedLors.length === 0 ? (
                      <span className="text-xs text-muted-foreground italic">
                        {isZeroRequired
                          ? "None required. You can still assign recommenders optionally."
                          : "No recommenders assigned yet. Click Assign to fill."}
                      </span>
                    ) : (
                      assignedLors.map((lor: any) => {
                        const rec = recommenders.find((r) => r._id === lor.recommender_id);
                        if (!rec) return null;

                        return (
                          <div
                            key={lor.recommender_id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-border/60 bg-secondary/30 text-xs"
                          >
                            <span className="font-medium">{rec.name}</span>
                            <select
                              value={lor.status}
                              onChange={(e) => onStatusChange(prog._id, rec._id, e.target.value)}
                              className={`text-[10px] h-5 rounded px-1.5 font-semibold outline-none cursor-pointer border
                                ${
                                  lor.status === "submitted"
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                                    : lor.status === "in_progress"
                                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                                    : lor.status === "requested"
                                    ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30"
                                    : "bg-secondary text-muted-foreground border-border/50"
                                }`}
                            >
                              <option value="not_requested">Not Requested</option>
                              <option value="requested">Requested</option>
                              <option value="in_progress">In Progress</option>
                              <option value="submitted">Submitted</option>
                            </select>
                            <button
                              onClick={() => onUnassign(prog._id, rec._id)}
                              className="text-muted-foreground hover:text-red-500 transition-colors ml-0.5"
                              title="Unassign recommender"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Actions */}
                  <div className="shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onOpenAssignModal(undefined, prog._id)}
                      className="h-7 text-xs"
                    >
                      <Plus className="h-3 w-3 mr-1" /> Assign Recommender
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Pending Letters Requiring Action */}
      <section className="bg-card border border-border/50 rounded-xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-500" />
              Pending Letters Requiring Action ({pendingLetters.length})
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Letters not yet submitted. Follow up with recommenders or mark submitted as they finish.
            </p>
          </div>
        </div>

        {pendingLetters.length === 0 ? (
          <div className="p-6 text-center text-sm text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg">
            🎉 All assigned recommendation letters have been submitted!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-secondary/40 text-muted-foreground uppercase text-[10px] tracking-wider border-b border-border/50">
                <tr>
                  <th className="px-4 py-2.5">Recommender</th>
                  <th className="px-4 py-2.5">Target College</th>
                  <th className="px-4 py-2.5">Degree</th>
                  <th className="px-4 py-2.5">Current Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {pendingLetters.map((item, idx) => (
                  <tr key={idx} className="hover:bg-secondary/20 transition-colors">
                    <td className="px-4 py-3 font-medium">
                      <div className="text-foreground">{item.recommenderName}</div>
                      <div className="text-[11px] text-muted-foreground">{item.recommenderOrg || item.recommenderEmail}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {item.degree === "Scholarship" ? (
                        <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                          <Banknote className="h-3.5 w-3.5" />
                          {item.university}
                        </span>
                      ) : (
                        <Link href={`/academia/${item.programId}`} className="hover:underline">
                          {item.university}
                        </Link>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {item.degree === "Scholarship" ? (
                        <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                          {item.programName}
                        </span>
                      ) : (
                        `${item.degree} ${item.programName}`
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={item.status}
                        onChange={(e) => onStatusChange(item.programId, item.recommenderId, e.target.value)}
                        className={`text-xs h-7 rounded border px-2 font-medium outline-none cursor-pointer
                          ${
                            item.status === "in_progress"
                              ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                              : item.status === "requested"
                              ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30"
                              : "bg-secondary text-muted-foreground border-border/50"
                          }`}
                      >
                        <option value="not_requested">Not Requested</option>
                        <option value="requested">Requested</option>
                        <option value="in_progress">In Progress</option>
                        <option value="submitted">Mark Submitted</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onUnassign(item.programId, item.recommenderId)}
                        className="h-7 w-7 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                        title="Unassign letter"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Recommender-wise Card Component (with Notes Accordion & Program Assignments)
// ─────────────────────────────────────────────────────────────────────────────
function RecommenderCard({
  recommender,
  assignedApps,
  allPrograms,
  allScholarships = [],
  onEdit,
  onOpenPortal,
  onOpenSubmissionMethod,
  onAssignAndSave,
  onUnassign,
  onStatusChange,
  onSaveNotes,
  onOpenModal,
  onDelete,
  onUnassignRole,
}: {
  recommender: any;
  assignedApps: any[];
  allPrograms: any[];
  allScholarships?: any[];
  onEdit: () => void;
  onOpenPortal: () => void;
  onOpenSubmissionMethod?: () => void;
  onAssignAndSave: (targetKey: string, status?: any) => Promise<void>;
  onUnassign: (programId: Id<"programs">) => Promise<void>;
  onStatusChange: (programId: Id<"programs">, status: any) => Promise<void>;
  onSaveNotes: (notes: string) => Promise<void>;
  onOpenModal: () => void;
  onDelete: () => void;
  onUnassignRole: () => void;
}) {
  const [isNotesOpen, setIsNotesOpen] = useState(false);
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [noteContent, setNoteContent] = useState(recommender.notes || "");
  const [selectedTargetToAssign, setSelectedTargetToAssign] = useState<string>("");
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [isAssigning, setIsAssigning] = useState(false);

  // Available degree programs (exclude pseudo scholarship programs from this list)
  const availablePrograms = useMemo(() => {
    const assignedProgIds = new Set(assignedApps.map((a) => a.program_id));
    return allPrograms.filter((p) => p.degree_type !== "Scholarship" && !assignedProgIds.has(p._id));
  }, [allPrograms, assignedApps]);

  // Available scholarships
  const availableScholarships = useMemo(() => {
    const assignedProgIds = new Set(assignedApps.map((a) => a.program_id));
    return allScholarships.filter((s) => {
      if (s.program_id && assignedProgIds.has(s.program_id)) return false;
      return true;
    });
  }, [allScholarships, assignedApps]);

  const handleSaveNote = async () => {
    setIsSavingNote(true);
    try {
      await onSaveNotes(noteContent);
      setIsEditingNotes(false);
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleAssignAndSave = async () => {
    if (!selectedTargetToAssign) return;
    setIsAssigning(true);
    try {
      await onAssignAndSave(selectedTargetToAssign, "not_requested");
      setSelectedTargetToAssign("");
    } finally {
      setIsAssigning(false);
    }
  };

  const submittedCount = assignedApps.filter((app) => {
    const lor = app.lor_status?.find((l: any) => l.recommender_id === recommender._id);
    return lor?.status === "submitted";
  }).length;

  return (
    <div className="bg-card border border-border/50 rounded-xl overflow-hidden shadow-sm flex flex-col justify-between">
      <div>
        {/* Profile Header */}
        <div className="p-5 border-b border-border/50 bg-secondary/5">
          <div className="flex justify-between items-start">
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-lg font-semibold text-foreground">{recommender.name}</h3>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-muted-foreground hover:text-foreground"
                  onClick={onEdit}
                  title="Edit Recommender Profile"
                >
                  <Pencil className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-muted-foreground hover:text-amber-500"
                  onClick={onUnassignRole}
                  title="Unassign recommender role (keeps contact as Professor/PI in Contacts)"
                >
                  <UserMinus className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                  onClick={onDelete}
                  title="Delete contact completely"
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
              <p className="text-sm text-muted-foreground flex items-center gap-2 mt-1">
                <Building className="h-3.5 w-3.5" />
                {recommender.organization?.name || "No Organization"}
              </p>
              <p className="text-sm text-muted-foreground flex items-center gap-2 mt-1">
                <Mail className="h-3.5 w-3.5" />
                <a href={`mailto:${recommender.email}`} className="text-academia hover:underline">
                  {recommender.email}
                </a>
              </p>
            </div>
            <div className="flex flex-col items-end gap-2">
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-medium border capitalize
                ${
                  recommender.relationship_type === "existing_mentor"
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                    : recommender.relationship_type === "cold"
                    ? "bg-red-500/10 text-red-500 border-red-500/20"
                    : "bg-blue-500/10 text-blue-500 border-blue-500/20"
                }`}
              >
                {recommender.relationship_type.replace("_", " ")}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {submittedCount}/{assignedApps.length} Submitted
              </span>
            </div>
          </div>
        </div>

        {/* Recommender Link Bar */}
        <div className="px-5 py-2.5 bg-academia/5 border-b border-border/50 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-foreground font-medium">
            <GraduationCap className="h-3.5 w-3.5 text-academia" />
            <span>Recommendation Link</span>
            {recommender.portal_enabled ? (
              <span className="text-[10px] bg-academia/15 text-academia px-1.5 py-0.2 rounded font-semibold border border-academia/30">
                Active
              </span>
            ) : (
              <span className="text-[10px] bg-secondary text-muted-foreground px-1.5 py-0.2 rounded">
                Inactive
              </span>
            )}
          </div>

          <Button
            size="sm"
            variant="outline"
            className="h-6 text-[11px] px-2.5 text-academia border-academia/40 hover:bg-academia/10 flex items-center gap-1"
            onClick={onOpenPortal}
          >
            <ExternalLink className="h-3 w-3" />
            {recommender.portal_enabled ? "Manage Link" : "Generate Link"}
          </Button>
        </div>

        {/* Notes Accordion */}
        <div className="border-b border-border/50 bg-secondary/10">
          <button
            type="button"
            onClick={() => setIsNotesOpen(!isNotesOpen)}
            className="w-full px-5 py-3 flex items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary/20 transition-colors"
          >
            <span className="flex items-center gap-2">
              <FileText className="h-3.5 w-3.5 text-academia" />
              <span>Notes & Special Guidance</span>
              {recommender.notes ? (
                <span className="bg-academia/10 text-academia px-1.5 py-0.5 rounded text-[10px] font-semibold">
                  Has notes
                </span>
              ) : (
                <span className="text-muted-foreground/60 text-[10px] italic">Empty</span>
              )}
            </span>
            {isNotesOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {isNotesOpen && (
            <div className="px-5 pb-4 pt-1">
              {isEditingNotes ? (
                <div className="space-y-2">
                  <Textarea
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Add background context, key achievements to highlight, submission deadlines..."
                    className="text-xs min-h-[90px] bg-background"
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => {
                        setNoteContent(recommender.notes || "");
                        setIsEditingNotes(false);
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      className="h-7 text-xs bg-academia text-white hover:bg-academia/90 flex items-center gap-1"
                      onClick={handleSaveNote}
                      disabled={isSavingNote}
                    >
                      <Save className="h-3 w-3" /> Save Note
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs text-foreground/80 bg-background/80 p-3 rounded-lg border border-border/50 whitespace-pre-wrap min-h-[48px]">
                    {recommender.notes ? (
                      recommender.notes
                    ) : (
                      <span className="text-muted-foreground italic">
                        No specific notes added yet. Click edit to record background context or specific instructions.
                      </span>
                    )}
                  </div>
                  <div className="flex justify-end">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-6 text-[11px] px-2 text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        setNoteContent(recommender.notes || "");
                        setIsEditingNotes(true);
                      }}
                    >
                      <Pencil className="h-2.5 w-2.5 mr-1" /> Edit Notes
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Assigned Programs Section */}
        <div className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Assigned Programs ({assignedApps.length})
            </h4>
          </div>

          {assignedApps.length === 0 ? (
            <div className="text-xs text-muted-foreground bg-secondary/20 p-3.5 rounded-lg border border-border/50 space-y-2.5">
              <p className="italic">
                Not assigned to any program applications yet. Use the selector below to assign programs, or remove them from this page:
              </p>
              <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px] px-2.5 text-muted-foreground hover:text-foreground border-border/80"
                  onClick={onUnassignRole}
                  title="Remove from recommenders page but keep in contacts"
                >
                  <UserMinus className="h-3 w-3 mr-1.5" /> Unassign Recommender
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-[11px] px-2.5 text-destructive hover:bg-destructive/10"
                  onClick={onDelete}
                  title="Delete contact completely"
                >
                  <Trash2 className="h-3 w-3 mr-1.5" /> Delete Contact
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 mb-4">
              {assignedApps.map((app) => {
                const lor = app.lor_status?.find((l: any) => l.recommender_id === recommender._id);
                if (!lor) return null;

                return (
                  <div
                    key={app._id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-secondary/10 hover:bg-secondary/20 transition-colors rounded-lg border border-border/50"
                  >
                    <div>
                      <div className="font-medium text-sm flex items-center gap-2">
                        {app.program?.degree_type === "Scholarship" ? (
                          <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                            <Banknote className="h-4 w-4" />
                            {app.program?.program_name || app.program?.university}
                          </span>
                        ) : (
                          <Link href={`/academia/${app.program?._id}`} className="hover:underline flex items-center gap-1">
                            {app.program?.university}
                            <ExternalLink className="h-3 w-3 text-muted-foreground" />
                          </Link>
                        )}
                        <span
                          className={cn(
                            "text-[10px] px-1.5 py-0.5 rounded font-medium",
                            app.program?.degree_type === "Scholarship"
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold"
                              : "bg-secondary"
                          )}
                        >
                          {app.program?.degree_type}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground truncate max-w-xs sm:max-w-md">
                        {app.program?.degree_type === "Scholarship"
                          ? `Provider: ${app.program?.university || "External"}`
                          : (app.program?.program_name || app.program?.department)}
                      </div>

                      {/* Submission method badge & edit trigger */}
                      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={onOpenSubmissionMethod}
                          className="text-[10px] px-2 py-0.5 rounded border border-border/60 bg-secondary/50 text-muted-foreground hover:text-foreground hover:border-academia/40 transition-colors flex items-center gap-1"
                          title="Click to change submission method or notes"
                        >
                          <span className="text-muted-foreground">Method:</span>
                          <span className="font-medium text-foreground">
                            {lor.submission_channel === "portal_link" || (!lor.submission_channel && app.program?.portal_url)
                              ? "Portal Upload"
                              : "Email Link"}
                          </span>
                          <Pencil className="h-2.5 w-2.5 ml-0.5 text-muted-foreground" />
                        </button>
                        {lor.letter_focus_points && (
                          <span className="text-[10px] text-academia truncate max-w-[200px]" title={lor.letter_focus_points}>
                            • Has notes
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <select
                        value={lor.status}
                        onChange={(e) => onStatusChange(app.program_id, e.target.value)}
                        className={`text-xs h-7 rounded border px-2 font-medium focus:ring-1 focus:ring-academia outline-none cursor-pointer
                          ${
                            lor.status === "submitted"
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                              : lor.status === "in_progress"
                              ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                              : lor.status === "requested"
                              ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30"
                              : "bg-secondary text-muted-foreground border-border/50"
                          }`}
                      >
                        <option value="not_requested">Not Requested</option>
                        <option value="requested">Requested</option>
                        <option value="in_progress">In Progress</option>
                        <option value="submitted">Submitted</option>
                      </select>

                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                        onClick={() => onUnassign(app.program_id)}
                        title="Remove assignment (you can reassign anytime)"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Assign & Save Footer */}
      <div className="p-4 border-t border-border/50 bg-secondary/5 mt-auto">
        <div className="flex items-center gap-2">
          <select
            value={selectedTargetToAssign}
            onChange={(e) => setSelectedTargetToAssign(e.target.value)}
            className="flex-1 h-8 text-xs rounded-md border border-border/50 bg-background px-2 font-medium outline-none focus:ring-1 focus:ring-academia"
          >
            <option value="">-- Choose program or scholarship to assign --</option>
            {availablePrograms.length > 0 && (
              <optgroup label="🎓 Degree Programs">
                {availablePrograms.map((prog) => (
                  <option key={prog._id} value={`program:${prog._id}`}>
                    {prog.university} — {prog.program_name || prog.department} ({prog.degree_type})
                  </option>
                ))}
              </optgroup>
            )}
            {availableScholarships.length > 0 && (
              <optgroup label="💰 Scholarships & Funding">
                {availableScholarships.map((s) => (
                  <option key={s._id} value={`scholarship:${s._id}`}>
                    {s.name} ({s.provider}{s.amount ? ` • ${s.amount}` : ""})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <Button
            size="sm"
            onClick={handleAssignAndSave}
            disabled={!selectedTargetToAssign || isAssigning}
            className="h-8 text-xs bg-academia text-white hover:bg-academia/90 shrink-0 flex items-center gap-1"
          >
            {isAssigning ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
            Assign & Save
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Program-wise Card Component (with LOR Required Ratio & Assigned Recommenders)
// ─────────────────────────────────────────────────────────────────────────────
function ProgramRecommendersCard({
  program,
  app,
  allRecommenders,
  onAssignAndSave,
  onUnassign,
  onStatusChange,
  onOpenModal,
}: {
  program: any;
  app: any;
  allRecommenders: any[];
  onAssignAndSave: (recommenderId: Id<"persons">, status?: any) => Promise<void>;
  onUnassign: (recommenderId: Id<"persons">) => Promise<void>;
  onStatusChange: (recommenderId: Id<"persons">, status: any) => Promise<void>;
  onOpenModal: () => void;
}) {
  const [selectedRecommenderToAssign, setSelectedRecommenderToAssign] = useState<string>("");
  const [isAssigning, setIsAssigning] = useState(false);

  const assignedLors = useMemo(() => app?.lor_status || [], [app?.lor_status]);
  const requiredCount = typeof program.requirements?.lor_count === "number" ? program.requirements.lor_count : null;
  const isZeroRequired = requiredCount === 0;
  const assignedCount = assignedLors.length;
  const submittedCount = assignedLors.filter((l: any) => l.status === "submitted").length;

  // Recommenders not yet assigned to this program
  const availableRecommenders = useMemo(() => {
    const assignedRecIds = new Set(assignedLors.map((l: any) => l.recommender_id));
    return allRecommenders.filter((rec) => !assignedRecIds.has(rec._id));
  }, [allRecommenders, assignedLors]);

  const handleAssignAndSave = async () => {
    if (!selectedRecommenderToAssign) return;
    setIsAssigning(true);
    try {
      await onAssignAndSave(selectedRecommenderToAssign as Id<"persons">, "not_requested");
      setSelectedRecommenderToAssign("");
    } finally {
      setIsAssigning(false);
    }
  };

  const isRequirementMet = isZeroRequired || (requiredCount !== null && requiredCount > 0 && assignedCount >= requiredCount);

  return (
    <div className="bg-card border border-border/50 rounded-xl overflow-hidden shadow-sm flex flex-col justify-between">
      <div>
        {/* Header */}
        <div className="p-5 border-b border-border/50 bg-secondary/5">
          <div className="flex justify-between items-start gap-4">
            <div>
              <div className="flex items-center gap-2">
                {program.degree_type === "Scholarship" ? (
                  <span className="text-lg font-semibold text-foreground flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                    <Banknote className="h-5 w-5" />
                    {program.program_name || program.university}
                  </span>
                ) : (
                  <Link
                    href={`/academia/${program._id}`}
                    className="text-lg font-semibold text-foreground hover:underline flex items-center gap-1.5"
                  >
                    {program.university}
                    <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                  </Link>
                )}
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-full text-[10px] uppercase font-bold",
                    program.degree_type === "Scholarship"
                      ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                      : program.degree_type === "PhD"
                      ? "bg-academia/20 text-academia"
                      : "bg-primary/20 text-primary"
                  )}
                >
                  {program.degree_type}
                </span>
              </div>
              <p className="text-sm font-medium text-muted-foreground mt-0.5">
                {program.degree_type === "Scholarship"
                  ? `Provider: ${program.university}`
                  : (program.program_name || program.department)}
              </p>
            </div>

            {/* Requirement Status Badge */}
            <div className="flex flex-col items-end gap-1 shrink-0">
              <span
                className={cn(
                  "px-2.5 py-1 rounded-full text-xs font-semibold border",
                  isRequirementMet
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                    : assignedCount > 0
                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                    : "bg-secondary text-muted-foreground border-border/50"
                )}
              >
                {isZeroRequired
                  ? assignedCount > 0
                    ? `${assignedCount} Assigned (Optional - 0 req)`
                    : "0 Required (None needed)"
                  : `${assignedCount} / ${requiredCount ?? "?"} Letters Assigned`}
              </span>
              {submittedCount > 0 && (
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  {submittedCount} Submitted
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Assigned Recommenders List */}
        <div className="p-5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
            Assigned Recommenders ({assignedCount})
          </h4>

          {assignedCount === 0 ? (
            <p className="text-sm text-muted-foreground italic bg-secondary/10 p-3 rounded-md border border-border/50">
              {isZeroRequired
                ? "0 recommendation letters required for this program. You can optionally pick and assign one below."
                : "No recommenders assigned to this program yet. Pick one below and click Assign & Save."}
            </p>
          ) : (
            <div className="space-y-2.5 mb-4">
              {assignedLors.map((lor: any) => {
                const recommender = allRecommenders.find((r) => r._id === lor.recommender_id);
                if (!recommender) return null;

                return (
                  <div
                    key={lor.recommender_id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-secondary/10 hover:bg-secondary/20 transition-colors rounded-lg border border-border/50"
                  >
                    <div>
                      <div className="font-medium text-sm flex items-center gap-2">
                        {recommender.name}
                        <span className="text-[10px] text-muted-foreground">
                          ({recommender.organization?.name || "No Org"})
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                        <Mail className="h-3 w-3" />
                        <a href={`mailto:${recommender.email}`} className="text-academia hover:underline">
                          {recommender.email}
                        </a>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <select
                        value={lor.status}
                        onChange={(e) => onStatusChange(recommender._id, e.target.value)}
                        className={`text-xs h-7 rounded border px-2 font-medium focus:ring-1 focus:ring-academia outline-none cursor-pointer
                          ${
                            lor.status === "submitted"
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                              : lor.status === "in_progress"
                              ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                              : lor.status === "requested"
                              ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30"
                              : "bg-secondary text-muted-foreground border-border/50"
                          }`}
                      >
                        <option value="not_requested">Not Requested</option>
                        <option value="requested">Requested</option>
                        <option value="in_progress">In Progress</option>
                        <option value="submitted">Submitted</option>
                      </select>

                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                        onClick={() => onUnassign(recommender._id)}
                        title="Remove recommender from this program (you can reassign anytime)"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Assign & Save Footer */}
      <div className="p-4 border-t border-border/50 bg-secondary/5 mt-auto">
        <div className="flex items-center gap-2">
          <select
            value={selectedRecommenderToAssign}
            onChange={(e) => setSelectedRecommenderToAssign(e.target.value)}
            className="flex-1 h-8 text-xs rounded-md border border-border/50 bg-background px-2 font-medium outline-none focus:ring-1 focus:ring-academia"
          >
            <option value="">-- Choose recommender to assign --</option>
            {availableRecommenders.map((rec) => (
              <option key={rec._id} value={rec._id}>
                {rec.name} ({rec.organization?.name || "No Org"})
              </option>
            ))}
          </select>
          <Button
            size="sm"
            onClick={handleAssignAndSave}
            disabled={!selectedRecommenderToAssign || isAssigning}
            className="h-8 text-xs bg-academia text-white hover:bg-academia/90 shrink-0 flex items-center gap-1"
          >
            {isAssigning ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
            Assign & Save
          </Button>
        </div>
      </div>
    </div>
  );
}


