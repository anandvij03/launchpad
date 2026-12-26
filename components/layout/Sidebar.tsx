"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { AccessibleWorkspace, useWorkspace, WorkspaceRole } from "@/components/providers/WorkspaceProvider";
import { Id } from "@/convex/_generated/dataModel";
import { cn } from "@/lib/utils";
import { BrandLogo } from "@/components/brand/BrandLogo";
import {
  ArrowUpRight,
  Calendar,
  Briefcase,
  Globe2,
  GraduationCap,
  Users,
  FileText,
  Settings,
  Menu,
  X,
  Layers,
  Eye,
  Pencil,
  LogOut
} from "lucide-react";

const NAV_ITEMS = [
  { name: "Today", href: "/", icon: Calendar, color: "text-primary" },
  { name: "Industry Track", href: "/industry", icon: Briefcase, color: "text-industry" },
  { name: "Academia Track", href: "/academia", icon: GraduationCap, color: "text-academia" },
  { name: "Notes & Log", href: "/notes", icon: FileText, color: "text-blue-500" },
  { name: "Contacts", href: "/contacts", icon: Users, color: "text-foreground" },
  { name: "Documents", href: "/documents", icon: FileText, color: "text-foreground" },
  { name: "Settings", href: "/settings", icon: Settings, color: "text-foreground" },
] as const;

interface SidebarContentProps {
  pathname: string;
  workspaces: AccessibleWorkspace[];
  activeWorkspace: AccessibleWorkspace | null;
  activeWorkspaceId: Id<"workspaces"> | null;
  setActiveWorkspaceId: (id: Id<"workspaces">) => void;
  role: WorkspaceRole;
  displayName: string;
  initials: string;
  userEmail?: string | null;
  profilePictureUrl?: string | null;
  onCloseMobile: () => void;
  onSignOut: () => void;
}

function SidebarContent({
  pathname,
  workspaces,
  activeWorkspace,
  activeWorkspaceId,
  setActiveWorkspaceId,
  role,
  displayName,
  initials,
  userEmail,
  profilePictureUrl,
  onCloseMobile,
  onSignOut,
}: SidebarContentProps) {
  return (
    <>
      <div className="px-5 py-4 border-b border-border/50 flex justify-between items-center">
        <Link href="/" onClick={onCloseMobile} className="group">
          <BrandLogo
            size="md"
            subtitle="Two-track career CRM"
            wordmarkClassName="group-hover:text-primary transition-colors"
          />
        </Link>
        {/* Close button for mobile only */}
        <button
          className="md:hidden h-10 w-10 flex items-center justify-center rounded-md -mr-2 text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Workspace Switcher */}
      {activeWorkspace && (
        <div className="px-4 py-3 border-b border-border/50 bg-secondary/15 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span className="flex items-center gap-1">
              <Layers className="h-3 w-3" /> Workspace
            </span>
            {role === "viewer" ? (
              <span className="inline-flex items-center gap-0.5 text-blue-400">
                <Eye className="h-2.5 w-2.5" /> Read-Only
              </span>
            ) : role === "editor" ? (
              <span className="inline-flex items-center gap-0.5 text-emerald-400">
                <Pencil className="h-2.5 w-2.5" /> Editor
              </span>
            ) : null}
          </div>
          {workspaces.length > 1 ? (
            <select
              value={activeWorkspaceId ? String(activeWorkspaceId) : ""}
              onChange={(e) => {
                if (e.target.value) {
                  setActiveWorkspaceId(e.target.value as Id<"workspaces">);
                }
              }}
              className="w-full h-10 sm:h-8 rounded-md border border-border/60 bg-background px-2 pr-7 text-base sm:text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring truncate"
              title="Switch active workspace"
            >
              {workspaces.map((ws) => (
                <option key={ws._id} value={ws._id}>
                  {ws.name} {ws.isPersonal ? "(Mine)" : `(${ws.role === "editor" ? "Editor" : "View-Only"})`}
                </option>
              ))}
            </select>
          ) : (
            <div className="text-xs font-medium text-foreground truncate" title={activeWorkspace.name}>
              {activeWorkspace.name}
            </div>
          )}
        </div>
      )}
      <nav className="p-4 flex-1 flex flex-col gap-2 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const isActive = pathname.startsWith(item.href) && (item.href !== "/" || pathname === "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onCloseMobile}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 sm:py-2 rounded-md text-sm font-medium transition-colors",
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

        <div className="mt-auto pt-3 border-t border-border/50">
          <Link
            href="/communities"
            onClick={onCloseMobile}
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:bg-secondary/50 hover:text-foreground transition-colors"
          >
            <span className="flex items-center gap-3">
              <Globe2 className="h-4 w-4 text-academia" />
              Community
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 opacity-70" />
          </Link>
        </div>
      </nav>
      <div className="p-4 border-t border-border/50 flex items-center justify-between gap-2 mt-auto">
        <div className="flex items-center gap-2.5 min-w-0">
          {profilePictureUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profilePictureUrl}
              alt={displayName}
              width={32}
              height={32}
              className="h-8 w-8 rounded-full object-cover border border-border/60 shrink-0"
            />
          ) : (
            <div className="h-8 w-8 rounded-full bg-secondary flex items-center justify-center text-xs font-semibold text-foreground border border-border/60 shrink-0">
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-xs font-medium text-foreground truncate">{displayName}</div>
            {userEmail && (
              <div className="text-[10px] text-muted-foreground truncate">{userEmail}</div>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="h-10 w-10 sm:h-8 sm:w-8 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors shrink-0"
          title="Sign out"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
      <div className="px-4 pb-3 flex items-center justify-between text-xs sm:text-[11px] text-muted-foreground">
        <div className="flex items-center gap-2.5">
          <Link href="/privacy" className="py-1 sm:py-0 hover:text-foreground transition-colors">
            Privacy
          </Link>
          <span>·</span>
          <Link href="/terms" className="py-1 sm:py-0 hover:text-foreground transition-colors">
            Terms
          </Link>
        </div>
        <span>v0.1</span>
      </div>
    </>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, signOut } = useAuth();
  const { workspaces, activeWorkspace, activeWorkspaceId, setActiveWorkspaceId, role } = useWorkspace();

  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim();
  const displayName = fullName || user?.email?.split("@")[0] || "Account";
  const initials =
    displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "U";

  return (
    <>
      {/* Mobile Top Bar */}
      <div className="md:hidden shrink-0 flex items-center justify-between pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] border-b border-border/50 bg-card">
        <div className="flex items-center gap-3">
          <button
            className="h-10 w-10 -ml-2 flex items-center justify-center rounded-md text-foreground hover:bg-secondary/50 transition-colors"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu className="h-6 w-6" />
          </button>
          <Link href="/">
            <BrandLogo size="sm" />
          </Link>
        </div>
      </div>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-background/90 z-40 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar (Desktop fixed, Mobile sliding drawer) */}
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] bg-card border-r border-border/50 flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] transition-transform duration-200 ease-in-out md:static md:w-64 md:pt-0 md:pb-0 md:pl-0 md:translate-x-0",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <SidebarContent
          pathname={pathname}
          workspaces={workspaces}
          activeWorkspace={activeWorkspace}
          activeWorkspaceId={activeWorkspaceId}
          setActiveWorkspaceId={setActiveWorkspaceId}
          role={role}
          displayName={displayName}
          initials={initials}
          userEmail={user?.email}
          profilePictureUrl={user?.profilePictureUrl}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onSignOut={() => void signOut({ returnTo: `${window.location.origin}/` })}
        />
      </div>
    </>
  );
}
