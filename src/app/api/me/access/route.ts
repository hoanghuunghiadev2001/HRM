// Quyền đặc biệt của người đang đăng nhập (đọc từ database, để hiện / ẩn menu)
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getApiUser, isGlobalAdminId } from "@/lib/api-auth";

export async function GET(req: Request) {
  const user = getApiUser(req);
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập" }, { status: 401 });
  return NextResponse.json({ isGlobalAdmin: await isGlobalAdminId(user.id) });
}
