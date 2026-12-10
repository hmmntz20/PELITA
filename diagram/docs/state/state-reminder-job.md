# State Diagram — ReminderJob — State Machine

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `stateDiagram-v2` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
stateDiagram-v2
    direction TB

    state "Pending" as pending
    note right of pending
        Job scheduled, waiting for execution time
    end note
    state "Processing" as processing
    note right of processing
        PgBoss Worker is processing the job
    end note
    state "Sent" as sent
    note right of sent
        Notification delivered successfully
    end note
    state "Failed" as failed
    note right of failed
        Max retries exceeded
    end note
    state "Expired" as expired
    note right of expired
        Schedule item changed/deleted before dispatch
    end note
    state "Retrying" as retrying
    note right of retrying
        Retrying with exponential backoff
    end note
    [*] --> pending : Job created (schedule / finance / nutrition)
    pending --> processing : scheduledAt <= now()
    pending --> expired : Schedule item changed / deleted
    processing --> sent : Push succeeded
    processing --> retrying : Push failed (retry < max)
    retrying --> processing : Backoff elapsed
    retrying --> failed : Retries exhausted
    sent --> [*]
    failed --> [*]
    expired --> [*]
```

### HD Image Preview

![ReminderJob — State Machine](state-reminder-job.png)

---

## Legend

| Notation | Meaning |
|:---|:---|
| **[*] -->** | Transition from Initial State |
| **--> [*]** | Transition to Final State |
| **state { }** | Composite state with sub-state machine |
| **<<choice>>** | Choice pseudo-state (dynamic branching) |
| **note** | Explanatory annotation for a specific state |