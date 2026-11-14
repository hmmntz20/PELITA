// src/app/api/auth/forgot-password/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import {
  ensureUserSettingsTable,
  getOrCreateUserSettings,
} from "@/lib/settings-auth-store";

export async function POST(req: NextRequest) {
  try {
    await ensureUserSettingsTable();
    const body = await req.json();

    const email = String(body.email || "").trim().toLowerCase();
    const newPassword = body.newPassword ? String(body.newPassword) : null;

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const dbUser = await prisma.users.findUnique({
      where: { email },
    });

    if (!dbUser) {
      return NextResponse.json(
        { error: "No account found with that email address." },
        { status: 404 }
      );
    }

    const userSettings = await getOrCreateUserSettings(email);

    // Tahap 1: Verifikasi email sebelum menampilkan input password baru
    if (!newPassword) {
      return NextResponse.json(
        {
          step: "verify_reset",
          email: dbUser.email,
          googleConnected: userSettings.googleConnected,
          message:
            "Account found. Setting a new password will update your Local Account login without unlinking your Google sign-in.",
        },
        { status: 200 }
      );
    }

    // Tahap 2: Simpan password Local yang baru menggunakan scrypt dari src/lib/auth.ts
    if (
      newPassword.length < 8 ||
      !/[A-Za-z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword)
    ) {
      return NextResponse.json(
        {
          error:
            "New local password must be at least 8 characters and include both letters and numbers.",
        },
        { status: 400 }
      );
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
      email
    );

    return NextResponse.json(
      {
        step: "completed",
        message:
          "Your Local Account password has been reset successfully. You can now sign in with your email & new password or via Google.",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[POST /api/auth/forgot-password] Error:", error);
    return NextResponse.json(
      { error: "Failed to process password reset." },
      { status: 500 }
    );
  }
}