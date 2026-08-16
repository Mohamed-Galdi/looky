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
        <TabsTrigger value="wwr" asChild>
          <Link href="/jobs?platform=wwr">We Work Remotely</Link>
        </TabsTrigger>
        <TabsTrigger value="remotive" asChild>
          <Link href="/jobs?platform=remotive">Remotive</Link>
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
