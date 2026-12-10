# Activity Diagram — Activity Diagram UC-09 & UC-10: Pengingat PWA Web Push, Settings, dan Ekspor CSV/PDF/JSON

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `flowchart TD` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
flowchart TD
    subgraph lane_user["Pengguna"]
      start([●])
      pilih_alur{Pemicu Proses?}
      ubah_settings[Ubah Profil, Tema, Izin Web Push, atau Toggle AI Eksternal]
      pilih_ekspor[Pilih Domain, Rentang Tanggal & Format CSV/PDF/JSON]
      terima_notif[Pengguna Menerima Pengingat]
      unduh_file[Unduh Berkas CSV, PDF, atau JSON]
      end([◉])
    end

    subgraph lane_ui["UI/PWA Client & Service Worker"]
      tampil_simpan_set[Tampilkan Konfirmasi Pengaturan Tersimpan]
      tampil_push_sw[Service Worker Tampilkan Push Notification]
      tampil_in_app[Tampilkan Notifikasi pada Ikon Lonceng UI]
    end

    subgraph lane_be["Backend Next.js & PgBoss Worker"]
      simpan_settings[Validasi & Simpan Preferensi Pengguna]
      query_generate[Query Data Terotorisasi & Generate Berkas Ekspor]
      poll_reminder[Ambil ReminderJob Jatuh Tempo & PushSubscription]
      cek_push_hasil{Pengiriman Web Push Berhasil?}
      simpan_fallback[Catat Fallback ke InAppNotification]
      update_job[Perbarui Status ReminderJob di DB]
    end

    subgraph lane_ext["Browser Push Service"]
      kirim_web_push[Kirim Payload Web Push Terenkripsi]
    end


    start --> pilih_alur
    pilih_alur -->|Pengingat Terjadwal UC-09| poll_reminder
    poll_reminder --> kirim_web_push
    kirim_web_push --> cek_push_hasil
    cek_push_hasil -->|Ya| tampil_push_sw
    tampil_push_sw --> terima_notif
    cek_push_hasil -->|Gagal| simpan_fallback
    simpan_fallback --> tampil_in_app
    tampil_in_app --> terima_notif
    terima_notif --> update_job
    update_job --> end
    pilih_alur -->|Settings UC-10| ubah_settings
    ubah_settings --> simpan_settings
    simpan_settings --> tampil_simpan_set
    tampil_simpan_set --> end
    pilih_alur -->|Ekspor Data UC-10| pilih_ekspor
    pilih_ekspor --> query_generate
    query_generate --> unduh_file
    unduh_file --> end
```

### HD Image Preview

![Activity Diagram UC-09 & UC-10: Pengingat PWA Web Push, Settings, dan Ekspor CSV/PDF/JSON](activity-uc09-uc10-reminder-settings-export.png)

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