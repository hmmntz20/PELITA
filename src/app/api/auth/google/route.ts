// src/app/api/auth/google/route.ts
import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAppUrl } from "@/lib/app-url";

const OAUTH_STATE_COOKIE = "pelita_oauth_state";

export async function GET(request: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const appUrl = getAppUrl(request);
  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from") === "settings" ? "settings" : "login";

  if (!clientId) {
    return NextResponse.redirect(
      new URL(
        "/sign-in?error=Google+OAuth+is+not+configured+in+.env+(missing+GOOGLE_CLIENT_ID)",
        request.url
      )
    );
  }

  const nonce = crypto.randomBytes(16).toString("hex");
  const redirectUri = `${appUrl}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    prompt: "select_account",
    state: `${from}:${nonce}`,
  });

  const response = NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  );

  response.cookies.set(OAUTH_STATE_COOKIE, nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  return response;
}
