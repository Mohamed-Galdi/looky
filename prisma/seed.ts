import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.settings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      aiModel: "deepseek/deepseek-r1:free",
      aiFallbackModel: "meta-llama/llama-3.3-70b-instruct:free",
      aiTemperature: 0.6,
      aiMaxTokens: 1500,
      keywordThreshold: 30,
      telegramThreshold: 70,
      timezone: "Africa/Casablanca",
      maxJobsPerCheck: 10,
      historyRetentionDays: null,
      darkMode: false,
    },
  });

  await prisma.profile.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      skills: [],
    },
  });

  const defaultRules = [
    { keyword: "Laravel", weight: 30 },
    { keyword: "PHP", weight: 20 },
    { keyword: "Vue", weight: 15 },
    { keyword: "MySQL", weight: 10 },
    { keyword: "Node", weight: 5 },
    { keyword: "React", weight: -5 },
    { keyword: "WordPress", weight: -25 },
  ];

  for (const rule of defaultRules) {
    await prisma.scoringRule.upsert({
      where: { id: `seed-${rule.keyword.toLowerCase()}` },
      update: {},
      create: {
        id: `seed-${rule.keyword.toLowerCase()}`,
        keyword: rule.keyword,
        weight: rule.weight,
        enabled: true,
      },
    });
  }

  console.log("Seeded Settings (id=1), Profile (id=1), and default ScoringRule rows.");
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
