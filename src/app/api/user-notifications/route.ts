// Hộp thông báo trong app của nhân viên đang đăng nhập
// GET  ?limit=20&before=<id>&countOnly=1 → { items, unread, hasMore }
// PATCH { ids?: number[], all?: true }   → đánh dấu đã đọc
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { safeNotificationLink } from "@/lib/notification-link";
import { getAuthUser } from "@/lib/auth-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getAuthUser();
  if (!user)
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  const employeeId = Number(user.id);

  const sp = req.nextUrl.searchParams;
  const unread = await prisma.userNotification.count({
    where: { employeeId, readAt: null },
  });
  const latest = await prisma.userNotification.findFirst({
    where: { employeeId },
    orderBy: { id: "desc" },
    select: { id: true },
  });
  if (sp.get("countOnly")) {
    return NextResponse.json({ unread, latestId: latest?.id ?? 0 });
  }

  const limit = Math.min(Math.max(Number(sp.get("limit")) || 20, 1), 50);
  const before = Number(sp.get("before")) || undefined;

  const items = await prisma.userNotification.findMany({
    where: { employeeId, ...(before ? { id: { lt: before } } : {}) },
    orderBy: { id: "desc" },
    take: limit + 1,
    select: {
      id: true,
      type: true,
      title: true,
      body: true,
      link: true,
      readAt: true,
      createdAt: true,
    },
  });

  return NextResponse.json({
    // link cũ trỏ vào API (nút duyệt nhanh) → đổi thành trang chi tiết
    items: items
      .slice(0, limit)
      .map((it) => ({ ...it, link: safeNotificationLink(it.link) })),
    hasMore: items.length > limit,
    unread,
    latestId: latest?.id ?? 0,
  });
}

export async function PATCH(req: NextRequest) {
  const user = await getAuthUser();
  if (!user)
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  const employeeId = Number(user.id);

  const body = await req.json().catch(() => null);
  const ids: number[] = Array.isArray(body?.ids)
    ? body.ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
    : [];
  if (!body?.all && ids.length === 0)
    return NextResponse.json({ error: "Thiếu ids" }, { status: 400 });

  await prisma.userNotification.updateMany({
    where: {
      employeeId,
      readAt: null,
      ...(body?.all ? {} : { id: { in: ids } }),
    },
    data: { readAt: new Date() },
  });

  const unread = await prisma.userNotification.count({
    where: { employeeId, readAt: null },
  });
  return NextResponse.json({ unread });
}
