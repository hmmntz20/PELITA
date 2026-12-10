# State Diagram — Wallet — State Machine

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `stateDiagram-v2` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
stateDiagram-v2
    direction LR

    state "Active" as active
    note right of active
        Available for new transactions
    end note
    state "Archived" as archived
    note right of archived
        History only — no new transactions allowed
    end note
    [*] --> active : Wallet created
    active --> archived : User archives wallet
    archived --> active : User reactivates wallet
    active --> [*] : Account deleted (cascade)
```

### HD Image Preview

![Wallet — State Machine](state-wallet.png)

---

## Legend

| Notation | Meaning |
|:---|:---|
| **[*] -->** | Transition from Initial State |
| **--> [*]** | Transition to Final State |
| **state { }** | Composite state with sub-state machine |
| **<<choice>>** | Choice pseudo-state (dynamic branching) |
| **note** | Explanatory annotation for a specific state |