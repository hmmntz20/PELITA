# Architecture Diagram — Tech Stack & Supporting Components

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `flowchart` · Theme: `zinc-light`
> **Generated:** November 25, 2026

---

```mermaid
flowchart TB
    subgraph Frontend["Frontend Layer — Next.js 16 App Router"]
        React["React 19 (RSC + Client Components)"]
        BaseUI["Base UI React (Primitives)"]
        Tailwind["Tailwind CSS v4 + tailwind-merge"]
        Lucide["Lucide React Icons"]
        PWA["PWA — Web Push API"]
    end

    subgraph API["API Layer — Next.js Route Handlers"]
        AuthAPI["Auth Routes\n/api/auth/*"]
        FinanceAPI["Finance Routes\n/api/finance/*"]
        NutritionAPI["Nutrition Routes\n/api/nutrition/*"]
        ScheduleAPI["Schedule Routes\n/api/schedule/*"]
        AiChatAPI["AI Chat Route\n/api/ai/chat"]
        SettingsAPI["Settings & AI Keys"]
    end

    subgraph Validation["Input Validation — Zod v4"]
        ZodSchemas["Request Schemas\n(RegisterSchema, LoginSchema, …)"]
    end

    subgraph Auth["Auth — Custom Implementation"]
        ScryptHash["scrypt (Node.js crypto)"]
        SessionCookie["HttpOnly Cookie Sessions (14d TTL)"]
        GoogleOAuth["Google OAuth 2.0"]
    end

    subgraph ORM["Database ORM — Prisma 7"]
        PrismaClient["Prisma Client (pg driver adapter)"]
        PrismaSchema["schema.prisma (20 models)"]
    end

    subgraph DB["Persistence"]
        Postgres[("PostgreSQL")]
    end

    subgraph Worker["Background Worker"]
        PgBoss["pg-boss v10 (Job Queue)"]
        WorkerEntry["src/worker/index.ts"]
    end

    subgraph AI["AI Layer — Hybrid"]
        Gemini["Google Gemini API\n(2.5 Flash / 2.0 Flash)"]
        Ollama["Ollama (Local LLM)"]
        NLU["NLU Engine\nsrc/app/api/ai/chat"]
    end

    subgraph Email["Email — Nodemailer"]
        SMTP["SMTP Transport\n(Verification & Alerts)"]
    end

    Frontend --> API
    API --> Validation
    API --> Auth
    API --> ORM
    API --> AI
    Auth --> Email
    Auth --> ORM
    ORM --> DB
    Worker --> DB
    Worker --> PgBoss
    AI --> NLU
    AI --> Gemini
    AI --> Ollama
```

### HD Image Preview

![Tech Stack & Supporting Components](architecture-techstack.png)

---

## Legend

| Element | Meaning |
|:---|:---|
| **subgraph** | Architectural layer or bounded context |
| **[(db)]** | Database / persistent store |
| **→** | Data flow or dependency |
| **- - →** | Optional / indirect dependency |