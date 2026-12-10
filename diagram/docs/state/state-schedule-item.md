# State Diagram — ScheduleItem — State Machine

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `stateDiagram-v2` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
stateDiagram-v2
    direction TB

    state "Active" as active
    state "In Progress" as in_progress
    state "Completed" as completed
    state "Cancelled" as cancelled
    [*] --> active : Created (type: Task / Event / Deadline)
    active --> in_progress : User starts working (Task)
    in_progress --> completed : User marks as done
    active --> completed : Time passed / mark done
    active --> cancelled : User cancels
    in_progress --> cancelled : User cancels
    completed --> [*]
    cancelled --> [*]
```

### HD Image Preview

![ScheduleItem — State Machine](state-schedule-item.png)

---

## Legend

| Notation | Meaning |
|:---|:---|
| **[*] -->** | Transition from Initial State |
| **--> [*]** | Transition to Final State |
| **state { }** | Composite state with sub-state machine |
| **<<choice>>** | Choice pseudo-state (dynamic branching) |
| **note** | Explanatory annotation for a specific state |