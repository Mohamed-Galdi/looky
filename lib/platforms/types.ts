// Platform abstraction (platform-based architecture). Each platform has its own
// fetch → normalize → filter → score → store pipeline. The shared core (AI,
// Telegram, stats) keys off the `PlatformSlug` discriminator.

export type PlatformSlug = "upwork" | "baaeed";

export const PLATFORMS: PlatformSlug[] = ["upwork", "baaeed"];

export function isPlatformSlug(value: string | undefined | null): value is PlatformSlug {
  return value === "upwork" || value === "baaeed";
}

// Base filter shape shared by both platforms. `keywords` doubles as the search
// query for the Upwork API and as a post-filter on fetched jobs.
export interface BaseFilters {
  keywords: string;
  excludedKeywords: string;
  keywordsMode: "any" | "all";
}

export interface UpworkFilters extends BaseFilters {
  jobType: string; // "" (any) | "hourly" | "fixed" | "commission"
  minBudget: number; // 0 = disabled
  skills: string; // comma/newline separated
  minClientRating: number; // 0 = disabled
  paymentVerifiedOnly: boolean;
  excludeCommissionOnly: boolean;
}

// Baaeed keeps its existing keyword-based rules; no extra fields needed.
export type BaaeedFilters = BaseFilters;

export const DEFAULT_UPWORK_FILTERS: UpworkFilters = {
  keywords: "",
  excludedKeywords: "",
  keywordsMode: "any",
  jobType: "",
  minBudget: 0,
  skills: "",
  minClientRating: 0,
  paymentVerifiedOnly: false,
  excludeCommissionOnly: true,
};

export const DEFAULT_BAAEED_FILTERS: BaaeedFilters = {
  keywords: "",
  excludedKeywords: "",
  keywordsMode: "any",
};

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function parseUpworkFilters(json: unknown): UpworkFilters {
  const raw = json && typeof json === "object" ? (json as Record<string, unknown>) : {};
  return {
    keywords: asString(raw.keywords, DEFAULT_UPWORK_FILTERS.keywords),
    excludedKeywords: asString(raw.excludedKeywords, DEFAULT_UPWORK_FILTERS.excludedKeywords),
    keywordsMode: raw.keywordsMode === "all" ? "all" : "any",
    jobType: asString(raw.jobType, DEFAULT_UPWORK_FILTERS.jobType),
    minBudget: asNumber(raw.minBudget, DEFAULT_UPWORK_FILTERS.minBudget),
    skills: asString(raw.skills, DEFAULT_UPWORK_FILTERS.skills),
    minClientRating: asNumber(raw.minClientRating, DEFAULT_UPWORK_FILTERS.minClientRating),
    paymentVerifiedOnly: asBoolean(raw.paymentVerifiedOnly, DEFAULT_UPWORK_FILTERS.paymentVerifiedOnly),
    excludeCommissionOnly: asBoolean(raw.excludeCommissionOnly, DEFAULT_UPWORK_FILTERS.excludeCommissionOnly),
  };
}

export function parseBaaeedFilters(json: unknown): BaaeedFilters {
  const raw = json && typeof json === "object" ? (json as Record<string, unknown>) : {};
  return {
    keywords: asString(raw.keywords, DEFAULT_BAAEED_FILTERS.keywords),
    excludedKeywords: asString(raw.excludedKeywords, DEFAULT_BAAEED_FILTERS.excludedKeywords),
    keywordsMode: raw.keywordsMode === "all" ? "all" : "any",
  };
}

export const DEFAULT_KEYWORD_THRESHOLD = 30;
export const DEFAULT_TELEGRAM_THRESHOLD = 70;

// Per-platform thresholds. There is intentionally no global threshold shared by
// both platforms.
export interface ThresholdsLike {
  upworkKeywordThreshold?: number | null;
  upworkTelegramThreshold?: number | null;
  baaeedKeywordThreshold?: number | null;
  baaeedTelegramThreshold?: number | null;
}

export function keywordThresholdFor(settings: ThresholdsLike | null, platform: PlatformSlug): number {
  if (platform === "upwork") {
    return settings?.upworkKeywordThreshold ?? DEFAULT_KEYWORD_THRESHOLD;
  }
  return settings?.baaeedKeywordThreshold ?? DEFAULT_KEYWORD_THRESHOLD;
}

export function telegramThresholdFor(settings: ThresholdsLike | null, platform: PlatformSlug): number {
  if (platform === "upwork") {
    return settings?.upworkTelegramThreshold ?? DEFAULT_TELEGRAM_THRESHOLD;
  }
  return settings?.baaeedTelegramThreshold ?? DEFAULT_TELEGRAM_THRESHOLD;
}
