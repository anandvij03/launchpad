"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import {
  useWorkspaceMutation,
  useWorkspaceQuery,
} from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, Select } from "@/components/ui/form";
import { Dialog } from "@/components/ui/dialog";
import {
  ExtractedOpportunityFields,
  IngestMode,
  SmartIngestPanel,
} from "@/components/shared/SmartIngestPanel";
import { CheckCircle2, Loader2, Plus, X } from "lucide-react";
import { fromDateInputValue } from "@/lib/utils";

interface AddOpportunityDialogProps {
  open: boolean;
  onClose: () => void;
}

type IngestionMethod = "manual_paste" | "screenshot_vision_api" | "scraped";
type InitialStatus = "draft" | "preparing_materials" | "submitted_or_outreach";

export function AddOpportunityDialog({
  open,
  onClose,
}: AddOpportunityDialogProps) {
  const organizations = useWorkspaceQuery(api.organizations.list);
  const createOrg = useWorkspaceMutation(api.organizations.create);
  const upsertOrg = useWorkspaceMutation(api.data_import.upsertOrganization);
  const createOpportunity = useWorkspaceMutation(api.opportunities.create);

  const [step, setStep] = useState<"opportunity" | "new_org">("opportunity");
  const [ingestionMode, setIngestionMode] = useState<IngestMode>("manual");
  const [ingestionMethod, setIngestionMethod] =
    useState<IngestionMethod>("manual_paste");
  const [extractNotice, setExtractNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Opportunity form state
  const [form, setForm] = useState({
    title: "",
    organization_id: "",
    type: "internship" as
      | "internship"
      | "job"
      | "capstone"
      | "undergrad_thesis",
    source: "manual_other" as
      | "career_page"
      | "linkedin"
      | "professor_outreach"
      | "iaeste_daad_program"
      | "cold_email"
      | "manual_other",
    application_deadline: "",
    website: "",
    jd_text: "",
    initial_status: "draft" as InitialStatus,
  });

  // Inline new-org draft auto-filled from URL/text/screenshot when not yet in workspace
  const [pendingOrg, setPendingOrg] = useState<{
    name: string;
    type: "company" | "university" | "research_lab" | "government";
    location: string;
    website: string;
  } | null>(null);

  // Manual "+ New" org form state
  const [orgForm, setOrgForm] = useState({
    name: "",
    type: "company" as "company" | "university" | "research_lab" | "government",
    location: "",
    website: "",
  });

  function reset() {
    setForm({
      title: "",
      organization_id: "",
      type: "internship",
      source: "manual_other",
      application_deadline: "",
      website: "",
      jd_text: "",
      initial_status: "draft",
    });
    setOrgForm({ name: "", type: "company", location: "", website: "" });
    setPendingOrg(null);
    setStep("opportunity");
    setIngestionMode("manual");
    setIngestionMethod("manual_paste");
    setExtractNotice(null);
    setError(null);
    setIsSubmitting(false);
  }

  function handleClose() {
    reset();
    onClose();
  }

  function handleExtractedOpportunity(
    data: ExtractedOpportunityFields,
    method: IngestionMethod
  ) {
    setError(null);
    setIngestionMethod(method);

    // Try matching existing organization inside this workspace
    const targetName = data.organization_name.trim().toLowerCase();
    const matchedOrg =
      targetName && organizations
        ? organizations.find((o) => {
            const existing = o.name.trim().toLowerCase();
            return (
              existing === targetName ||
              existing.includes(targetName) ||
              targetName.includes(existing)
            );
          })
        : undefined;

    if (matchedOrg) {
      setPendingOrg(null);
    } else if (data.organization_name.trim()) {
      setPendingOrg({
        name: data.organization_name.trim(),
        type: data.organization_type,
        location: data.organization_location.trim() || "Unknown",
        website: data.organization_website.trim() || data.website.trim() || "",
      });
    } else {
      setPendingOrg(null);
    }

    setForm((prev) => ({
      ...prev,
      title: data.title || prev.title,
      organization_id: matchedOrg ? matchedOrg._id : "",
      type: data.type,
      source: data.source,
      application_deadline:
        data.application_deadline_iso || prev.application_deadline,
      website: data.website || prev.website,
      jd_text: data.jd_text || prev.jd_text,
    }));

    setExtractNotice(
      matchedOrg
        ? `Auto-filled fields and matched organization "${matchedOrg.name}". Review below and save.`
        : data.organization_name
          ? `Auto-filled fields for "${data.organization_name}". Review below — organization will be created automatically on save.`
          : "Auto-filled extracted details below. Select or create an organization to save."
    );
  }

  async function handleCreateOrg() {
    if (!orgForm.name.trim() || !orgForm.location.trim()) {
      setError("Organization name and location are required.");
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const id = await createOrg({
        name: orgForm.name.trim(),
        type: orgForm.type,
        location: orgForm.location.trim(),
        website: orgForm.website.trim() || "https://",
      });
      setForm((f) => ({ ...f, organization_id: id }));
      setPendingOrg(null);
      setStep("opportunity");
    } catch (e: unknown) {
      setError(
        e instanceof Error ? e.message : "Failed to create organization"
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.title.trim()) {
      setError("Title is required.");
      return;
    }

    let resolvedOrgId = form.organization_id;
    if (!resolvedOrgId && !pendingOrg?.name.trim()) {
      setError("Select or create an organization.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (!resolvedOrgId && pendingOrg?.name.trim()) {
        resolvedOrgId = await upsertOrg({
          name: pendingOrg.name.trim(),
          type: pendingOrg.type,
          location: pendingOrg.location.trim() || "Unknown",
          website: pendingOrg.website.trim() || undefined,
        });
      }

      await createOpportunity({
        title: form.title.trim(),
        organization_id: resolvedOrgId as Parameters<
          typeof createOpportunity
        >[0]["organization_id"],
        type: form.type,
        source: form.source,
        application_deadline:
          fromDateInputValue(form.application_deadline) ?? undefined,
        website: form.website.trim() || undefined,
        jd_text: form.jd_text.trim(),
        ingestion_method: ingestionMethod,
        initial_status: form.initial_status,
      });
      handleClose();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to create opportunity");
    } finally {
      setIsSubmitting(false);
    }
  }

  const selectedOrg = organizations?.find(
    (o) => o._id === form.organization_id
  );

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={step === "new_org" ? "Add Organization" : "Add Opportunity"}
      description={
        step === "new_org"
          ? "Create a new organization to link this opportunity to."
          : "Paste a link/JD, drop a screenshot, or enter manually to add to your shortlist or pipeline."
      }
      className="max-w-2xl"
    >
      {step === "new_org" ? (
        <div className="flex flex-col gap-4">
          <FormField label="Organization Name" required>
            <Input
              id="org-name"
              value={orgForm.name}
              onChange={(e) =>
                setOrgForm((f) => ({ ...f, name: e.target.value }))
              }
              placeholder="e.g. Stripe, DLR, NVIDIA"
              autoFocus
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Type" required>
              <Select
                value={orgForm.type}
                onChange={(e) =>
                  setOrgForm((f) => ({
                    ...f,
                    type: e.target.value as typeof orgForm.type,
                  }))
                }
              >
                <option value="company">Company</option>
                <option value="university">University</option>
                <option value="research_lab">Research Lab</option>
                <option value="government">Government</option>
              </Select>
            </FormField>

            <FormField label="Location" required>
              <Input
                value={orgForm.location}
                onChange={(e) =>
                  setOrgForm((f) => ({ ...f, location: e.target.value }))
                }
                placeholder="e.g. San Francisco, CA or Remote"
              />
            </FormField>
          </div>

          <FormField label="Website">
            <Input
              value={orgForm.website}
              onChange={(e) =>
                setOrgForm((f) => ({ ...f, website: e.target.value }))
              }
              placeholder="https://..."
              type="url"
            />
          </FormField>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => {
                setStep("opportunity");
                setError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="flex-1"
              onClick={handleCreateOrg}
              disabled={isSubmitting}
            >
              {isSubmitting && (
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
              )}
              Create Organization
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <SmartIngestPanel
            targetMode="opportunity"
            mode={ingestionMode}
            onModeChange={setIngestionMode}
            onExtractedOpportunity={handleExtractedOpportunity}
          />

          {ingestionMode === "manual" && (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {extractNotice && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400 flex items-start justify-between gap-2">
                  <span className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{extractNotice}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setExtractNotice(null)}
                    className="text-emerald-300/80 hover:text-emerald-200"
                    aria-label="Dismiss notice"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <FormField label="Role Title" required>
                <Input
                  id="opp-title"
                  value={form.title}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, title: e.target.value }))
                  }
                  placeholder="e.g. Software Engineer Intern — Backend"
                  autoFocus
                />
              </FormField>

              <FormField label="Organization" required>
                <div className="flex gap-2">
                  <Select
                    className="flex-1"
                    value={form.organization_id}
                    onChange={(e) => {
                      setForm((f) => ({
                        ...f,
                        organization_id: e.target.value,
                      }));
                      if (e.target.value) setPendingOrg(null);
                    }}
                  >
                    <option value="">
                      {pendingOrg
                        ? `Auto-create: ${pendingOrg.name}`
                        : "Select organization…"}
                    </option>
                    {organizations?.map((org) => (
                      <option key={org._id} value={org._id}>
                        {org.name} — {org.location}
                      </option>
                    ))}
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    onClick={() => setStep("new_org")}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New
                  </Button>
                </div>
                {selectedOrg && (
                  <p className="text-xs text-muted-foreground">
                    {selectedOrg.type.replace("_", " ")} ·{" "}
                    {selectedOrg.website || selectedOrg.location}
                  </p>
                )}
                {pendingOrg && !form.organization_id && (
                  <div className="mt-2 rounded-lg border border-border/60 bg-secondary/20 p-3 space-y-2">
                    <p className="text-[11px] font-medium text-muted-foreground">
                      New organization details (auto-created on save)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          Organization Name
                        </label>
                        <Input
                          value={pendingOrg.name}
                          onChange={(e) =>
                            setPendingOrg((p) =>
                              p ? { ...p, name: e.target.value } : p
                            )
                          }
                          placeholder="Company / Organization name"
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          Org Type
                        </label>
                        <Select
                          value={pendingOrg.type}
                          onChange={(e) =>
                            setPendingOrg((p) =>
                              p
                                ? {
                                    ...p,
                                    type: e.target.value as typeof p.type,
                                  }
                                : p
                            )
                          }
                          className="h-8 text-xs"
                        >
                          <option value="company">Company</option>
                          <option value="university">University</option>
                          <option value="research_lab">Research Lab</option>
                          <option value="government">Government</option>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          Location
                        </label>
                        <Input
                          value={pendingOrg.location}
                          onChange={(e) =>
                            setPendingOrg((p) =>
                              p ? { ...p, location: e.target.value } : p
                            )
                          }
                          placeholder="e.g. San Francisco, Remote"
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          Org Website (Optional)
                        </label>
                        <Input
                          type="url"
                          value={pendingOrg.website}
                          onChange={(e) =>
                            setPendingOrg((p) =>
                              p ? { ...p, website: e.target.value } : p
                            )
                          }
                          placeholder="https://..."
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </FormField>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <FormField label="Type" required>
                  <Select
                    value={form.type}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        type: e.target.value as typeof form.type,
                      }))
                    }
                  >
                    <option value="internship">Internship</option>
                    <option value="job">Job</option>
                    <option value="capstone">Capstone</option>
                    <option value="undergrad_thesis">Undergrad Thesis</option>
                  </Select>
                </FormField>

                <FormField label="Source">
                  <Select
                    value={form.source}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        source: e.target.value as typeof form.source,
                      }))
                    }
                  >
                    <option value="manual_other">Manual / Other</option>
                    <option value="career_page">Career Page</option>
                    <option value="linkedin">LinkedIn</option>
                    <option value="professor_outreach">
                      Professor Outreach
                    </option>
                    <option value="iaeste_daad_program">IAESTE / DAAD</option>
                    <option value="cold_email">Cold Email</option>
                  </Select>
                </FormField>

                <FormField label="Add Directly To">
                  <Select
                    value={form.initial_status}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        initial_status: e.target.value as InitialStatus,
                      }))
                    }
                  >
                    <option value="draft">Shortlist (Drafts)</option>
                    <option value="preparing_materials">
                      Pipeline (Preparing)
                    </option>
                    <option value="submitted_or_outreach">
                      Already Submitted
                    </option>
                  </Select>
                </FormField>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <FormField label="Application Deadline">
                  <Input
                    type="date"
                    value={form.application_deadline}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        application_deadline: e.target.value,
                      }))
                    }
                  />
                </FormField>

                <FormField
                  label="Opportunity Link / Website"
                  className="sm:col-span-2"
                >
                  <Input
                    type="url"
                    placeholder="https://..."
                    value={form.website}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, website: e.target.value }))
                    }
                  />
                </FormField>
              </div>

              <FormField label="Job Description / Notes (Optional)">
                <Textarea
                  value={form.jd_text}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, jd_text: e.target.value }))
                  }
                  placeholder="Paste job description, role description, or your notes here…"
                  className="min-h-[110px]"
                />
              </FormField>

              {error && <p className="text-xs text-destructive">{error}</p>}

              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={handleClose}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="flex-1"
                  disabled={isSubmitting}
                >
                  {isSubmitting && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  )}
                  {form.initial_status === "draft"
                    ? "Add to Shortlist"
                    : form.initial_status === "submitted_or_outreach"
                      ? "Add as Submitted"
                      : "Add to Pipeline"}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </Dialog>
  );
}
