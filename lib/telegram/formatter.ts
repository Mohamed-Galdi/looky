// Telegram message formatting (Architecture spec §10). Messages use Telegram's
// MarkdownV2 parse mode. Dynamic text (titles, company, summary) is escaped so
// user-supplied feed content can never break out of the message markup.

const MARKDOWNV2_RESERVED = /[_*[\]()~`>#+\-=|{}.!]/g;

// Escape arbitrary text for MarkdownV2 — every reserved char gets a backslash.
export function escapeMarkdownV2(text: string): string {
  return text.replace(MARKDOWNV2_RESERVED, "\\$&");
}

// Inside a MarkdownV2 link URL only `)` and `\` need escaping (the URL is
// already wrapped in parens). Escaping the rest would corrupt the URL.
export function escapeMarkdownV2Url(url: string): string {
  return url.replace(/[)\\"]/g, "\\$&").replace(/`/g, "\\`");
}

function truncate(text: string, max: number): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= max) return collapsed;
  return `${collapsed.slice(0, max - 1).trimEnd()}…`;
}

export interface NotifiableJob {
  id: string;
  title: string;
  company: string | null;
  url: string;
  aiScore: number | null;
  summary: string | null;
}

// The high-scoring job alert (spec §10). `appUrl` is the base origin used for
// the "Open in Looky" deep link, e.g. "https://looky-jobs.vercel.app". The deep
// link carries the platform segment so it resolves to the right detail route.
export function formatJobNotification(
  job: NotifiableJob,
  appUrl: string,
  platform: string
): string {
  const score = job.aiScore ?? 0;
  const title = job.company ? `${job.title} — ${job.company}` : job.title;
  const summary = truncate(job.summary ?? "", 200);

  return [
    // Bold/percent are real MarkdownV2 markup; the literal parens and hyphen
    // must still be escaped (MarkdownV2 reserves them even in plain text).
    `🎯 *New high\-scoring job* \\(${score}%\\)`,
    "",
    `*${escapeMarkdownV2(title)}*`,
    "",
    escapeMarkdownV2(summary),
    "",
    `[Open in Looky](${escapeMarkdownV2Url(`${appUrl}/jobs/${platform}/${job.id}`)})`,
    `[Original listing](${escapeMarkdownV2Url(job.url)})`,
  ].join("\n");
}

// Sent from Settings → Telegram to confirm the bot/chat wiring. Uses the same
// MarkdownV2 conventions so the test message renders like a real one.
export function formatTestMessage(appUrl: string): string {
  return [
    `*Looky test notification*`,
    "",
    escapeMarkdownV2(`Notifications are wired up correctly.`),
    "",
    `[Open a job in Looky](${escapeMarkdownV2Url(`${appUrl}/jobs/example-job-id`)})`,
  ].join("\n");
}
