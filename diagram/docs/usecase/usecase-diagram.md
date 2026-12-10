# Use Case Diagram — Usecase Diagram Sistem PELITA

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `flowchart LR` (UML 2.5) · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
flowchart LR
    calon_pengguna["«actor»\nCalon Pengguna\n(Unauthenticated User)"]
    pengguna_terdaftar["«actor»\nPengguna Terdaftar\n(Authenticated User)"]

    subgraph SystemBoundary["Sistem PELITA (Personal Life Assistant)"]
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

```

### HD Image Preview

![Usecase Diagram Sistem PELITA](usecase-diagram.png)

---

## Legend

| Element | Meaning |
|:---|:---|
| **Stickman Aktor** | Aktor di luar batas sistem yang berinteraksi dengan PELITA |
| **Kotak Sistem** | System Boundary — ruang lingkup Sistem PELITA |
| **Oval** | Use Case — fungsionalitas utama sistem (UC-01 s.d. UC-10) |
| **───** | Association — interaksi antara Aktor dan Use Case |
| **- - - ▶ `«include»`** | Use Case utama selalu menyertakan sub-Use Case target |
| **- - - ▶ `«extend»`** | Use Case opsional memperluas perilaku Use Case target |