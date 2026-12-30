// src/app/api/push/test/route.ts
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isWebPushConfigured, sendPushToUser } from "@/lib/web-push";

export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isWebPushConfigured()) {
      return NextResponse.json(
        { error: "Web Push VAPID keys are not configured on the server." },
        { status: 503 }
      );
    }

    const result = await sendPushToUser(user.id, {
      title: "PELITA Notifications Active",
      body: "You will receive schedule reminders and daily nutrition updates here.",
      url: "/dashboard",
      tag: "pelita-test-push",
    });

    if (result.skippedReason) {
      return NextResponse.json(
        { error: result.skippedReason, ...result },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[POST /api/push/test] Error:", error);
    return NextResponse.json(
      { error: "Failed to send test push notification." },
      { status: 500 }
    );
  }
}
