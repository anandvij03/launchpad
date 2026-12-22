"use client";

import React, { useState } from "react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspaceAction, useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { 
  Dialog 
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { 
  Copy, 
  Check, 
  ExternalLink, 
  Sparkles, 
  Mail, 
  Settings, 
  MessageSquare, 
  BookOpen, 
  GraduationCap, 
  Clock, 
  RefreshCw,
  Lock,
} from "lucide-react";
import { cn, formatDate, toSafeExternalUrl, toDateInputValue, fromDateInputValue } from "@/lib/utils";
import { useFeedback } from "@/components/ui/feedback";

interface RecommenderPortalModalProps {
  open: boolean;
  onClose: () => void;
  recommender: any;
  assignedApps: any[];
  initialTab?: "link" | "packet_notes" | "focus_points" | "email_draft" | "messages";
}

export function RecommenderPortalModal({
  open,
  onClose,
  recommender,
  assignedApps,
  initialTab,
}: RecommenderPortalModalProps) {
  const { toast } = useFeedback();
  const [copied, setCopied] = useState(false);
  const [emailCopied, setEmailCopied] = useState(false);
  const tabResetKey = `${recommender?._id ?? "none"}-${initialTab || "link"}-${open}`;
  const [tabOverride, setTabOverride] = useState<{
    key: string;
    value: "link" | "packet_notes" | "focus_points" | "documents" | "email_draft" | "messages";
  } | null>(null);
  const activeTab =
    tabOverride?.key === tabResetKey ? tabOverride.value : initialTab || "link";
  const setActiveTab = (
    value: "link" | "packet_notes" | "focus_points" | "documents" | "email_draft" | "messages"
  ) => setTabOverride({ key: tabResetKey, value });

  const generateToken = useWorkspaceAction(api.recommenderPortal.generatePortalToken);
  const togglePortal = useWorkspaceMutation(api.recommenderPortal.togglePortalAccess);
  const updatePacketNotes = useWorkspaceMutation(api.recommenderPortal.updateRecommenderPacketNotes);
  const updateFocusPoints = useWorkspaceMutation(api.recommenderPortal.updateLetterFocusPoints);
  const toggleDocSharing = useWorkspaceMutation(api.recommenderPortal.toggleDocumentSharing);
  const updateProgram = useWorkspaceMutation(api.programs.update);

  const { user } = useAuth();
  const userSettings = useWorkspaceQuery(api.ai.getUserSettings);
  const messages = useWorkspaceQuery(
    api.recommenderPortal.getRecommenderMessages,
    recommender?._id ? { recommender_id: recommender._id } : "skip"
  );
  const shareableDocs = useWorkspaceQuery(
    api.recommenderPortal.listRecommenderDocumentShares,
    recommender?._id ? { recommender_id: recommender._id } : "skip"
  );
  const [togglingDocId, setTogglingDocId] = useState<string | null>(null);
  const applicantName =
    userSettings?.full_name?.trim() ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
    "";

  const [notes, setNotes] = useState(recommender?.recommender_packet_notes || "");
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [issuedToken, setIssuedToken] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  // Focus points per program state
  const [focusPointsMap, setFocusPointsMap] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    assignedApps.forEach((app) => {
      const lor = app.lor_status?.find((l: any) => l.recommender_id === recommender?._id);
      if (lor?.letter_focus_points) {
        map[app.program_id] = lor.letter_focus_points;
      }
    });
    return map;
  });

  const [channelsMap, setChannelsMap] = useState<Record<string, any>>(() => {
    const map: Record<string, any> = {};
    assignedApps.forEach((app) => {
      const lor = app.lor_status?.find((l: any) => l.recommender_id === recommender?._id);
      if (lor?.submission_channel) {
        map[app.program_id] = lor.submission_channel;
      }
    });
    return map;
  });

  const [portalUrlsMap, setPortalUrlsMap] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    assignedApps.forEach((app) => {
      if (app.program?.portal_url) {
        map[app.program_id] = app.program.portal_url;
      }
    });
    return map;
  });

  const [addedDatesMap, setAddedDatesMap] = useState<Record<string, number | null>>(() => {
    const map: Record<string, number | null> = {};
    assignedApps.forEach((app) => {
      const lor = app.lor_status?.find((l: any) => l.recommender_id === recommender?._id);
      map[app.program_id] = lor?.added_to_portal_at || null;
    });
    return map;
  });

  const [savingFocusProgId, setSavingFocusProgId] = useState<string | null>(null);
  const [savedFocusProgId, setSavedFocusProgId] = useState<string | null>(null);
  const [savingChannelProgId, setSavingChannelProgId] = useState<string | null>(null);
  const [savedChannelProgId, setSavedChannelProgId] = useState<string | null>(null);
  const [savingUrlProgId, setSavingUrlProgId] = useState<string | null>(null);
  const [savedUrlProgId, setSavedUrlProgId] = useState<string | null>(null);
  const [savingDateProgId, setSavingDateProgId] = useState<string | null>(null);
  const [savedDateProgId, setSavedDateProgId] = useState<string | null>(null);

  if (!recommender) return null;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const portalUrl = issuedToken && recommender.portal_enabled
    ? `${origin}/portal/recommender/${issuedToken}`
    : "";

  const handleCopyLink = () => {
    if (!portalUrl) return;
    navigator.clipboard.writeText(portalUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleGenerateToken = async () => {
    setIsGenerating(true);
    try {
      setIssuedToken(await generateToken({ person_id: recommender._id }));
    } catch (err: any) {
      toast.error("Failed to generate link: " + err.message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSavePacketNotes = async () => {
    setIsSavingNotes(true);
    try {
      await updatePacketNotes({ person_id: recommender._id, notes });
      toast.success("Packet guidance note saved successfully!");
    } catch (err: any) {
      toast.error("Failed to save note: " + err.message);
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleChannelChange = async (programId: string, newChannel: string) => {
    setChannelsMap((prev) => ({ ...prev, [programId]: newChannel }));
    setSavingChannelProgId(programId);
    try {
      await updateFocusPoints({
        program_id: programId as Id<"programs">,
        recommender_id: recommender._id,
        submission_channel: newChannel as any,
      });
      setSavedChannelProgId(programId);
      setTimeout(() => setSavedChannelProgId(null), 2500);
    } catch (err: any) {
      toast.error("Failed to update submission method: " + err.message);
    } finally {
      setSavingChannelProgId(null);
    }
  };

  const handleSavePortalUrl = async (programId: string) => {
    setSavingUrlProgId(programId);
    try {
      await updateProgram({
        id: programId as Id<"programs">,
        portal_url: portalUrlsMap[programId] || "",
      });
      setSavedUrlProgId(programId);
      setTimeout(() => setSavedUrlProgId(null), 2500);
    } catch (err: any) {
      toast.error("Failed to save portal URL: " + err.message);
    } finally {
      setSavingUrlProgId(null);
    }
  };

  const handleSaveFocus = async (programId: string) => {
    setSavingFocusProgId(programId);
    try {
      await updateFocusPoints({
        program_id: programId as Id<"programs">,
        recommender_id: recommender._id,
        letter_focus_points: focusPointsMap[programId] || "",
        submission_channel: channelsMap[programId],
      });
      setSavedFocusProgId(programId);
      setTimeout(() => setSavedFocusProgId(null), 2500);
    } catch (err: any) {
      toast.error("Failed to save note: " + err.message);
    } finally {
      setSavingFocusProgId(null);
    }
  };

  const handleUpdateAddedDate = async (programId: string, timestamp: number | null) => {
    setAddedDatesMap((prev) => ({ ...prev, [programId]: timestamp }));
    setSavingDateProgId(programId);
    try {
      await updateFocusPoints({
        program_id: programId as Id<"programs">,
        recommender_id: recommender._id,
        added_to_portal_at: timestamp,
      });
      setSavedDateProgId(programId);
      setTimeout(() => setSavedDateProgId(null), 2500);
    } catch (err: any) {
      toast.error("Failed to update portal date: " + err.message);
    } finally {
      setSavingDateProgId(null);
    }
  };

  // Pre-generate professional email draft
  const emailSubject = applicantName
    ? `Graduate Application Recommendation Schedule & Materials — ${applicantName}`
    : "Graduate Application Recommendation Schedule & Materials";
  const schoolsList = assignedApps
    .map((app) => {
      const deadline = app.program?.scholarship_deadline || app.program?.application_deadline;
      const dateStr = deadline ? formatDate(deadline) : "TBD";
      return `• ${app.program?.university} (${app.program?.degree_type || "MS"}) — Due: ${dateStr}`;
    })
    .join("\n");

  const emailBody = `Dear Prof. ${recommender.name},

Thank you very much for agreeing to write letters of recommendation in support of my graduate school applications.

To make tracking deadlines, program prompts, and submission links as convenient as possible, I have prepared a dedicated recommendation dashboard for you here:
${portalUrl || "[Click 'Generate Link' in Launchpad to activate]"}

On this private dashboard, you will find:
1. All assigned university programs sorted by impending deadline
2. Direct submission portal links and department instructions
3. Downloadable copies of my updated CV, Statement of Purpose drafts, and academic records
4. Specific research project and coursework focus points tailored for each institution

Upcoming Programs & Deadlines:
${schoolsList || "• (No programs assigned yet)"}

Please let me know if you would like any additional materials or details. Thank you again for your time, mentorship, and support!

Warm regards,
${applicantName || "[Your Name]"}`;

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(`Subject: ${emailSubject}\n\n${emailBody}`);
    setEmailCopied(true);
    setTimeout(() => setEmailCopied(false), 2000);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Recommender Link & Details — ${recommender.name}`}
      description="Manage the link, notes, and materials shared with this recommender."
      className="max-w-2xl"
    >
      <div className="p-6 space-y-5">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 border-b border-border/60 pb-2 text-xs overflow-x-auto">
          <button
            onClick={() => setActiveTab("link")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium transition-colors shrink-0",
              activeTab === "link"
                ? "bg-academia/15 text-academia border border-academia/30 font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Portal Link
          </button>
          <button
            onClick={() => setActiveTab("packet_notes")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium transition-colors shrink-0",
              activeTab === "packet_notes"
                ? "bg-academia/15 text-academia border border-academia/30 font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Cover Note
          </button>
          <button
            onClick={() => setActiveTab("focus_points")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium transition-colors shrink-0",
              activeTab === "focus_points"
                ? "bg-academia/15 text-academia border border-academia/30 font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Submission Method & Notes ({assignedApps.length})
          </button>
          <button
            onClick={() => setActiveTab("documents")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium transition-colors shrink-0",
              activeTab === "documents"
                ? "bg-academia/15 text-academia border border-academia/30 font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Shared Docs ({shareableDocs ? shareableDocs.filter((d: any) => d.shared).length : 0})
          </button>
          <button
            onClick={() => setActiveTab("email_draft")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium transition-colors shrink-0",
              activeTab === "email_draft"
                ? "bg-academia/15 text-academia border border-academia/30 font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Draft Polite Email
          </button>
          <button
            onClick={() => setActiveTab("messages")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium transition-colors shrink-0 relative",
              activeTab === "messages"
                ? "bg-academia/15 text-academia border border-academia/30 font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Notes Received
            {messages && messages.length > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full bg-academia text-white text-[10px] font-bold">
                {messages.length}
              </span>
            )}
          </button>
        </div>

        {/* ─── TAB 1: PORTAL LINK & CONTROLS ─────────────────────────────────── */}
        {activeTab === "link" && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-secondary/20 border border-border/60 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-foreground">
                    Public Portal Access URL
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Copy the link before closing. It expires after 30 days.
                  </p>
                </div>

                {recommender.portal_enabled && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      try {
                        await togglePortal({ person_id: recommender._id, enabled: false });
                        setIssuedToken("");
                      } catch {
                        toast.error("Could not revoke the link. Please try again.");
                      }
                    }}
                  >
                    <Lock className="w-3 h-3 mr-1" /> Revoke link
                  </Button>
                )}
              </div>

              {portalUrl ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={portalUrl}
                      className="text-xs font-mono bg-background select-all"
                    />
                    <Button
                      size="sm"
                      onClick={handleCopyLink}
                      className="shrink-0 bg-academia hover:bg-academia/90 text-white text-xs h-9 flex items-center gap-1.5"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? "Copied" : "Copy Link"}
                    </Button>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <a
                      href={portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-academia hover:underline flex items-center gap-1 font-medium"
                    >
                      <ExternalLink className="w-3 h-3" /> Preview Portal as Professor
                    </a>

                    {confirmReset ? (
                      <div className="flex items-center gap-1.5 bg-red-500/10 border border-red-500/30 px-2 py-1 rounded text-[11px] text-red-600 dark:text-red-400">
                        <span>Are you sure? Previous link will stop working.</span>
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={isGenerating}
                          onClick={async () => {
                            await handleGenerateToken();
                            setConfirmReset(false);
                          }}
                          className="h-5 text-[10px] px-2"
                        >
                          {isGenerating ? "Resetting..." : "Yes, Reset"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setConfirmReset(false)}
                          className="h-5 text-[10px] px-1.5 text-muted-foreground"
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmReset(true)}
                        disabled={isGenerating}
                        className="text-[11px] text-muted-foreground hover:text-red-500 flex items-center gap-1 transition-colors"
                      >
                        <RefreshCw className={cn("w-3 h-3", isGenerating && "animate-spin")} />
                        Reset URL Token
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="py-4 text-center space-y-3">
                  <p className="text-xs text-muted-foreground">
                    {recommender.portal_enabled
                      ? "A link is active. Generating a replacement will immediately revoke it."
                      : "Generate a link to give this recommender portal access."}
                  </p>
                  <Button
                    onClick={handleGenerateToken}
                    disabled={isGenerating}
                    className="bg-academia hover:bg-academia/90 text-white text-xs h-8"
                  >
                    {isGenerating ? "Generating..." : recommender.portal_enabled ? "Replace active link" : "Generate portal link"}
                  </Button>
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-lg bg-secondary/10 border border-border/40 text-xs text-muted-foreground space-y-1">
              <span className="font-semibold text-foreground">Security Note:</span>
              <p>
                The professor will only see programs assigned specifically to them, their deadlines, focus notes, and the exact document versions you explicitly enable under Shared Docs. Uploaded documents can be revoked at any time.
              </p>
            </div>
          </div>
        )}

        {/* ─── TAB 2: COVER NOTE ─────────────────────────────────────────────── */}
        {activeTab === "packet_notes" && (
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
                Personalized Note to {recommender.name}
              </label>
              <p className="text-xs text-muted-foreground mb-2">
                This note will be displayed at the top of the recommendation page.
              </p>
              <Textarea
                rows={5}
                placeholder="Dear Professor, thank you for supporting my applications for MSc Aerospace Engineering. I am targeting research labs in autonomous flight controls and fluid dynamics..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="text-xs bg-background leading-relaxed"
              />
            </div>
            <div className="flex justify-end">
              <Button
                size="sm"
                onClick={handleSavePacketNotes}
                disabled={isSavingNotes}
                className="bg-academia hover:bg-academia/90 text-white text-xs h-8"
              >
                {isSavingNotes ? "Saving..." : "Save Note"}
              </Button>
            </div>
          </div>
        )}

        {/* ─── TAB 3: SUBMISSION METHOD & NOTES ────────────────────────────── */}
        {activeTab === "focus_points" && (
          <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1">
            <p className="text-xs text-muted-foreground">
              Select how your recommender should submit the letter for each school (Direct Portal Upload vs. University Email Link), and optionally provide talking points or update the portal URL.
            </p>

            {assignedApps.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground italic bg-secondary/10 rounded-lg">
                Assign programs to {recommender.name} first to customize submission methods and letter guidance.
              </div>
            ) : (
              assignedApps.map((app) => {
                const currentChannel = channelsMap[app.program_id] || (app.program?.portal_url ? "portal_link" : "email_invitation");

                return (
                  <div
                    key={app.program_id}
                    className="p-4 rounded-xl bg-card border border-border/60 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-border/40">
                      <div>
                        <h4 className="text-xs font-bold text-foreground">
                          {app.program?.university}
                        </h4>
                        <p className="text-[11px] text-muted-foreground">
                          {app.program?.program_name || app.program?.department} ({app.program?.degree_type})
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <label className="text-[11px] text-muted-foreground font-medium mr-1">Method:</label>
                        <select
                          value={currentChannel}
                          onChange={(e) => handleChannelChange(app.program_id, e.target.value)}
                          className="text-[11px] h-7 rounded border border-border bg-background px-2 font-medium focus:ring-1 focus:ring-academia"
                        >
                          <option value="email_invitation">Email Invitation Link</option>
                          <option value="portal_link">Direct Portal Upload</option>
                          <option value="postal_or_other">Postal / Other</option>
                        </select>
                        {savedChannelProgId === app.program_id && (
                          <span className="text-[10px] text-emerald-500 font-semibold flex items-center gap-0.5">
                            <Check className="h-3 w-3" /> Saved
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Direct Portal Upload URL field */}
                    {currentChannel === "portal_link" && (
                      <div className="bg-secondary/20 p-2.5 rounded-lg border border-border/50 space-y-1.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                          <span>University Submission Portal URL</span>
                          {toSafeExternalUrl(portalUrlsMap[app.program_id]) && (
                            <a
                              href={toSafeExternalUrl(portalUrlsMap[app.program_id])}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-academia hover:underline flex items-center gap-0.5 normal-case"
                            >
                              Test Link <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Input
                            placeholder="https://admissions.university.edu/recommender-portal..."
                            value={portalUrlsMap[app.program_id] || ""}
                            onChange={(e) => setPortalUrlsMap({ ...portalUrlsMap, [app.program_id]: e.target.value })}
                            className="text-xs bg-background h-7"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={savingUrlProgId === app.program_id}
                            onClick={() => handleSavePortalUrl(app.program_id)}
                            className="h-7 text-[11px] px-2.5 shrink-0"
                          >
                            {savingUrlProgId === app.program_id ? "Saving..." : savedUrlProgId === app.program_id ? "Saved ✓" : "Save URL"}
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* University Portal Invitation Status (Link Reached Tracker) */}
                    <div className="bg-secondary/15 p-2.5 rounded-lg border border-border/40 space-y-1.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            University Portal Invitation (Link Status)
                          </div>
                          <div className="text-xs mt-0.5">
                            {addedDatesMap[app.program_id] ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                                <Check className="h-3 w-3" /> Added on {formatDate(addedDatesMap[app.program_id]!)} (Link dispatched)
                              </span>
                            ) : (
                              <span className="text-muted-foreground italic flex items-center gap-1">
                                <Clock className="h-3 w-3 text-amber-500" /> Not yet added in application portal (Professor sees: "Invitation pending")
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {addedDatesMap[app.program_id] ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="date"
                                value={toDateInputValue(addedDatesMap[app.program_id])}
                                onChange={(e) => {
                                  if (e.target.value) {
                                    const ts = fromDateInputValue(e.target.value);
                                    if (ts !== null) handleUpdateAddedDate(app.program_id, ts);
                                  }
                                }}
                                className="text-[11px] h-7 rounded border border-border bg-background px-1.5 font-medium"
                              />
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleUpdateAddedDate(app.program_id, null)}
                                className="h-7 text-[11px] px-2 text-muted-foreground hover:text-red-500"
                                title="Clear date (mark as not yet added)"
                              >
                                Clear
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleUpdateAddedDate(app.program_id, Date.now())}
                                disabled={savingDateProgId === app.program_id}
                                className="h-7 text-[11px] px-2.5 border-academia/40 text-academia hover:bg-academia/10"
                              >
                                Mark Added Today
                              </Button>
                              <input
                                type="date"
                                onChange={(e) => {
                                  if (e.target.value) {
                                    const [y, m, d] = e.target.value.split("-").map(Number);
                                    const ts = Date.UTC(y, m - 1, d);
                                    handleUpdateAddedDate(app.program_id, ts);
                                  }
                                }}
                                className="text-[11px] h-7 rounded border border-border bg-background px-1.5 font-medium text-muted-foreground"
                                title="Or pick specific date added"
                              />
                            </div>
                          )}
                          {savedDateProgId === app.program_id && (
                            <span className="text-[10px] text-emerald-500 font-semibold flex items-center gap-0.5">
                              <Check className="h-3 w-3" /> Saved
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold uppercase text-muted-foreground block mb-1">
                        Requested Talking Points / Notes for this Application (Optional)
                      </label>
                      <div className="flex items-center gap-2">
                        <Input
                          placeholder="e.g. Emphasize senior capstone drone autopilot and C++ performance"
                          value={focusPointsMap[app.program_id] || ""}
                          onChange={(e) => setFocusPointsMap({ ...focusPointsMap, [app.program_id]: e.target.value })}
                          className="text-xs bg-background h-7"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={savingFocusProgId === app.program_id}
                          onClick={() => handleSaveFocus(app.program_id)}
                          className="h-7 text-[11px] px-2.5 shrink-0"
                        >
                          {savingFocusProgId === app.program_id ? "Saving..." : savedFocusProgId === app.program_id ? "Saved ✓" : "Save Note"}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ─── TAB 4: EXPLICIT SHARED DOCUMENTS ─────────────────────────────── */}
        {activeTab === "documents" && (
          <div className="space-y-3">
            <div className="text-xs text-muted-foreground space-y-1">
              <p>
                Documents are private by default. Toggle individual document versions below to grant or revoke access specifically for <strong className="text-foreground">{recommender.name}</strong>.
              </p>
              <p className="text-[11px] text-amber-500/90">
                Uploaded files are served through a revocable portal endpoint and stop loading immediately once revoked. External links (such as Google Drive URLs) cannot be revoked by Launchpad after a copy is saved.
              </p>
            </div>

            {!shareableDocs || shareableDocs.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground italic bg-secondary/10 rounded-lg">
                No documents uploaded in this workspace yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                {shareableDocs.map((doc: any) => (
                  <div
                    key={doc._id}
                    className="p-3 rounded-lg bg-secondary/15 border border-border/60 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-foreground truncate capitalize">
                        {doc.type.replace(/_/g, " ")} · v{doc.version}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {doc.target_label} · {doc.has_storage_blob ? "Uploaded file (revocable)" : "External link"}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant={doc.shared ? "default" : "outline"}
                      disabled={togglingDocId === doc._id}
                      onClick={async () => {
                        setTogglingDocId(doc._id);
                        try {
                          await toggleDocSharing({
                            document_id: doc._id,
                            recommender_id: recommender._id,
                            shared: !doc.shared,
                          });
                        } catch (err: any) {
                          toast.error("Failed to update sharing: " + (err?.message || "Unknown error"));
                        } finally {
                          setTogglingDocId(null);
                        }
                      }}
                      className={cn(
                        "h-7 text-[11px] px-3 shrink-0",
                        doc.shared && "bg-academia hover:bg-academia/90 text-white"
                      )}
                    >
                      {togglingDocId === doc._id
                        ? "Saving..."
                        : doc.shared
                        ? "Shared (Revoke)"
                        : "Share"}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ─── TAB 5: EMAIL DRAFT ────────────────────────────────────────────── */}
        {activeTab === "email_draft" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">
                Copyable Outreach Email
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={handleCopyEmail}
                className="h-7 text-xs flex items-center gap-1.5"
              >
                {emailCopied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                {emailCopied ? "Email Copied!" : "Copy Full Draft"}
              </Button>
            </div>

            <div className="p-4 rounded-xl bg-secondary/15 border border-border/60 text-xs font-mono whitespace-pre-wrap text-foreground/90 max-h-[300px] overflow-y-auto leading-relaxed">
              <strong>Subject:</strong> {emailSubject}
              <br /><br />
              {emailBody}
            </div>
          </div>
        )}

        {/* ─── TAB 5: MESSAGES RECEIVED ──────────────────────────────────────── */}
        {activeTab === "messages" && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Notes or confirmations left by {recommender.name} via their public portal.
            </p>

            {!messages || messages.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground italic bg-secondary/10 rounded-lg">
                No messages or notes sent by this recommender yet.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[300px] overflow-y-auto">
                {messages.map((msg: any) => (
                  <div
                    key={msg._id}
                    className="p-3.5 rounded-lg bg-card border border-border/60 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-muted-foreground text-[10px]">
                      <span className="font-semibold text-academia">{recommender.name}</span>
                      <span>{formatDate(msg.created_at)}</span>
                    </div>
                    <p className="text-foreground leading-relaxed whitespace-pre-wrap">{msg.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Modal Footer */}
        <div className="flex justify-end pt-3 border-t border-border/50">
          <Button variant="outline" size="sm" onClick={onClose} className="h-8 text-xs">
            Done
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
