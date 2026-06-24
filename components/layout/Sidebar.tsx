"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  Calendar,
  Briefcase,
  GraduationCap,
  Users,
  FileText,
  Settings,
  Menu,
  X,
  Database
} from "lucide-react";

export function Sidebar() {
  const pathname = usePathname();

  const nav = [
    { name: "Today", href: "/", icon: Calendar, color: "text-primary" },
    { name: "8th Sem Track", href: "/8thsemapplications", icon: Briefcase, color: "text-industry" },
    { name: "Academia Track", href: "/academia", icon: GraduationCap, color: "text-academia" },
    { name: "Data", href: "/data", icon: Database, color: "text-foreground" },
    { name: "Contacts", href: "/contacts", icon: Users, color: "text-foreground" },
    { name: "Documents", href: "/documents", icon: FileText, color: "text-foreground" },
    { name: "Settings", href: "/settings", icon: Settings, color: "text-foreground" },
  ];

  return (
    <div className="w-64 border-r border-border/50 bg-card flex flex-col">
      <div className="p-6 border-b border-border/50">
        <h1 className="text-xl font-bold tracking-tight">LAUNCHPAD</h1>
        <p className="text-xs text-muted-foreground mt-1">Two-track career CRM</p>
      </div>
      <nav className="p-4 flex-1 flex flex-col gap-2">
        {nav.map((item) => {
          const isActive = pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                isActive 
                  ? "bg-secondary text-foreground" 
                  : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
              )}
            >
              <Icon className={cn("h-4 w-4", item.color)} />
              {item.name}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
