# Activity Diagram — Activity Diagram UC-08: Pencatatan Asupan Nutrisi, Air Putih, dan Note Koreksi Foto

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `flowchart TD` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
flowchart TD
    subgraph lane_user["Pengguna"]
      start([●])
      pilih_catat{Jenis Pencatatan Asupan?}
      catat_manual_fav[Catat Makanan Manual, Custom Food, atau Favorit]
      catat_air[Catat Asupan Air Putih dalam ml]
      unggah_foto_note[Unggah Foto Makanan & Isi Note Koreksi]
      koreksi_draf[Sesuaikan Porsi / Item & Konfirmasi]
      end([◉])
    end

    subgraph lane_ui["UI/PWA Client"]
      tampil_draf_est[Tampilkan Draf Multi-Item Berlabel Estimate]
      tampil_err_nut[Tampilkan Pesan Validasi Nutrisi]
      update_progres_nut[Perbarui Dashboard 8 Metrik Nutrisi Harian]
    end

    subgraph lane_be["Backend Nutrition Service"]
      val_nutrisi{Validasi Skema Nutrisi Zod?}
      simpan_meal[Simpan MealLog, MealLogItem & Opsional Favorit]
      hitung_metrik[Hitung Progres Target Minimum vs Batas Maksimum]
    end

    subgraph lane_ai["Layanan AI Vision"]
      estimasi_foto[Analisis Foto + Note untuk Estimasi 8 Nutrisi]
    end


    start --> pilih_catat
    pilih_catat -->|Manual / Favorit| catat_manual_fav
    catat_manual_fav --> val_nutrisi
    pilih_catat -->|Air Putih| catat_air
    catat_air --> val_nutrisi
    pilih_catat -->|Foto + Note Koreksi| unggah_foto_note
    unggah_foto_note --> estimasi_foto
    estimasi_foto --> tampil_draf_est
    tampil_draf_est --> koreksi_draf
    koreksi_draf --> val_nutrisi
    val_nutrisi -->|Tidak| tampil_err_nut
    tampil_err_nut --> end
    val_nutrisi -->|Ya| simpan_meal
    simpan_meal --> hitung_metrik
    hitung_metrik --> update_progres_nut
    update_progres_nut --> end
```

### HD Image Preview

![Activity Diagram UC-08: Pencatatan Asupan Nutrisi, Air Putih, dan Note Koreksi Foto](activity-uc08-nutrition-water-photo.png)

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