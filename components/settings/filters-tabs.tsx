"use client";

import { useState } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { PlatformSlug } from "@/lib/platforms/types";
import {
  FiltersManager,
  type UpworkFiltersForm,
  type BaaeedFiltersForm,
} from "@/components/settings/filters-manager";

export interface FiltersTabsProps {
  upwork: UpworkFiltersForm;
  baaeed: BaaeedFiltersForm;
}

export function FiltersTabs({ upwork, baaeed }: FiltersTabsProps) {
  const [platform, setPlatform] = useState<PlatformSlug>("upwork");

  return (
    <div className="space-y-6">
      <Tabs value={platform} onValueChange={(v) => setPlatform(v as PlatformSlug)}>
        <TabsList variant="line">
          <TabsTrigger value="upwork">Upwork</TabsTrigger>
          <TabsTrigger value="baaeed">Baaeed</TabsTrigger>
        </TabsList>
      </Tabs>

      {platform === "upwork" ? (
        <FiltersManager platform="upwork" initial={upwork} />
      ) : (
        <FiltersManager platform="baaeed" initial={baaeed} />
      )}
    </div>
  );
}
