"use client";

import { Dialog } from "@/components/ui/dialog";
import { DocumentManager } from "@/components/documents/DocumentManager";
import { Building, Calendar, FileText } from "lucide-react";
import { formatDate, toSafeExternalUrl } from "@/lib/utils";

interface OpportunityDetailDialogProps {
  app: any; // Ideally typed from API
  open: boolean;
  onClose: () => void;
}

export function OpportunityDetailDialog({ app, open, onClose }: OpportunityDetailDialogProps) {
  if (!app) return null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Application Details"
      className="max-w-3xl"
    >
      <div className="flex flex-col gap-6">
        <div>
          <h2 className="text-xl font-bold">{app.opportunity.title}</h2>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
            <Building className="h-4 w-4" />
            <span>{app.organization.name}</span>
            <span className="opacity-50">•</span>
            <span className="capitalize font-medium text-foreground">{app.status?.replace(/_/g, " ")}</span>
            {(app.applied_at || app.submitted_at) ? (
              <>
                <span className="opacity-50">•</span>
                <span className="text-blue-500 font-medium">Applied: {formatDate(app.applied_at || app.submitted_at)}</span>
              </>
            ) : app.opportunity.application_deadline ? (
              <>
                <span className="opacity-50">•</span>
                <Calendar className="h-4 w-4" />
                <span>Deadline: {formatDate(app.opportunity.application_deadline)}</span>
              </>
            ) : null}
            {app.oa_date && (
              <>
                <span className="opacity-50">•</span>
                <span className="text-amber-500 font-medium">OA: {formatDate(app.oa_date)}</span>
              </>
            )}
            {app.follow_up_date && (
              <>
                <span className="opacity-50">•</span>
                <span className="text-cyan-500 font-medium">Follow-up: {formatDate(app.follow_up_date)}</span>
              </>
            )}
            {toSafeExternalUrl(app.portal_url || app.opportunity.website) && (
              <>
                <span className="opacity-50">•</span>
                <a 
                  href={toSafeExternalUrl(app.portal_url || app.opportunity.website)} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="text-blue-500 hover:underline font-medium"
                >
                  Candidate Portal
                </a>
              </>
            )}
          </div>
        </div>

        <div className="bg-secondary/20 p-4 rounded-md text-sm whitespace-pre-wrap border border-border/50 max-h-48 overflow-y-auto">
          {app.opportunity.jd_text}
        </div>

        <div className="border-t border-border/50 pt-6">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Attached Documents
          </h3>
          <DocumentManager targetType="opportunity" targetId={app.opportunity._id} />
        </div>
      </div>
    </Dialog>
  );
}
