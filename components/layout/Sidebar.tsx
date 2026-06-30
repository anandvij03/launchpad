"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const nav = [
    { name: "Today", href: "/", icon: Calendar, color: "text-primary" },
    { name: "8th Sem Track", href: "/8thsemapplications", icon: Briefcase, color: "text-industry" },
    { name: "Academia Track", href: "/academia", icon: GraduationCap, color: "text-academia" },
    { name: "Notes & Log", href: "/notes", icon: FileText, color: "text-blue-500" },

    { name: "Contacts", href: "/contacts", icon: Users, color: "text-foreground" },
    { name: "Documents", href: "/documents", icon: FileText, color: "text-foreground" },
    { name: "Settings", href: "/settings", icon: Settings, color: "text-foreground" },
  ];

  const SidebarContent = () => (
    <>
      <div className="p-6 border-b border-border/50 flex justify-between items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight">LAUNCHPAD</h1>
          <p className="text-xs text-muted-foreground mt-1">Two-track career CRM</p>
        </div>
        {/* Close button for mobile only */}
        <button 
          className="md:hidden p-2 -mr-2 text-muted-foreground hover:text-foreground"
          onClick={() => setMobileMenuOpen(false)}
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <nav className="p-4 flex-1 flex flex-col gap-2 overflow-y-auto">
        {nav.map((item) => {
          const isActive = pathname.startsWith(item.href) && (item.href !== "/" || pathname === "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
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
      <div className="p-4 border-t border-border/50 flex items-center justify-between mt-auto">
        <UserButton showName />
      </div>
    </>
  );

  return (
    <>
      {/* Mobile Top Bar */}
      <div className="md:hidden flex items-center justify-between p-4 border-b border-border/50 bg-card">
        <div className="flex items-center gap-3">
          <button 
            className="p-1 -ml-1 text-foreground"
            onClick={() => setMobileMenuOpen(true)}
          >
            <Menu className="h-6 w-6" />
          </button>
          <h1 className="text-lg font-bold tracking-tight">LAUNCHPAD</h1>
        </div>
      </div>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar (Desktop fixed, Mobile sliding drawer) */}
      <div className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 bg-card border-r border-border/50 flex flex-col transition-transform duration-200 ease-in-out md:static md:translate-x-0",
        mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <SidebarContent />
      </div>
    </>
  );
}
