// src/app/api/settings/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth";
import {
  ensureUserSettingsTable,
  getOrCreateUserSettings,
  setGoogleConnectionByEmail,
  ExternalApiKeyItem,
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
    const aiMode = body.aiMode === "custom" ? "custom" : "builtin";
    const activeKeyId =
      body.activeKeyId !== undefined ? body.activeKeyId : current.activeKeyId;
    const externalKeys: ExternalApiKeyItem[] = Array.isArray(body.externalKeys)
      ? body.externalKeys
      : current.externalKeys;

    // Cari key eksternal yang sedang aktif (jika ada) untuk kompatibilitas kolom tunggal
    const activeExternal =
      externalKeys.find(
        (k) => k.id === activeKeyId && k.status === "connected"
      ) || externalKeys.find((k) => k.status === "connected");

    const activeProvider = String(
      activeExternal?.provider || body.activeProvider || current.activeProvider
    ).trim();
    const activeModel = String(
      activeExternal?.selectedModel || body.activeModel || current.activeModel
    ).trim();
    const apiKey = String(
      activeExternal?.apiKey || body.apiKey || current.apiKey
    ).trim();
    const autoSwitchOptimalAi = Boolean(
      body.autoSwitchOptimalAi ??
        body.autoSwitchOnTokenOut ??
        current.autoSwitchOptimalAi
    );
    const fallbackModelName = String(
      body.fallbackModelName ?? current.fallbackModelName
    ).trim();

    await prisma.$executeRawUnsafe(
      `UPDATE pelita_user_settings
       SET display_name = $1,
           timezone = $2,
           time_format = $3,
           ai_mode = $4,
           active_key_id = $5,
           external_keys_json = $6::jsonb,
           active_provider = $7,
           active_model = $8,
           api_key = $9,
           auto_switch_on_token_out = $10,
           fallback_model_name = $11,
           updated_at = NOW()
       WHERE LOWER(email) = $12;`,
      displayName,
      timezone,
      timeFormat,
      aiMode,
      activeKeyId,
      JSON.stringify(externalKeys),
      activeProvider,
      activeModel,
      apiKey,
      autoSwitchOptimalAi,
      fallbackModelName,
      current.email.toLowerCase()
    );

    await prisma.users.updateMany({
      where: { email: current.email.toLowerCase() },
      data: {
        username: displayName.slice(0, 100),
        timezone: timezone.slice(0, 64),
        allow_external_ai: aiMode === "custom",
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

    if (!dbUser) {
      return NextResponse.json(
        { error: "User account not found." },
        { status: 404 }
      );
    }

    if (dbUser.password_hash) {
      if (!currentPassword) {
        return NextResponse.json(
          { error: "Current local password is required." },
          { status: 400 }
        );
      }
      const isValid = verifyPassword(currentPassword, dbUser.password_hash);
      if (!isValid) {
        return NextResponse.json(
          { error: "Current local password is incorrect." },
          { status: 400 }
        );
      }
    }

    const newScryptHash = hashPassword(newPassword);

    await prisma.users.update({
      where: { id: dbUser.id },
      data: {
        password_hash: newScryptHash,
        auth_method: "LOCAL",
        email_verified: true,
      },
    });

    await prisma.$executeRawUnsafe(
      `UPDATE pelita_user_settings
       SET local_connected = TRUE,
           updated_at = NOW()
       WHERE LOWER(email) = $1;`,
      current.email.toLowerCase()
    );

    const updated = await getOrCreateUserSettings(current.email);
    return NextResponse.json(
      {
        message:
          "Local account password updated! You can sign in with this password or continue using Google.",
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