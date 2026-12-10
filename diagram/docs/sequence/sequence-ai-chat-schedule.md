# Sequence Diagram — AI Chat: Create Schedule Item

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `sequenceDiagram` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant ChatUI as AI Chat Panel
    participant ChatAPI as POST /api/ai/chat
    participant AIRouter as AI Intent Router
    participant ExtAI as External AI API
    participant SchedSvc as ScheduleService
    participant DB as PostgreSQL

    User->>ChatUI: "Meeting with supervisor tomorrow 2 PM"
    ChatUI->>ChatAPI: POST { message, userId }
    ChatAPI->>AIRouter: route(message)
    AIRouter->>ExtAI: classify & extract intent + entities
    ExtAI-->>AIRouter: { intent: CREATE_SCHEDULE, title, datetime, type }
    AIRouter->>SchedSvc: createScheduleItem(data, userId)
    SchedSvc->>DB: INSERT schedule_items + reminder_jobs
    DB-->>SchedSvc: schedule_item
    SchedSvc-->>AIRouter: saved item
    AIRouter-->>ChatAPI: "Noted — saved to Schedule"
    ChatAPI-->>ChatUI: AI response text
    ChatUI-->>User: Show confirmation card
```

### HD Image Preview

![AI Chat: Create Schedule Item](sequence-ai-chat-schedule.png)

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