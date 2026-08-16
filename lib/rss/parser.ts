import Parser from "rss-parser";

// Normalized item shape shared across every feed type (RSS 2.0 / Atom / RSS 1.0).
// See Architecture spec §3.2: `lib/rss` normalizes raw feed fields into this.
// The trailing fields are We Work Remotely-specific (its RSS carries region /
// country / state / skills / category / type / expires_at); other feeds leave
// them undefined.
export interface RssItem {
  externalId?: string;
  title: string;
  company?: string;
  url: string;
  description: string;
  publishedAt: Date;
  // WWR-specific listing metadata
  descriptionHtml?: string;
  region?: string;
  country?: string;
  state?: string;
  skills?: string[];
  category?: string;
  type?: string;
  expiresAt?: Date;
}

export interface ParsedFeed {
  title?: string;
  items: RssItem[];
}

// Atom exposes `id`/`author`, which the rss-parser typings don't declare. The
// WWR feed uses custom item elements that rss-parser only keeps when listed in
// `customFields`.
type RawItem = Parser.Item & {
  id?: string;
  author?: string;
  region?: string;
  country?: string;
  state?: string;
  skills?: string;
  category?: string;
  type?: string;
  expires_at?: string;
};

const parser = new Parser({
  customFields: {
    item: ["region", "country", "state", "skills", "category", "type", "expires_at"],
  },
});

function clean(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function parseDate(value: string | Date | null | undefined): Date | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

// Strip any residual HTML and collapse whitespace so the stored description is
// prompt-friendly (mirrors Upwork's stripHtml). HTML entities that rss-parser
// leaves undecoded are also normalized.
function plainText(value: string): string {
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

function parseSkills(value: string | undefined): string[] | undefined {
  const cleaned = value?.trim();
  if (!cleaned) return undefined;
  const skills = cleaned
    .split(",")
    .map((skill) => skill.trim())
    .filter(Boolean);
  return skills.length > 0 ? skills : undefined;
}

// The WWR feed carries these elements; their presence marks a WWR item so the
// parser can populate the WWR-specific fields without touching other feeds.
function isWwrItem(item: RawItem): boolean {
  return (
    item.region !== undefined ||
    item.country !== undefined ||
    item.state !== undefined ||
    item.skills !== undefined ||
    item.category !== undefined ||
    item.type !== undefined ||
    item.expires_at !== undefined
  );
}

export async function parseFeedXml(xml: string): Promise<ParsedFeed> {
  const feed = await parser.parseString(xml);

  const items: RssItem[] = feed.items
    .map((raw): RssItem | null => {
      const item = raw as RawItem;
      const title = clean(item.title);
      const url = clean(item.link);
      if (!title || !url) return null;

      const externalId = clean(item.guid) ?? clean(item.id);
      const company = clean(item.creator) ?? clean(item.author);
      // pubDate covers both RSS (RFC 822) and Atom (rss-parser normalizes Atom
      // published/updated into pubDate as an ISO string). isoDate is the fallback.
      const publishedAt =
        parseDate(item.pubDate) ?? parseDate(item.isoDate) ?? new Date();

      const base: RssItem = {
        externalId,
        title,
        company,
        url,
        description:
          clean(item.contentSnippet) ?? clean(item.content) ?? clean(item.summary) ?? "",
        publishedAt,
      };

      if (isWwrItem(item)) {
        base.description = plainText(
          clean(item.contentSnippet) ?? clean(item.content) ?? clean(item.summary) ?? ""
        );
        base.descriptionHtml = clean(item.content);
        base.region = clean(item.region);
        base.country = clean(item.country);
        base.state = clean(item.state);
        base.skills = parseSkills(item.skills);
        base.category = clean(item.category);
        base.type = clean(item.type);
        base.expiresAt = parseDate(item.expires_at);
      }

      return base;
    })
    .filter((item): item is RssItem => item !== null);

  return { title: feed.title, items };
}
