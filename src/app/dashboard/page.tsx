/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @next/next/no-img-element */
"use client";
import { useEffect, useState } from "react";
import {
  Avatar,
  Form,
  Input,
  message,
  Modal,
  Select,
  Tag,
  Table,
  Spin,
  Upload,
  Popover,
  Button,
} from "antd";
import { UserOutlined } from "@ant-design/icons";
import {
  Eye,
  Save,
  Camera,
  Building2,
  Cake,
  IdCard,
  Package,
  Phone,
  Mail,
  UserCheck,
  CalendarDays,
} from "lucide-react";
import { setUserAvatar } from "@/store/slices/userSlice";
import { useAppDispatch } from "@/store/hook";
import dayjs from "dayjs";
import RoleTag from "@/components/RoleTag";
import ModalLoading from "@/components/modalLoading";
import LunchMenuWidget from "@/components/lunchMenuWidget";

const DEFAULT_AVATAR = "/storage/avt-default.webp";

/* ---------- Các thành phần nhỏ dùng lại ---------- */
const Chip = ({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) => (
  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
    <span className="text-slate-400">{icon}</span>
    {children}
  </span>
);

const FieldLabel = ({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) => (
  <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-600">
    <span className="text-slate-400">{icon}</span>
    {children}
  </span>
);

const InfoRow = ({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) => (
  <div className="rounded-xl bg-slate-50 px-4 py-3">
    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
      {label}
    </div>
    <div className="mt-0.5 text-sm font-medium text-slate-800 break-words">
      {value}
    </div>
  </div>
);

const Profile = () => {
  const [loading, setLoading] = useState(false);
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [imageUrl, setImageUrl] = useState<string>();
  const [dataProfile, setDataProfile] = useState<any>();
  const [employees, setEmployees] = useState<any[]>([]);
  const [managerUser, setManagerUser] = useState<number>();
  const [employeeAssets, setEmployeeAssets] = useState<any[]>([]);
  const [form] = Form.useForm();
  const dispatch = useAppDispatch();
  const [assetModalVisible, setAssetModalVisible] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<any>(null);

  // fetch profile
  const fetchProfile = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/profile/profile");
      if (!res.ok) throw new Error("Lỗi khi tải hồ sơ");
      const data = await res.json();
      setDataProfile(data);
    } catch (err) {
      console.error(err);
      message.error("Không thể tải hồ sơ cá nhân");
    } finally {
      setLoading(false);
    }
  };

  // fetch employees for manager select
  const fetchEmployees = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/employees/employeeProposal");
      if (!res.ok) throw new Error("Lỗi khi tải nhân viên");
      const data = await res.json();
      setEmployees(data || []);
    } catch (err) {
      console.error(err);
      message.error("Không thể tải danh sách nhân viên");
    } finally {
      setLoading(false);
    }
  };

  // fetch assets by employee
  const fetchEmployeeAssets = async (employeeId: number) => {
    setLoadingAssets(true);
    try {
      const res = await fetch(
        `/api/assets/by-employee?employeeId=${employeeId}`,
        { credentials: "include" },
      );
      if (!res.ok) throw new Error("Lỗi khi tải tài sản");
      const data = await res.json();
      setEmployeeAssets(data.assets || []);
    } catch (err) {
      console.error(err);
      message.error("Không thể tải danh sách tài sản cá nhân");
    } finally {
      setLoadingAssets(false);
    }
  };

  useEffect(() => {
    fetchProfile();
    fetchEmployees();
  }, []);

  useEffect(() => {
    if (dataProfile?.id) {
      setManagerUser(dataProfile.managerId);
      fetchEmployeeAssets(dataProfile.id);
      form.setFieldsValue({
        phoneNumber: dataProfile.contactInfo?.phoneNumber ?? "",
        relativePhone: dataProfile.contactInfo?.relativePhone ?? "",
        companyPhone: dataProfile.contactInfo?.companyPhone ?? "",
        email: dataProfile.contactInfo?.email ?? "",
      });
      setImageUrl(dataProfile.avatar);
    }
  }, [dataProfile, form]);

  // update profile
  const handleUpdateProfile = async () => {
    try {
      setLoading(true);
      const values = await form.validateFields();

      const res = await fetch("/api/profile/update", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          avatar: imageUrl ?? "",
          phone: values.phoneNumber,
          personalPhone: values.relativePhone,
          companyPhone: values.companyPhone,
          email: values.email,
          managerId: managerUser ?? 0,
        }),
      });

      if (!res.ok) throw new Error("Update failed");
      dispatch(setUserAvatar(imageUrl ?? ""));
      message.success("Cập nhật hồ sơ thành công");
      fetchProfile();
    } catch (err) {
      console.error(err);
      message.error("Có lỗi khi cập nhật hồ sơ");
    } finally {
      setLoading(false);
    }
  };

  // upload handlers
  const getBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (error) => reject(error);
    });

  // Kiểm tra + đọc ảnh ngay tại đây, không upload lên server (lưu khi bấm "Lưu thay đổi")
  const handleBeforeUpload = async (file: File) => {
    const isJpgOrPng = file.type === "image/jpeg" || file.type === "image/png";
    if (!isJpgOrPng) {
      message.error("Chỉ hỗ trợ JPG/PNG");
      return Upload.LIST_IGNORE;
    }
    if (file.size / 1024 / 1024 >= 2) {
      message.error("Ảnh phải nhỏ hơn 2MB");
      return Upload.LIST_IGNORE;
    }
    try {
      setImageUrl(await getBase64(file));
    } catch {
      message.error("Không đọc được ảnh");
    }
    return Upload.LIST_IGNORE;
  };

  // select options
  const userSelectOptions = employees.map((user) => ({
    label: (
      <div className="flex items-center gap-2">
        <Avatar size="small" src={user.avatar} icon={<UserOutlined />} />
        <span>{user.name}</span>
      </div>
    ),
    value: user.id,
    searchText: `${user.name} ${user.employeeCode}`,
  }));

  const fmtDate = (d?: string) =>
    d ? dayjs(d).format("DD/MM/YYYY HH:mm") : "-";

  // columns (desktop)
  const assetColumns = [
    {
      title: "Tên tài sản",
      dataIndex: ["asset", "name"],
      key: "name",
      width: 260,
      render: (_: any, record: any) => (
        <div>
          <div className="text-sm font-semibold text-slate-900">
            {record.asset?.name || "-"}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {record.asset?.description || "Không có mô tả"}
          </div>
        </div>
      ),
    },
    {
      title: "Đơn vị",
      dataIndex: "asset",
      key: "unit",
      render: (asset: any) => (
        <span className="text-sm text-slate-700">{asset?.unit || "-"}</span>
      ),
      width: 100,
      align: "center" as const,
    },
    {
      title: "SL",
      dataIndex: "quantity",
      key: "quantity",
      render: (qty: number) => (
        <Tag color="processing" className="!m-0 !text-sm">
          {qty}
        </Tag>
      ),
      width: 80,
      align: "center" as const,
    },
    {
      title: "Ngày cấp",
      dataIndex: "issuedAt",
      key: "issuedAt",
      render: (date: string) => (
        <span className="text-sm text-slate-700">{fmtDate(date)}</span>
      ),
      width: 160,
      align: "center" as const,
    },
    {
      title: "Người cấp",
      dataIndex: "issuedBy",
      key: "issuedBy",
      width: 220,
      render: (issuedBy: any) => {
        if (!issuedBy)
          return <span className="text-slate-400">— (Đã xóa)</span>;
        const content = (
          <div className="min-w-[220px]">
            <div className="flex items-center gap-3">
              <Avatar size={48} src={issuedBy.avatar} icon={<UserOutlined />} />
              <div>
                <div className="font-semibold">{issuedBy.name}</div>
                <div className="text-xs text-slate-500">
                  Mã NV: {issuedBy.employeeCode || "-"}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Tag className="text-xs">{issuedBy.role || "USER"}</Tag>
                  {issuedBy.isActive === false && (
                    <Tag color="warning" className="text-xs">
                      Inactive
                    </Tag>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
        return (
          <Popover content={content} placement="topLeft" trigger="hover">
            <div className="flex cursor-default items-center gap-2.5">
              <Avatar
                size="small"
                src={issuedBy.avatar}
                icon={<UserOutlined />}
              />
              <div className="flex flex-col leading-tight">
                <span className="text-sm font-medium">{issuedBy.name}</span>
                <span className="text-xs text-slate-500">{issuedBy.role}</span>
              </div>
            </div>
          </Popover>
        );
      },
    },
    {
      title: "Ghi chú",
      dataIndex: "note",
      key: "note",
      ellipsis: true,
      render: (note: string) => (
        <span className="text-sm text-slate-700">{note || "-"}</span>
      ),
    },
    {
      title: "",
      key: "actions",
      width: 90,
      align: "center" as const,
      render: (_: any, record: any) => (
        <Button
          type="text"
          icon={<Eye size={16} />}
          onClick={() => {
            setSelectedAsset(record);
            setAssetModalVisible(true);
          }}
        >
          Xem
        </Button>
      ),
    },
  ];

  // asset modal content
  const renderAssetModal = () => {
    if (!selectedAsset) return null;
    const { asset, quantity, note, issuedAt, issuedBy } = selectedAsset;
    return (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <h3 className="mb-1 text-lg font-semibold text-slate-900">
            {asset?.name || "—"}
          </h3>
          <p className="mb-4 text-sm text-slate-500">
            {asset?.description || "Không có mô tả"}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <InfoRow label="Đơn vị" value={asset?.unit || "-"} />
            <InfoRow label="Số lượng" value={quantity} />
            <InfoRow label="Ngày cấp" value={fmtDate(issuedAt)} />
            <InfoRow label="Ghi chú" value={note || "-"} />
          </div>
        </div>

        <div className="rounded-2xl bg-slate-50 p-4">
          <div className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Người cấp
          </div>
          {issuedBy ? (
            <div className="flex items-center gap-3">
              <Avatar size={56} src={issuedBy.avatar} icon={<UserOutlined />} />
              <div className="min-w-0">
                <div className="truncate font-semibold">{issuedBy.name}</div>
                <div className="text-xs text-slate-500">
                  Mã NV: {issuedBy.employeeCode || "-"}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <RoleTag role={issuedBy.role} />
                  {issuedBy.isActive === false && (
                    <Tag color="warning" className="text-xs">
                      Inactive
                    </Tag>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-sm text-slate-500">
              Người cấp đã bị xóa hoặc không tồn tại
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto w-full max-w-[1200px]">
      <ModalLoading isOpen={loading} />

      {/* Tiêu đề */}
      <div className="mb-4 sm:mb-6">
        <h2 className="m-0 text-xl font-bold text-slate-900 sm:text-2xl">
          Hồ sơ cá nhân
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Quản lý thông tin cá nhân và tài sản đã cấp
        </p>
      </div>

      {/* Thực đơn */}
      <div className="mb-4 sm:mb-6">
        <LunchMenuWidget
          href="/dashboard/LunchMenuModule"
          brand={dataProfile?.brand}
        />
      </div>

      {/* ================= Thẻ hồ sơ ================= */}
      <div className="mb-4 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70 sm:mb-6">
        {/* Banner */}
        <div className="relative h-24 bg-gradient-to-r from-[#0f2342] via-[#16325f] to-[#ff511a] sm:h-32">
          <div className="absolute inset-0 opacity-20 [background:radial-gradient(circle_at_20%_20%,#fff_0,transparent_40%)]" />
        </div>

        <div className="px-4 pb-5 sm:px-8 sm:pb-8">
          {/* Avatar + tên */}
          <div className="-mt-12 flex flex-col items-center gap-4 sm:-mt-14 sm:flex-row sm:items-end">
            <Upload
              name="avatar"
              accept="image/png,image/jpeg"
              showUploadList={false}
              beforeUpload={handleBeforeUpload}
            >
              <div className="group relative h-24 w-24 shrink-0 cursor-pointer overflow-hidden rounded-full border-4 border-white bg-slate-100 shadow-lg sm:h-28 sm:w-28">
                <img
                  src={imageUrl || DEFAULT_AVATAR}
                  alt="avatar"
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = DEFAULT_AVATAR;
                  }}
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-black/50 text-[11px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                  <Camera size={18} />
                  Đổi ảnh
                </div>
              </div>
            </Upload>

            <div className="min-w-0 flex-1 text-center sm:pb-2 sm:text-left">
              <div className="flex flex-col items-center gap-2 sm:flex-row">
                <h3 className="m-0 truncate text-xl font-bold text-slate-900 sm:text-2xl flex z-50">
                  {dataProfile?.name || "—"}
                </h3>
                <RoleTag role={dataProfile?.role} size="md" />
              </div>
              <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                <Chip icon={<IdCard size={13} />}>
                  {dataProfile?.employeeCode || "-"}
                </Chip>
                <Chip icon={<Building2 size={13} />}>
                  {dataProfile?.workInfo?.department?.name || "-"}
                </Chip>
                <Chip icon={<Cake size={13} />}>
                  {dataProfile?.birthDate ? dataProfile.birthDate : "-"}
                </Chip>
              </div>
            </div>
          </div>

          <div className="my-6 h-px bg-slate-100" />

          {/* Form */}
          <Form form={form} layout="vertical" requiredMark={false}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Form.Item
                label={
                  <FieldLabel icon={<Phone size={14} />}>
                    Số điện thoại
                  </FieldLabel>
                }
                name="phoneNumber"
              >
                <Input
                  type="tel"
                  inputMode="tel"
                  size="large"
                  placeholder="Nhập số điện thoại"
                />
              </Form.Item>

              <Form.Item
                label={<FieldLabel icon={<Mail size={14} />}>Email</FieldLabel>}
                name="email"
              >
                <Input type="email" size="large" placeholder="Nhập email" />
              </Form.Item>

              <Form.Item
                label={
                  <FieldLabel icon={<UserCheck size={14} />}>
                    Người quản lý
                  </FieldLabel>
                }
              >
                <Select
                  showSearch
                  allowClear
                  placeholder="Chọn người quản lý"
                  value={managerUser}
                  onChange={(value) => setManagerUser(value)}
                  options={userSelectOptions}
                  style={{ width: "100%" }}
                  size="large"
                  filterOption={(input, option) => {
                    const text = (option as any)?.searchText;
                    if (!text) return false;
                    return String(text)
                      .toLowerCase()
                      .includes(input.toLowerCase());
                  }}
                />
              </Form.Item>
            </div>
          </Form>

          <div className="mt-6 flex justify-end">
            <button
              onClick={handleUpdateProfile}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff511a] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 transition hover:bg-[#e8460f] active:scale-[0.98] sm:w-auto"
            >
              <Save size={16} />
              Lưu thay đổi
            </button>
          </div>
        </div>
      </div>

      {/* ================= Tài sản ================= */}
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
              <Package size={20} />
            </div>
            <div>
              <h3 className="m-0 text-base font-bold text-slate-900 sm:text-lg">
                Tài sản cá nhân đã cấp
              </h3>
              <p className="m-0 text-xs text-slate-500">
                Danh sách tài sản đang được giao cho bạn
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            {employeeAssets.length} mục
          </span>
        </div>

        {loadingAssets ? (
          <div className="flex justify-center py-10">
            <Spin />
          </div>
        ) : employeeAssets.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 py-10 text-slate-400">
            <Package size={32} />
            <span className="text-sm">Chưa có tài sản nào được cấp</span>
          </div>
        ) : (
          <>
            {/* Desktop / tablet: bảng */}
            <div className="hidden md:block">
              <Table
                rowKey={(record) => record.id}
                columns={assetColumns}
                dataSource={employeeAssets}
                pagination={false}
                size="middle"
                scroll={{ x: 900 }}
              />
            </div>

            {/* Mobile: danh sách thẻ */}
            <div className="space-y-3 md:hidden">
              {employeeAssets.map((record) => (
                <div
                  key={record.id}
                  className="rounded-xl border border-slate-200 p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900">
                        {record.asset?.name || "-"}
                      </div>
                      <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                        {record.asset?.description || "Không có mô tả"}
                      </div>
                    </div>
                    <Tag color="processing" className="!m-0 shrink-0">
                      {record.quantity} {record.asset?.unit || ""}
                    </Tag>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays size={13} />
                      {fmtDate(record.issuedAt)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <UserCheck size={13} />
                      {record.issuedBy?.name || "Đã xóa"}
                    </span>
                  </div>

                  {record.note && (
                    <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      {record.note}
                    </div>
                  )}

                  <button
                    onClick={() => {
                      setSelectedAsset(record);
                      setAssetModalVisible(true);
                    }}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-100 py-2 text-xs font-semibold text-slate-700 transition active:scale-[0.98] hover:bg-slate-200"
                  >
                    <Eye size={14} /> Xem chi tiết
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* asset modal */}
      <Modal
        title="Chi tiết tài sản"
        open={assetModalVisible}
        footer={null}
        centered
        onCancel={() => {
          setAssetModalVisible(false);
          setSelectedAsset(null);
        }}
        width={860}
        style={{ maxWidth: "calc(100vw - 24px)" }}
        styles={{ body: { padding: 20 } }}
      >
        {renderAssetModal()}
      </Modal>
    </div>
  );
};

export default Profile;
