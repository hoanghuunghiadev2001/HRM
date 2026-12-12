// Kiểm tra đăng nhập + quyền cho API (chạy trên Node runtime).
// Dùng:  const guard = requireUser(req, isAdmin);
//        if (guard instanceof Response) return guard;
import jwt from "jsonwebtoken";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canUseSalarySystem, canViewGsmReport } from "@/lib/access-lists";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";

export interface ApiUser {
  id: number;
  role: string;
  employeeCode: string;
  departmentId?: number | null;
  brand?: string | null;
}

function readCookie(req: Request, name: string) {
  const header = req.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name)
      return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export function getApiUser(req: Request): ApiUser | null {
  const token = readCookie(req, "token-hrm");
  if (!token) return null;
  try {
    const d = jwt.verify(token, JWT_SECRET) as ApiUser;
    return d?.id ? d : null;
  } catch {
    return null;
  }
}

/** Trả về người dùng, hoặc Response 401 / 403 để return ngay */
export function requireUser(
  req: Request,
  allow?: (u: ApiUser) => boolean,
  message = "Bạn không có quyền thực hiện thao tác này",
): ApiUser | Response {
  const user = getApiUser(req);
  if (!user)
    return NextResponse.json({ error: "Vui lòng đăng nhập" }, { status: 401 });
  if (allow && !allow(user))
    return NextResponse.json({ error: message }, { status: 403 });
  return user;
}

/**
 * Admin global (role ADMIN + cờ global, đang hoạt động) — đọc thẳng database,
 * không tin cờ trong token (token có thể cũ sau khi bị gỡ quyền).
 */
export async function isGlobalAdminId(id: number) {
  const e = await prisma.employee.findUnique({
    where: { id },
    select: { role: true, global: true, isActive: true },
  });
  return !!e && e.role === "ADMIN" && e.global === true && e.isActive;
}

/** Chỉ admin global — dùng cho các trang / API phân quyền */
export async function requireGlobalAdmin(req: Request): Promise<ApiUser | Response> {
  const user = getApiUser(req);
  if (!user)
    return NextResponse.json({ error: "Vui lòng đăng nhập" }, { status: 401 });
  if (!(await isGlobalAdminId(user.id)))
    return NextResponse.json(
      { error: "Chỉ Admin global mới được xem và phân quyền" },
      { status: 403 },
    );
  return user;
}

// Các điều kiện quyền hay dùng
export const isAdmin = (u: ApiUser) => u.role === "ADMIN";
export const isSalarySystem = (u: ApiUser) => canUseSalarySystem(u.employeeCode);
export const isGsmReportViewer = (u: ApiUser) => canViewGsmReport(u.employeeCode);
