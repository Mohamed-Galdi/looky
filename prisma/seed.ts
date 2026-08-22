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
      aiModel: "openai/gpt-oss-20b:free",
      aiFallbackModel: "nvidia/nemotron-3-super-120b-a12b:free",
      aiTemperature: 0.6,
      aiMaxTokens: 1500,
      upworkKeywordThreshold: 30,
      upworkTelegramThreshold: 70,
      upworkFilters: {
        keywords: "web development",
        keywordsMode: "any",
        jobType: "",
        minBudget: 0,
        skills: "",
        minClientRating: 0,
        paymentVerifiedOnly: false,
        excludeCommissionOnly: true,
      },
      baaeedKeywordThreshold: 30,
      baaeedTelegramThreshold: 70,
      wwrKeywordThreshold: 30,
      wwrTelegramThreshold: 70,
      remotiveKeywordThreshold: 30,
      remotiveTelegramThreshold: 70,
      remoteokKeywordThreshold: 30,
      remoteokTelegramThreshold: 70,
      himalayasKeywordThreshold: 30,
      himalayasTelegramThreshold: 70,
      mostaqlKeywordThreshold: 30,
      mostaqlTelegramThreshold: 70,
      timezone: "Africa/Casablanca",
      maxJobsPerCheck: 10,
      historyRetentionDays: null,
      darkMode: false,
    },
  });

  const profile = {
    aboutMe: `I'm a versatile web developer and IT professional with experience building and maintaining web applications, working with databases, APIs, and modern web technologies. I have a strong foundation in PHP, JavaScript, frontend and backend development, and I'm comfortable learning and adapting to new tools and technologies when a project requires it.

Beyond development, I have experience with general IT tasks, troubleshooting, technical support, data handling, and productivity tools. I'm comfortable working independently, communicating remotely, understanding technical requirements, and finding practical solutions to problems.

I'm open to a wide range of remote opportunities where I can contribute my technical skills, learn new things, and deliver reliable work. I'm particularly interested in software and web development, technical support, IT-related tasks, data and administrative work, website management, and other roles that can be performed effectively remotely.`,
    careerSummary: `Technicien Spécialisé en Développement Informatique with professional experience across web development, backend development, IT support, databases, APIs, and general technical tasks. Currently working as an IT technician at the Ministry of Interior in Morocco, contributing to internal digital solutions, web applications, databases, technical support, system maintenance, performance, and security. Previously worked remotely as a freelance Backend Developer developing RESTful APIs and as a Full-stack Developer on multiple freelance projects through Upwork and personal recommendations. Strong background in PHP, Laravel, JavaScript, Vue.js, backend and frontend development, REST APIs, databases, and modern web technologies, with the ability to adapt to new technologies and work independently in remote environments. Also open to remote technical support, IT, data, administrative, website management, and other computer-based roles.`,
    education: [
      {
        institution: "ISTA Tafraout",
        degree: "Technicien Spécialisé, Développement Web Full Stack",
        startYear: 2021,
        endYear: 2023,
      },
      {
        institution: "Université Ibn Zohr",
        degree: "Diplôme d'Études Universitaires Générales, Sciences de la Matière - Physique",
        startYear: 2016,
        endYear: 2021,
      },
    ],
    experience: [
      {
        company: "Ministère de l'Intérieur",
        title: "Technicien Spécialisé en Développement Informatique",
        type: "Full-time",
        location: "Morocco",
        workMode: "On-site",
        startDate: "2026-04",
        endDate: null,
        description:
          "Participation au développement, à la maintenance et à l'optimisation des solutions numériques et des systèmes d'information internes. Intervention sur le développement d'applications web, la gestion des bases de données, le support technique ainsi que l'amélioration des performances et de la sécurité des systèmes.",
      },
      {
        company: "Workel",
        title: "Back-end Developer",
        type: "Freelance",
        location: "United States",
        workMode: "Remote",
        startDate: "2025-07",
        endDate: "2026-03",
        description:
          "Developed and maintained RESTful APIs as part of the backend team. Implemented new features and improved existing endpoints based on product requirements. Collaborated with frontend, mobile, and desktop teams to ensure smooth integration and consistent data contracts.",
      },
      {
        company: "Upwork",
        title: "Full-stack Developer",
        type: "Freelance",
        location: "Remote",
        workMode: "Remote",
        startDate: "2023-10",
        endDate: "2026-03",
        description:
          "Worked on multiple freelance projects, building and maintaining modern web applications. Projects came through Upwork and personal recommendations, providing experience with real-world application development, client requirements, problem solving, and independent remote work.",
      },
    ],
    projects: [
      {
        name: "Real Rent Car",
        description: "Car rental and reservation web application.",
        url: "https://github.com/Mohamed-Galdi/real-rent-car",
      },
      {
        name: "VILT FilePond",
        description: "Laravel-based project integrating FilePond for file upload and management.",
        url: "https://github.com/Mohamed-Galdi/vilt-filepond",
      },
      {
        name: "Laravel Topics",
        description: "Web project focused on Laravel development topics and content.",
        url: "https://github.com/Mohamed-Galdi/laravel-topics",
      },
      {
        name: "D-Shirts",
        description: "Web application project related to custom shirt products.",
        url: "https://github.com/Mohamed-Galdi/d-shirts",
      },
      {
        name: "Sahem",
        description: "Web application project built as part of the developer's portfolio and practical experience.",
        url: "https://github.com/Mohamed-Galdi/sahem",
      },
      {
        name: "Tawsila",
        description: "Web application project demonstrating practical full-stack development experience.",
        url: "https://github.com/Mohamed-Galdi/tawsila",
      },
      {
        name: "Count List Chrome Extension",
        description: "Chrome browser extension for managing and counting lists.",
        url: "https://github.com/Mohamed-Galdi/count-list-chrome-extension",
      },
    ],
    skills: [
      "PHP",
      "Laravel",
      "JavaScript",
      "Vue.js",
      "Inertia.js",
      "HTML",
      "CSS",
      "Tailwind CSS",
      "REST APIs",
      "API Development",
      "Backend Development",
      "Frontend Development",
      "Full-stack Development",
      "MySQL",
      "PostgreSQL",
      "Database Design",
      "SQL",
      "Prisma",
      "Node.js",
      "Git",
      "GitHub",
      "Vite",
      "Responsive Web Design",
      "Web Application Development",
      "CRUD Applications",
      "Authentication",
      "API Integration",
      "Debugging",
      "Troubleshooting",
      "Technical Support",
      "IT Support",
      "System Maintenance",
      "Database Management",
      "Data Handling",
      "Website Management",
      "Microsoft Office",
      "Excel",
      "Remote Collaboration",
      "Problem Solving",
      "Technical Documentation",
      "Requirements Analysis",
      "Independent Work",
      "Learning New Technologies",
    ],
    languages: [
      { language: "Arabic", level: "Native" },
      { language: "French", level: "Professional" },
      { language: "English", level: "Professional" },
    ],
    github: "https://github.com/Mohamed-Galdi",
    portfolio: null,
    linkedin: "https://www.linkedin.com/in/mohamed-galdi/",
    proposalStyle: `Write concise, personalized, and natural proposals that directly address the client's requirements. Focus on the specific problems I can solve and the value I can provide rather than repeating my entire background. Highlight relevant experience and technologies from my profile when they match the job. For Laravel, PHP, Vue.js, JavaScript, backend, API, database, and full-stack jobs, emphasize my strongest development experience. For other technical, IT, support, data, administrative, website management, or computer-based remote jobs, focus on my broader IT experience, adaptability, troubleshooting ability, attention to detail, and ability to work independently. Do not claim experience with technologies, tools, or tasks that are not supported by my profile. If the job uses a technology I have not worked with directly but is reasonably transferable from my existing skills, acknowledge my related experience and ability to learn it rather than pretending to be an expert. Keep the proposal human, confident, specific to the job, and avoid generic AI-sounding language. Do not overuse buzzwords or unnecessary introductions. The goal is to make the client feel that the proposal was written specifically for their project.`,
  };

  await prisma.profile.upsert({
    where: { id: 1 },
    update: profile,
    create: { id: 1, ...profile },
  });

  const scoringRules = [
    { keyword: "Laravel", weight: 30 },
    { keyword: "PHP", weight: 25 },
    { keyword: "Vue", weight: 20 },
    { keyword: "MySQL", weight: 12 },
    { keyword: "Inertia.js", weight: 15 },
    { keyword: "Tailwind CSS", weight: 10 },
    { keyword: "Livewire", weight: 10 },
    { keyword: "Laravel API", weight: 15 },
    { keyword: "PHP Laravel", weight: 30 },
    { keyword: "JavaScript", weight: 10 },
    { keyword: "TypeScript", weight: 8 },
    { keyword: "React", weight: 8 },
    { keyword: "Next.js", weight: 10 },
    { keyword: "Node.js", weight: 8 },
    { keyword: "Express.js", weight: 6 },
    { keyword: "REST API", weight: 8 },
    { keyword: "API development", weight: 8 },
    { keyword: "Full Stack", weight: 10 },
    { keyword: "Backend", weight: 8 },
    { keyword: "Frontend", weight: 6 },
    { keyword: "Web Developer", weight: 8 },
    { keyword: "Web Development", weight: 8 },
    { keyword: "Software Developer", weight: 8 },
    { keyword: "Software Engineer", weight: 6 },
    { keyword: "WordPress", weight: 5 },
    { keyword: "WooCommerce", weight: 5 },
    { keyword: "Wix", weight: 5 },
    { keyword: "Shopify", weight: 5 },
    { keyword: "CMS", weight: 3 },
    { keyword: "Technical Support", weight: 8 },
    { keyword: "IT Support", weight: 8 },
    { keyword: "Help Desk", weight: 7 },
    { keyword: "Customer Support", weight: 5 },
    { keyword: "Customer Service", weight: 5 },
    { keyword: "Technical Customer Support", weight: 8 },
    { keyword: "Data Entry", weight: 4 },
    { keyword: "Data Management", weight: 4 },
    { keyword: "Excel", weight: 5 },
    { keyword: "Microsoft Excel", weight: 5 },
    { keyword: "Google Sheets", weight: 5 },
    { keyword: "Data Processing", weight: 5 },
    { keyword: "Virtual Assistant", weight: 4 },
    { keyword: "Administrative Assistant", weight: 3 },
    { keyword: "Web Research", weight: 4 },
    { keyword: "Internet Research", weight: 4 },
    { keyword: "Content Management", weight: 4 },
    { keyword: "CMS Management", weight: 5 },
    { keyword: "Website Management", weight: 6 },
    { keyword: "Website Maintenance", weight: 7 },
    { keyword: "Remote", weight: 3 },
    { keyword: "Freelance", weight: 3 },
    { keyword: "Contract", weight: 2 },
    { keyword: "Part-time", weight: 2 },
    { keyword: "Work from home", weight: 3 },
    { keyword: "Remote work", weight: 3 },
    { keyword: "Worldwide", weight: 2 },
    { keyword: "Video Editor", weight: -30 },
    { keyword: "Video Editing", weight: -30 },
    { keyword: "Motion Graphics", weight: -30 },
    { keyword: "3D Modeling", weight: -30 },
    { keyword: "3D Artist", weight: -30 },
    { keyword: "Animator", weight: -25 },
    { keyword: "Graphic Designer", weight: -25 },
    { keyword: "UI Designer", weight: -20 },
    { keyword: "UX Designer", weight: -20 },
    { keyword: "Financial Analyst", weight: -30 },
    { keyword: "Accountant", weight: -30 },
    { keyword: "Accounting", weight: -25 },
    { keyword: "Bookkeeper", weight: -25 },
    { keyword: "Financial Advisor", weight: -30 },
    { keyword: "Lawyer", weight: -30 },
    { keyword: "Legal Consultant", weight: -30 },
    { keyword: "Architect", weight: -30 },
    { keyword: "Medical", weight: -30 },
    { keyword: "Nurse", weight: -30 },
    { keyword: "Doctor", weight: -30 },
    { keyword: "Senior", weight: -2 },
    { keyword: "Lead", weight: -3 },
    { keyword: "Principal", weight: -3 },
    { keyword: "Manager", weight: -2 },
    { keyword: "Director", weight: -3 },
    { keyword: "Junior", weight: 2 },
    { keyword: "Entry-level", weight: 2 },
    { keyword: "Internship", weight: 2 },
    { keyword: "Assistant", weight: 2 },
    { keyword: "Support", weight: 3 },
  ];

  const seedIds = scoringRules.map((rule) => `seed-${rule.keyword.toLowerCase()}`);
  await prisma.scoringRule.deleteMany({
    where: { id: { startsWith: "seed-", notIn: seedIds } },
  });
  // Legacy per-platform rule ids are obsolete — the rules are global now.
  await prisma.scoringRule.deleteMany({
    where: { id: { startsWith: "upwork-" } },
  });

  // Scoring rules are global: the same list applies to every platform.
  for (const rule of scoringRules) {
    await prisma.scoringRule.upsert({
      where: { id: `seed-${rule.keyword.toLowerCase()}` },
      update: { keyword: rule.keyword, weight: rule.weight, enabled: true },
      create: {
        id: `seed-${rule.keyword.toLowerCase()}`,
        keyword: rule.keyword,
        weight: rule.weight,
        enabled: true,
      },
    });
  }

  // Baaeed's RSS feed, registered by seed so the platform works out of the box.
  await prisma.feed.upsert({
    where: { platform: "baaeed" },
    update: {
      name: "Baaeed",
      rssUrl: "https://baaeed.com/feeds/jobs",
      enabled: true,
    },
    create: {
      name: "Baaeed",
      platform: "baaeed",
      rssUrl: "https://baaeed.com/feeds/jobs",
      enabled: true,
    },
  });

  // We Work Remotely's RSS feed, registered by seed so the platform works out
  // of the box.
  await prisma.feed.upsert({
    where: { platform: "wwr" },
    update: {
      name: "We Work Remotely",
      rssUrl: "https://weworkremotely.com/remote-jobs.rss",
      enabled: true,
    },
    create: {
      name: "We Work Remotely",
      platform: "wwr",
      rssUrl: "https://weworkremotely.com/remote-jobs.rss",
      enabled: true,
    },
  });

  console.log("Seeded Settings (id=1), Profile (id=1), Baaeed + WWR feeds, and synced global ScoringRule rows. Platform thresholds set to defaults (30/70).");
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
