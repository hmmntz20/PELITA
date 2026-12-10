# Sequence Diagram — Record Finance Transaction

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `sequenceDiagram` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant FinanceUI as Finance UI
    participant FinanceAPI as Finance API Route
    participant FinanceSvc as FinanceService
    participant BudgetSvc as BudgetService
    participant DB as PostgreSQL

    User->>FinanceUI: Fill transaction form (amount, type, wallet, category)
    FinanceUI->>FinanceAPI: POST /api/finance/transactions
    FinanceAPI->>FinanceSvc: createTransaction(data, userId)
    FinanceSvc->>DB: BEGIN TRANSACTION
    FinanceSvc->>DB: INSERT finance_transactions
    FinanceSvc->>BudgetSvc: checkBudgetLimit(userId, amount)
    BudgetSvc->>DB: SELECT budget_limits + spending total
    DB-->>BudgetSvc: limits & totals
    alt spending >= warn threshold (80%)
        BudgetSvc->>DB: INSERT in_app_notifications (budget warning)
    else OK
        BudgetSvc-->>FinanceSvc: OK
    end
    FinanceSvc->>DB: COMMIT
    FinanceSvc-->>FinanceAPI: transaction created
    FinanceAPI-->>FinanceUI: 201 Created
    FinanceUI-->>User: Update balance & transaction history
```

### HD Image Preview

![Record Finance Transaction](sequence-record-transaction.png)

---

## Legend

| Notasi | Arti |
|:---|:---|
| **->>** | Pesan sinkron (panah terisi) |
| **-->>`** | Respons/return (garis putus-putus, panah terisi) |
| **activate / deactivate** | Periode objek sedang aktif memproses |
| **loop** | Pengulangan kondisional |
| **alt / else** | Percabangan kondisi |
| **rect** | Pengelompokan visual (warna latar) |