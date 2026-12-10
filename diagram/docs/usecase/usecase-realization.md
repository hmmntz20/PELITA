# Use Case Realization Diagram — Diagram Realisasi Use Case Sistem PELITA

> **Source:** `diagram/gen/config.json` (section `usecase.realization`)
> **Notation:** UML 2.5 · Format: Mermaid `flowchart LR` (UML 2.5 — BCE Subsystem Realization) · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
flowchart LR
    calon_pengguna["«actor»\nCalon Pengguna\n(Unauthenticated User)"]
    pengguna_terdaftar["«actor»\nPengguna Terdaftar\n(Authenticated User)"]

    subgraph UseCases["Use Case Sistem PELITA (SRS)"]
        uc_01(["UC-01: Registrasi & Verifikasi Email Akun Lokal"])
        uc_02(["UC-02: Login Pengguna Lokal, Google Sign-In & Dual Connection"])
        uc_03(["UC-03: Pemulihan/Ubah/Set Password & Hapus Akun Permanen"])
        uc_04(["UC-04: Kelola Wallet, Kategori, dan Anggaran Keuangan"])
        uc_05(["UC-05: Pencatatan Transaksi Keuangan, OCR Struk & Kalkulasi Saldo"])
        uc_06(["UC-06: Interaksi AI Chat Multimodal, Kartu Klarifikasi & Persistensi"])
        uc_07(["UC-07: Kelola Agenda Terpadu, OCR Agenda WA & Recurrence"])
        uc_08(["UC-08: Kelola Profil Nutrisi, Makanan/Air Putih & Note Koreksi Foto"])
        uc_09(["UC-09: Visualisasi Dashboard, Pengaturan & Ekspor CSV/PDF/JSON"])
        uc_10(["UC-10: Pengiriman Pengingat Terjadwal via PWA Web Push & In-App"])
    end

    subgraph Subsystems["Subsistem Layanan Perancangan (SDD — Pola BCE)"]
        auth_subsystem["«subsystem»\nAuthSubsystem\nDual Connection Account, Session & SMTP"]
        finance_subsystem["«subsystem»\nFinanceSubsystem\nWallet, Income & Expense, OCR Struk"]
        aichat_subsystem["«subsystem»\nAIChatSubsystem\nQwen3-VL-8B, Faster-Whisper & ChatMessage"]
        schedule_subsystem["«subsystem»\nScheduleSubsystem\nAgenda Terpadu, OCR WA & Recurrence"]
        nutrition_subsystem["«subsystem»\nNutritionSubsystem\nProfil, MealLog, Air Putih & Note Foto"]
        dashboard_export_subsystem["«subsystem»\nDashboardExportSubsystem\nDashboard, Settings & Ekspor CSV/PDF/JSON"]
        reminder_pwa_subsystem["«subsystem»\nReminderPWASubsystem\npg-boss Scheduler & PWA Web Push"]
    end

    calon_pengguna --- uc_01
    calon_pengguna --- uc_02
    pengguna_terdaftar --- uc_02
    calon_pengguna --- uc_03
    pengguna_terdaftar --- uc_03
    pengguna_terdaftar --- uc_04
    pengguna_terdaftar --- uc_05
    pengguna_terdaftar --- uc_06
    pengguna_terdaftar --- uc_07
    pengguna_terdaftar --- uc_08
    pengguna_terdaftar --- uc_09
    pengguna_terdaftar --- uc_10

    uc_01 -.->|«realized by»| auth_subsystem
    uc_02 -.->|«realized by»| auth_subsystem
    uc_03 -.->|«realized by»| auth_subsystem
    uc_04 -.->|«realized by»| finance_subsystem
    uc_05 -.->|«realized by»| finance_subsystem
    uc_06 -.->|«realized by»| aichat_subsystem
    uc_07 -.->|«realized by»| schedule_subsystem
    uc_08 -.->|«realized by»| nutrition_subsystem
    uc_09 -.->|«realized by»| dashboard_export_subsystem
    uc_10 -.->|«realized by»| reminder_pwa_subsystem
```

### HD Image Preview

![Diagram Realisasi Use Case Sistem PELITA](usecase-realization.png)

---

## Legend

| Element | Meaning |
|:---|:---|
| **Stickman Aktor** | Aktor pengguna yang memicu Use Case |
| **Oval** | Use Case fungsional dari dokumen SKPL/SRS (UC-01 s.d. UC-10) |
| **Kotak `«subsystem»`** | Subsistem layanan perancangan (Boundary–Controller–Entity) pada DPPL/SDD |
| **───** | Association — interaksi Aktor terhadap Use Case |
| **- - - ▶ `«realized by»`** | Pemetaan realisasi Use Case ke subsistem perancangan terkait |