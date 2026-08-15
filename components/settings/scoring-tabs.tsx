"use client";

import { useState } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { PlatformSlug } from "@/lib/platforms/types";
import {
  ScoringManager,
  type ScoringRuleRow,
} from "@/components/settings/scoring-manager";

export interface ScoringPlatformTabProps {
  upwork: { rules: ScoringRuleRow[]; keywordThreshold: number };
  baaeed: { rules: ScoringRuleRow[]; keywordThreshold: number };
}

export function ScoringPlatformTabs({ upwork, baaeed }: ScoringPlatformTabProps) {
  const [platform, setPlatform] = useState<PlatformSlug>("upwork");

  return (
    <div className="space-y-4">
      <Tabs value={platform} onValueChange={(v) => setPlatform(v as PlatformSlug)}>
        <TabsList variant="line">
          <TabsTrigger value="upwork">Upwork</TabsTrigger>
          <TabsTrigger value="baaeed">Baaeed</TabsTrigger>
        </TabsList>
      </Tabs>

      {platform === "upwork" ? (
        <ScoringManager platform="upwork" rules={upwork.rules} keywordThreshold={upwork.keywordThreshold} />
      ) : (
        <ScoringManager platform="baaeed" rules={baaeed.rules} keywordThreshold={baaeed.keywordThreshold} />
      )}
    </div>
  );
}
