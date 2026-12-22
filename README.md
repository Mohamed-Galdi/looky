# Looky

**A personal automation platform for discovering relevant freelance and remote opportunities.**

Looky monitors multiple job platforms, evaluates new listings against configurable preferences, and sends Telegram notifications when a matching opportunity is found. It replaces repetitive manual searches with a single automated workflow, while keeping application decisions under human control.

## How it works

```mermaid
flowchart TD
    A["Hourly GitHub Actions trigger"] --> B["Fetch listings from six platforms"]
    B --> C["Normalize, deduplicate and filter stale listings"]
    C --> D["Calculate weighted relevance score"]
    D --> E{"Meets platform threshold?"}
    E -- No --> F["Store as ignored"]
    E -- Yes --> G["Store as new"]
    G --> H["Send Telegram notification"]
    H --> I["Review in Looky dashboard"]
    I --> J["Generate or refine proposal with AI"]
    J --> K["Apply manually on original platform"]
```

## Key features

- **Multi-source ingestion:** Baaeed and We Work Remotely (RSS), Remotive, Remote OK and Himalayas (public APIs), and Mostaql (public web pages).
- **Configurable matching:** positive and negative keyword weights and individual notification thresholds for each platform.
- **Reliable notifications:** duplicate detection, independent source error handling, and retry logic for failed Telegram messages.
- **AI-assisted proposals:** generate and refine tailored application drafts through OpenRouter, using developer profile information and previous proposals for context.
- **Central dashboard:** review listings, track application status, visualize job discovery trends, and manage scoring rules and integrations.

### Design decision: use AI only where it adds value

Job collection and relevance scoring do not call an AI model. AI is used on demand, after a relevant job has been reviewed. This keeps the scheduled workflow lightweight, reduces usage costs, and avoids sending proposals automatically.

## Tech stack

| Layer | Technology |
| --- | --- |
| Application | Next.js, React, TypeScript |
| Interface | Tailwind CSS, shadcn/ui, Recharts |
| Database | PostgreSQL (Neon), Prisma |
| Automation | GitHub Actions, scheduled API endpoint |
| Integrations | RSS, REST APIs, Telegram Bot API, OpenRouter |
| Deployment | Vercel |

## Documentation

- [Technical and engineering manual](docs/technical_manual.md)
- [Workflow design](docs/pipeline_v2_notify_first.md)
- [User manual](docs/user_manual.md)
- [Development history](docs/roadmap_progress.md)

Looky is a single-user personal project. Its core workflow is independent of the dashboard and can be triggered automatically or on demand.
