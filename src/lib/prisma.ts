// src/lib/prisma.ts
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const rawConnectionString = process.env.DATABASE_URL ?? "";

function buildPoolConfig(urlStr: string) {
  const isLocal =
    !urlStr ||
    urlStr.includes("localhost") ||
    urlStr.includes("127.0.0.1") ||
    urlStr.includes("pelita-db");

  if (isLocal) {
    return { connectionString: urlStr };
  }

  let cleanUrl = urlStr;
  try {
    const parsed = new URL(urlStr);
    parsed.searchParams.delete("sslmode");
    cleanUrl = parsed.toString();
  } catch {
    // fallback ke URL asli jika parsing gagal
  }

  return {
    connectionString: cleanUrl,
    ssl: { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 20_000,
  };
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient() {
  const adapter = new PrismaPg(buildPoolConfig(rawConnectionString));
  return new PrismaClient({
    adapter,
    log: ["error", "warn"],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
