"use client";

import { AppShell } from "@/components/blocks/app-shell";
import { CommandMenu } from "@/components/blocks/command-menu";
import { NotificationBell } from "@/components/blocks/notification-bell";
import { PageSkeleton } from "@/components/blocks/states";
import { ThemeToggle } from "@/components/blocks/theme";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { portalNav } from "@/lib/nav";
import { useStudentStore } from "@/lib/student-store";
import { initials } from "@/lib/utils";
import { ArrowRight, FilePlus2, LogOut, Search, Sparkles, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const AUTH_ROUTES = new Set(["/login", "/signup", "/forgot-password"]);

export function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { state, actions } = useStudentStore();
  const [searchQuery, setSearchQuery] = useState("");
  const user = state.viewer;

  if (AUTH_ROUTES.has(pathname)) {
    return <>{children}</>;
  }

  if (state.authLoading) {
    return (
      <div className="bg-background min-h-svh w-full p-6 md:p-10">
        <PageSkeleton rows={6} />
      </div>
    );
  }

  if (state.signedOut) {
    return (
      <div className="bg-background flex min-h-svh flex-col items-center justify-center p-6">
        <div className="bg-card border-border max-w-md space-y-5 rounded-2xl border p-8 text-center shadow-sm">
          <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--hero-from)] to-[var(--hero-to)] text-lg font-extrabold text-white">
            BX
          </div>
          <div className="space-y-2">
            <span className="bg-accent-brand/10 text-accent-brand inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold">
              <Sparkles className="size-3.5" aria-hidden /> Build-X Campus Showcase
            </span>
            <h1 className="text-2xl font-bold tracking-tight">Signed out of Student Portal</h1>
            <p className="text-muted-foreground text-sm">
              You have logged out of the Build-X student workspace. Re-enter anytime to continue
              exploring projects and managing drafts.
            </p>
          </div>
          <div className="grid gap-2.5">
            {state.authMode === "supabase" ? (
              <Button asChild className="bg-accent-brand hover:bg-accent-brand/90 w-full text-white">
                <Link href="/login">
                  Login to Student Portal <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  className="bg-accent-brand hover:bg-accent-brand/90 w-full text-white"
                  onClick={() => {
                    actions.signInBack();
                    router.push("/");
                    toast.success(`Signed in as ${user.fullName}`);
                  }}
                >
                  Enter Student Portal <ArrowRight className="size-4" aria-hidden />
                </Button>
                <Button asChild variant="outline" className="w-full">
                  <Link href="/login">Go to Login Page</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  const unreadCount = state.notifications.filter((n) => !n.readAt).length;

  const groups = [
    {
      heading: "Actions",
      items: [
        {
          id: "new-project",
          label: "Upload a new project",
          icon: FilePlus2,
          href: "/projects/new",
          shortcut: "c p",
        },
        {
          id: "explore-projects",
          label: "Discover published projects",
          icon: Search,
          href: "/explore",
        },
      ],
    },
    ...portalNav.map((g) => ({
      heading: g.label,
      items: g.items.flatMap((i) =>
        i.children?.length
          ? i.children.map((c) => ({
              id: c.href,
              label: `${i.title}: ${c.title}`,
              icon: c.icon ?? i.icon,
              href: c.href,
            }))
          : [
              {
                id: i.href,
                label: i.title,
                icon: i.icon,
                href: i.href,
                shortcut: i.shortcut,
              },
            ],
      ),
    })),
  ];

  return (
    <AppShell
      brand={
        <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-lg text-xs font-extrabold">
            BX
          </span>
          <span>
            Build<span className="text-accent-brand">X</span>
          </span>
        </Link>
      }
      nav={portalNav}
      topbar={
        <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
          <form
            role="search"
            aria-label="Search projects"
            className="relative hidden max-w-xs min-w-0 flex-1 lg:block"
            onSubmit={(e) => {
              e.preventDefault();
              const q = searchQuery.trim();
              router.push(q ? `/explore?q=${encodeURIComponent(q)}` : "/explore");
            }}
          >
            <Search
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
              aria-hidden
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects…"
              aria-label="Search projects"
              className="h-8 pl-8 text-sm"
            />
          </form>

          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <CommandMenu
              groups={groups}
              className="w-8 justify-center px-0 sm:w-36 sm:justify-start sm:px-2.5"
            />
            <Button asChild size="sm" className="hidden shrink-0 md:inline-flex">
              <Link href="/projects/new">
                <FilePlus2 className="size-4" aria-hidden /> Upload Project
              </Link>
            </Button>
            <NotificationBell
              items={state.notifications}
              unreadCount={unreadCount}
              onMarkAllRead={() => {
                actions.markAllNotificationsRead();
                toast.success("All notifications marked read.");
              }}
              onItemClick={(id) => actions.markNotificationRead(id)}
              viewAllHref="/notifications"
            />
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Account menu"
                  className="rounded-full"
                >
                  <Avatar className="size-8">
                    {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt={user.fullName} /> : null}
                    <AvatarFallback>{initials(user.fullName)}</AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate">
                  {user.fullName}
                  <span className="text-muted-foreground block truncate text-xs font-normal">
                    {user.email}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/profile">
                    <UserRound className="size-4" aria-hidden /> Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={async () => {
                    await actions.signOut();
                    toast.success("Signed out.");
                    if (state.authMode === "supabase") {
                      router.push("/login");
                    }
                  }}
                >
                  <LogOut className="size-4" aria-hidden /> Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      }
    >
      {children}
    </AppShell>
  );
}
