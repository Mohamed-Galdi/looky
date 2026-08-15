// Platform-specific filtering. Filtering answers "is this job eligible?" and
// is separate from Looky scoring ("how good is this job for me?"). Each
// platform has its own filter configuration — never a shared global one.

import type { BaaeedFilters, UpworkFilters } from "./types";

export interface FilterableJob {
  title: string;
  description: string;
  jobType?: string | null;
  budget?: number | null;
  budgetMax?: number | null;
  skills?: unknown;
  clientRating?: number | null;
  clientPaymentVerified?: boolean | null;
}

export interface FilterResult {
  eligible: boolean;
  reason: "filter" | null;
}

function splitList(value: string): string[] {
  return value
    .split(/[\n,;]/)
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
}

function budgetFor(job: FilterableJob): number | null {
  return job.budgetMax ?? job.budget ?? null;
}

export function filterUpworkJob(job: FilterableJob, filters: UpworkFilters): FilterResult {
  const haystack = `${job.title} ${job.description}`.toLowerCase();

  const keywords = splitList(filters.keywords);
  if (keywords.length > 0) {
    const hits = keywords.filter((keyword) => haystack.includes(keyword));
    const matched = filters.keywordsMode === "all" ? hits.length === keywords.length : hits.length > 0;
    if (!matched) return { eligible: false, reason: "filter" };
  }

  const excluded = splitList(filters.excludedKeywords);
  if (excluded.some((keyword) => haystack.includes(keyword))) {
    return { eligible: false, reason: "filter" };
  }

  if (filters.jobType && job.jobType && job.jobType.toLowerCase() !== filters.jobType.toLowerCase()) {
    return { eligible: false, reason: "filter" };
  }

  if (filters.excludeCommissionOnly && job.jobType && job.jobType.toLowerCase().includes("commission")) {
    return { eligible: false, reason: "filter" };
  }

  if (filters.minBudget > 0) {
    const budget = budgetFor(job);
    if (typeof budget === "number" && budget < filters.minBudget) {
      return { eligible: false, reason: "filter" };
    }
  }

  const skills = splitList(filters.skills);
  if (skills.length > 0 && Array.isArray(job.skills) && job.skills.length > 0) {
    const jobSkills = job.skills.map((skill) => String(skill).toLowerCase());
    const overlap = jobSkills.some((skill) => skills.some((wanted) => skill.includes(wanted) || wanted.includes(skill)));
    if (!overlap) return { eligible: false, reason: "filter" };
  }

  if (filters.minClientRating > 0 && typeof job.clientRating === "number" && job.clientRating < filters.minClientRating) {
    return { eligible: false, reason: "filter" };
  }

  if (filters.paymentVerifiedOnly && job.clientPaymentVerified === false) {
    return { eligible: false, reason: "filter" };
  }

  return { eligible: true, reason: null };
}

export function filterBaaeedJob(job: FilterableJob, filters: BaaeedFilters): FilterResult {
  const haystack = `${job.title} ${job.description}`.toLowerCase();

  const excluded = splitList(filters.excludedKeywords);
  if (excluded.some((keyword) => haystack.includes(keyword))) {
    return { eligible: false, reason: "filter" };
  }

  return { eligible: true, reason: null };
}
