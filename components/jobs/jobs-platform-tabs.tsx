"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { PlatformSlug } from "@/lib/platforms/types";

export function JobsPlatformTabs({ current }: { current: PlatformSlug }) {
  const searchParams = useSearchParams();
  const dateFilter = searchParams.get("dateFilter");

  function hrefFor(slug: PlatformSlug) {
    const params = new URLSearchParams();
    params.set("platform", slug);
    if (dateFilter === "all") params.set("dateFilter", "all");
    return `/jobs?${params.toString()}`;
  }

  return (
    <Tabs value={current}>
      <TabsList variant="line">
        <TabsTrigger value="upwork" asChild>
          <Link href={hrefFor("upwork")}>Upwork</Link>
        </TabsTrigger>
        <TabsTrigger value="baaeed" asChild>
          <Link href={hrefFor("baaeed")}>Baaeed</Link>
        </TabsTrigger>
        <TabsTrigger value="wwr" asChild>
          <Link href={hrefFor("wwr")}>We Work Remotely</Link>
        </TabsTrigger>
        <TabsTrigger value="remotive" asChild>
          <Link href={hrefFor("remotive")}>Remotive</Link>
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
