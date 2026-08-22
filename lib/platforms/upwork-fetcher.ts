// Upwork fetcher — Vibeworker Upwork Jobs API through Apify. The actor is run
// synchronously (run-sync-get-dataset-items) and returns the jobs directly as a
// JSON array. Records are normalized and validated here: the only guarantee is
// that every returned job is a genuine Upwork listing (the API has been
// observed returning off-platform URLs, e.g. freelancer.com).

const DEFAULT_KEYWORDS = "web development";
// Keep within the approximately 100 results/day Vibeworker quota at the
// hourly cron (24 checks x 4 = 96/day). Four results gives the freshness gate
// more candidates while the provider still sorts the response newest-first.
const DEFAULT_LIMIT = 4;
const DEFAULT_MAX_AGE_HOURS = 24;
const DEFAULT_ENDPOINT =
  "https://api.apify.com/v2/actors/vibeworker~upwork-jobs-api/run-sync-get-dataset-items";

export interface UpworkApiRecord {
  id?: string | number;
  title?: string;
  category?: string;
  jobType?: string;
  budget?: number | string | null;
  budgetMax?: number | string | null;
  experienceLevel?: string;
  duration?: string;
  connects?: number | string | null;
  hoursPerWeek?: string;
  skills?: unknown;
  clientLocation?: string;
  clientPaymentVerified?: boolean | string;
  clientTotalSpent?: string;
  clientHireRate?: string;
  clientRating?: number | string | null;
  clientAvgRate?: number | string | null;
  description?: string;
  upworkUrl?: string;
  scores?: unknown;
  postedAt?: string | null;
  receivedAt?: string | null;
}

export interface NormalizedUpworkJob {
  externalId: string;
  title: string;
  category: string | null;
  jobType: string | null;
  budget: number | null;
  budgetMax: number | null;
  experienceLevel: string | null;
  duration: string | null;
  connects: number | null;
  hoursPerWeek: string | null;
  skills: string[] | null;
  clientLocation: string | null;
  clientPaymentVerified: boolean | null;
  clientTotalSpent: string | null;
  clientHireRate: string | null;
  clientRating: number | null;
  clientAvgRate: number | null;
  description: string;
  upworkUrl: string;
  scores: unknown | null;
  postedAt: Date | null;
  receivedAt: Date | null;
}

// Only accept URLs that genuinely point at upwork.com — never blindly trust the
// record. This is what stops a freelancer.com result from being stored.
export function isUpworkUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "upwork.com" || host.endsWith(".upwork.com");
  } catch {
    return false;
  }
}

function optStr(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const cleaned = value.replace(/[^0-9.\-]/g, "");
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function toInt(value: unknown): number | null {
  const n = toNumber(value);
  return n === null ? null : Math.round(n);
}

function toBool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const lowered = value.trim().toLowerCase();
    if (lowered === "true" || lowered === "yes") return true;
    if (lowered === "false" || lowered === "no") return false;
  }
  return null;
}

function toSkills(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const skills = value
    .map((skill) => {
      if (typeof skill === "string") return skill.trim();
      if (skill && typeof skill === "object") {
        const rec = skill as Record<string, unknown>;
        const name = rec.name ?? rec.skill;
        return typeof name === "string" ? name.trim() : "";
      }
      return "";
    })
    .filter(Boolean);
  return skills.length > 0 ? skills : null;
}

function toDate(value: unknown): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Strip HTML tags and collapse whitespace so the description is prompt-friendly.
export function stripHtml(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeUpworkRecord(record: UpworkApiRecord): NormalizedUpworkJob | null {
  const externalId = String(record.id ?? "").trim();
  const title = record.title?.trim();
  const upworkUrl = record.upworkUrl?.trim();

  if (!externalId || !title) return null;
  if (!upworkUrl || !isUpworkUrl(upworkUrl)) return null;

  return {
    externalId,
    title,
    category: optStr(record.category),
    jobType: optStr(record.jobType),
    budget: toNumber(record.budget),
    budgetMax: toNumber(record.budgetMax),
    experienceLevel: optStr(record.experienceLevel),
    duration: optStr(record.duration),
    connects: toInt(record.connects),
    hoursPerWeek: optStr(record.hoursPerWeek),
    skills: toSkills(record.skills),
    clientLocation: optStr(record.clientLocation),
    clientPaymentVerified: toBool(record.clientPaymentVerified),
    clientTotalSpent: optStr(record.clientTotalSpent),
    clientHireRate: optStr(record.clientHireRate),
    clientRating: toNumber(record.clientRating),
    clientAvgRate: toNumber(record.clientAvgRate),
    description: stripHtml(record.description ?? ""),
    upworkUrl,
    scores: isObject(record.scores) ? record.scores : null,
    postedAt: toDate(record.postedAt),
    receivedAt: toDate(record.receivedAt),
  };
}

export interface FetchUpworkJobsOptions {
  apiKey: string;
  token: string;
  endpoint?: string;
  keywords?: string;
  limit?: number;
  maxAgeHours?: number;
}

function isFreshUpworkJob(job: NormalizedUpworkJob, now: Date, maxAgeHours: number): boolean {
  // postedAt is authoritative; receivedAt (actor scrape time) is the fallback so
  // records missing a publish date aren't discarded wholesale.
  const reference = job.postedAt ?? job.receivedAt;
  if (!reference) return false;

  const ageMs = now.getTime() - reference.getTime();
  return ageMs >= 0 && ageMs <= maxAgeHours * 60 * 60 * 1000;
}

// Runs the Apify actor synchronously and returns the normalized, URL-validated
// jobs. Records without a valid upwork.com URL (or without id/title) are
// silently dropped rather than stored.
export async function fetchUpworkJobs(
  options: FetchUpworkJobsOptions
): Promise<NormalizedUpworkJob[]> {
  if (!options.apiKey || !options.token) {
    throw new Error(
      "Upwork API not configured: set APIFY_API_TOKEN and VIBEWORKER_API_KEY in the environment."
    );
  }

  const endpoint = options.endpoint?.trim() || DEFAULT_ENDPOINT;
  const url = new URL(endpoint);
  url.searchParams.set("token", options.token);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000); // actor runs can take a while

  try {
    const response = await fetch(url.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        apiKey: options.apiKey,
        keywords: options.keywords?.trim() || DEFAULT_KEYWORDS,
        sort: "newest",
        limit: options.limit ?? DEFAULT_LIMIT,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Upwork API returned HTTP ${response.status} ${response.statusText}`);
    }

    const payload: unknown = await response.json();
    // The sync endpoint returns an array; tolerate a couple of wrapper shapes.
    const raw: unknown[] = Array.isArray(payload)
      ? payload
      : isObject(payload) && Array.isArray(payload.data)
        ? payload.data
        : isObject(payload) && Array.isArray(payload.items)
          ? payload.items
          : [];

    const jobs: NormalizedUpworkJob[] = [];
    for (const record of raw) {
      if (!isObject(record)) continue;
      const job = normalizeUpworkRecord(record as UpworkApiRecord);
      if (job) jobs.push(job);
    }

    const maxAgeHours = options.maxAgeHours ?? DEFAULT_MAX_AGE_HOURS;
    const now = new Date();
    return jobs
      .filter((job) => isFreshUpworkJob(job, now, maxAgeHours))
      .sort((left, right) => right.postedAt!.getTime() - left.postedAt!.getTime());
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Upwork API request timed out");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
