// src/app/api/push/subscribe/route.ts
import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint.trim() : "";
    const p256dh =
      typeof body?.keys?.p256dh === "string" ? body.keys.p256dh.trim() : "";
    const auth =
      typeof body?.keys?.auth === "string" ? body.keys.auth.trim() : "";

    if (!endpoint || !p256dh || !auth) {
      return NextResponse.json(
        { error: "Invalid push subscription payload." },
        { status: 400 }
      );
    }

    const userAgent = (req.headers.get("user-agent") || "Unknown").slice(0, 255);

    await prisma.push_subscriptions.upsert({
      where: { endpoint },
      create: {
        id: crypto.randomUUID(),
        user_id: user.id,
        endpoint,
        p256dh_key: p256dh,
        auth_key: auth,
        user_agent: userAgent,
        is_active: true,
      },
      update: {
        user_id: user.id,
        p256dh_key: p256dh,
        auth_key: auth,
        user_agent: userAgent,
        is_active: true,
      },
    });

    const subscribedCount = await prisma.push_subscriptions.count({
      where: { user_id: user.id, is_active: true },
    });

    return NextResponse.json({ ok: true, subscribedCount });
  } catch (error) {
    console.error("[POST /api/push/subscribe] Error:", error);
    return NextResponse.json(
      { error: "Failed to save push subscription." },
      { status: 500 }
    );
  }
}
