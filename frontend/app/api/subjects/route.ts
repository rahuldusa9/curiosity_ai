import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import { AVAILABLE_SUBJECTS } from "@/lib/server/store";

export async function GET(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  return NextResponse.json({ subjects: AVAILABLE_SUBJECTS });
}
