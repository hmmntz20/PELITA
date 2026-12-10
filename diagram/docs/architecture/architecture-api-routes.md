# Architecture Diagram — API Routes & Domain Boundaries

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `flowchart` · Theme: `zinc-light`
> **Generated:** November 25, 2026

---

```mermaid
flowchart LR
    Client["Client\n(Browser / PWA)"]

    subgraph NextJS["Next.js 16 App Router"]
        subgraph AuthDomain["Auth Domain"]
            SignIn["/api/auth/sign-in"]
            Register["/api/auth/register"]
            VerifyEmail["/api/auth/verify-email"]
            GoogleCB["/api/auth/google/callback"]
            SignOut["/api/auth/sign-out"]
        end

        subgraph FinanceDomain["Finance Domain"]
            Transactions["/api/finance/transactions"]
            Wallets["/api/finance/wallets"]
            Budgets["/api/finance/budgets"]
            Categories["/api/finance/categories"]
        end

        subgraph NutritionDomain["Nutrition Domain"]
            MealLogs["/api/nutrition/meal-logs"]
            NutritionProfile["/api/nutrition/profile"]
            CustomFoods["/api/nutrition/custom-foods"]
        end

        subgraph ScheduleDomain["Schedule Domain"]
            ScheduleItems["/api/schedule/items"]
            ScheduleExport["/api/schedule/export"]
        end

        subgraph AiDomain["AI Domain"]
            AiChat["/api/ai/chat"]
            AiSettings["/api/ai/settings"]
        end

        subgraph NotifDomain["Notification Domain"]
            PushSubs["/api/push/subscribe"]
            InAppNotifs["/api/notifications"]
        end
    end

    subgraph Data["Data Layer"]
        PrismaORM["Prisma 7 ORM"]
        PG[("PostgreSQL")]
        PgBossQ["pg-boss Queue"]
    end

    Client --> AuthDomain
    Client --> FinanceDomain
    Client --> NutritionDomain
    Client --> ScheduleDomain
    Client --> AiDomain
    Client --> NotifDomain

    AuthDomain --> PrismaORM
    FinanceDomain --> PrismaORM
    NutritionDomain --> PrismaORM
    ScheduleDomain --> PrismaORM
    AiDomain --> PrismaORM
    NotifDomain --> PrismaORM
    PrismaORM --> PG
    ScheduleDomain --> PgBossQ
    PgBossQ --> PG
```

### HD Image Preview

![API Routes & Domain Boundaries](architecture-api-routes.png)

---

## Legend

| Element | Meaning |
|:---|:---|
| **subgraph** | Architectural layer or bounded context |
| **[(db)]** | Database / persistent store |
| **→** | Data flow or dependency |
| **- - →** | Optional / indirect dependency |