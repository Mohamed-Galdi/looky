// Mostaql has no supported API, so this adapter consumes its public HTML pages.
// Keep the request count bounded: one filtered listing page, then detail pages
// only for projects that are not already stored by the caller.

export interface MostaqlProjectSummary {
  externalId: string;
  title: string;
  url: string;
  company: string | null;
  publishedAt: Date;
  bidCount: number | null;
}

export interface MostaqlJobItem extends MostaqlProjectSummary {
  description: string;
  descriptionHtml: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  deliveryDays: number | null;
  skills: string[];
  category: string | null;
  status: string | null;
}

const LIST_URL = "https://mostaql.com/projects?category=development%2Csupport&sort=latest";
const HOST = "mostaql.com";
const USER_AGENT = "Looky/1.0 (job discovery assistant)";
const REQUEST_TIMEOUT_MS = 30_000;
const DETAIL_DELAY_MS = 250;
const MAX_PROJECTS = 20;

function decodeHtml(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)));
}

function stripHtml(value: string): string {
  return decodeHtml(value.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ""))
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function projectId(url: string): string | null {
  const match = url.match(/\/project\/(\d+)(?:-|$)/i);
  return match?.[1] ?? null;
}

function absoluteUrl(value: string): string | null {
  try {
    const url = new URL(value, "https://mostaql.com");
    if (url.hostname !== HOST && !url.hostname.endsWith(`.${HOST}`)) return null;
    return url.origin + url.pathname;
  } catch {
    return null;
  }
}

function parseDate(value: string | null): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function parseNumber(value: string | null): number | null {
  if (!value) return null;
  const match = value.replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  if (!match) return null;
  const number = Number(match[0]);
  return Number.isFinite(number) ? number : null;
}

function parseBidCount(value: string): number | null {
  const number = parseNumber(value);
  return number === null ? null : Math.trunc(number);
}

async function fetchHtml(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Mostaql returned ${response.status} for ${url}`);
  return response.text();
}

export function parseMostaqlListingHtml(html: string): MostaqlProjectSummary[] {
  const summaries: MostaqlProjectSummary[] = [];
  const rowPattern = /<tr[^>]*class=["'][^"']*project-row[^"']*["'][^>]*>[\s\S]*?<\/tr>/gi;

  for (const row of html.match(rowPattern) ?? []) {
    const linkMatch = row.match(/<h2[\s\S]*?<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const url = linkMatch ? absoluteUrl(linkMatch[1]) : null;
    const externalId = url ? projectId(url) : null;
    const title = linkMatch ? stripHtml(linkMatch[2]) : "";
    const timeMatch = row.match(/<time[^>]*datetime=["']([^"']+)["']/i);
    const publishedAt = parseDate(timeMatch?.[1] ?? null);
    const companyMatch = row.match(/<li[^>]*>\s*(?:<i[^>]*>[\s\S]*?<\/i>)?\s*(?:<bdi>)?([^<]+)(?:<\/bdi>)?/i);
    const bidMatch = row.match(/<li[^>]*>\s*(?:<span[^>]*>[\s\S]*?<\/span>)?\s*([^<]*\d[^<]*)<\/li>/i);

    if (!externalId || !url || !title || !publishedAt) continue;
    summaries.push({
      externalId,
      title,
      url,
      company: companyMatch ? stripHtml(companyMatch[1]) || null : null,
      publishedAt,
      bidCount: bidMatch ? parseBidCount(stripHtml(bidMatch[1])) : null,
    });
  }

  const unique = new Map<string, MostaqlProjectSummary>();
  for (const item of summaries) unique.set(item.externalId, item);
  return [...unique.values()]
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
    .slice(0, MAX_PROJECTS);
}

function jsonLd(html: string): Record<string, unknown> | null {
  const match = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!match) return null;
  try {
    let parsed: unknown;
    try {
      parsed = JSON.parse(match[1].trim()) as unknown;
    } catch {
      parsed = JSON.parse(decodeHtml(match[1].trim())) as unknown;
    }
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function parseBudget(value: unknown): [number | null, number | null] {
  if (typeof value !== "string") return [null, null];
  const numbers = [...value.matchAll(/\d+(?:\.\d+)?/g)].map((match) => Number(match[0])).filter(Number.isFinite);
  return [numbers[0] ?? null, numbers[1] ?? numbers[0] ?? null];
}

function parseSkills(value: unknown): string[] {
  return typeof value === "string"
    ? value.split(/[،,]/).map((skill) => skill.trim()).filter(Boolean)
    : [];
}

function extractLdString(html: string, key: string): string | null {
  const match = html.match(new RegExp(`"${key}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`, "i"));
  if (!match) return null;
  try {
    return JSON.parse(`"${match[1]}"`);
  } catch {
    return decodeHtml(match[1]);
  }
}

function extractLdNumber(html: string, key: string): number | null {
  const match = html.match(new RegExp(`"${key}"\\s*:\\s*(?:"([\\d.]+)"|([\\d.]+))`, "i"));
  const value = match?.[1] ?? match?.[2];
  return value ? parseNumber(value) : null;
}

export function parseMostaqlDetailHtml(html: string, summary: MostaqlProjectSummary): MostaqlJobItem {
  const data = jsonLd(html);
  const descriptionMatch = html.match(/<meta[^>]+(?:itemprop|name)=["']description["'][^>]+content=["']([\s\S]*?)["'][^>]*>/i);
  const description = typeof data?.description === "string"
    ? stripHtml(data.description)
    : stripHtml(extractLdString(html, "description") ?? (descriptionMatch?.[1] ?? ""));
  const baseSalary = data?.baseSalary && typeof data.baseSalary === "object" ? data.baseSalary as Record<string, unknown> : null;
  const salaryValue = typeof baseSalary?.value === "number" || typeof baseSalary?.value === "string"
    ? baseSalary.value : extractLdNumber(html, "value");
  const [budgetMin, budgetMax] = parseBudget(typeof data?.price === "string" ? data.price : null);
  const finalBudgetMin = budgetMin ?? (salaryValue !== null ? Number(salaryValue) : null);
  const finalBudgetMax = budgetMax ?? (salaryValue !== null ? Number(salaryValue) : null);
  const skills = parseSkills(typeof data?.skills === "string" ? data.skills : extractLdString(html, "skills"));
  const deliveryDays = parseNumber(typeof data?.workHours === "string" ? data.workHours : null) ?? extractLdNumber(html, "workHours");
  const category = typeof data?.occupationalCategory === "string" ? data.occupationalCategory.trim() : extractLdString(html, "occupationalCategory");

  if (!description) throw new Error(`Mostaql project ${summary.externalId} has no description`);
  return {
    ...summary,
    description,
    descriptionHtml: null,
    budgetMin: finalBudgetMin,
    budgetMax: finalBudgetMax,
    deliveryDays,
    skills,
    category,
    status: "open",
  };
}

export async function fetchMostaqlSummaries(): Promise<MostaqlProjectSummary[]> {
  return parseMostaqlListingHtml(await fetchHtml(LIST_URL));
}

export async function fetchMostaqlJob(summary: MostaqlProjectSummary): Promise<MostaqlJobItem> {
  const item = parseMostaqlDetailHtml(await fetchHtml(summary.url), summary);
  await new Promise((resolve) => setTimeout(resolve, DETAIL_DELAY_MS));
  return item;
}
