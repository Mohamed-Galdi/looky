// Himalayas public Remote Jobs API. The API is backend-only, paginated with a
// maximum of 20 records, and may return older listings in the feed.

export interface HimalayasJobItem {
  externalId: string;
  title: string;
  excerpt: string | null;
  companyName: string | null;
  companySlug: string | null;
  companyLogo: string | null;
  url: string;
  applicationLink: string | null;
  employmentType: string | null;
  locationRestrictions: string[];
  timezoneRestriction: string[];
  category: string[];
  parentCategories: string[];
  minSalary: number | null;
  maxSalary: number | null;
  salaryPeriod: string | null;
  currency: string | null;
  description: string;
  descriptionHtml: string;
  publishedAt: Date;
  expiresAt: Date | null;
}

const API_URL = "https://himalayas.app/jobs/api";

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const result = value.trim();
  return result || null;
}

function list(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item) => typeof item === "string" || typeof item === "number").map((item) => String(item).trim()).filter(Boolean)
    : [];
}

function date(value: unknown): Date | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const parsed = new Date(typeof value === "number" ? value * 1000 : value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function number(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ").trim();
}

interface RawJob { [key: string]: unknown }

export function normalizeHimalayasJob(raw: RawJob): HimalayasJobItem | null {
  const externalId = text(raw.guid);
  const title = text(raw.title);
  const publishedAt = date(raw.pubDate);
  const url = text(raw.applicationLink) || `https://himalayas.app/jobs/${externalId ?? ""}`;
  const html = text(raw.description) ?? "";
  if (!externalId || !title || !publishedAt || !url) return null;
  return {
    externalId, title, excerpt: text(raw.excerpt), companyName: text(raw.companyName),
    companySlug: text(raw.companySlug), companyLogo: text(raw.companyLogo), url,
    applicationLink: text(raw.applicationLink), employmentType: text(raw.employmentType),
    locationRestrictions: list(raw.locationRestrictions), timezoneRestriction: list(raw.timezoneRestrictions),
    category: list(raw.categories), parentCategories: list(raw.parentCategories),
    minSalary: number(raw.minSalary), maxSalary: number(raw.maxSalary), salaryPeriod: text(raw.salaryPeriod), currency: text(raw.currency),
    description: stripHtml(html), descriptionHtml: html, publishedAt, expiresAt: date(raw.expiryDate),
  };
}

export async function fetchHimalayasJobs(): Promise<HimalayasJobItem[]> {
  const url = new URL(API_URL);
  url.searchParams.set("limit", "20");
  const response = await fetch(url, {
    headers: { "User-Agent": "Looky/1.0 (job discovery assistant)", Accept: "application/json" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Himalayas API returned ${response.status}: ${await response.text().catch(() => "")}`);
  const payload = await response.json() as { jobs?: RawJob[] } | RawJob[];
  const raw = Array.isArray(payload) ? payload : Array.isArray(payload.jobs) ? payload.jobs : [];
  return raw.map(normalizeHimalayasJob).filter((job): job is HimalayasJobItem => job !== null)
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
}
