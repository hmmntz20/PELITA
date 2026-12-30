// src/app/api/auth/google/callback/route.ts
import crypto from "crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  createUserSession,
  initializeDefaultUserResources,
} from "@/lib/auth";
import { setGoogleConnectionByEmail } from "@/lib/settings-auth-store";
import { getAppUrl } from "@/lib/app-url";

const OAUTH_STATE_COOKIE = "pelita_oauth_state";

function verifyOAuthState(
  stateParam: string | null,
  cookieNonce: string | undefined
): { valid: true; from: "settings" | "login" } | { valid: false } {
  if (!stateParam || !cookieNonce) return { valid: false };
  const sepIdx = stateParam.indexOf(":");
  if (sepIdx <= 0) return { valid: false };

  const intent = stateParam.slice(0, sepIdx);
  const stateNonce = stateParam.slice(sepIdx + 1);
  if (intent !== "settings" && intent !== "login") return { valid: false };
  if (!stateNonce) return { valid: false };

  const a = Buffer.from(stateNonce, "utf8");
  const b = Buffer.from(cookieNonce, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false };
  }

  return { valid: true, from: intent };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const stateParam = searchParams.get("state");
  const appUrl = getAppUrl(request);

  const cookieStore = await cookies();
  const cookieNonce = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
  cookieStore.delete(OAUTH_STATE_COOKIE);

  const verifiedState = verifyOAuthState(stateParam, cookieNonce);
  if (!verifiedState.valid) {
    return NextResponse.redirect(
      new URL("/sign-in?error=invalid_state", request.url)
    );
  }
  const from = verifiedState.from;

  if (!code) {
    return NextResponse.redirect(
      new URL(
        from === "settings"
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
      from === "settings" ? "/settings?googleSynced=1" : "/dashboard";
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