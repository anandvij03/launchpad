"use client";

import { ContactsList } from "@/components/shared/ContactsList";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { AddContactDialog } from "@/components/shared/AddContactDialog";

export default function ContactsPage() {
  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-tight">LAUNCHPAD</h1>
          <p className="text-sm text-muted-foreground">Unified Contact Graph</p>
        </div>
        <AddContactDialog>
          <Button>
            <Plus className="h-4 w-4 mr-2" />
            Add Contact
          </Button>
        </AddContactDialog>
      </header>

      <main className="flex-1 overflow-y-auto p-6 flex flex-col gap-8">
        <section>
          <div className="mb-4">
            <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground">
              All Contacts
            </h2>
            <p className="text-xs text-muted-foreground mt-1">
              Recruiters, PIs, alumni, and recommenders across both tracks.
            </p>
          </div>
          <ContactsList />
        </section>
      </main>
    </div>
  );
}
