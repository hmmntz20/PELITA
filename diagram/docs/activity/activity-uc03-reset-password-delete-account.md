# Activity Diagram — Activity Diagram UC-03: Reset Password dan Penghapusan Akun Permanen

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `flowchart TD` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
flowchart TD
    subgraph lane_user["Pengguna"]
      start([●])
      pilih_uc03{Pilih Aksi Keamanan Akun?}
      input_email[Masukkan Email Akun Lokal]
      input_pw_baru[Buka Tautan & Isi Password Baru]
      reauth_konfirm[Autentikasi Ulang & Konfirmasi Eksplisit DELETE]
      end([◉])
    end

    subgraph lane_ui["UI/PWA Client"]
      tampil_notif_reset[Tampilkan Notifikasi Tautan Terkirim]
      tampil_err_uc03[Tampilkan Pesan Gagal / Token Kedaluwarsa]
      redirect_login[Redirect ke Halaman Login]
    end

    subgraph lane_be["Backend Next.js & PostgreSQL"]
      cek_akun_lokal{Akun Lokal Ditemukan?}
      buat_token_reset[Generate Token Reset Sekali Pakai]
      val_token_reset{Token Valid & Belum Kedaluwarsa?}
      update_password[Simpan Hash Password Baru & Cabut Sesi Lama]
      val_reauth{Re-Auth & Konfirmasi Valid?}
      hapus_permanen[Hapus Permanen Data Domain, Lampiran, Push & Sesi]
    end

    subgraph lane_ext["Layanan Email SMTP"]
      kirim_link_reset[Kirim Tautan Reset Password]
    end


    start --> pilih_uc03
    pilih_uc03 -->|Reset Password| input_email
    input_email --> cek_akun_lokal
    cek_akun_lokal -->|Tidak| tampil_err_uc03
    cek_akun_lokal -->|Ya| buat_token_reset
    buat_token_reset --> kirim_link_reset
    kirim_link_reset --> tampil_notif_reset
    tampil_notif_reset --> input_pw_baru
    input_pw_baru --> val_token_reset
    val_token_reset -->|Tidak| tampil_err_uc03
    val_token_reset -->|Ya| update_password
    update_password --> redirect_login
    pilih_uc03 -->|Hapus Akun Permanen| reauth_konfirm
    reauth_konfirm --> val_reauth
    val_reauth -->|Tidak| tampil_err_uc03
    val_reauth -->|Ya| hapus_permanen
    hapus_permanen --> redirect_login
    tampil_err_uc03 --> end
    redirect_login --> end
```

### HD Image Preview

![Activity Diagram UC-03: Reset Password dan Penghapusan Akun Permanen](activity-uc03-reset-password-delete-account.png)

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