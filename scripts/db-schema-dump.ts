import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import * as fs from "fs";

async function main() {
  const out: string[] = [];
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  const q = (sql: string) => prisma.$queryRawUnsafe(sql);
  const rows = (result: unknown) => (Array.isArray(result) ? result : []) as Record<string, unknown>[];

  for (const t of ["upwork_jobs", "baaeed_jobs", "AiRun", "Settings", "ScoringRule", "Feed", "Profile"]) {
    const cols = await q(
      `SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_name = '${t}' AND table_schema='public' ORDER BY ordinal_position`
    );
    out.push(`\n=== ${t} ===`);
    for (const c of rows(cols)) {
      out.push(`  ${c.column_name} ${c.data_type}${c.is_nullable === "YES" ? "" : " NOT NULL"}${c.column_default ? " DEFAULT " + c.column_default : ""}`);
    }
  }

  out.push(`\n=== _prisma_migrations ===`);
  const migs = await q(`SELECT migration_name, finished_at IS NOT NULL AS applied FROM _prisma_migrations ORDER BY started_at`);
  for (const m of rows(migs)) out.push(`  ${JSON.stringify(m)}`);

  out.push(`\n=== unique/foreign keys ===`);
  const fks = await q(
    `SELECT tc.table_name, kcu.column_name, ccu.table_name AS foreign_table FROM information_schema.table_constraints tc JOIN information_schema.key_column_usage kcu ON tc.constraint_name=kcu.constraint_name JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name=ccu.constraint_name WHERE tc.constraint_type='FOREIGN KEY' AND tc.table_schema='public'`
  );
  for (const f of rows(fks)) out.push(`  FK ${f.table_name}.${f.column_name} -> ${f.foreign_table}`);

  out.push(`\n=== generated client model delegates ===`);
  const models = Object.keys(prisma).filter(
    (k) => !k.startsWith("$") && !k.startsWith("_") && typeof (prisma as unknown as Record<string, unknown>)[k] === "object"
  );
  out.push(`  ${models.join(", ")}`);

  out.push(`\n=== baaeed_jobs sample (first row) ===`);
  const b = await q(`SELECT * FROM baaeed_jobs LIMIT 1`);
  out.push(`  ${JSON.stringify(rows(b)[0], null, 2)}`);

  fs.writeFileSync("scripts/db-schema-dump.txt", out.join("\n"), "utf8");
  console.log("written scripts/db-schema-dump.txt", out.join("\n").length, "chars");
  await prisma.$disconnect();
}

main();
