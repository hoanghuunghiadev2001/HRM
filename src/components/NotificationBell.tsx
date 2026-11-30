"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, Drawer, Popover, Spin } from "antd";
import { Bell, CheckCheck, Inbox, Settings, X } from "lucide-react";
import { useRouter } from "next/navigation";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import "dayjs/locale/vi";
import {
  playNotificationSound,
  unlockNotificationSound,
} from "@/lib/notification-sound";
import { safeNotificationLink } from "@/lib/notification-link";

dayjs.extend(relativeTime);

interface Item {
  id: number;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

const POLL_MS = 30000;

/** Chuông thông báo trên header: số chưa đọc, danh sách, âm thanh khi có mới */
export default function NotificationBell({ isMobile }: { isMobile: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<Item[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const latestRef = useRef<number | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  const loadList = useCallback(async (before?: number) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/user-notifications?limit=20${before ? `&before=${before}` : ""}`,
        { cache: "no-store" },
      );
      if (!res.ok) return;
      const json = await res.json();
      setItems((prev) => (before ? [...prev, ...json.items] : json.items));
      setHasMore(json.hasMore);
      setUnread(json.unread);
    } finally {
      setLoading(false);
    }
  }, []);

  // Kiểm tra số chưa đọc; có thông báo mới → phát âm thanh
  const check = useCallback(async () => {
    try {
      const res = await fetch("/api/user-notifications?countOnly=1", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json: { unread: number; latestId: number } = await res.json();
      setUnread(json.unread);
      const prev = latestRef.current;
      latestRef.current = json.latestId;
      if (prev !== null && json.latestId > prev) {
        playNotificationSound();
        if (openRef.current) loadList();
      }
    } catch {
      /* mạng lỗi: bỏ qua, lần sau thử lại */
    }
  }, [loadList]);

  useEffect(() => {
    unlockNotificationSound();
    check();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") check();
    }, POLL_MS);
    const onFocus = () => check();
    window.addEventListener("focus", onFocus);

    // Service worker nhận push → cập nhật ngay
    const onSwMessage = (e: MessageEvent) => {
      if (e.data?.type === "hrm-push") check();
    };
    navigator.serviceWorker?.addEventListener("message", onSwMessage);

    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      navigator.serviceWorker?.removeEventListener("message", onSwMessage);
    };
  }, [check]);

  useEffect(() => {
    if (open) loadList();
  }, [open, loadList]);

  const markRead = async (body: { ids?: number[]; all?: boolean }) => {
    const res = await fetch("/api/user-notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const json = await res.json();
      setUnread(json.unread);
      const now = new Date().toISOString();
      setItems((prev) =>
        prev.map((it) =>
          body.all || body.ids?.includes(it.id)
            ? { ...it, readAt: it.readAt ?? now }
            : it,
        ),
      );
    }
  };

  const openItem = (it: Item) => {
    if (!it.readAt) markRead({ ids: [it.id] });
    setOpen(false);
    if (it.link) router.push(safeNotificationLink(it.link));
  };

  const list = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="text-base font-bold text-slate-900">
          Thông báo
          {unread > 0 && (
            <span className="ml-2 rounded-full bg-orange-50 px-2 py-0.5 text-xs font-semibold text-[#ff511a]">
              {unread} mới
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {unread > 0 && (
            <Button
              size="small"
              type="text"
              icon={<CheckCheck size={15} />}
              onClick={() => markRead({ all: true })}
            >
              Đọc hết
            </Button>
          )}
          {isMobile && (
            <Button
              size="small"
              type="text"
              icon={<X size={18} />}
              onClick={() => setOpen(false)}
            />
          )}
        </div>
      </div>

      <div
        className={`flex-1 overflow-y-auto ${isMobile ? "" : "max-h-[60vh]"}`}
      >
        {items.length === 0 && loading ? (
          <div className="flex justify-center py-10">
            <Spin />
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-slate-400">
            <Inbox size={36} />
            <span className="text-sm">Chưa có thông báo nào</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((it) => (
              <button
                key={it.id}
                onClick={() => openItem(it)}
                className={`flex w-full gap-3 px-4 py-3 text-left transition hover:bg-slate-50 active:bg-slate-100 ${
                  it.readAt ? "" : "bg-orange-50/40"
                }`}
              >
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    it.readAt ? "bg-transparent" : "bg-[#ff511a]"
                  }`}
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-sm leading-snug ${
                      it.readAt
                        ? "font-medium text-slate-700"
                        : "font-semibold text-slate-900"
                    }`}
                  >
                    {it.title}
                  </span>
                  {it.body && (
                    <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-slate-500">
                      {it.body}
                    </span>
                  )}
                  <span className="mt-1 block text-[11px] text-slate-400">
                    {dayjs(it.createdAt).locale("vi").fromNow()}
                  </span>
                </span>
              </button>
            ))}
            {hasMore && (
              <div className="p-2 text-center">
                <Button
                  type="link"
                  loading={loading}
                  onClick={() => loadList(items[items.length - 1]?.id)}
                >
                  Xem thêm
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-slate-100 px-4 py-2">
        <Button
          type="link"
          size="small"
          className="!px-0"
          icon={<Settings size={14} />}
          onClick={() => {
            setOpen(false);
            router.push("/dashboard/settings");
          }}
        >
          Cài đặt thông báo
        </Button>
      </div>
    </div>
  );

  const bellButton = (
    <button
      aria-label="Thông báo"
      onClick={isMobile ? () => setOpen(true) : undefined}
      className="relative flex h-10 w-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 active:scale-95"
    >
      <Badge count={unread} size="small" offset={[-2, 2]} overflowCount={99}>
        <Bell size={20} className="text-slate-600" />
      </Badge>
    </button>
  );

  if (isMobile) {
    return (
      <>
        {bellButton}
        <Drawer
          open={open}
          onClose={() => setOpen(false)}
          placement="right"
          width="100%"
          closable={false}
          styles={{ body: { padding: 0 } }}
        >
          {list}
        </Drawer>
      </>
    );
  }

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="bottomRight"
      arrow={false}
      content={<div className="w-[380px]">{list}</div>}
      styles={{ body: { padding: 0 } }}
    >
      {bellButton}
    </Popover>
  );
}
