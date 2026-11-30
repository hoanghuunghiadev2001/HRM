import { randomInt } from "crypto";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Chống gian lận bản in đề xuất.
 * Mỗi đề xuất có 1 mã xác thực ngẫu nhiên (không suy ra được từ số đề xuất),
 * in kèm QR trên bản in. Kế toán quét QR → trang xác thực trên HRM để đối chiếu
 * trạng thái, file gốc và đánh dấu "Đã thanh toán" (chặn thanh toán trùng).
 */

// Bỏ các ký tự dễ nhầm: 0/O, 1/I/L
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE_LEN = 8;

const randomCode = () =>
  Array.from({ length: CODE_LEN }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/** Chuẩn hóa mã người dùng gõ: bỏ gạch/khoảng trắng, viết hoa */
export const normalizeCode = (input: string) =>
  input.toUpperCase().replace(/[^0-9A-Z]/g, "");

/** Hiển thị mã dạng XXXX-XXXX cho dễ đọc */
export const formatCode = (code: string) =>
  code.length === CODE_LEN ? `${code.slice(0, 4)}-${code.slice(4)}` : code;

/** Lấy (hoặc tạo lần đầu) mã xác thực của đề xuất */
export async function ensureVerifyCode(proposalId: number): Promise<string> {
  const current = await prisma.proposal.findUnique({
    where: { id: proposalId },
    select: { verifyCode: true },
  });
  if (current?.verifyCode) return current.verifyCode;

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode();
    try {
      // Chỉ ghi khi chưa có mã (tránh 2 lượt in cùng lúc tạo 2 mã khác nhau)
      const r = await prisma.proposal.updateMany({
        where: { id: proposalId, verifyCode: null },
        data: { verifyCode: code },
      });
      if (r.count === 1) return code;
      const again = await prisma.proposal.findUnique({
        where: { id: proposalId },
        select: { verifyCode: true },
      });
      if (again?.verifyCode) return again.verifyCode;
    } catch {
      // trùng mã (unique) → thử mã khác
    }
  }
  throw new Error("Không tạo được mã xác thực");
}

export async function isAccountant(employeeId: number) {
  const row = await prisma.accountant
    .findUnique({ where: { employeeId }, select: { id: true } })
    .catch(() => null);
  return !!row;
}

/** Địa chỉ gốc thực tế (qua Nginx/Cloudflare) để in vào QR */
export function appBaseUrl(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const proto =
    req.headers.get("x-forwarded-proto") ||
    (host?.startsWith("localhost") ? "http" : "https");
  if (host) return `${proto}://${host}`;
  return process.env.NEXT_PUBLIC_APP_URL || "https://hrm.toyotabinhduong.com.vn";
}

export const verifyPageUrl = (base: string, code: string) =>
  `${base}/dashboard/xac-thuc/${formatCode(code)}`;
