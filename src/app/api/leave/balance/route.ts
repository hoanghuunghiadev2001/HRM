// GET /api/leave/balance?year=2026[&employeeId=..] — số phép còn lại + thống kê nghỉ theo loại
import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth-server";
import { getLeaveSummary } from "@/lib/leave-balance";

export async function GET(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json(
      { error: "Phiên đăng nhập hết hạn hoặc không hợp lệ" },
      { status: 401 },
    );
  }

  const url = new URL(req.url);
  const year = Number(url.searchParams.get("year")) || new Date().getFullYear();
  const requested = Number(url.searchParams.get("employeeId"));
  const employeeId =
    requested && user.role === "ADMIN" ? requested : Number(user.id);

  try {
    const summary = await getLeaveSummary(employeeId, year);
    return NextResponse.json(summary);
  } catch (error) {
    console.error("Leave balance error:", error);
    return NextResponse.json({ error: "Lỗi server" }, { status: 500 });
  }
}
