# Activity Diagram — Activity Diagram UC-01 & UC-02: Registrasi, Verifikasi Email, Login, dan Dual Connection

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `flowchart TD` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
flowchart TD
    subgraph lane_user["Pengguna"]
      start([●])
      pilih_aksi{Pilih Aksi Autentikasi?}
      isi_daftar[Isi Form Registrasi Lokal]
      klik_verif[Klik Tautan Verifikasi Email]
      pilih_login[Pilih Login Lokal atau Google]
      buka_dual[Tautkan Google / Atur Password di Settings]
      end([◉])
    end

    subgraph lane_ui["UI/PWA Client"]
      tampil_cek_email[Tampilkan Instruksi Cek Email]
      tampil_err_auth[Tampilkan Pesan Kesalahan / Peringatan]
      redirect_app[Redirect ke Dashboard atau AI Chat Shortcut]
    end

    subgraph lane_be["Backend Next.js & Worker"]
      val_daftar{Validasi Zod & Email Unik?}
      cek_smtp{Layanan SMTP Tersedia?}
      simpan_user[Hash Password scrypt & Simpan User]
      val_token{Token Valid & Aktif?}
      aktivasi_akun[Aktivasi Akun email_verified = true]
      cek_metode{Metode Login?}
      cek_verif_tabrakan{Email Terverifikasi & Tanpa Tabrakan Metode?}
      buat_sesi[Buat UserSession & Set Cookie]
      proses_dual[Validasi & Simpan Dual Connection Account]
    end

    subgraph lane_ext["SMTP / Google OAuth"]
      kirim_email[Kirim Token Verifikasi Email]
      oauth_google[Verifikasi OAuth 2.0 Google]
    end


    start --> pilih_aksi
    pilih_aksi -->|Registrasi Lokal| isi_daftar
    isi_daftar --> val_daftar
    val_daftar -->|Tidak| tampil_err_auth
    val_daftar -->|Ya| cek_smtp
    cek_smtp -->|Gagal| tampil_err_auth
    cek_smtp -->|Aktif| simpan_user
    simpan_user --> kirim_email
    kirim_email --> tampil_cek_email
    tampil_cek_email --> klik_verif
    klik_verif --> val_token
    val_token -->|Tidak| tampil_err_auth
    val_token -->|Ya| aktivasi_akun
    aktivasi_akun --> redirect_app
    pilih_aksi -->|Login| pilih_login
    pilih_login --> cek_metode
    cek_metode -->|Lokal| cek_verif_tabrakan
    cek_metode -->|Google Sign-In| oauth_google
    oauth_google --> cek_verif_tabrakan
    cek_verif_tabrakan -->|Tidak| tampil_err_auth
    cek_verif_tabrakan -->|Ya| buat_sesi
    buat_sesi --> redirect_app
    pilih_aksi -->|Dual Connection| buka_dual
    buka_dual --> proses_dual
    proses_dual --> redirect_app
    tampil_err_auth --> end
    redirect_app --> end
```

### HD Image Preview

![Activity Diagram UC-01 & UC-02: Registrasi, Verifikasi Email, Login, dan Dual Connection](activity-uc01-uc02-auth-dual-connection.png)

---

## Legend

| Shape | Arti |
|:---|:---|
| **● (oval)** | Initial Node — mulai aktivitas |
| **◉ (oval ganda)** | Activity Final Node — selesai |
| **[persegi]** | Action — langkah aksi/aktivitas |
| **{belah ketupat}** | Decision/Merge Node — percabangan kondisi |
| **[/miring/]** | Fork/Join — paralel aktivitas |
| **subgraph** | Swimlane — aktor/komponen yang bertanggung jawab |