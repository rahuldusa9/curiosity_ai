import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";

export async function GET(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  return NextResponse.json({
    status: "ok",
    database: "connected",
    openrouter_configured: Boolean(process.env.GROQ_API_KEY?.trim()),
    environment: process.env.ENVIRONMENT || process.env.NODE_ENV || "development",
  });
}
