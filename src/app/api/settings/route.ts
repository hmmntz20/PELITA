// src/app/api/settings/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth";
import {
  ensureUserSettingsTable,
  getOrCreateUserSettings,
  setGoogleConnectionByEmail,
} from "@/lib/settings-auth-store";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const emailParam = searchParams.get("email") || undefined;
    const settings = await getOrCreateUserSettings(emailParam);
    return NextResponse.json({ settings }, { status: 200 });
  } catch (error) {
    console.error("[GET /api/settings] Error:", error);
    return NextResponse.json(
      { error: "Failed to load user settings." },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    await ensureUserSettingsTable();
    const body = await req.json();
    const current = await getOrCreateUserSettings(body.email);

    if (typeof body.toggleGoogle === "boolean") {
      const merged = await setGoogleConnectionByEmail(
        current.email,
        body.toggleGoogle
      );
      return NextResponse.json({ settings: merged }, { status: 200 });
    }

    const displayName =
      String(body.displayName ?? current.displayName).trim() || "Hamam";
    const timezone = String(body.timezone ?? current.timezone).trim();
    const timeFormat = body.timeFormat === "12h" ? "12h" : "24h";
    const aiProvider =
      body.aiProvider === "local"
        ? "local"
        : body.aiProvider === "openrouter"
        ? "openrouter"
        : current.aiProvider;

    await prisma.$executeRawUnsafe(
      `UPDATE pelita_user_settings
       SET display_name = $1,
           timezone = $2,
           time_format = $3,
           ai_provider = $4,
           updated_at = NOW()
       WHERE LOWER(email) = $5;`,
      displayName,
      timezone,
      timeFormat,
      aiProvider,
      current.email.toLowerCase()
    );

    await prisma.users.updateMany({
      where: { email: current.email.toLowerCase() },
      data: {
        username: displayName.slice(0, 100),
        timezone: timezone.slice(0, 64),
        allow_external_ai: aiProvider === "openrouter",
      },
    });

    const updated = await getOrCreateUserSettings(current.email);
    return NextResponse.json({ settings: updated }, { status: 200 });
  } catch (error) {
    console.error("[PUT /api/settings] Error:", error);
    return NextResponse.json(
      { error: "Failed to save settings." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await ensureUserSettingsTable();
    const body = await req.json();

    const currentPassword = String(body.currentPassword || "");
    const newPassword = String(body.newPassword || "");

    if (!currentPassword) {
      return NextResponse.json(
        { error: "Current local password is required." },
        { status: 400 }
      );
    }

    if (
      newPassword.length < 8 ||
      !/[A-Za-z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword)
    ) {
      return NextResponse.json(
        {
          error:
            "New password must be at least 8 characters and contain both letters and numbers.",
        },
        { status: 400 }
      );
    }

    const current = await getOrCreateUserSettings(body.email);
    const dbUser = await prisma.users.findUnique({
      where: { email: current.email.toLowerCase() },
    });

    if (
      dbUser?.password_hash &&
      !(await verifyPassword(currentPassword, dbUser.password_hash))
    ) {
      return NextResponse.json(
        { error: "Current local password is incorrect." },
        { status: 400 }
      );
    }

    const newHash = await hashPassword(newPassword);

    if (dbUser) {
      await prisma.users.update({
        where: { id: dbUser.id },
        data: { password_hash: newHash },
      });
    }

    await prisma.$executeRawUnsafe(
      `UPDATE pelita_user_settings
       SET local_connected = TRUE, updated_at = NOW()
       WHERE LOWER(email) = $1;`,
      current.email.toLowerCase()
    );

    const updated = await getOrCreateUserSettings(current.email);
    return NextResponse.json(
      {
        message: "Local account password updated successfully.",
        settings: updated,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[PATCH /api/settings] Error:", error);
    return NextResponse.json(
      { error: "Failed to update local password." },
      { status: 500 }
    );
  }
}