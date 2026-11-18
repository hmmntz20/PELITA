// src/app/api/ai/history/route.ts
import { NextRequest, NextResponse } from "next/server";
import {
  getChatHistoryForUser,
  clearChatHistoryForUser,
} from "@/lib/chat-store";
import { getOrCreateUserSettings } from "@/lib/settings-auth-store";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const emailParam = searchParams.get("email") || undefined;
    const userSettings = await getOrCreateUserSettings(emailParam);
    const history = await getChatHistoryForUser(userSettings.email, 50);

    return NextResponse.json(
      { email: userSettings.email, history },
      { status: 200 }
    );
  } catch (error) {
    console.error("[GET /api/ai/history] Error:", error);
    return NextResponse.json(
      { error: "Failed to load chat history." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const emailParam = searchParams.get("email") || undefined;
    const userSettings = await getOrCreateUserSettings(emailParam);

    await clearChatHistoryForUser(userSettings.email);

    return NextResponse.json(
      {
        cleared: true,
        email: userSettings.email,
        message: "Chat history cleared.",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[DELETE /api/ai/history] Error:", error);
    return NextResponse.json(
      { error: "Failed to clear chat history." },
      { status: 500 }
    );
  }
}