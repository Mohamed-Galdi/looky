// Remotive API fetcher — single consolidated request to the public endpoint.
// Rate limit: max 4 requests/day, 2 req/min. The cron route enforces a minimum
// 6-hour gap between fetches via Settings.remotiveLastFetchedAt.

export interface RemotiveJobItem {
  externalId: string;
  title: string;
  companyName: string | null;
  url: string;
  companyLogo: string | null;
  category: string | null;
  jobType: string | null;
  salary: string | null;
  candidateRequiredLocation: string | null;
  description: string;       // HTML-stripped plain text
  descriptionHtml: string;   // original HTML
  publishedAt: Date;
}

const API_URL = "https://remotive.com/api/remote-jobs";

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

interface RawRemotiveJob {
  id: number;
  url: string;
  title: string;
  company_name: string | null;
  company_logo: string | null;
  category: string | null;
  job_type: string | null;
  salary: string | null;
  candidate_required_location: string | null;
  description: string;
  publication_date: string;
}

export async function fetchRemotiveJobs(): Promise<RemotiveJobItem[]> {
  const res = await fetch(API_URL, {
    headers: { "User-Agent": "Looky/0.1 (job-tracker)" },
    signal: AbortSignal.timeout(30_000),
  });

  if (!res.ok) {
    throw new Error(`Remotive API returned ${res.status}: ${await res.text().catch(() => "")}`);
  }

  const data = await res.json() as { jobs?: RawRemotiveJob[] };
  const raw = Array.isArray(data.jobs) ? data.jobs : [];

  return raw.map((job) => ({
    externalId: String(job.id),
    title: (job.title ?? "").trim(),
    companyName: job.company_name?.trim() || null,
    url: (job.url ?? "").trim(),
    companyLogo: job.company_logo?.trim() || null,
    category: job.category?.trim() || null,
    jobType: job.job_type?.trim() || null,
    salary: job.salary?.trim() || null,
    candidateRequiredLocation: job.candidate_required_location?.trim() || null,
    description: stripHtml(job.description ?? ""),
    descriptionHtml: job.description ?? "",
    publishedAt: new Date(job.publication_date),
  }));
}

// Minimum interval between API calls (6 hours = 4 requests/day).
export const REMOTIVE_MIN_INTERVAL_MS = 6 * 60 * 60 * 1000;
