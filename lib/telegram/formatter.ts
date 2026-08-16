// Telegram message formatting (Architecture spec §10). Messages use Telegram's
// MarkdownV2 parse mode. Dynamic text (titles, company, summary) is escaped so
// user-supplied feed content can never break out of the message markup.

const MARKDOWNV2_RESERVED = /[_*[\]()~`>#+\-=|{}.!]/g;

// Escape arbitrary text for MarkdownV2 — every reserved char gets a backslash.
export function escapeMarkdownV2(text: string): string {
  return text.replace(MARKDOWNV2_RESERVED, "\\$&");
}

// Inside a MarkdownV2 link URL the reserved characters must be escaped too —
// Telegram unescapes them when opening the link, so escaping never corrupts the
// URL. (A raw hyphen or tilde in a URL fails parsing just like it does in text.)
export function escapeMarkdownV2Url(url: string): string {
  return url.replace(MARKDOWNV2_RESERVED, "\\$&");
}

function truncate(text: string, max: number): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= max) return collapsed;
  return `${collapsed.slice(0, max - 1).trimEnd()}…`;
}

// Readable timestamp in the app's configured timezone.
function formatTimestamp(date: Date | null, timezone: string): string {
  if (!date) return "n/a";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone,
  }).format(date);
}

export interface NotifiableJob {
  id: string;
  title: string;
  company: string | null;
  url: string;
  aiScore: number | null;
  summary: string | null;
  postedAt: Date | null; // when the job was published on the platform
  detectedAt: Date | null; // when Looky first saw it
}

// The high-scoring job alert (spec §10). `appUrl` is the base origin used for
// the "Open in Looky" deep link, e.g. "https://looky-jobs.vercel.app". The deep
// link carries the platform segment so it resolves to the right detail route.
// `timezone` (e.g. "Africa/Casablanca") is used for the posted/detected stamps.
export function formatJobNotification(
  job: NotifiableJob,
  appUrl: string,
  platform: string,
  timezone = "UTC"
): string {
  const score = job.aiScore ?? 0;
  const title = job.company ? `${job.title} — ${job.company}` : job.title;
  const summary = truncate(job.summary ?? "", 250);
  const header = `🎯 *New ${platform.toUpperCase()} job* ${escapeMarkdownV2(`(${score}%)`)}`;
  const timeline = `${escapeMarkdownV2("posted")}: ${escapeMarkdownV2(
    formatTimestamp(job.postedAt, timezone)
  )}    ${escapeMarkdownV2("detected")}: ${escapeMarkdownV2(
    formatTimestamp(job.detectedAt, timezone)
  )}`;
  const separator = `    ${escapeMarkdownV2("|")}    `;

  return [
    header,
    "",
    `*${escapeMarkdownV2(title)}*`,
    "",
    escapeMarkdownV2(summary),
    "",
    timeline,
    "",
    `[Open in Looky](${escapeMarkdownV2Url(`${appUrl}/jobs/${platform}/${job.id}`)})${separator}[Original listing](${escapeMarkdownV2Url(job.url)})`,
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
