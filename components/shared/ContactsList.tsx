"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Mail, Linkedin, User, Building, Edit2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { EditContactDialog } from "./EditContactDialog";
import { useState } from "react";

export function ContactsList() {
  const persons = useQuery(api.persons.listWithOrg);
  const [editingContact, setEditingContact] = useState<any | null>(null);

  if (persons === undefined) {
    return <div className="text-sm text-muted-foreground p-4">Loading contacts...</div>;
  }

  if (persons.length === 0) {
    return (
      <div className="text-sm text-muted-foreground p-4 bg-secondary/20 rounded-md border border-border/50">
        No contacts found. Add contacts while creating opportunities or programs.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {persons.map((person) => (
        <div key={person._id} className="bg-card rounded-md border border-border p-4 shadow-sm flex flex-col gap-3">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="font-medium text-foreground">{person.name}</h3>
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground bg-secondary px-1.5 py-0.5 rounded-sm mt-1 inline-block">
                {person.role.replace("_", " ")}
              </span>
            </div>
            <div className="flex gap-1.5">
              <button 
                onClick={() => setEditingContact(person)}
                className="text-muted-foreground hover:text-primary transition-colors p-1"
                title="Edit Contact"
              >
                <Edit2 className="h-4 w-4" />
              </button>
              {person.email && (
                <a href={`mailto:${person.email}`} className="text-muted-foreground hover:text-primary transition-colors p-1">
                  <Mail className="h-4 w-4" />
                </a>
              )}
              {person.linkedin_url && (
                <a href={person.linkedin_url} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-[#0a66c2] transition-colors p-1">
                  <Linkedin className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Building className="h-3.5 w-3.5" />
            <span className="truncate">{person.organization?.name || "No Organization"}</span>
          </div>

          {person.relationship_type && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground border-t border-border/50 pt-2 mt-auto mb-2">
              <User className="h-3.5 w-3.5" />
              <span className="capitalize">{person.relationship_type.replace(/_/g, " ")}</span>
            </div>
          )}

          <div className="mt-2 pt-2 border-t border-border/50">
            <button
              disabled
              className="w-full py-1.5 px-3 bg-secondary/50 hover:bg-secondary text-muted-foreground text-xs font-medium rounded transition-colors cursor-not-allowed opacity-50 flex justify-center items-center gap-2"
              title="Generative outreach drafting coming in Phase 3.3"
            >
              <Mail className="h-3.5 w-3.5" />
              Draft Outreach (Coming Soon)
            </button>
          </div>
        </div>
      ))}

      {editingContact && (
        <EditContactDialog 
          contact={editingContact}
          open={!!editingContact}
          onOpenChange={(open) => !open && setEditingContact(null)}
        />
      )}
    </div>
  );
}
