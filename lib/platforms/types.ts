// Platform abstraction (platform-based architecture). Each platform has its own
// fetch → normalize → filter → score → store pipeline. The shared core
// (Telegram notify, proposal generation, stats) keys off the `PlatformSlug`
// discriminator.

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

export const DEFAULT_THRESHOLD = 30;

// Pipeline v2 has a single notify threshold per platform: a newly stored job
// whose keywordScore reaches it pings Telegram immediately. Below-threshold
// jobs are stored IGNORED. (The old keyword/telegram pair existed only because
// notifications were keyed on a separate AI score.)
export interface ThresholdsLike {
  baaeedThreshold?: number | null;
  wwrThreshold?: number | null;
  remotiveThreshold?: number | null;
  remoteokThreshold?: number | null;
  himalayasThreshold?: number | null;
  mostaqlThreshold?: number | null;
}

export function thresholdFor(settings: ThresholdsLike | null, platform: PlatformSlug): number {
  if (platform === "wwr") {
    return settings?.wwrThreshold ?? DEFAULT_THRESHOLD;
  }
  if (platform === "remotive") {
    return settings?.remotiveThreshold ?? DEFAULT_THRESHOLD;
  }
  if (platform === "remoteok") {
    return settings?.remoteokThreshold ?? DEFAULT_THRESHOLD;
  }
  if (platform === "himalayas") {
    return settings?.himalayasThreshold ?? DEFAULT_THRESHOLD;
  }
  if (platform === "mostaql") {
    return settings?.mostaqlThreshold ?? DEFAULT_THRESHOLD;
  }
  return settings?.baaeedThreshold ?? DEFAULT_THRESHOLD;
}
