# Activity Diagram — Activity Diagram UC-04 & UC-05: Transaksi Keuangan, OCR Struk, dan Kalkulasi Saldo

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `flowchart TD` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
flowchart TD
    subgraph lane_user["Pengguna"]
      start([●])
      pilih_input{Metode Input Transaksi?}
      isi_manual[Isi Form Income, Expense, atau Refund]
      unggah_struk[Unggah Foto Struk Belanja]
      review_ocr[Periksa & Konfirmasi Draf OCR]
      end([◉])
    end

    subgraph lane_ui["UI/PWA Client"]
      tampil_draf_ocr[Tampilkan Tabel Review Line Items OCR]
      tampil_err_fin[Tampilkan Error Validasi / Duplikat]
      tampil_ringkasan[Tampilkan Bukti & Ringkasan Saldo Terbaru]
    end

    subgraph lane_be["Backend Finance Service"]
      val_zod_dup{Validasi Zod, Idempotensi & Bebas Duplikasi?}
      simpan_tx[Simpan Transaksi & Tautan Refund jika Ada]
      hitung_saldo[Hitung Ulang Saldo Wallet & Net Spending]
      cek_backdated{Transaksi Backdated?}
      cek_anggaran{Net Spending Mencapai Ambang 80% atau 100%?}
      buat_notif_budget[Buat Peringatan Anggaran In-App]
    end

    subgraph lane_ai["Layanan OCR/AI"]
      ekstrak_ocr[Ekstraksi Item & Nominal via OCR/AI]
    end


    start --> pilih_input
    pilih_input -->|Input Manual| isi_manual
    isi_manual --> val_zod_dup
    pilih_input -->|OCR Struk| unggah_struk
    unggah_struk --> ekstrak_ocr
    ekstrak_ocr --> tampil_draf_ocr
    tampil_draf_ocr --> review_ocr
    review_ocr --> val_zod_dup
    val_zod_dup -->|Tidak| tampil_err_fin
    tampil_err_fin --> end
    val_zod_dup -->|Ya| simpan_tx
    simpan_tx --> hitung_saldo
    hitung_saldo --> cek_backdated
    cek_backdated -->|Ya| tampil_ringkasan
    cek_backdated -->|Tidak| cek_anggaran
    cek_anggaran -->|Ya| buat_notif_budget
    buat_notif_budget --> tampil_ringkasan
    cek_anggaran -->|Tidak| tampil_ringkasan
    tampil_ringkasan --> end
```

### HD Image Preview

![Activity Diagram UC-04 & UC-05: Transaksi Keuangan, OCR Struk, dan Kalkulasi Saldo](activity-uc04-uc05-finance-ocr-saldo.png)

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