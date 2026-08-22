"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { PlatformSlug } from "@/lib/platforms/types";

const PLATFORMS: Array<{ slug: PlatformSlug; label: string }> = [
  { slug: "upwork", label: "Upwork" },
  { slug: "baaeed", label: "Baaeed" },
  { slug: "mostaql", label: "Mostaql" },
  { slug: "wwr", label: "We Work Remotely" },
  { slug: "remotive", label: "Remotive" },
  { slug: "remoteok", label: "Remote OK" },
  { slug: "himalayas", label: "Himalayas" },
];

interface JobsPlatformTabsProps {
  current: PlatformSlug;
  pending: PlatformSlug | null;
  onSelect: (slug: PlatformSlug) => void;
}

export function JobsPlatformTabs({ current, pending, onSelect }: JobsPlatformTabsProps) {
  return (
    <Tabs value={current}>
      <TabsList variant="line">
        {PLATFORMS.map(({ slug, label }) => (
          <TabsTrigger key={slug} value={slug} asChild>
            <Link
              href={`/jobs?platform=${slug}`}
              onClick={(e) => {
                e.preventDefault();
                onSelect(slug);
              }}
            >
              {pending === slug ? <Loader2 className="size-3.5 animate-spin" /> : null}
              {label}
            </Link>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
