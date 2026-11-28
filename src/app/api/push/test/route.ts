import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth-server";
import { sendPushToEmployees } from "@/lib/push";

export const dynamic = "force-dynamic";

// POST → gửi 1 thông báo thử tới các thiết bị của chính mình
export async function POST() {
  const user = await getAuthUser();
  if (!user)
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const sent = await sendPushToEmployees([Number(user.id)], {
    title: "Thông báo thử từ HRM",
    body: "Thiết bị này đã nhận được thông báo nổi.",
    link: "/dashboard/settings",
    tag: "push-test",
  });

  if (sent === 0)
    return NextResponse.json(
      { error: "Không có thiết bị nào nhận được thông báo" },
      { status: 400 },
    );
  return NextResponse.json({ success: true, sent });
}
