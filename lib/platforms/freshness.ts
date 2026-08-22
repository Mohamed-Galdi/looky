import type { PlatformSlug } from "./types";

// Per-platform recency ceilings (in hours). Upwork moves fastest — hundreds of
// posts per hour — so its default is tight; RSS/API platforms keep listings
// relevant for roughly a week. Each ceiling is overridable via env.
const DEFAULTS: Record<PlatformSlug, number> = {
  upwork: 24,
  baaeed: 24 * 7,
  wwr: 24 * 7,
  remotive: 24 * 7,
  remoteok: 24 * 7,
  himalayas: 24 * 7,
  mostaql: 24,
};

const ENV_KEYS: Record<PlatformSlug, string> = {
  upwork: "UPWORK_MAX_AGE_HOURS",
  baaeed: "BAAEED_MAX_AGE_HOURS",
  wwr: "WWR_MAX_AGE_HOURS",
  remotive: "REMOTIVE_MAX_AGE_HOURS",
  remoteok: "REMOTEOK_MAX_AGE_HOURS",
  himalayas: "HIMALAYAS_MAX_AGE_HOURS",
  mostaql: "MOSTAQL_MAX_AGE_HOURS",
};

export function maxAgeHoursFor(platform: PlatformSlug): number {
  const fallback = DEFAULTS[platform];
  const raw = Number(process.env[ENV_KEYS[platform]] ?? fallback);
  return Number.isFinite(raw) && raw > 0 ? raw : fallback;
}

export function freshestAllowedAtFor(platform: PlatformSlug): Date {
  return new Date(Date.now() - maxAgeHoursFor(platform) * 60 * 60 * 1000);
}
