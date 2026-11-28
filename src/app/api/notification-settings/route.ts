// Cài đặt nhận thông báo của chính nhân viên đang đăng nhập
// GET → { emailEnabled, pushEnabled }
// PUT { emailEnabled?, pushEnabled? }
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getAuthUser();
  if (!user)
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const pref = await prisma.notificationPreference.findUnique({
    where: { employeeId: Number(user.id) },
    select: { emailEnabled: true, pushEnabled: true },
  });
  return NextResponse.json({
    emailEnabled: pref?.emailEnabled ?? true,
    pushEnabled: pref?.pushEnabled ?? true,
  });
}

export async function PUT(req: NextRequest) {
  const user = await getAuthUser();
  if (!user)
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const data: { emailEnabled?: boolean; pushEnabled?: boolean } = {};
  if (typeof body?.emailEnabled === "boolean")
    data.emailEnabled = body.emailEnabled;
  if (typeof body?.pushEnabled === "boolean")
    data.pushEnabled = body.pushEnabled;
  if (!Object.keys(data).length)
    return NextResponse.json({ error: "Không có dữ liệu" }, { status: 400 });

  const employeeId = Number(user.id);
  const pref = await prisma.notificationPreference.upsert({
    where: { employeeId },
    create: { employeeId, ...data },
    update: data,
    select: { emailEnabled: true, pushEnabled: true },
  });
  return NextResponse.json(pref);
}
