# Class Diagram — PELITA (Personal Life Assistant)

> **Source:** `prisma/schema.prisma`
> **Notation:** UML 2.5 · Format: Mermaid `classDiagram` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
classDiagram
    class User {
        +UUID id
        +String email
        +String username
        -String password_hash
        +String auth_method
        +Boolean email_verified
        +String timezone
        +String theme
        +Boolean allow_external_ai
        +String nutrition_reminder
        +DateTime created_at
    }
    class UserSession {
        +UUID id
        -String token_hash
        +DateTime expires_at
        +DateTime revoked_at
        +DateTime created_at
        +isExpired() Boolean
        +revoke() void
    }
    class VerificationToken {
        +UUID id
        -String token_hash
        +String purpose
        +DateTime expires_at
        +DateTime consumed_at
        +DateTime created_at
        +isConsumed() Boolean
        +consume() void
    }
    class Wallet {
        +UUID id
        +String name
        +String currency
        +Decimal initial_balance
        +Decimal current_balance
        +Boolean is_archived
        +DateTime created_at
        +archive() void
    }
    class Category {
        +UUID id
        +String name
        +String type
        +Boolean is_default
        +Boolean is_archived
        +DateTime created_at
        +archive() void
    }
    class FinanceTransaction {
        +UUID id
        +String type
        +Decimal amount_idr
        +DateTime transaction_date
        +String merchant_or_desc
        +JSON line_items_json
        +UUID linked_expense_id
        +DateTime created_at
    }
    class FinanceTransactionItem {
        +UUID id
        +String item_code
        +String item_name
        +String unit
        +Decimal quantity
        +Decimal unit_price_idr
        +Decimal subtotal_idr
        +calculateSubtotal() Decimal
    }
    class BudgetLimit {
        +UUID id
        +String period_type
        +Decimal limit_amount_idr
        +Int warn_threshold_pct
        -String last_notified_key
        +Int last_notified_level
        +isExceeded(spend) Boolean
        +isWarnThresholdReached(spend) Boolean
    }
    class NutritionProfile {
        +UUID id
        +String goal
        +Int age
        +String gender
        +Decimal height_cm
        +Decimal weight_kg
        +Decimal target_weight_kg
        +String activity_level
        +Decimal target_calories_kcal
        +Decimal target_protein_g
        +Decimal target_carbs_g
        +Decimal target_fat_g
        +Decimal target_fiber_g
        +Decimal target_water_ml
        +Decimal max_sugar_g
        +Decimal max_sodium_mg
        +calculateBMR() Decimal
        +calculateTDEE() Decimal
    }
    class MealLog {
        +UUID id
        +DateTime logged_at
        +String meal_title
        +Boolean is_ai_estimate
        +DateTime created_at
        +getTotalCalories() Decimal
    }
    class MealLogItem {
        +UUID id
        +String food_name
        +String portion_category
        +Decimal weight_gram_or_ml
        +Decimal calories_kcal
        +Decimal protein_g
        +Decimal carbs_g
        +Decimal fat_g
        +Decimal fiber_g
        +Decimal water_ml
        +Decimal sugar_g
        +Decimal sodium_mg
    }
    class CustomFood {
        +UUID id
        +String food_code
        +String food_name
        +String serving_unit
        +Decimal serving_size
        +Decimal calories_kcal
        +Decimal protein_g
        +Decimal carbs_g
        +Decimal fat_g
        +Decimal fiber_g
        +Decimal water_ml
        +Decimal sugar_g
        +Decimal sodium_mg
        +getNutritionPer100g() NutritionFacts
    }
    class FavoriteMeal {
        +UUID id
        +String meal_name
        +String default_portion
        +JSON items_template_json
        +DateTime created_at
    }
    class ScheduleItem {
        +UUID id
        +String type
        +String title
        +DateTime start_at
        +DateTime end_at
        +String timezone
        +String category
        +String status
        +Int reminder_offset_min
        +isRecurring() Boolean
        +isDue() Boolean
    }
    class RecurrenceRule {
        +UUID id
        +String frequency
        +Int[] days_of_week
        +DateTime end_date
        +Int max_occurrences
        +String[] excluded_dates
        +getNextOccurrence(after) DateTime
        +isExpired() Boolean
    }
    class ReminderJob {
        +UUID id
        +String domain_type
        +UUID reference_id
        +DateTime scheduled_at
        +String status
        +Int retry_count
        +markProcessed() void
        +markFailed() void
    }
    class InAppNotification {
        +UUID id
        +String title
        +String message
        +Boolean is_read
        +DateTime created_at
        +markRead() void
    }
    class PushSubscription {
        +UUID id
        +String endpoint
        -String p256dh_key
        -String auth_key
        +String user_agent
        +Boolean is_active
        +DateTime created_at
        +deactivate() void
    }
    class AttachmentFile {
        +UUID id
        +String storage_path
        +String mime_type
        +Int size_bytes
        +Boolean is_temporary
        +DateTime created_at
    }
    class IdempotencyRecord {
        +UUID id
        -String idempotency_key
        +String action_type
        +JSON response_json
        +DateTime created_at
        +isDuplicate(key) Boolean
    }
    class AuthService {
        <<Service>>
        +register(data) User
        +login(data) UserSession
        +logout(id) void
        +verifyEmail(token) Boolean
        +hashPassword(raw) String
        +generateRawToken() String
    }
    class PgBossWorker {
        <<Service>>
        +String queue_name
        +start() void
        +work(queue, handler) void
        +processReminderDispatch(job) void
    }

    User "1" *-- "0..*" AttachmentFile : uploads
    User "1" *-- "0..*" BudgetLimit : configures
    User "0..1" *-- "0..*" Category : defines
    User "1" *-- "0..*" CustomFood : creates
    User "1" *-- "0..*" FavoriteMeal : saves
    FinanceTransaction "1" *-- "0..*" FinanceTransactionItem : contains
    Category "1" o-- "0..*" FinanceTransaction : categorizes
    AttachmentFile "0..1" o-- "0..*" FinanceTransaction : receipt
    User "1" *-- "0..*" FinanceTransaction : records
    Wallet "1" o-- "0..*" FinanceTransaction : holds
    User "1" *-- "0..*" IdempotencyRecord : deduplicated by
    ReminderJob "0..1" o-- "0..*" InAppNotification : triggers
    User "1" *-- "0..*" InAppNotification : receives
    CustomFood "0..1" o-- "0..*" MealLogItem : referenced by
    MealLog "1" *-- "0..*" MealLogItem : contains
    AttachmentFile "0..1" o-- "0..*" MealLog : food photo
    User "1" *-- "0..*" MealLog : logs
    User "1" *-- "0..1" NutritionProfile : has
    User "1" *-- "0..*" PushSubscription : subscribes
    ScheduleItem "1" *-- "0..1" RecurrenceRule : governed by
    User "1" *-- "0..*" ReminderJob : queued for
    User "1" *-- "0..*" ScheduleItem : schedules
    User "1" *-- "0..*" UserSession : owns
    User "1" *-- "0..*" VerificationToken : issues
    User "1" *-- "0..*" Wallet : owns
    AuthService ..> User : creates
    AuthService ..> UserSession : creates / revokes
    AuthService ..> VerificationToken : creates / consumes
    PgBossWorker ..> ReminderJob : processes
```

### HD Image Preview

![PELITA (Personal Life Assistant)](class-diagram.png)

---

## Legend

| Sintaks | Bentuk Garis & Panah | Jenis Relasi | Arti |
|:---:|:---|:---|:---|
| `*--` | `♦──────>` | **Komposisi** | Parent memiliki penuh Child (`onDelete: Cascade`) |
| `o--` | `◇──────>` | **Agregasi** | Relasi referensial; Child bisa hidup mandiri |
| `-->` | `──────▶` | **Asosiasi** | Hubungan struktural langsung |
| `..`> | `- - - - >` | **Dependency** | Ketergantungan sementara (Service memakai Entity) |
| `<|--` | `──────▷` | **Inheritance** | Pewarisan kelas |
| `+` / `-` | Visibility | **Akses** | `+` Public, `-` Private (field sensitif) |