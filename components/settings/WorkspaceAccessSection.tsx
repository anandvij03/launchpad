"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import {
  ADVISOR_TYPE_LABELS,
  type AdvisorType,
} from "@/lib/useCaseConfig";
import { useNow } from "@/lib/hooks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Shield,
  UserPlus,
  Trash2,
  Ban,
  CheckCircle2,
  Eye,
  Pencil,
  Crown,
  Save,
  AlertCircle,
} from "lucide-react";

const ADVISOR_BADGE_CLASSES: Record<AdvisorType, string> = {
  admissions_counselor:
    "bg-academia/10 text-academia border-academia/25",
  job_agent:
    "bg-industry/10 text-industry border-industry/25",
  career_counselor:
    "bg-primary/10 text-primary border-primary/25",
  collaborator:
    "bg-secondary text-muted-foreground border-border/60",
};

export function WorkspaceAccessSection() {
  const {
    activeWorkspace,
    activeWorkspaceId,
    workspaces,
    isOwner,
    role,
    isLoading,
    authError,
    setActiveWorkspaceId,
  } = useWorkspace();

  const accessDetails = useQuery(
    api.workspaces.getWorkspaceAccessDetails,
    activeWorkspaceId ? { workspaceId: activeWorkspaceId } : "skip"
  );

  const renameWorkspace = useMutation(api.workspaces.renameWorkspace);
  const addOrUpdateMember = useMutation(api.workspaces.addOrUpdateWhitelistMember);
  const revokeMember = useMutation(api.workspaces.revokeWhitelistMember);
  const removeMember = useMutation(api.workspaces.removeWhitelistMember);

  const now = useNow();
  const [wsNameDraft, setWsNameDraft] = useState<string | null>(null);
  const wsName = wsNameDraft ?? activeWorkspace?.name ?? "";
  const setWsName = (value: string) => setWsNameDraft(value);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"viewer" | "editor">("editor");
  const [inviteAdvisorType, setInviteAdvisorType] = useState<AdvisorType>(
    "admissions_counselor"
  );
  const [isSavingName, setIsSavingName] = useState(false);
  const [isInviting, setIsInviting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleRename = async () => {
    if (!activeWorkspaceId || !wsName.trim()) return;
    setIsSavingName(true);
    setFeedback(null);
    try {
      await renameWorkspace({ workspaceId: activeWorkspaceId, name: wsName });
      setFeedback({ type: "ok", text: "Workspace name updated." });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to rename workspace." });
    } finally {
      setIsSavingName(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !inviteEmail.trim()) return;
    setIsInviting(true);
    setFeedback(null);
    try {
      try {
        await addOrUpdateMember({
          workspaceId: activeWorkspaceId,
          email: inviteEmail,
          role: inviteRole,
          advisor_type: inviteAdvisorType,
        });
      } catch (innerErr: any) {
        const msg = String(innerErr?.message || "");
        if (msg.includes("ArgumentValidationError") && msg.includes("advisor_type")) {
          await addOrUpdateMember({
            workspaceId: activeWorkspaceId,
            email: inviteEmail,
            role: inviteRole,
          });
        } else {
          throw innerErr;
        }
      }
      setInviteEmail("");
      setFeedback({
        type: "ok",
        text: `Invited ${inviteEmail.trim().toLowerCase()} as ${ADVISOR_TYPE_LABELS[inviteAdvisorType]} (${inviteRole === "editor" ? "Editor" : "Read-Only Viewer"}).`,
      });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to add advisor." });
    } finally {
      setIsInviting(false);
    }
  };

  const handleChangeMemberRole = async (
    email: string,
    nextRole: "viewer" | "editor",
    advisorType?: AdvisorType
  ) => {
    if (!activeWorkspaceId) return;
    setFeedback(null);
    try {
      try {
        await addOrUpdateMember({
          workspaceId: activeWorkspaceId,
          email,
          role: nextRole,
          ...(advisorType ? { advisor_type: advisorType } : {}),
        });
      } catch (innerErr: any) {
        const msg = String(innerErr?.message || "");
        if (msg.includes("ArgumentValidationError") && msg.includes("advisor_type")) {
          await addOrUpdateMember({
            workspaceId: activeWorkspaceId,
            email,
            role: nextRole,
          });
        } else {
          throw innerErr;
        }
      }
      setFeedback({
        type: "ok",
        text: `Updated access for ${email}.`,
      });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to update access." });
    }
  };

  const handleRevoke = async (memberId: Id<"workspace_members">, email: string) => {
    if (!activeWorkspaceId) return;
    setFeedback(null);
    try {
      await revokeMember({ workspaceId: activeWorkspaceId, memberId });
      setFeedback({ type: "ok", text: `Revoked access for ${email}.` });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to revoke access." });
    }
  };

  const handleRemove = async (memberId: Id<"workspace_members">) => {
    if (!activeWorkspaceId) return;
    setFeedback(null);
    try {
      await removeMember({ workspaceId: activeWorkspaceId, memberId });
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to delete entry." });
    }
  };

  const members = accessDetails?.members || [];
  const personalWs = workspaces.find((w) => w.isPersonal);

  return (
    <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            Counselors, Advisors &amp; Access
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Add your admissions counselor, job agent, career counselor, or collaborators so they can view or help manage your applications.
          </p>
        </div>
        {activeWorkspace && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-secondary border border-border/60 w-fit">
            {role === "owner" ? (
              <>
                <Crown className="h-3.5 w-3.5 text-amber-400" /> Owner
              </>
            ) : role === "editor" ? (
              <>
                <Pencil className="h-3.5 w-3.5 text-emerald-400" /> Editor Access
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5 text-blue-400" /> Read-Only Viewer
              </>
            )}
          </span>
        )}
      </div>

      {authError && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-xs text-destructive flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{authError}</span>
        </div>
      )}

      {feedback && (
        <div
          className={`p-3 rounded-lg text-xs border flex items-center gap-2 ${
            feedback.type === "ok"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
              : "bg-destructive/10 border-destructive/30 text-destructive"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {isLoading || !activeWorkspace ? (
        <div className="text-xs text-muted-foreground py-3">Loading access settings...</div>
      ) : !isOwner ? (
        <div className="p-4 rounded-lg bg-secondary/30 border border-border/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm font-medium text-foreground">
              Viewing{" "}
              <span className="text-primary">
                {activeWorkspace.owner_display_name || activeWorkspace.name}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Owner: {activeWorkspace.owner_email || activeWorkspace.owner_username || "Owner"} • Only the account owner can manage counselors and access.
            </p>
          </div>
          {personalWs && personalWs._id !== activeWorkspace._id && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActiveWorkspaceId(personalWs._id)}
            >
              Switch to My Account
            </Button>
          )}
        </div>
      ) : (
        <>
          {/* Rename Personal Workspace */}
          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
            <div className="flex-1">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
                Workspace Name
              </label>
              <Input
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                placeholder="My Launchpad"
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={handleRename}
              disabled={isSavingName || !wsName.trim() || wsName.trim() === activeWorkspace.name}
            >
              <Save className="h-4 w-4 mr-1.5" />
              {isSavingName ? "Saving..." : "Rename"}
            </Button>
          </div>

          {/* Add Counselor / Job Agent / Collaborator */}
          <form onSubmit={handleInvite} className="pt-3 border-t border-border/50 space-y-3">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
              Add a Counselor, Job Agent, or Collaborator
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <Input
                type="email"
                placeholder="counselor@example.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="sm:col-span-5"
                required
              />
              <select
                value={inviteAdvisorType}
                onChange={(e) => setInviteAdvisorType(e.target.value as AdvisorType)}
                className="sm:col-span-3 h-9 rounded-md border border-input bg-secondary/50 px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                title="Advisor type"
              >
                <option value="admissions_counselor">Admissions Counselor</option>
                <option value="job_agent">Job Agent</option>
                <option value="career_counselor">Career Counselor</option>
                <option value="collaborator">Collaborator</option>
              </select>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as "viewer" | "editor")}
                className="sm:col-span-2 h-9 rounded-md border border-input bg-secondary/50 px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                title="Permission level"
              >
                <option value="editor">Can Edit</option>
                <option value="viewer">Read-Only</option>
              </select>
              <Button
                type="submit"
                disabled={isInviting || !inviteEmail.trim()}
                className="sm:col-span-2 h-9 text-xs"
              >
                <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                {isInviting ? "Adding..." : "Add"}
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Invitations expire after seven days. Once they sign in with that verified email, your name and progress appear in their dashboard.
            </p>
          </form>

          {/* Existing Advisors & Whitelist Entries */}
          <div className="space-y-2 pt-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Added People ({members.filter((m) => m.status === "active" && m.user_id).length} active)
            </div>
            {members.length === 0 ? (
              <div className="text-xs text-muted-foreground italic py-3 px-3 rounded-lg bg-secondary/20 border border-border/40">
                No counselors, agents, or collaborators added yet. Only you can access your account.
              </div>
            ) : (
              <div className="divide-y divide-border/50 rounded-lg border border-border/50 bg-secondary/10">
                {members.map((m) => {
                  const advisorType: AdvisorType = m.advisor_type || "collaborator";
                  return (
                    <div
                      key={m._id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium truncate">
                            {m.display_name || m.email}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${ADVISOR_BADGE_CLASSES[advisorType]}`}
                          >
                            {ADVISOR_TYPE_LABELS[advisorType]}
                          </span>
                          {m.status === "revoked" ? (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-destructive/15 text-destructive border border-destructive/30">
                              Revoked
                            </span>
                          ) : m.user_id ? (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                              Joined
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                              {(m.invite_expires_at ?? 0) > now ? "Pending sign-in" : "Renew invitation"}
                            </span>
                          )}
                        </div>
                        {m.display_name && (
                          <div className="text-xs text-muted-foreground">{m.email}</div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <select
                          value={advisorType}
                          onChange={(e) =>
                            handleChangeMemberRole(
                              m.email,
                              m.role === "editor" ? "editor" : "viewer",
                              e.target.value as AdvisorType
                            )
                          }
                          className="h-8 rounded border border-input bg-background px-2 text-xs text-foreground"
                          title="Advisor type"
                        >
                          <option value="admissions_counselor">Admissions Counselor</option>
                          <option value="job_agent">Job Agent</option>
                          <option value="career_counselor">Career Counselor</option>
                          <option value="collaborator">Collaborator</option>
                        </select>

                        <select
                          value={m.role === "editor" ? "editor" : "viewer"}
                          onChange={(e) =>
                            handleChangeMemberRole(
                              m.email,
                              e.target.value as "viewer" | "editor",
                              advisorType
                            )
                          }
                          className="h-8 rounded border border-input bg-background px-2 text-xs text-foreground"
                          title="Permission level"
                        >
                          <option value="viewer">Viewer (Read-Only)</option>
                          <option value="editor">Editor (Can Edit)</option>
                        </select>

                        {m.status === "active" ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRevoke(m._id, m.email)}
                            className="h-8 px-2 text-xs text-amber-400 hover:text-amber-300"
                            title="Revoke access"
                          >
                            <Ban className="h-3.5 w-3.5 mr-1" />
                            Revoke
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              handleChangeMemberRole(
                                m.email,
                                m.role === "editor" ? "editor" : "viewer",
                                advisorType
                              )
                            }
                            className="h-8 px-2 text-xs text-emerald-400 hover:text-emerald-300"
                          >
                            Restore
                          </Button>
                        )}

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => handleRemove(m._id)}
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          title="Delete entry"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
