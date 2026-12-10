/**
 * diagram/gen/lib/prisma-parser.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Parser untuk `prisma/schema.prisma`:
 *   - Mengekstrak semua model, field, FK, enum, dan relasi
 *   - Digunakan bersama oleh class.ts dan er.ts
 */

import * as fs from "fs";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ParsedField {
  name: string;
  type: string;
  array: boolean;
  optional: boolean;
  isPrivate: boolean;
  isRelation: boolean;
  rawLine: string;
}

export interface ParsedEnum {
  name: string;
  values: string[];
}

export interface ParsedModel {
  rawName: string;
  fields: ParsedField[];
  fkFields: Set<string>;
}

export interface ParsedSchema {
  models: Map<string, ParsedModel>;
  enums: ParsedEnum[];
}

// ─── Constants ────────────────────────────────────────────────────────────────

export const PRISMA_SCALARS = new Set([
  "String",
  "Int",
  "Boolean",
  "DateTime",
  "Decimal",
  "Json",
  "Float",
  "BigInt",
  "Bytes",
]);

const PRIVATE_PATTERNS = [
  /password/i,
  /token_hash/i,
  /secret/i,
  /_key$/i,
  /^salt$/i,
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function isSensitiveField(fieldName: string): boolean {
  return PRIVATE_PATTERNS.some((re) => re.test(fieldName));
}

/** Mengubah snake_case plural (mis. `user_sessions`) menjadi PascalCase (`UserSession`). */
export function toDefaultClassName(rawName: string): string {
  if (!rawName.includes("_") && /^[A-Z]/.test(rawName)) return rawName;
  const parts = rawName.split("_").filter(Boolean);
  return parts
    .map((part, idx) => {
      let word = part;
      if (idx === parts.length - 1 && word.length > 3) {
        if (word.endsWith("ies")) {
          word = word.slice(0, -3) + "y";
        } else if (word.endsWith("statuses")) {
          word = word.slice(0, -2);
        } else if (word.endsWith("s") && !word.endsWith("ss")) {
          word = word.slice(0, -1);
        }
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join("");
}

// ─── Parser ───────────────────────────────────────────────────────────────────

export function parsePrismaSchema(schemaPath: string): ParsedSchema {
  const src = fs.readFileSync(schemaPath, "utf-8");
  const models = new Map<string, ParsedModel>();
  const enums: ParsedEnum[] = [];

  for (const em of src.matchAll(/^enum\s+(\w+)\s*\{([^}]+)\}/gm)) {
    const values = em[2]
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("//") && !l.startsWith("@@"));
    enums.push({ name: em[1], values });
  }

  const enumNames = new Set(enums.map((e) => e.name));
  const modelNames = new Set(
    [...src.matchAll(/^model\s+(\w+)\s*\{/gm)].map((m) => m[1])
  );

  for (const mm of src.matchAll(/^model\s+(\w+)\s*\{([^}]+)\}/gm)) {
    const [, rawName, body] = mm;
    const fields: ParsedField[] = [];
    const fkFields = new Set<string>();

    for (const rawLine of body.split("\n")) {
      const line = rawLine.trim();
      if (!line || line.startsWith("//") || line.startsWith("@")) continue;

      const relFieldsMatch = line.match(/@relation\([^)]*fields:\s*\[([^\]]+)\]/);
      if (relFieldsMatch) {
        for (const fk of relFieldsMatch[1].split(",")) {
          const cleanFk = fk.trim();
          if (cleanFk) fkFields.add(cleanFk);
        }
      }

      const fm = line.match(/^(\w+)\s+(\w+)(\[\])?(\?)?/);
      if (!fm) continue;
      const [, fieldName, fieldType, arrFlag, optFlag] = fm;
      const isModelRef = modelNames.has(fieldType);
      const isEnumRef = enumNames.has(fieldType);

      if (!PRISMA_SCALARS.has(fieldType) && !isModelRef && !isEnumRef) continue;

      const mappedType = line.includes("@db.Uuid")
        ? "UUID"
        : fieldType === "Json"
          ? "JSON"
          : fieldType;

      fields.push({
        name: fieldName,
        type: mappedType,
        array: !!arrFlag,
        optional: !!optFlag,
        isPrivate: isSensitiveField(fieldName),
        isRelation: isModelRef,
        rawLine: line,
      });
    }

    models.set(rawName, { rawName, fields, fkFields });
  }

  return { models, enums };
}
