// src/app/api/push/status/route.ts
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getVapidPublicKey, isWebPushConfigured } from "@/lib/web-push";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const subscribedCount = await prisma.push_subscriptions.count({
      where: { user_id: user.id, is_active: true },
    });

    return NextResponse.json({
      configured: isWebPushConfigured(),
      subscribedCount,
      publicKey: getVapidPublicKey(),
    });
  } catch (error) {
    console.error("[GET /api/push/status] Error:", error);
    return NextResponse.json(
      { error: "Failed to check push notification status." },
      { status: 500 }
    );
  }
}
