// Platform abstraction (platform-based architecture). Each platform has its own
// fetch → normalize → filter → score → store pipeline. The shared core (AI,
// Telegram, stats) keys off the `PlatformSlug` discriminator.

export type PlatformSlug = "baaeed" | "wwr" | "remotive" | "remoteok" | "himalayas" | "mostaql";

export const PLATFORMS: PlatformSlug[] = ["baaeed", "wwr", "remotive", "remoteok", "himalayas", "mostaql"];

export function isPlatformSlug(value: string | undefined | null): value is PlatformSlug {
  return (
    value === "baaeed" ||
    value === "wwr" ||
    value === "remotive" ||
    value === "remoteok" ||
    value === "himalayas"
    || value === "mostaql"
  );
}

export const DEFAULT_KEYWORD_THRESHOLD = 30;
export const DEFAULT_TELEGRAM_THRESHOLD = 70;

// Per-platform thresholds. There is intentionally no global threshold shared by
// both platforms.
export interface ThresholdsLike {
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
