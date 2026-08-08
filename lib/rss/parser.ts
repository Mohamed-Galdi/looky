import Parser from "rss-parser";

// Normalized item shape shared across every feed type (RSS 2.0 / Atom / RSS 1.0).
// See Architecture spec §3.2: `lib/rss` normalizes raw feed fields into this.
export interface RssItem {
  externalId?: string;
  title: string;
  company?: string;
  url: string;
  description: string;
  publishedAt: Date;
}

export interface ParsedFeed {
  title?: string;
  items: RssItem[];
}

// Atom exposes `id`/`author`, which the rss-parser typings don't declare.
type RawItem = Parser.Item & {
  id?: string;
  author?: string;
};

const parser = new Parser();

function clean(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function parseDate(value: string | Date | null | undefined): Date | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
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
      const description =
        clean(item.contentSnippet) ?? clean(item.content) ?? clean(item.summary) ?? "";
      // pubDate covers both RSS (RFC 822) and Atom (rss-parser normalizes Atom
      // published/updated into pubDate as an ISO string). isoDate is the fallback.
      const publishedAt =
        parseDate(item.pubDate) ?? parseDate(item.isoDate) ?? new Date();

      return { externalId, title, company, url, description, publishedAt };
    })
    .filter((item): item is RssItem => item !== null);

  return { title: feed.title, items };
}
