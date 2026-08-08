// Pure, synchronous keyword scoring — no external calls (spec §6).
// Runs on every new job immediately after dedup.

export interface ScoreableJob {
  title: string;
  description: string;
}

export interface ScoringRuleLike {
  keyword: string;
  weight: number;
  enabled: boolean;
}

export function scoreJob(job: ScoreableJob, rules: ScoringRuleLike[]): number {
  const haystack = `${job.title} ${job.description}`.toLowerCase();
  let score = 0;

  for (const rule of rules) {
    if (!rule.enabled) continue;
    const keyword = rule.keyword.trim().toLowerCase();
    if (!keyword) continue;
    if (haystack.includes(keyword)) score += rule.weight;
  }

  return Math.max(score, 0);
}
