// Xác thực server nội bộ (zk-service – máy chấm công): header "Authorization: Bearer <JWT_SECRET>"
import { timingSafeEqual } from "crypto";

export function isMachineRequest(req: Request) {
  const secret = process.env.JWT_SECRET;
  if (!secret) return false; // thiếu khóa trong .env → từ chối hết
  const given = Buffer.from(req.headers.get("authorization") || "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
