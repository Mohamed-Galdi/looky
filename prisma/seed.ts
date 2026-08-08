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

  console.log("Seeded Settings (id=1) and Profile (id=1).");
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
