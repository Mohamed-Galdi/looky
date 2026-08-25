"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, LayoutDashboard, ListFilter, LogOut, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DarkModeToggle } from "@/components/dark-mode-toggle";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const navItems = [
  { title: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { title: "Jobs", href: "/jobs", icon: ListFilter },
];

export function AppNavbar() {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4">
        <Link href="/dashboard" className="flex items-center">
          <Image src="/dark.svg" alt="Looky" width={36} height={36} className="dark:hidden" />
          <Image src="/light.svg" alt="Looky" width={36} height={36} className="hidden dark:block" />
        </Link>
      <nav className="flex items-center gap-1">
        {navItems.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Button
              key={item.href}
              asChild
              variant="ghost"
              className={cn("gap-2", active && "bg-accent text-accent-foreground")}
            >
              <Link href={item.href}>
                <item.icon />
                {item.title}
              </Link>
            </Button>
          );
        })}
      </nav>
      <TooltipProvider delayDuration={0}>
      <div className="flex items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button asChild variant="ghost" className="px-2">
              <Link href="/docs">
                <BookOpen />
                <span className="sr-only">Docs</span>
              </Link>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Docs</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button asChild variant="ghost" className="px-2">
              <Link href="/settings">
                <Settings />
                <span className="sr-only">Settings</span>
              </Link>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Settings</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <DarkModeToggle />
          </TooltipTrigger>
          <TooltipContent>Toggle theme</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" className="px-2" onClick={handleLogout}>
              <LogOut />
              <span className="sr-only">Sign out</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Sign out</TooltipContent>
        </Tooltip>
      </div>
      </TooltipProvider>
      </div>
    </header>
  );
}
