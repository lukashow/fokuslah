# Fokuslah! 🚀

> Team: **Stuck Queue Valley**  
> Tentative Project Name: **Fokuslah!**

> **Contributing with AI agents:** read [`DEVELOPER_GUIDELINES.md`](DEVELOPER_GUIDELINES.md) (humans) and [`AGENTS.md`](AGENTS.md) (agents). Project status: [`docs/PROJECT_STATE.md`](docs/PROJECT_STATE.md). This README is rewritten in work package M0-08.

Fokuslah! is an all-in-one productivity and deep-focus platform engineered to empower modern knowledge workers, engineering teams, and students to conquer distractions, track meaningful progress, and achieve peak flow state.

---

## 🏗 Monorepo Architecture

Managed via **Turborepo** + **pnpm**:

- **Apps**:
  - `apps/web`: Next.js (App Router), Tailwind CSS, shadcn/UI, Tabler Icons (@iconify), Zustand, Recharts, PWA.
  - `apps/api`: NestJS, Drizzle ORM, PostgreSQL, OpenAPI/Swagger.
  - `apps/extension`: Cross-browser extension (Chrome & Firefox Manifest V3) for tab/focus supervision.
  - `apps/android`: Native Android app written in Kotlin (Jetpack Compose, MVVM/Clean Architecture).
- **Packages**:
  - `packages/schemas`: Single source of truth for runtime validation & types using Zod.
  - `packages/db`: Drizzle ORM schema definitions, migrations, seeds, and PostgreSQL connection.
  - `packages/shared`: Shared enums, constants (roles, permissions, feature flags), utils.
  - `packages/contracts`: API interface definitions and contract definitions.
  - `packages/sdk`: TypeScript and Kotlin generated API client SDKs.
  - `packages/ui`: Shared UI components, layout tokens, theme definitions.
  - `packages/config`: Reusable workspace configurations for ESLint, Prettier, Tailwind, TypeScript, Vitest.

---

## ⚡ Quick Start

### 1. Prerequisites

- Node.js >= 20
- pnpm >= 9 (`corepack enable pnpm`)
- Docker & Docker Compose

### 2. Setup

```bash
# Install dependencies
pnpm install

# Start local infrastructure (PostgreSQL & Redis)
docker compose up -d

# Copy environment variables
cp .env.example .env

# Bootstrap schema and seeds
pnpm db:migrate
pnpm db:seed

# Start development servers
pnpm dev
```

---

## 🧪 Testing

- **Unit / Integration**: `pnpm test` (Vitest)
- **E2E**: `pnpm test:e2e` (Playwright)
- **Android**: `./gradlew test` / `./gradlew connectedAndroidTest`
