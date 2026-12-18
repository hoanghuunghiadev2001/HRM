/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CarFront,
  ClipboardList,
  FileStack,
  FileText,
  Fingerprint,
  Network,
  UserCog,
  UserRoundPen,
  UsersRound,
  LayoutDashboard,
  Utensils,
  History,
  FileBadge,
  ShieldCheck,
  PencilLine,
  Eye,
  KeyRound,
  BellRing,
  PieChart,
  PackagePlus,
  Box,
  CalendarCheck,
  Wallet,
  Banknote,
  Undo2,
  AlarmClock,
} from "lucide-react";
import { useAccess } from "@/lib/use-access";
import {
  canUseSalarySystem,
  canViewGsmReport,
} from "@/lib/access-lists";
import {
  BellOutlined,
  CloseOutlined,
  DownOutlined,
  LockOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuOutlined,
  MenuUnfoldOutlined,
} from "@ant-design/icons";
import { ConfigProvider, Dropdown, Form, Menu, Modal, Drawer } from "antd";
import type { MenuProps } from "antd";
import { usePathname, useRouter } from "next/navigation";
import ModalLoading from "@/components/modalLoading";
import NotificationBell from "@/components/NotificationBell";
import { useMutation } from "@tanstack/react-query";
import { logoutApi, postchangePassword } from "@/lib/api";
import Image from "next/image";
import ModalChangePass from "@/components/modalChangePass";
import { interfaceChangePassword } from "@/lib/interface";
import { useDispatch, useSelector } from "react-redux";
import { setIsMobile } from "@/store/slices/responsiveSlice";
import { RootState } from "@/store";
import { useAppSelector } from "@/store/hook";
import Link from "next/link";

type MenuItem = Required<MenuProps>["items"][number];

type NavItem = {
  key: string;
  icon: React.ReactNode;
  label: string;
  children?: NavItem[];
};

const SIDEBAR_WIDTH = 268;
const SIDEBAR_COLLAPSED = 80;
const BRAND = "#ff511a";

export default function ClientDashboard({
  isAdmin,
  children,
}: {
  isAdmin: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [collapsed, setCollapsed] = useState(false); // desktop: thu gọn sidebar
  const [drawerOpen, setDrawerOpen] = useState(false); // mobile: mở menu
  const [loading, setLoading] = useState(false);
  const [modalChangePass, setModalChangePass] = useState(false);
  const [form] = Form.useForm();
  const [modal, contextHolder] = Modal.useModal();
  const isMobile = useSelector((state: RootState) => state.responsive.isMobile);
  const [avt, setAvt] = useState("/storage/avt-default.webp");
  const { name, employeeCode, avatar } = useAppSelector((state) => state.user);

  useEffect(() => {
    setAvt(avatar ? avatar : "/storage/avt-default.webp");
  }, [avatar]);

  // Admin global: thấy và chỉnh các trang phân quyền
  const { isGlobalAdmin } = useAccess();

  // Kế toán: được thấy mục "Xác thực đề xuất" (quét QR bản in, đánh dấu đã thanh toán)
  const [isAccountant, setIsAccountant] = useState(false);
  // Được Admin cho xem Thống kê xe lái thử
  const [canViewTestDrive, setCanViewTestDrive] = useState(false);
  // Được xem DS đi trễ / không chấm công (Admin hoặc được Admin global cấp)
  const [canViewLate, setCanViewLate] = useState(false);
  useEffect(() => {
    fetch("/api/accountants?me=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setIsAccountant(!!j?.isAccountant))
      .catch(() => {});
    fetch("/api/report/test-drives/viewers?me=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setCanViewTestDrive(!!j?.canView))
      .catch(() => {});
    fetch("/api/report/late-attendance/viewers?me=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setCanViewLate(!!j?.canView))
      .catch(() => {});
  }, []);

  const handleChangPass = async (change: interfaceChangePassword) => {
    setLoading(true);
    const res = await postchangePassword(change);
    if (res.status === 1) {
      modal.success({ title: "Đổi mật khẩu thành công" });
      setModalChangePass(false);
      setLoading(false);
    } else {
      form.setFields([
        { name: "currentPassword", errors: ["Mật khẩu hiện tại không đúng"] },
      ]);
      setLoading(false);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Cấu hình menu (giữ nguyên toàn bộ logic phân quyền)                 */
  /* ------------------------------------------------------------------ */
  const navItems: NavItem[] = useMemo(() => {
    // Danh sách mã dùng chung với API (src/lib/access-lists.ts)
    const canViewSalarySystem = canUseSalarySystem(employeeCode);
    const canViewGSM = canViewGsmReport(employeeCode);

    const list: (NavItem | false)[] = [
      {
        key: "/dashboard",
        icon: <UserRoundPen size={19} />,
        label: "Hồ sơ",
      },
      {
        key: "/dashboard/request",
        icon: <FileText size={19} />,
        label: "Phiếu yêu cầu",
      },
      {
        key: "group-proposal",
        icon: <FileStack size={19} />,
        label: "Đề xuất",
        children: [
          ...(isAdmin === "ADMIN"
            ? [
                {
                  key: "/dashboard/vehicles",
                  icon: <CarFront size={17} />,
                  label: "Quản lý xe",
                },
              ]
            : []),
          {
            key: "/dashboard/vehicles-reports",
            icon: <History size={17} />,
            label: "Lịch xe",
          },
          ...(isAdmin === "ADMIN" || canViewTestDrive
            ? [
                {
                  key: "/dashboard/test-drives",
                  icon: <CarFront size={17} />,
                  label: "Thống kê lái thử",
                },
              ]
            : []),
          {
            key: "/dashboard/proposal",
            icon: <ClipboardList size={17} />,
            label: "Tạo đề xuất",
          },
          {
            key: "/dashboard/proposal/my-proposals",
            icon: <FileBadge size={17} />,
            label: "Quản lý đề xuất",
          },
          ...(isAdmin === "ADMIN" || isAccountant
            ? [
                {
                  key: "/dashboard/xac-thuc",
                  icon: <ShieldCheck size={17} />,
                  label: "Xác thực đề xuất",
                },
              ]
            : []),
        ],
      },
      {
        key: "group-salary",
        icon: <Banknote size={19} />,
        label: "Quản lý lương",
        children: [
          ...(canViewSalarySystem
            ? [
                {
                  key: "/dashboard/salary",
                  icon: <ShieldCheck size={17} />,
                  label: "Bảng lương hệ thống",
                },
              ]
            : []),
          ...(isAdmin !== "USER"
            ? [
                {
                  key: "/dashboard/salary/view",
                  icon: <History size={17} />,
                  label: "QL lương bộ phận",
                },
              ]
            : []),
          {
            key: "/dashboard/my-salary",
            icon: <Wallet size={17} />,
            label: "Xem lương của tôi",
          },
        ],
      },
      canViewGSM && {
        key: "/dashboard/report/GSM",
        icon: <ShieldCheck size={19} />,
        label: "Báo cáo GSM",
      },
      {
        key: "/dashboard/attendance",
        icon: <Fingerprint size={19} />,
        label: "Chấm công",
      },
      canViewLate && {
        key: "/dashboard/late-attendance",
        icon: <AlarmClock size={19} />,
        label: "Trễ / Không chấm công",
      },
      {
        key: "/dashboard/LunchMenuModule",
        icon: <Utensils size={19} />,
        label: "Thực đơn",
      },
      {
        key: "/dashboard/allRequests",
        icon: <ShieldCheck size={19} />,
        label: "DS yêu cầu",
      },
      isAdmin !== "USER" && {
        key: "/dashboard/compensatory-leave",
        icon: <History size={19} />,
        label: "DS Nghỉ bù",
      },
      isAdmin === "ADMIN" && {
        key: "group-admin",
        icon: <LayoutDashboard size={19} />,
        label: "Quản trị",
        children: [
          {
            key: "/dashboard/assets",
            icon: <Box size={17} />,
            label: "Tài sản",
          },
          {
            key: "/dashboard/assets/assign",
            icon: <PackagePlus size={17} />,
            label: "Cấp tài sản",
          },
          {
            key: "/dashboard/employees",
            icon: <UsersRound size={17} />,
            label: "Nhân sự",
          },
          {
            key: "/dashboard/department",
            icon: <Network size={17} />,
            label: "Phòng ban",
          },
          {
            key: "/dashboard/leave-balance",
            icon: <CalendarCheck size={17} />,
            label: "Quản lý phép năm",
          },
          {
            key: "/dashboard/maintenance",
            icon: <BellRing size={17} />,
            label: "Thông Báo hệ thống",
          },
          {
            key: "/dashboard/LunchMenuModuleAD",
            icon: <Utensils size={17} />,
            label: "QL Thực đơn",
          },
        ],
      },
      isGlobalAdmin && {
        key: "group-permissions",
        icon: <KeyRound size={19} />,
        label: "Phân quyền",
        children: [
          {
            key: "/dashboard/ke-toan",
            icon: <Banknote size={17} />,
            label: "Kế toán thanh toán",
          },
          {
            key: "/dashboard/proposal/viewers",
            icon: <Eye size={17} />,
            label: "Quyền xem đề xuất",
          },
          {
            key: "/dashboard/proposal/vehicle-cancellers",
            icon: <Undo2 size={17} />,
            label: "Quyền rút đề xuất xe",
          },
          {
            key: "/dashboard/test-drives/viewers",
            icon: <CarFront size={17} />,
            label: "Quyền xem lái thử",
          },
          {
            key: "/dashboard/allRequests/editors",
            icon: <PencilLine size={17} />,
            label: "Người cập nhật phép",
          },
          {
            key: "/dashboard/allRequests/permissions",
            icon: <ShieldCheck size={17} />,
            label: "Quyền xem phép & chấm công",
          },
          {
            key: "/dashboard/attendance-alert",
            icon: <Fingerprint size={17} />,
            label: "Cảnh báo chấm công",
          },
          {
            key: "/dashboard/late-attendance/viewers",
            icon: <AlarmClock size={17} />,
            label: "Quyền xem đi trễ",
          },
          {
            key: "/dashboard/salary/permissions",
            icon: <ShieldCheck size={17} />,
            label: "Phân quyền xem lương",
          },
        ],
      },
      isAdmin === "ADMIN" && {
        key: "/dashboard/report",
        icon: <PieChart size={19} />,
        label: "Báo cáo",
      },
      isAdmin === "ADMIN" && {
        key: "/dashboard/users",
        icon: <UserCog size={19} />,
        label: "Người dùng",
      },
    ];

    return list.filter(Boolean) as NavItem[];
  }, [isAdmin, employeeCode, isAccountant, canViewTestDrive, canViewLate, isGlobalAdmin]);

  // Chuyển cấu hình -> items của antd Menu
  const Menus: MenuItem[] = useMemo(() => {
    const convert = (item: NavItem): MenuItem => {
      if (item.children) {
        return {
          key: item.key,
          icon: item.icon,
          label: item.label,
          children: item.children.map(convert),
        } as MenuItem;
      }
      return {
        key: item.key,
        icon: item.icon,
        label: <Link href={item.key}>{item.label}</Link>,
      } as MenuItem;
    };
    return navItems.map(convert);
  }, [navItems]);

  // Danh sách phẳng để tìm menu đang chọn + tiêu đề trang
  const flat = useMemo(() => {
    const out: { key: string; label: string; parent?: string }[] = [];
    navItems.forEach((i) => {
      if (i.children) {
        i.children.forEach((c) =>
          out.push({ key: c.key, label: c.label, parent: i.key }),
        );
      } else {
        out.push({ key: i.key, label: i.label });
      }
    });
    return out;
  }, [navItems]);

  // Chọn key khớp dài nhất để route con vẫn sáng đúng menu
  const activeItem = useMemo(() => {
    if (!pathname) return undefined;
    return flat
      .filter((i) =>
        i.key === "/dashboard"
          ? pathname === "/dashboard"
          : pathname === i.key || pathname.startsWith(i.key + "/"),
      )
      .sort((a, b) => b.key.length - a.key.length)[0];
  }, [flat, pathname]);

  const [openKeys, setOpenKeys] = useState<string[]>([]);
  useEffect(() => {
    if (activeItem?.parent) {
      setOpenKeys((prev) =>
        prev.includes(activeItem.parent!)
          ? prev
          : [...prev, activeItem.parent!],
      );
    }
  }, [activeItem?.parent]);

  const handleClick: MenuProps["onClick"] = (e) => {
    if (pathname !== e.key) setLoading(true);
    router.push(e.key);
    if (isMobile) setDrawerOpen(false);
  };

  const mutation = useMutation({
    mutationFn: logoutApi,
    onSuccess: () => {
      router.push("/login");
      setLoading(false);
    },
    onError: () => setLoading(false),
  });

  const handleLogout = () => {
    setLoading(true);
    mutation.mutate();
  };

  const dispatch = useDispatch();
  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 768;
      dispatch(setIsMobile(mobile));
      if (!mobile) setDrawerOpen(false);
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, [dispatch]);

  useEffect(() => {
    setLoading(false);
  }, [pathname]);

  const userMenu: MenuProps["items"] = [
    {
      key: "settings",
      label: "Cài đặt thông báo",
      icon: <BellOutlined />,
      onClick: () => {
        setDrawerOpen(false);
        router.push("/dashboard/settings");
      },
    },
    {
      key: "1",
      label: "Đổi mật khẩu",
      icon: <LockOutlined />,
      onClick: () => {
        setDrawerOpen(false);
        setModalChangePass(true);
      },
    },
    { type: "divider" },
    {
      key: "2",
      label: "Đăng xuất",
      icon: <LogoutOutlined />,
      danger: true,
      onClick: handleLogout,
    },
  ];

  const roleLabel =
    isAdmin === "ADMIN"
      ? "Quản trị viên"
      : isAdmin !== "USER"
        ? "Quản lý"
        : "Nhân viên";

  const pageTitle = activeItem?.label ?? "Trang chủ";

  /* ------------------------------------------------------------------ */
  /* Sidebar content (dùng chung cho desktop + drawer mobile)            */
  /* ------------------------------------------------------------------ */
  const renderSidebar = (mini: boolean, inDrawer: boolean) => (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div
        className={`flex items-center gap-3 px-4 ${
          mini ? "justify-center" : ""
        } h-[72px] shrink-0 border-b border-white/10`}
      >
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white shadow-lg shadow-black/20">
          <Image
            src="/storage/logo-toyota.webp"
            alt="logo"
            width={40}
            height={36}
            className="h-auto w-8"
          />
        </div>
        {!mini && (
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[15px] font-bold tracking-wide text-white">
              TOYOTA
            </p>
            <p className="truncate text-[11px] font-medium uppercase tracking-[0.18em] text-white/60">
              Bình Dương
            </p>
          </div>
        )}
        {inDrawer && (
          <button
            aria-label="Đóng menu"
            onClick={() => setDrawerOpen(false)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-white"
          >
            <CloseOutlined />
          </button>
        )}
      </div>

      {/* Menu */}
      <div className="pro-sidebar-scroll flex-1 overflow-y-auto overflow-x-hidden px-3 py-4">
        <Menu
          theme="dark"
          mode="inline"
          inlineCollapsed={mini}
          selectedKeys={activeItem ? [activeItem.key] : []}
          openKeys={mini ? undefined : openKeys}
          onOpenChange={(keys) => setOpenKeys(keys)}
          items={Menus}
          onClick={handleClick}
          className="pro-menu"
        />
      </div>

      {/* User card (chỉ hiển thị trong drawer mobile) */}
      {inDrawer && (
        <div className="shrink-0 border-t border-white/10 p-3">
          <div className="flex items-center gap-3 rounded-2xl bg-white/5 p-3">
            <img
              src={avt}
              alt="avatar"
              className="h-10 w-10 shrink-0 rounded-full border-2 border-white/80 object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).src =
                  "/storage/avt-default.webp";
              }}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">
                {name}
              </p>
              <p className="truncate text-xs text-white/60">{employeeCode}</p>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                setDrawerOpen(false);
                setModalChangePass(true);
              }}
              className="flex items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-xs font-medium text-white transition active:scale-95 hover:bg-white/20"
            >
              <LockOutlined /> Đổi mật khẩu
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-medium text-white transition active:scale-95"
              style={{ background: BRAND }}
            >
              <LogoutOutlined /> Đăng xuất
            </button>
            <button
              onClick={() => {
                setDrawerOpen(false);
                router.push("/dashboard/settings");
              }}
              className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-xs font-medium text-white transition active:scale-95 hover:bg-white/20"
            >
              <BellOutlined /> Cài đặt thông báo
            </button>
          </div>
        </div>
      )}
    </div>
  );

  /* ------------------------------------------------------------------ */
  /* Avatar dropdown (header)                                            */
  /* ------------------------------------------------------------------ */
  const renderUser = (compact: boolean) => (
    <Dropdown
      menu={{ items: userMenu }}
      trigger={["click"]}
      placement="bottomRight"
    >
      <button className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3 shadow-sm transition hover:border-slate-300 hover:shadow">
        <img
          src={avt}
          alt="avatar"
          className="h-8 w-8 shrink-0 rounded-full object-cover ring-2 ring-white"
          onError={(e) => {
            (e.target as HTMLImageElement).src = "/storage/avt-default.webp";
          }}
        />
        {!compact && (
          <div className="hidden min-w-0 text-left leading-tight sm:block">
            <p className="max-w-[140px] truncate text-[13px] font-semibold text-slate-800">
              {name}
            </p>
            <p className="text-[11px] text-slate-500">{roleLabel}</p>
          </div>
        )}
        <DownOutlined className="text-[10px] text-slate-400" />
      </button>
    </Dropdown>
  );

  return (
    <ConfigProvider
      theme={{
        token: { colorPrimary: BRAND, borderRadius: 10 },
        components: {
          Menu: {
            darkItemBg: "transparent",
            darkSubMenuItemBg: "transparent",
            darkPopupBg: "#0f2342",
            darkItemColor: "rgba(255,255,255,0.72)",
            darkItemHoverColor: "#ffffff",
            darkItemHoverBg: "rgba(255,255,255,0.08)",
            darkItemSelectedBg: BRAND,
            darkItemSelectedColor: "#ffffff",
            itemHeight: 44,
            itemMarginInline: 0,
            itemBorderRadius: 12,
            iconSize: 18,
            collapsedIconSize: 18,
            groupTitleFontSize: 12,
          },
        },
      }}
    >
      <ModalLoading isOpen={loading} />
      <ModalChangePass
        handleChangPass={handleChangPass}
        onClose={() => setModalChangePass(false)}
        open={modalChangePass}
      />
      {contextHolder}

      <div className="flex h-[100dvh] w-full overflow-hidden bg-slate-100">
        {/* ============ Sidebar desktop ============ */}
        {!isMobile && (
          <aside
            style={{ width: collapsed ? SIDEBAR_COLLAPSED : SIDEBAR_WIDTH }}
            className="relative z-20 hidden shrink-0 flex-col bg-gradient-to-b from-[#0f2342] via-[#0b1b35] to-[#071226] shadow-2xl shadow-slate-900/20 transition-[width] duration-300 ease-in-out md:flex"
          >
            {renderSidebar(collapsed, false)}
          </aside>
        )}

        {/* ============ Sidebar mobile (Drawer) ============ */}
        <Drawer
          open={isMobile && drawerOpen}
          onClose={() => setDrawerOpen(false)}
          placement="left"
          width={296}
          closable={false}
          styles={{
            body: { padding: 0 },
            wrapper: { maxWidth: "88vw" },
          }}
          rootClassName="pro-drawer"
        >
          <div className="h-full bg-gradient-to-b from-[#0f2342] via-[#0b1b35] to-[#071226]">
            {renderSidebar(false, true)}
          </div>
        </Drawer>

        {/* ============ Khu vực chính ============ */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Header */}
          <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/85 px-3 backdrop-blur-md sm:h-16 sm:px-6">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              {isMobile ? (
                <button
                  aria-label="Mở menu"
                  onClick={() => setDrawerOpen(true)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-lg text-slate-700 transition active:scale-95 hover:bg-slate-100"
                >
                  <MenuOutlined />
                </button>
              ) : (
                <button
                  aria-label="Thu gọn menu"
                  onClick={() => setCollapsed((c) => !c)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                </button>
              )}

              <div className="min-w-0 leading-tight">
                <h1 className="truncate text-base font-bold text-slate-800 sm:text-lg">
                  {pageTitle}
                </h1>
                <p className="hidden truncate text-xs text-slate-500 sm:block">
                  Toyota Bình Dương · Hệ thống quản lý nội bộ
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {isMobile && (
                <Image
                  src="/storage/logo-toyota.webp"
                  alt="logo"
                  width={40}
                  height={36}
                  className="h-auto w-9"
                />
              )}
              <NotificationBell isMobile={isMobile} />
              {renderUser(isMobile)}
            </div>
          </header>

          {/* Nội dung */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden scroll-smooth">
            <main className="mx-auto min-h-full w-full max-w-[1800px] p-3 sm:p-5 lg:p-6">
              {children}
            </main>
          </div>
        </div>
      </div>

      <style jsx global>{`
        /* Sidebar scroll mượt, ẩn thanh cuộn */
        .pro-sidebar-scroll {
          scrollbar-width: none;
        }
        .pro-sidebar-scroll::-webkit-scrollbar {
          width: 0;
          height: 0;
        }

        .pro-menu.ant-menu {
          background: transparent !important;
          border-inline-end: none !important;
        }
        .pro-menu .ant-menu-item,
        .pro-menu .ant-menu-submenu-title {
          margin-block: 3px !important;
          font-weight: 500;
          transition: all 0.2s ease;
        }
        .pro-menu .ant-menu-item a {
          color: inherit !important;
        }
        .pro-menu .ant-menu-item-selected {
          box-shadow: 0 6px 16px -4px rgba(255, 81, 26, 0.55);
          font-weight: 600;
        }
        .pro-menu .ant-menu-sub.ant-menu-inline {
          background: rgba(255, 255, 255, 0.04) !important;
          border-radius: 12px;
          padding: 2px 0;
          margin-bottom: 4px;
        }
        .pro-menu .ant-menu-submenu-selected > .ant-menu-submenu-title {
          color: #fff !important;
        }

        /* Drawer mobile */
        .pro-drawer .ant-drawer-content {
          background: #0b1b35;
        }
        .pro-drawer .ant-drawer-body {
          overflow: hidden;
        }

        /* Tránh zoom khi focus input trên iOS */
        @media (max-width: 767px) {
          input,
          select,
          textarea {
            font-size: 16px !important;
          }
        }
      `}</style>
    </ConfigProvider>
  );
}
