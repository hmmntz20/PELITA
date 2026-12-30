// src/app/api/push/unsubscribe/route.ts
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

    if (!endpoint) {
      return NextResponse.json(
        { error: "Subscription endpoint is required." },
        { status: 400 }
      );
    }

    await prisma.push_subscriptions.deleteMany({
      where: { user_id: user.id, endpoint },
    });

    const subscribedCount = await prisma.push_subscriptions.count({
      where: { user_id: user.id, is_active: true },
    });

    return NextResponse.json({ ok: true, subscribedCount });
  } catch (error) {
    console.error("[POST /api/push/unsubscribe] Error:", error);
    return NextResponse.json(
      { error: "Failed to remove push subscription." },
      { status: 500 }
    );
  }
}
