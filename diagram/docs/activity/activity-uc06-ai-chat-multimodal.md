# Activity Diagram — Activity Diagram UC-06: Interaksi AI Chat Multimodal dan Kartu Klarifikasi Interaktif

> **Source:** `diagram/gen/config.json`
> **Notation:** UML 2.5 · Format: Mermaid `flowchart TD` · Theme: `zinc-dark`
> **Generated:** November 25, 2026

---

```mermaid
flowchart TD
    subgraph lane_user["Pengguna"]
      start([●])
      kirim_input[Kirim Pesan Teks, Suara, atau Foto]
      respon_kartu[Lengkapi / Koreksi Pilihan pada Kartu]
      konfirm_hapus{Setuju Hapus Permanen?}
      end([◉])
    end

    subgraph lane_ui["UI/PWA Client"]
      tampil_out_of_scope[Balas Penolakan Pesan di Luar Konteks]
      tampil_kartu_klarif[Tampilkan Kartu Klarifikasi Interaktif]
      tampil_konfirm_hapus[Tampilkan Kartu Konfirmasi Hapus Permanen]
      tampil_noted[Tampilkan Respons Noted - Saved & Kartu Aksi]
    end

    subgraph lane_be["Backend AI Orchestrator"]
      praproses[Pra-proses STT / OCR & Cek Izin AI]
      cek_relevan{Sesuai Konteks Domain PELITA?}
      cek_lengkap{Data Entitas Lengkap & Jelas?}
      cek_aksi_hapus{Mengandung Aksi Penghapusan?}
      val_simpan_domain[Validasi Backend Zod & Eksekusi ke Domain]
    end

    subgraph lane_ai["Layanan AI Lokal/Eksternal"]
      klasifikasi_ekstrak[Klasifikasi Intent & Ekstrak Entitas Lintas-Domain]
    end


    start --> kirim_input
    kirim_input --> praproses
    praproses --> klasifikasi_ekstrak
    klasifikasi_ekstrak --> cek_relevan
    cek_relevan -->|Tidak| tampil_out_of_scope
    tampil_out_of_scope --> end
    cek_relevan -->|Ya| cek_lengkap
    cek_lengkap -->|Belum| tampil_kartu_klarif
    tampil_kartu_klarif --> respon_kartu
    respon_kartu --> cek_lengkap
    cek_lengkap -->|Ya| cek_aksi_hapus
    cek_aksi_hapus -->|Ya| tampil_konfirm_hapus
    tampil_konfirm_hapus --> konfirm_hapus
    konfirm_hapus -->|Batal| end
    konfirm_hapus -->|Ya| val_simpan_domain
    cek_aksi_hapus -->|Tidak| val_simpan_domain
    val_simpan_domain --> tampil_noted
    tampil_noted --> end
```

### HD Image Preview

![Activity Diagram UC-06: Interaksi AI Chat Multimodal dan Kartu Klarifikasi Interaktif](activity-uc06-ai-chat-multimodal.png)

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