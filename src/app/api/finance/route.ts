// src/app/api/finance/route.ts
import { NextResponse } from "next/server";
import { getAllFinanceData } from "@/lib/finance-store";

export async function GET() {
  try {
    const data = await getAllFinanceData();
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("[GET /api/finance] Error:", error);
    return NextResponse.json(
      { error: "Failed to load finance data." },
      { status: 500 }
    );
  }
}