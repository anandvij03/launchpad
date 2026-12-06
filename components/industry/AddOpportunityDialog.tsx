"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { useWorkspaceAction, useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, Select } from "@/components/ui/form";
import { Dialog } from "@/components/ui/dialog";
import { Plus, Loader2, Camera, Upload } from "lucide-react";
import { toDateInputValue, fromDateInputValue } from "@/lib/utils";

interface AddOpportunityDialogProps {
  open: boolean;
  onClose: () => void;
}

export function AddOpportunityDialog({
  open,
  onClose,
}: AddOpportunityDialogProps) {
  const organizations = useWorkspaceQuery(api.organizations.list);
  const createOrg = useWorkspaceMutation(api.organizations.create);
  const createOpportunity = useWorkspaceMutation(api.opportunities.create);
  const generateUploadUrl = useWorkspaceMutation(api.documents.generateUploadUrl);
  const processImage = useWorkspaceAction(api.ingestion.processImage);

  const [step, setStep] = useState<"opportunity" | "new_org">("opportunity");
  const [ingestionMode, setIngestionMode] = useState<"manual" | "vision">("manual");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isProcessingVision, setIsProcessingVision] = useState(false);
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
  });

  // New org form state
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
    });
    setOrgForm({ name: "", type: "company", location: "", website: "" });
    setStep("opportunity");
    setError(null);
    setIsSubmitting(false);
  }

  function handleClose() {
    reset();
    onClose();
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
      setStep("opportunity");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to create organization");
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
    if (!form.organization_id) {
      setError("Select or create an organization.");
      return;
    }

    setIsSubmitting(true);
    try {
      await createOpportunity({
        title: form.title.trim(),
        organization_id: form.organization_id as Parameters<
          typeof createOpportunity
        >[0]["organization_id"],
        type: form.type,
        source: form.source,
        application_deadline: fromDateInputValue(form.application_deadline) ?? undefined,
        website: form.website.trim() || undefined,
        jd_text: form.jd_text.trim(),
        ingestion_method: ingestionMode === "vision" ? "screenshot_vision_api" : "manual_paste",
      });
      handleClose();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to create opportunity");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleVisionUpload(file: File) {
    if (!file) return;
    setIsProcessingVision(true);
    setError(null);
    try {
      // 1. Get upload URL
      const postUrl = await generateUploadUrl();
      // 2. Upload to Convex storage
      const result = await fetch(postUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      const { storageId } = await result.json();

      // 3. Process via Vision API Action
      const extracted = await processImage({ storage_id: storageId });

      // 4. Pre-fill form
      setForm((f) => ({
        ...f,
        title: extracted.title || f.title,
        type: extracted.type || f.type,
        source: extracted.source || f.source,
        application_deadline: extracted.application_deadline 
          ? toDateInputValue(extracted.application_deadline)
          : f.application_deadline,
        jd_text: extracted.jd_text || f.jd_text,
      }));

      // NOTE: Organization matching would be ideally handled by searching existing orgs by name.
      // For now, the user must select or create the org manually.

    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Vision processing failed");
    } finally {
      setIsProcessingVision(false);
    }
  }

  const selectedOrg = organizations?.find((o) => o._id === form.organization_id);

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={
        step === "new_org" ? "Add Organization" : "Add Opportunity"
      }
      description={
        step === "new_org"
          ? "Create a new organization to link this opportunity to."
          : "New opportunities land as drafts — review before moving to the pipeline."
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
              placeholder="e.g. DLR, MIT, ISRO"
              autoFocus
            />
          </FormField>

          <div className="grid grid-cols-2 gap-4">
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
                placeholder="e.g. Cologne, Germany"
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

          {error && (
            <p className="text-xs text-destructive">{error}</p>
          )}

          <div className="flex gap-2 pt-2">
            <Button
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
              className="flex-1"
              onClick={handleCreateOrg}
              disabled={isSubmitting}
            >
              {isSubmitting && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              Create Organization
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex bg-secondary/50 p-1 rounded-md mb-2">
            <button
              type="button"
              onClick={() => setIngestionMode("manual")}
              className={`flex-1 py-1.5 text-xs font-medium rounded ${ingestionMode === "manual" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              Manual Entry
            </button>
            <button
              type="button"
              onClick={() => setIngestionMode("vision")}
              className={`flex-1 py-1.5 text-xs font-medium rounded flex items-center justify-center gap-2 ${ingestionMode === "vision" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Camera className="h-3.5 w-3.5" />
              Vision Extract
            </button>
          </div>

          {ingestionMode === "vision" && (
            <div className="border-2 border-dashed border-border/50 rounded-lg p-6 flex flex-col items-center justify-center text-center gap-3 bg-secondary/20">
              {isProcessingVision ? (
                <>
                  <Loader2 className="h-8 w-8 text-primary animate-spin" />
                  <p className="text-sm text-muted-foreground">Extracting structured data via local AI...</p>
                </>
              ) : (
                <>
                  <Upload className="h-8 w-8 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium">Upload Screenshot or PDF</p>
                    <p className="text-xs text-muted-foreground mt-1">We'll extract title, dates, and requirements.</p>
                  </div>
                  <Input 
                    type="file" 
                    className="max-w-xs cursor-pointer" 
                    onChange={(e) => {
                      if (e.target.files?.[0]) handleVisionUpload(e.target.files[0]);
                    }}
                  />
                </>
              )}
            </div>
          )}

          <FormField label="Title" required>
            <Input
              id="opp-title"
              value={form.title}
              onChange={(e) =>
                setForm((f) => ({ ...f, title: e.target.value }))
              }
              placeholder="e.g. Research Intern — Combustion DNS"
              autoFocus
            />
          </FormField>

          <FormField label="Organization" required>
            <div className="flex gap-2">
              <Select
                className="flex-1"
                value={form.organization_id}
                onChange={(e) =>
                  setForm((f) => ({ ...f, organization_id: e.target.value }))
                }
              >
                <option value="">Select organization…</option>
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
                {selectedOrg.type.replace("_", " ")} · {selectedOrg.website}
              </p>
            )}
          </FormField>

          <div className="grid grid-cols-2 gap-4">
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
                <option value="professor_outreach">Professor Outreach</option>
                <option value="iaeste_daad_program">IAESTE / DAAD</option>
                <option value="cold_email">Cold Email</option>
              </Select>
            </FormField>
          </div>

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

          <FormField label="Opportunity Link / Website">
            <Input
              type="url"
              placeholder="https://..."
              value={form.website}
              onChange={(e) =>
                setForm((f) => ({ ...f, website: e.target.value }))
              }
            />
          </FormField>

          <FormField label="Job Description / Notes (Optional)">
            <Textarea
              value={form.jd_text}
              onChange={(e) =>
                setForm((f) => ({ ...f, jd_text: e.target.value }))
              }
              placeholder="Paste job description, role description, or your notes here…"
              className="min-h-[120px]"
            />
          </FormField>

          {error && (
            <p className="text-xs text-destructive">{error}</p>
          )}

          <div className="flex gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={handleClose}
            >
              Cancel
            </Button>
            <Button type="submit" className="flex-1" disabled={isSubmitting}>
              {isSubmitting && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              Add to Draft Queue
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
