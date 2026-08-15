import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import * as fs from "fs";

async function main() {
  const out: string[] = [];
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  const q = (sql: string) => prisma.$queryRawUnsafe(sql);
  const rows = (result: unknown) => (Array.isArray(result) ? result : []) as Record<string, unknown>[];

  out.push("=== baaeed_jobs url host distribution ===");
  const hosts = await q(`SELECT CASE WHEN url LIKE 'https://www.upwork.com/%' THEN 'upwork' WHEN url LIKE '%baaeed.com%' THEN 'baaeed' ELSE 'other' END AS host, count(*)::int FROM baaeed_jobs GROUP BY host`);
  for (const h of rows(hosts)) out.push(`  ${JSON.stringify(h)}`);

  out.push("\n=== baaeed_jobs externalId null/not-null ===");
  const ext = await q(`SELECT ("externalId" IS NULL) AS null_ext, count(*)::int FROM baaeed_jobs GROUP BY 1`);
  for (const e of rows(ext)) out.push(`  ${JSON.stringify(e)}`);

  out.push("\n=== baaeed_jobs with non-upwork url (real baaeed jobs) ===");
  const real = await q(`SELECT id, "externalId", title, url, "publishedAt" FROM baaeed_jobs WHERE url NOT LIKE 'https://www.upwork.com/%'`);
  for (const r of rows(real)) out.push(`  ${JSON.stringify(r)}`);

  out.push("\n=== old Job table count per platform (recovered?) ===");
  const jt = await q(`SELECT to_regclass('public."Job"')::text AS t`);
  out.push(`  Job table: ${JSON.stringify(jt)}`);

  out.push("\n=== ScoringRule total count (global rules, no platform split) ===");
  const sr = await q(`SELECT count(*)::int, count(*) FILTER (WHERE enabled)::int AS enabled FROM "ScoringRule"`);
  for (const s of rows(sr)) out.push(`  ${JSON.stringify(s)}`);

  out.push("\n=== AiRun platform distribution ===");
  const ar = await q(`SELECT platform, count(*)::int FROM "AiRun" GROUP BY platform`);
  for (const a of rows(ar)) out.push(`  ${JSON.stringify(a)}`);

  out.push("\n=== Sample of baaeed_jobs rows with non-null upwork externalId (count by first 2 chars) ===");
  const ex = await q(`SELECT substring("externalId" from 1 for 2) AS prefix, count(*)::int FROM baaeed_jobs GROUP BY 1`);
  for (const e of rows(ex)) out.push(`  ${JSON.stringify(e)}`);

  fs.writeFileSync("scripts/db-analysis.txt", out.join("\n"), "utf8");
  console.log("done");
  await prisma.$disconnect();
}

main();

