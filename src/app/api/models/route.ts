import { connection, NextResponse } from "next/server";
import { listAvailableFlashModels } from "@/lib/gemini";

export async function GET() {
  await connection();
  const models = await listAvailableFlashModels(process.env.GEMINI_API_KEY);
  return NextResponse.json({
    models,
    defaultModel: process.env.GEMINI_MODEL_ID?.trim() || "gemini-3.5-flash-lite",
  });
}
