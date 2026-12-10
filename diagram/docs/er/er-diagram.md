# ER Diagram — PELITA — Entity Relationship Diagram

> **Source:** `prisma/schema.prisma`
> **Notation:** UML 2.5 · Format: Mermaid `erDiagram` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
erDiagram
    AttachmentFile {
        uuid id PK
        uuid user_id FK
        string storage_path
        string mime_type
        int size_bytes
        boolean is_temporary
        datetime created_at
    }
    BudgetLimit {
        uuid id PK
        uuid user_id FK
        string period_type
        decimal limit_amount_idr
        int warn_threshold_pct
        string last_notified_key
        int last_notified_level
    }
    Category {
        uuid id PK
        uuid user_id FK
        string name
        string type
        boolean is_default
        boolean is_archived
        datetime created_at
    }
    CustomFood {
        uuid id PK
        uuid user_id FK
        string food_code
        string food_name
        string serving_unit
        decimal serving_size
        decimal calories_kcal
        decimal protein_g
        decimal carbs_g
        decimal fat_g
        decimal fiber_g
        decimal water_ml
        decimal sugar_g
        decimal sodium_mg
    }
    FavoriteMeal {
        uuid id PK
        uuid user_id FK
        string meal_name
        string default_portion
        json items_template_json
        datetime created_at
    }
    FinanceTransactionItem {
        uuid id PK
        uuid transaction_id FK
        string item_code
        string item_name
        string unit
        decimal quantity
        decimal unit_price_idr
        decimal subtotal_idr
    }
    FinanceTransaction {
        uuid id PK
        uuid user_id FK
        uuid wallet_id FK
        uuid category_id FK
        string type
        decimal amount_idr
        datetime transaction_date
        string merchant_or_desc
        json line_items_json
        uuid linked_expense_id FK
        uuid receipt_file_id FK
        datetime created_at
    }
    IdempotencyRecord {
        uuid id PK
        uuid user_id FK
        string idempotency_key
        string action_type
        json response_json
        datetime created_at
    }
    InAppNotification {
        uuid id PK
        uuid user_id FK
        uuid reminder_job_id FK
        string title
        string message
        boolean is_read
        datetime created_at
    }
    MealLogItem {
        uuid id PK
        uuid meal_log_id FK
        uuid custom_food_id FK
        string food_name
        string portion_category
        decimal weight_gram_or_ml
        decimal calories_kcal
        decimal protein_g
        decimal carbs_g
        decimal fat_g
        decimal fiber_g
        decimal water_ml
        decimal sugar_g
        decimal sodium_mg
    }
    MealLog {
        uuid id PK
        uuid user_id FK
        datetime logged_at
        string meal_title
        boolean is_ai_estimate
        uuid photo_file_id FK
        datetime created_at
    }
    NutritionProfile {
        uuid id PK
        uuid user_id FK
        string goal
        int age
        string gender
        decimal height_cm
        decimal weight_kg
        decimal target_weight_kg
        string activity_level
        decimal target_calories_kcal
        decimal target_protein_g
        decimal target_carbs_g
        decimal target_fat_g
        decimal target_fiber_g
        decimal target_water_ml
        decimal max_sugar_g
        decimal max_sodium_mg
    }
    PushSubscription {
        uuid id PK
        uuid user_id FK
        string endpoint
        string p256dh_key
        string auth_key
        string user_agent
        boolean is_active
        datetime created_at
    }
    RecurrenceRule {
        uuid id PK
        uuid schedule_id FK
        string frequency
        int days_of_week
        datetime end_date
        int max_occurrences
        string excluded_dates
    }
    ReminderJob {
        uuid id PK
        uuid user_id FK
        string domain_type
        uuid reference_id
        datetime scheduled_at
        string status
        int retry_count
    }
    ScheduleItem {
        uuid id PK
        uuid user_id FK
        string type
        string title
        datetime start_at
        datetime end_at
        string timezone
        string category
        string status
        int reminder_offset_min
    }
    UserSession {
        uuid id PK
        uuid user_id FK
        string token_hash
        datetime expires_at
        datetime revoked_at
        datetime created_at
    }
    User {
        uuid id PK
        string email
        string username
        string password_hash
        string auth_method
        boolean email_verified
        string timezone
        string theme
        boolean allow_external_ai
        string nutrition_reminder
        datetime created_at
    }
    VerificationToken {
        uuid id PK
        uuid user_id FK
        string token_hash
        string purpose
        datetime expires_at
        datetime consumed_at
        datetime created_at
    }
    Wallet {
        uuid id PK
        uuid user_id FK
        string name
        string currency
        decimal initial_balance
        decimal current_balance
        boolean is_archived
        datetime created_at
    }
    User ||--}o AttachmentFile : "users"
    User ||--}o BudgetLimit : "users"
    User ||--o| Category : "users"
    User ||--}o CustomFood : "users"
    User ||--}o FavoriteMeal : "users"
    FinanceTransaction ||--}o FinanceTransactionItem : "finance transactions"
    Category ||--}o FinanceTransaction : "categories"
    AttachmentFile ||--o| FinanceTransaction : "attachment files"
    User ||--}o FinanceTransaction : "users"
    Wallet ||--}o FinanceTransaction : "wallets"
    User ||--}o IdempotencyRecord : "users"
    ReminderJob ||--o| InAppNotification : "reminder jobs"
    User ||--}o InAppNotification : "users"
    CustomFood ||--o| MealLogItem : "custom foods"
    MealLog ||--}o MealLogItem : "meal logs"
    AttachmentFile ||--o| MealLog : "attachment files"
    User ||--}o MealLog : "users"
    User ||--|| NutritionProfile : "users"
    User ||--}o PushSubscription : "users"
    ScheduleItem ||--|| RecurrenceRule : "schedule items"
    User ||--}o ReminderJob : "users"
    User ||--}o ScheduleItem : "users"
    User ||--}o UserSession : "users"
    User ||--}o VerificationToken : "users"
    User ||--}o Wallet : "users"
```

### HD Image Preview

![PELITA — Entity Relationship Diagram](er-diagram.png)

---

## Legend

| Notasi | Arti |
|:---|:---|
| `PK` | Primary Key |
| `FK` | Foreign Key |
| `||` | Exactly one |
| `}o` | Zero or many |
| `o|` | Zero or one |