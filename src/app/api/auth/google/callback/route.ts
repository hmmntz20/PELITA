// src/app/api/auth/google/callback/route.ts
import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  createUserSession,
  initializeDefaultUserResources,
} from "@/lib/auth";
import { setGoogleConnectionByEmail } from "@/lib/settings-auth-store";
import { getAppUrl } from "@/lib/app-url";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const appUrl = getAppUrl(request);

  if (!code) {
    return NextResponse.redirect(
      new URL(
        state === "settings"
          ? "/settings?error=Google+sync+was+cancelled"
          : "/sign-in?error=Google+Sign-In+was+cancelled",
        request.url
      )
    );
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID || "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
        redirect_uri: `${appUrl}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return NextResponse.redirect(
        new URL(
          "/sign-in?error=Failed+to+exchange+Google+OAuth+token",
          request.url
        )
      );
    }

    const profileRes = await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      }
    );

    const profile = await profileRes.json();
    const email = (profile.email as string | undefined)?.toLowerCase();
    const displayName = (profile.name as string | undefined) || "Google User";
    const pictureUrl = (profile.picture as string | undefined) || "";

    if (!email) {
      return NextResponse.redirect(
        new URL(
          "/sign-in?error=Could+not+retrieve+email+from+Google",
          request.url
        )
      );
    }

    let user = await prisma.users.findUnique({ where: { email } });

    if (user) {
      user = await prisma.users.update({
        where: { id: user.id },
        data: {
          email_verified: true,
          username: displayName.slice(0, 50),
        },
      });
    } else {
      const newUserId = crypto.randomUUID();
      user = await prisma.users.create({
        data: {
          id: newUserId,
          email,
          username: displayName.slice(0, 50),
          password_hash: null,
          auth_method: "GOOGLE",
          email_verified: true,
          timezone: "Asia/Jakarta",
          theme: "LIGHT",
          allow_external_ai: false,
          nutrition_reminder: "19:00",
        },
      });

      await initializeDefaultUserResources(newUserId);
    }

    // Simpan status koneksi, nama profil, dan URL foto profil dari Google
    await setGoogleConnectionByEmail(email, true, {
      displayName,
      avatarUrl: pictureUrl,
    });

    await createUserSession(user.id);

    const redirectPath =
      state === "settings" ? "/settings?googleSynced=1" : "/dashboard";
    return NextResponse.redirect(new URL(redirectPath, request.url));
  } catch (error) {
    console.error("[GET /api/auth/google/callback] Error:", error);
    return NextResponse.redirect(
      new URL(
        "/sign-in?error=Google+Sign-In+failed+due+to+server+error",
        request.url
      )
    );
  }
}