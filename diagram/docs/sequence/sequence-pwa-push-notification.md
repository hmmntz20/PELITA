# Sequence Diagram — PWA Web Push Notification (Reminder)

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `sequenceDiagram` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
sequenceDiagram
    autonumber
    participant PgBoss as PgBoss Worker
    participant DB as PostgreSQL
    participant WebPushLib as web-push Library
    participant BrowserPush as Browser Push Service
    participant SW as Service Worker (device)
    actor User

    PgBoss->>DB: Poll reminder_jobs WHERE scheduled_at <= NOW()
    DB-->>PgBoss: pending jobs
    loop each pending job
        PgBoss->>DB: SELECT push_subscriptions WHERE user_id = ?
        DB-->>PgBoss: subscription endpoint + keys
        PgBoss->>WebPushLib: sendNotification(subscription, payload)
        WebPushLib->>BrowserPush: HTTP POST encrypted payload
        BrowserPush->>SW: push event
        SW->>User: showNotification(title, body)
        PgBoss->>DB: UPDATE reminder_jobs SET status = 'sent'
    end
```

### HD Image Preview

![PWA Web Push Notification (Reminder)](sequence-pwa-push-notification.png)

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