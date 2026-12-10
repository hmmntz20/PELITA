# Activity Diagram — Activity Diagram UC-07: Pengelolaan Agenda Terpadu, OCR Agenda WA, dan Recurrence

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `flowchart TD` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
flowchart TD
    subgraph lane_user["Pengguna"]
      start([●])
      pilih_sumber{Sumber Input Agenda?}
      isi_agenda[Isi / Edit Task, Event, Deadline & Recurrence]
      unggah_wa[Unggah Tangkapan Layar Agenda WA]
      konfirm_draf_wa[Review & Konfirmasi Draf Agenda]
      pilih_scope[Pilih Cakupan Kejadian Ini atau Seluruh Seri]
      end([◉])
    end

    subgraph lane_ui["UI/PWA Client"]
      tampil_draf_wa[Tampilkan Draf Agenda Hasil OCR WA]
      tampil_err_sched[Tampilkan Error Validasi Jadwal]
      update_kalender[Perbarui Calendar View & List View]
    end

    subgraph lane_be["Backend Schedule Service & Worker"]
      cek_edit_berulang{Mengubah Agenda Berulang?}
      val_schedule{Validasi Zod & Zona Waktu Asia/Jakarta?}
      simpan_agenda[Simpan ScheduleItem & RecurrenceRule]
      jadwalkan_reminder[Jadwalkan ReminderJob ke pg-boss]
    end

    subgraph lane_ai["Layanan OCR/AI"]
      ekstrak_wa[Ekstrak Judul, Tanggal & Waktu via OCR/AI]
    end


    start --> pilih_sumber
    pilih_sumber -->|Manual| isi_agenda
    isi_agenda --> cek_edit_berulang
    pilih_sumber -->|OCR Agenda WA| unggah_wa
    unggah_wa --> ekstrak_wa
    ekstrak_wa --> tampil_draf_wa
    tampil_draf_wa --> konfirm_draf_wa
    konfirm_draf_wa --> cek_edit_berulang
    cek_edit_berulang -->|Ya| pilih_scope
    pilih_scope --> val_schedule
    cek_edit_berulang -->|Tidak| val_schedule
    val_schedule -->|Tidak| tampil_err_sched
    tampil_err_sched --> end
    val_schedule -->|Ya| simpan_agenda
    simpan_agenda --> jadwalkan_reminder
    jadwalkan_reminder --> update_kalender
    update_kalender --> end
```

### HD Image Preview

![Activity Diagram UC-07: Pengelolaan Agenda Terpadu, OCR Agenda WA, dan Recurrence](activity-uc07-schedule-ocr-recurrence.png)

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