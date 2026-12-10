# PELITA — Diagram Generator

Semua script generator dan output diagram ada di folder ini.

```
diagram/
├── gen/              ← Script generator (sumber)
│   ├── index.ts      ← Entry point utama
│   ├── class.ts      ← Class Diagram (auto dari Prisma schema)
│   ├── er.ts         ← ER Diagram (auto dari Prisma schema)
│   ├── usecase.ts    ← Use Case Diagram (dari config.json)
│   ├── sequence.ts   ← Sequence Diagram (dari config.json)
│   ├── activity.ts   ← Activity Diagram (dari config.json)
│   ├── state.ts      ← State Diagram (dari config.json)
│   ├── config.json   ← Konfigurasi terpusat semua diagram
│   └── lib/
│       ├── core.ts          ← Shared: render SVG, PNG, Markdown
│       └── prisma-parser.ts ← Parser schema.prisma
└── docs/             ← Output diagram (di-generate, jangan edit manual)
    ├── class-diagram.md / .svg / .png
    ├── er-diagram.md / .svg / .png
    ├── usecase-diagram.md / .svg / .png
    ├── sequence-*.md / .svg / .png
    ├── activity-*.md / .svg / .png
    └── state-*.md / .svg / .png
```

## Cara Pakai

```bash
# Generate semua diagram (tanpa PNG, lebih cepat)
npm run diagram:all

# Generate semua diagram + export PNG HD
npm run diagram:all-hd

# Generate satu tipe saja
npm run diagram:class
npm run diagram:er
npm run diagram:usecase
npm run diagram:sequence
npm run diagram:activity
npm run diagram:state

# Generate sequence tertentu (berdasarkan id di config.json)
npx tsx diagram/gen/index.ts --type sequence --id login

# Opsi tambahan
npx tsx diagram/gen/index.ts --type class --scale 3 --theme zinc-dark
npx tsx diagram/gen/index.ts --type all --no-png --no-svg  # hanya .md
```

## Diagram yang Tersedia

| Tipe | File Output | Sumber Data |
|:---|:---|:---|
| **Class Diagram** | `docs/class-diagram.*` | Auto dari `prisma/schema.prisma` |
| **ER Diagram** | `docs/er-diagram.*` | Auto dari `prisma/schema.prisma` |
| **Use Case Diagram** | `docs/usecase-diagram.*` | `gen/config.json` → `usecase` |
| **Sequence Diagrams** | `docs/sequence-*.* ` | `gen/config.json` → `sequence.sequences` |
| **Activity Diagrams** | `docs/activity-*.* ` | `gen/config.json` → `activity.activities` |
| **State Diagrams** | `docs/state-*.*` | `gen/config.json` → `state.stateDiagrams` |

## Menambah Diagram Baru

### Sequence / Activity / State Diagram
Edit `gen/config.json` dan tambahkan entri baru di array yang sesuai (`sequences`, `activities`, `stateDiagrams`). Setiap entri wajib punya `id` unik dan `title`.

### Class / ER Diagram
Cukup update `prisma/schema.prisma` — diagram akan otomatis diperbarui saat di-generate ulang.

## Output Format
Setiap diagram menghasilkan tiga file:
- **`.md`** — Markdown dengan Mermaid code block (bisa dibuka di GitHub/Obsidian)
- **`.svg`** — Vektor scalable (cocok untuk dokumen)
- **`.png`** — Raster HD (cocok untuk presentasi/Word)
