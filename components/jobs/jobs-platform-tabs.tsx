"use client";

import Link from "next/link";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { PlatformSlug } from "@/lib/platforms/types";

export function JobsPlatformTabs({ current }: { current: PlatformSlug }) {
  return (
    <Tabs value={current}>
      <TabsList variant="line">
        <TabsTrigger value="upwork" asChild>
          <Link href="/jobs?platform=upwork">Upwork</Link>
        </TabsTrigger>
        <TabsTrigger value="baaeed" asChild>
          <Link href="/jobs?platform=baaeed">Baaeed</Link>
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
