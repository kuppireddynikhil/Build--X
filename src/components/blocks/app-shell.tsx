"use client";

import { ChevronDown, ChevronRight, Menu, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";

export type NavSubItem = {
  title: string;
  href: string;
  icon?: LucideIcon;
};

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  /** `resource:action` permission required to see this item (filtered by the app). */
  permission?: string;
  badge?: string | number;
  /** Keyboard shortcut sequence, e.g. "g p". */
  shortcut?: string;
  children?: NavSubItem[];
};
export type NavGroup = { label: string; items: NavItem[] };

function bestActiveHref(pathname: string, groups: NavGroup[]) {
  let best: string | null = null;
  for (const group of groups) {
    for (const item of group.items) {
      const candidates = [item.href, ...(item.children?.map((c) => c.href) ?? [])];
      for (const href of candidates) {
        const matches =
          href === "/"
            ? pathname === "/"
            : pathname === href ||
              (Boolean(item.children?.length) && pathname.startsWith(`${href}/`));
        if (matches && (!best || href.length > best.length)) {
          best = href;
        }
      }
    }
  }
  return best;
}

function SidebarNav({
  groups,
  collapsed,
  onNavigate,
}: {
  groups: NavGroup[];
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const activeHref = bestActiveHref(pathname, groups);
  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>({});

  return (
    <nav aria-label="Main" className="flex flex-col gap-5 px-2 py-3">
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-0.5">
          {!collapsed ? (
            <p className="text-muted-foreground px-2 pb-1 text-[11px] font-semibold tracking-wider uppercase">
              {group.label}
            </p>
          ) : (
            <span className="bg-sidebar-border mx-auto mb-1 h-px w-6" aria-hidden />
          )}
          {group.items.map((item) => {
            const childActive = item.children?.some((c) => c.href === activeHref) ?? false;
            const active = activeHref === item.href || childActive;

            if (item.children?.length) {
              const isExpanded = openGroups[item.href] ?? childActive;
              return (
                <div key={item.href} className="flex flex-col gap-0.5">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-current={active ? "page" : undefined}
                    onClick={() =>
                      setOpenGroups((prev) => ({ ...prev, [item.href]: !isExpanded }))
                    }
                    className={cn(
                      "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-sm transition-colors",
                      active && "bg-sidebar-accent text-sidebar-foreground font-medium",
                    )}
                  >
                    <item.icon className="size-4 shrink-0" aria-hidden />
                    <span className="truncate">{item.title}</span>
                    {isExpanded ? (
                      <ChevronDown className="text-muted-foreground ml-auto size-3.5" aria-hidden />
                    ) : (
                      <ChevronRight className="text-muted-foreground ml-auto size-3.5" aria-hidden />
                    )}
                  </button>
                  {isExpanded ? (
                    <div className="border-sidebar-border ml-4 flex flex-col gap-0.5 border-l pl-2">
                      {item.children.map((sub) => {
                        const subActive = activeHref === sub.href;
                        return (
                          <Link
                            key={sub.href}
                            href={sub.href}
                            onClick={onNavigate}
                            aria-current={subActive ? "page" : undefined}
                            className={cn(
                              "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground flex h-8 items-center gap-2 rounded-md px-2 text-sm transition-colors",
                              subActive && "bg-sidebar-accent text-sidebar-foreground font-medium",
                            )}
                          >
                            {sub.icon ? <sub.icon className="size-3.5 shrink-0" aria-hidden /> : null}
                            <span className="truncate">{sub.title}</span>
                          </Link>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            }

            const link = (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground flex h-8 items-center gap-2.5 rounded-md px-2 text-sm transition-colors",
                  active && "bg-sidebar-accent text-sidebar-foreground font-medium",
                  collapsed && "justify-center px-0",
                )}
              >
                <item.icon className="size-4 shrink-0" aria-hidden />
                {!collapsed ? (
                  <span className="truncate">{item.title}</span>
                ) : (
                  <span className="sr-only">{item.title}</span>
                )}
                {!collapsed && item.badge !== undefined ? (
                  <span className="bg-primary/10 text-primary ml-auto rounded-full px-1.5 text-[11px] font-medium">
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            );
            return collapsed ? (
              <Tooltip key={item.href}>
                <TooltipTrigger asChild>{link}</TooltipTrigger>
                <TooltipContent side="right">{item.title}</TooltipContent>
              </Tooltip>
            ) : (
              link
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/**
 * Application shell: left navigation is hidden initially so pages occupy the
 * full width, and opens on hover or click of the menu icon.
 */
export function AppShell({
  brand,
  nav,
  topbar,
  sidebarFooter,
  children,
}: {
  brand: React.ReactNode;
  nav: NavGroup[];
  topbar?: React.ReactNode;
  sidebarFooter?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const closeTimerRef = React.useRef<number | null>(null);

  const cancelScheduledClose = React.useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleHoverClose = React.useCallback(() => {
    cancelScheduledClose();
    closeTimerRef.current = window.setTimeout(() => {
      setMenuOpen(false);
    }, 180);
  }, [cancelScheduledClose]);

  const closeMenu = React.useCallback(() => {
    cancelScheduledClose();
    setMenuOpen(false);
  }, [cancelScheduledClose]);

  React.useEffect(() => () => cancelScheduledClose(), [cancelScheduledClose]);

  return (
    <div className="bg-background flex min-h-svh w-full">
      <a
        href="#main"
        className="focus:bg-background sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:px-3 focus:py-2"
      >
        Skip to content
      </a>

      {/* Auto-hide left overlay sidebar (opens on hover/tap of triple-line menu icon) */}
      <aside
        aria-label="Sidebar navigation"
        onMouseEnter={cancelScheduledClose}
        onMouseLeave={scheduleHoverClose}
        className={cn(
          "border-sidebar-border bg-sidebar shadow-overlay fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r transition-transform duration-200 ease-out",
          menuOpen ? "translate-x-0" : "pointer-events-none -translate-x-full",
        )}
      >
        <div className="border-sidebar-border flex h-14 items-center border-b px-4">
          {brand}
        </div>
        <div className="flex-1 overflow-y-auto">
          <SidebarNav groups={nav} collapsed={false} onNavigate={closeMenu} />
        </div>
        {sidebarFooter ? (
          <div className="border-sidebar-border border-t p-3">{sidebarFooter}</div>
        ) : null}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
        <header className="bg-background/85 sticky top-0 z-20 flex h-14 items-center gap-3 border-b px-3 backdrop-blur md:px-5">
          <div className="flex items-center gap-2.5">
            {!menuOpen ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Open navigation menu"
                aria-expanded={false}
                onMouseEnter={() => {
                  cancelScheduledClose();
                  setMenuOpen(true);
                }}
                onMouseLeave={scheduleHoverClose}
                onClick={() => {
                  cancelScheduledClose();
                  setMenuOpen(true);
                }}
              >
                <Menu />
              </Button>
            ) : null}
            {brand}
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-2">{topbar}</div>
        </header>
        <main id="main" className="w-full min-w-0 flex-1 px-4 py-6 md:px-8 lg:px-10">
          {children}
        </main>
      </div>
    </div>
  );
}

