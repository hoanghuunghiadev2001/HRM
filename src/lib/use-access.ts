"use client";
// Quyền đặc biệt của người đang đăng nhập (Admin global...). Gọi API 1 lần, dùng chung mọi nơi.
import { useEffect, useState } from "react";

export interface Access {
  isGlobalAdmin: boolean;
}

let cached: Promise<Access> | null = null;

function loadAccess(): Promise<Access> {
  cached ??= fetch("/api/me/access", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { isGlobalAdmin: false }))
    .catch(() => {
      cached = null; // lỗi mạng → lần sau thử lại
      return { isGlobalAdmin: false };
    });
  return cached;
}

export function useAccess() {
  const [access, setAccess] = useState<Access & { loaded: boolean }>({
    isGlobalAdmin: false,
    loaded: false,
  });
  useEffect(() => {
    let alive = true;
    loadAccess().then((a) => alive && setAccess({ ...a, loaded: true }));
    return () => {
      alive = false;
    };
  }, []);
  return access;
}
