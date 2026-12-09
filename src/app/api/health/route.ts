import { NextResponse } from "next/server";
import { isGeminiConfigured } from "@/agents/geminiClient";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "TRIAD Event Planner",
    geminiConfigured: isGeminiConfigured(),
    timestamp: new Date().toISOString(),
  });
}
