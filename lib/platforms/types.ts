// Platform abstraction (platform-based architecture). Each platform has its own
// fetch → normalize → filter → score → store pipeline. The shared core (AI,
// Telegram, stats) keys off the `PlatformSlug` discriminator.

export type PlatformSlug = "upwork" | "baaeed" | "wwr" | "remotive" | "remoteok" | "himalayas" | "mostaql";

export const PLATFORMS: PlatformSlug[] = ["upwork", "baaeed", "wwr", "remotive", "remoteok", "himalayas", "mostaql"];

export function isPlatformSlug(value: string | undefined | null): value is PlatformSlug {
  return (
    value === "upwork" ||
    value === "baaeed" ||
    value === "wwr" ||
    value === "remotive" ||
    value === "remoteok" ||
    value === "himalayas"
    || value === "mostaql"
  );
}

// Upwork filter shape. `keywords` doubles as the search query for the Upwork API
// and as a post-filter on fetched jobs. Exclusions are handled by negative-weight
// scoring rules instead of an excludedKeywords list.
export interface UpworkFilters {
  keywords: string;
  keywordsMode: "any" | "all";
  jobType: string; // "" (any) | "hourly" | "fixed" | "commission"
  minBudget: number; // 0 = disabled
  skills: string; // comma/newline separated
  minClientRating: number; // 0 = disabled
  paymentVerifiedOnly: boolean;
  excludeCommissionOnly: boolean;
}

export const DEFAULT_UPWORK_FILTERS: UpworkFilters = {
  keywords: "",
  keywordsMode: "any",
  jobType: "",
  minBudget: 0,
  skills: "",
  minClientRating: 0,
  paymentVerifiedOnly: false,
  excludeCommissionOnly: true,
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
    keywordsMode: raw.keywordsMode === "all" ? "all" : "any",
    jobType: asString(raw.jobType, DEFAULT_UPWORK_FILTERS.jobType),
    minBudget: asNumber(raw.minBudget, DEFAULT_UPWORK_FILTERS.minBudget),
    skills: asString(raw.skills, DEFAULT_UPWORK_FILTERS.skills),
    minClientRating: asNumber(raw.minClientRating, DEFAULT_UPWORK_FILTERS.minClientRating),
    paymentVerifiedOnly: asBoolean(raw.paymentVerifiedOnly, DEFAULT_UPWORK_FILTERS.paymentVerifiedOnly),
    excludeCommissionOnly: asBoolean(raw.excludeCommissionOnly, DEFAULT_UPWORK_FILTERS.excludeCommissionOnly),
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
  wwrKeywordThreshold?: number | null;
  wwrTelegramThreshold?: number | null;
  remotiveKeywordThreshold?: number | null;
  remotiveTelegramThreshold?: number | null;
  remoteokKeywordThreshold?: number | null;
  remoteokTelegramThreshold?: number | null;
  himalayasKeywordThreshold?: number | null;
  himalayasTelegramThreshold?: number | null;
  mostaqlKeywordThreshold?: number | null;
  mostaqlTelegramThreshold?: number | null;
}

export function keywordThresholdFor(settings: ThresholdsLike | null, platform: PlatformSlug): number {
  if (platform === "upwork") {
    return settings?.upworkKeywordThreshold ?? DEFAULT_KEYWORD_THRESHOLD;
  }
  if (platform === "wwr") {
    return settings?.wwrKeywordThreshold ?? DEFAULT_KEYWORD_THRESHOLD;
  }
  if (platform === "remotive") {
    return settings?.remotiveKeywordThreshold ?? DEFAULT_KEYWORD_THRESHOLD;
  }
  if (platform === "remoteok") {
    return settings?.remoteokKeywordThreshold ?? DEFAULT_KEYWORD_THRESHOLD;
  }
  if (platform === "himalayas") {
    return settings?.himalayasKeywordThreshold ?? DEFAULT_KEYWORD_THRESHOLD;
  }
  if (platform === "mostaql") {
    return settings?.mostaqlKeywordThreshold ?? DEFAULT_KEYWORD_THRESHOLD;
  }
  return settings?.baaeedKeywordThreshold ?? DEFAULT_KEYWORD_THRESHOLD;
}

export function telegramThresholdFor(settings: ThresholdsLike | null, platform: PlatformSlug): number {
  if (platform === "upwork") {
    return settings?.upworkTelegramThreshold ?? DEFAULT_TELEGRAM_THRESHOLD;
  }
  if (platform === "wwr") {
    return settings?.wwrTelegramThreshold ?? DEFAULT_TELEGRAM_THRESHOLD;
  }
  if (platform === "remotive") {
    return settings?.remotiveTelegramThreshold ?? DEFAULT_TELEGRAM_THRESHOLD;
  }
  if (platform === "remoteok") {
    return settings?.remoteokTelegramThreshold ?? DEFAULT_TELEGRAM_THRESHOLD;
  }
  if (platform === "himalayas") {
    return settings?.himalayasTelegramThreshold ?? DEFAULT_TELEGRAM_THRESHOLD;
  }
  if (platform === "mostaql") {
    return settings?.mostaqlTelegramThreshold ?? DEFAULT_TELEGRAM_THRESHOLD;
  }
  return settings?.baaeedTelegramThreshold ?? DEFAULT_TELEGRAM_THRESHOLD;
}
