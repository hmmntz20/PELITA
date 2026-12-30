// src/proxy.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE_NAME, sha256Hash } from "@/lib/auth";

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  const signInUrl = new URL("/sign-in", request.url);
  const fullTarget = `${pathname}${search}`;
  if (fullTarget.startsWith("/") && !fullTarget.startsWith("//")) {
    signInUrl.searchParams.set("redirect", fullTarget);
  }

  if (!rawToken) {
    return NextResponse.redirect(signInUrl);
  }

  try {
    const tokenHash = sha256Hash(rawToken);
    const session = await prisma.user_sessions.findUnique({
      where: { token_hash: tokenHash },
      include: { users: true },
    });

    const isValid =
      Boolean(session) &&
      !session!.revoked_at &&
      session!.expires_at > new Date() &&
      !(session!.users.auth_method === "LOCAL" && !session!.users.email_verified);

    if (!isValid) {
      const response = NextResponse.redirect(signInUrl);
      response.cookies.delete(SESSION_COOKIE_NAME);
      return response;
    }

    return NextResponse.next();
  } catch (err) {
    console.error("[proxy] Session verification failed:", err);
    return NextResponse.redirect(signInUrl);
  }
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/schedule/:path*",
    "/finance/:path*",
    "/nutrition/:path*",
    "/settings/:path*",
  ],
};
