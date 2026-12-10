# Sequence Diagram — Login Flow (Email/Password)

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `sequenceDiagram` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Browser as Browser (Next.js)
    participant AuthAPI as Auth API Route
    participant AuthSvc as AuthService
    participant DB as PostgreSQL

    User->>Browser: Submit login form (email, password)
    Browser->>AuthAPI: POST /api/auth/sign-in
    AuthAPI->>AuthSvc: login(email, password)
    AuthSvc->>DB: SELECT user WHERE email = ?
    DB-->>AuthSvc: User row
    alt password valid & email verified
        AuthSvc->>DB: INSERT user_sessions
        DB-->>AuthSvc: session_id
        AuthSvc-->>AuthAPI: session token
        AuthAPI-->>Browser: 200 OK + Set-Cookie: session
        Browser-->>User: Redirect to Dashboard
    else wrong password / email not verified
        AuthSvc-->>AuthAPI: Error: invalid credentials
        AuthAPI-->>Browser: 401 Unauthorized
        Browser-->>User: Show error message
    end
```

### HD Image Preview

![Login Flow (Email/Password)](sequence-login.png)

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