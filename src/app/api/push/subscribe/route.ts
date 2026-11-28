import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth-server";
import { getVapidPublicKey, isPushConfigured } from "@/lib/push";

export const dynamic = "force-dynamic";

const unauthorized = () =>
  NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

// GET → khóa công khai VAPID + thiết bị hiện tại đã đăng ký chưa (?endpoint=)
export async function GET(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return unauthorized();
  const employeeId = Number(user.id);

  const endpoint = req.nextUrl.searchParams.get("endpoint");
  const [count, current] = await Promise.all([
    prisma.pushSubscription.count({ where: { employeeId } }),
    endpoint
      ? prisma.pushSubscription.findFirst({
          where: { employeeId, endpoint },
          select: { id: true },
        })
      : null,
  ]);

  return NextResponse.json({
    configured: isPushConfigured(),
    publicKey: getVapidPublicKey(),
    deviceCount: count,
    subscribed: !!current,
  });
}

// POST { subscription: PushSubscriptionJSON } → lưu thiết bị cho user hiện tại
export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return unauthorized();
  const employeeId = Number(user.id);

  const body = await req.json().catch(() => null);
  const sub = body?.subscription;
  const endpoint: unknown = sub?.endpoint;
  const p256dh: unknown = sub?.keys?.p256dh;
  const auth: unknown = sub?.keys?.auth;

  if (
    typeof endpoint !== "string" ||
    !/^https:\/\//.test(endpoint) ||
    endpoint.length > 500 ||
    typeof p256dh !== "string" ||
    p256dh.length > 200 ||
    typeof auth !== "string" ||
    auth.length > 100
  ) {
    return NextResponse.json(
      { error: "Thông tin đăng ký không hợp lệ" },
      { status: 400 },
    );
  }

  const userAgent = req.headers.get("user-agent")?.slice(0, 300) ?? null;

  // Cùng trình duyệt đăng nhập tài khoản khác → chuyển thiết bị sang tài khoản mới
  await prisma.pushSubscription.upsert({
    where: { endpoint },
    create: { employeeId, endpoint, p256dh, auth, userAgent },
    update: { employeeId, p256dh, auth, userAgent, failCount: 0 },
  });

  return NextResponse.json({ success: true });
}

// DELETE { endpoint } → tắt thông báo trên thiết bị này
export async function DELETE(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json().catch(() => null);
  const endpoint = body?.endpoint;
  if (typeof endpoint !== "string")
    return NextResponse.json({ error: "Thiếu endpoint" }, { status: 400 });

  await prisma.pushSubscription.deleteMany({
    where: { employeeId: Number(user.id), endpoint },
  });
  return NextResponse.json({ success: true });
}
