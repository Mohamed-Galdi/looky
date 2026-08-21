// Remote OK API fetcher — single consolidated request to the public endpoint
// (https://remoteok.com/api). No auth and no documented rate limit, but their
// terms require a descriptive User-Agent and a follow-link back to the source,
// so the UA identifies Looky explicitly. Response rows are sorted newest-first;
// the FIRST element is not a job but an API legal-notice object (no id) and
// must be filtered out.

export interface RemoteOkJobItem {
  externalId: string;
  title: string;
  companyName: string | null;
  url: string;
  applyUrl: string | null;
  companyLogo: string | null;
  location: string | null;
  tags: string[];
  salaryMin: number | null;
  salaryMax: number | null;
  description: string;       // HTML-stripped plain text
  descriptionHtml: string;   // original HTML
  publishedAt: Date;
}

const API_URL = "https://remoteok.com/api";

// Strip HTML tags and decode common entities — same approach as the RSS parser's
// plainText() but lives here to keep the fetcher self-contained.
function stripHtml(html: string): string {
  return html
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

// Company names arrive HTML-encoded ("H&amp;M") without surrounding markup.
function decodeText(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .trim();
}

function isValidUrl(url: string): boolean {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

interface RawRemoteOkJob {
  slug?: string | null;
  id?: string | number | null;
  position?: string | null;
  company?: string | null;
  company_logo?: string | null;
  logo?: string | null;
  location?: string | null;
  tags?: unknown;
  description?: string | null;
  url?: string | null;
  apply_url?: string | null;
  salary_min?: number | null;
  salary_max?: number | null;
  date?: string | null;
  epoch?: number | null;
}

export async function fetchRemoteOkJobs(): Promise<RemoteOkJobItem[]> {
  const res = await fetch(API_URL, {
    headers: { "User-Agent": "Looky/0.1 (job-tracker)" },
    signal: AbortSignal.timeout(30_000),
  });

  if (!res.ok) {
    throw new Error(`Remote OK API returned ${res.status}: ${await res.text().catch(() => "")}`);
  }

  const raw = (await res.json()) as RawRemoteOkJob[];
  if (!Array.isArray(raw)) return [];

  // Row 0 is the legal notice; anything missing id/title/date/url can't be
  // stored or deduped anyway, so drop it here instead of in the pipeline.
  return raw
    .filter((job) => job.id !== undefined && job.id !== null && !!job.position)
    .map((job) => normalizeRemoteOkJob(job))
    .filter((item): item is RemoteOkJobItem => item !== null);
}

function normalizeRemoteOkJob(job: RawRemoteOkJob): RemoteOkJobItem | null {
  const title = (job.position ?? "").trim();
  const url = (job.url ?? job.apply_url ?? "").trim();
  const publishedAt = parsePublishedAt(job);
  if (!title || !url || !isValidUrl(url) || !publishedAt) return null;

  const applyUrl = (job.apply_url ?? "").trim();
  const tags = Array.isArray(job.tags)
    ? job.tags.filter((tag): tag is string => typeof tag === "string" && tag.trim().length > 0).map((tag) => tag.trim())
    : [];

  return {
    externalId: String(job.id),
    title,
    companyName: job.company ? decodeText(job.company) || null : null,
    url,
    applyUrl: applyUrl && applyUrl !== url ? applyUrl : null,
    companyLogo: (job.company_logo ?? job.logo ?? "").trim() || null,
    location: (job.location ?? "").trim() || null,
    tags,
    salaryMin:
      typeof job.salary_min === "number" && Number.isFinite(job.salary_min) && job.salary_min > 0
        ? job.salary_min
        : null,
    salaryMax:
      typeof job.salary_max === "number" && Number.isFinite(job.salary_max) && job.salary_max > 0
        ? job.salary_max
        : null,
    description: stripHtml(job.description ?? ""),
    descriptionHtml: job.description ?? "",
    publishedAt,
  };
}

// `epoch` (unix seconds) is authoritative; `date` is the ISO fallback.
// Defensive parse — an invalid value becomes null so the row gets dropped.
function parsePublishedAt(raw: RawRemoteOkJob): Date | null {
  if (typeof raw.epoch === "number" && Number.isFinite(raw.epoch) && raw.epoch > 0) {
    const fromEpoch = new Date(raw.epoch * 1000);
    if (!Number.isNaN(fromEpoch.getTime())) return fromEpoch;
  }
  if (typeof raw.date === "string" && raw.date.trim()) {
    const fromDate = new Date(raw.date);
    if (!Number.isNaN(fromDate.getTime())) return fromDate;
  }
  return null;
}
