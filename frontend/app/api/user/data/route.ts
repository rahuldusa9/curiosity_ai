import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import { clearSessionCookie, getOptionalSessionUserId } from "@/lib/server/session";
import { deleteAllUserData } from "@/lib/server/store";

export async function DELETE(request: NextRequest) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  const userId = getOptionalSessionUserId(request);
  if (userId) {
    deleteAllUserData(userId);
  }
  const res = NextResponse.json({ status: "user_data_deleted" });
  clearSessionCookie(res, request);
  return res;
}
