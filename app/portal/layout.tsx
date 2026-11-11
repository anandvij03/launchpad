import React from "react";
import type { Metadata } from "next";
import { PortalShell } from "@/components/portal/PortalShell";

export const metadata: Metadata = {
  title: "Recommendation Schedule: Anand Vij | Launchpad",
  description: "Letter of recommendation schedule, deadlines, and reference materials for candidate Anand Vij.",
};

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PortalShell>{children}</PortalShell>;
}
