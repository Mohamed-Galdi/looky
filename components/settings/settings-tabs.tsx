"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const tabs = [
  { href: "/settings/profile", label: "Profile" },
  { href: "/settings/platforms", label: "Sources" },
  { href: "/settings/filters", label: "Filters" },
  { href: "/settings/ai", label: "AI" },
  { href: "/settings/scoring", label: "Scoring" },
  { href: "/settings/telegram", label: "Telegram" },
  { href: "/settings/general", label: "General" },
];

export function SettingsTabs() {
  const pathname = usePathname();

  return (
    <Tabs value={pathname}>
      <TabsList variant="line">
        {tabs.map((tab) => (
          <TabsTrigger key={tab.href} value={tab.href} asChild>
            <Link href={tab.href}>{tab.label}</Link>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
