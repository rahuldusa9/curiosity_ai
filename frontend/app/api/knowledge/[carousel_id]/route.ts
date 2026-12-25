import { NextRequest, NextResponse } from "next/server";
import { maybeProxyToPythonBackend } from "@/lib/server/python-proxy";
import { getOptionalSessionUserId } from "@/lib/server/session";
import { getStore } from "@/lib/server/store";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ carousel_id: string }> }
) {
  const proxied = await maybeProxyToPythonBackend(request);
  if (proxied) return proxied;

  const userId = getOptionalSessionUserId(request);
  if (!userId) {
    return NextResponse.json({ detail: "Carousel not found for this session." }, { status: 404 });
  }
  const { carousel_id } = await context.params;
  const list = getStore().carousels.get(userId) || [];
  const found = list.find((c) => c.carousel_id === carousel_id);
  if (!found) {
    return NextResponse.json({ detail: "Carousel not found for this session." }, { status: 404 });
  }
  const { user_id: _ignored, ...carousel } = found;
  void _ignored;
  return NextResponse.json(carousel);
}
