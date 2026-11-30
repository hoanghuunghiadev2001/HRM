"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  App,
  Button,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Select,
  Spin,
  Table,
  Tag,
} from "antd";
import type { TableProps } from "antd";
import { Eye, Pencil, Plus, Search, Trash2 } from "lucide-react";

interface Emp {
  id: number;
  employeeCode: string;
  name: string;
  role?: string;
  department: string | null;
  position: string | null;
}

interface ViewerGroup {
  viewer: Emp;
  departments: { permissionId: number; id: number; name: string }[];
  employees: (Emp & { permissionId: number })[];
}

interface Department {
  id: number;
  name: string;
}

const empLabel = (e: Emp) =>
  `${e.name} (${e.employeeCode})${e.department ? ` · ${e.department}` : ""}`;

export default function LeaveViewPermissionsPage() {
  const { message } = App.useApp();
  const [viewers, setViewers] = useState<ViewerGroup[]>([]);
  const [employees, setEmployees] = useState<Emp[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [viewerId, setViewerId] = useState<number | null>(null);
  const [deptIds, setDeptIds] = useState<number[]>([]);
  const [targetIds, setTargetIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, eRes, dRes] = await Promise.all([
        fetch("/api/leave/view-permissions", { cache: "no-store" }),
        fetch("/api/employees/allStaff"),
        fetch("/api/departments"),
      ]);
      if (pRes.ok) setViewers((await pRes.json()).viewers ?? []);
      else message.error("Không tải được danh sách quyền");
      if (eRes.ok) setEmployees((await eRes.json()).data ?? []);
      if (dRes.ok) setDepartments(await dRes.json());
    } catch {
      message.error("Không tải được dữ liệu");
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (vid: number, dIds: number[], tIds: number[]) => {
    const res = await fetch("/api/leave/view-permissions", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ viewerId: vid, departmentIds: dIds, targetIds: tIds }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || "Lưu thất bại");
    message.success(json.message || "Đã lưu");
    await load();
  };

  const openNew = () => {
    setEditing(false);
    setViewerId(null);
    setDeptIds([]);
    setTargetIds([]);
    setOpen(true);
  };

  const openEdit = (g: ViewerGroup) => {
    setEditing(true);
    setViewerId(g.viewer.id);
    setDeptIds(g.departments.map((d) => d.id));
    setTargetIds(g.employees.map((e) => e.id));
    setOpen(true);
  };

  // Chọn người đã có quyền ở modal "Thêm" → nạp sẵn quyền hiện có
  const pickViewer = (id: number) => {
    setViewerId(id);
    const g = viewers.find((v) => v.viewer.id === id);
    setDeptIds(g ? g.departments.map((d) => d.id) : []);
    setTargetIds(g ? g.employees.map((e) => e.id) : []);
  };

  const submit = async () => {
    if (!viewerId) return message.warning("Chọn người được xem");
    if (!deptIds.length && !targetIds.length)
      return message.warning("Chọn ít nhất 1 phòng ban hoặc 1 nhân viên");
    setSaving(true);
    try {
      await save(viewerId, deptIds, targetIds);
      setOpen(false);
    } catch (e) {
      message.error(e instanceof Error ? e.message : "Lưu thất bại");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (g: ViewerGroup) => {
    try {
      await save(g.viewer.id, [], []);
    } catch (e) {
      message.error(e instanceof Error ? e.message : "Xóa thất bại");
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return viewers;
    return viewers.filter(
      (g) =>
        g.viewer.name.toLowerCase().includes(q) ||
        g.viewer.employeeCode.toLowerCase().includes(q),
    );
  }, [viewers, search]);

  const empOptions = useMemo(() => {
    const groups = new Map<string, Emp[]>();
    for (const e of employees) {
      const k = e.department || "Phòng ban khác";
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(e);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b, "vi"))
      .map(([label, list]) => ({
        label,
        options: list
          .filter((e) => e.id !== viewerId)
          .map((e) => ({ value: e.id, label: empLabel(e) })),
      }));
  }, [employees, viewerId]);

  const columns: TableProps<ViewerGroup>["columns"] = [
    {
      title: "Người được xem",
      key: "viewer",
      width: 240,
      render: (_, g) => (
        <div className="leading-tight">
          <div className="font-semibold text-slate-800">{g.viewer.name}</div>
          <div className="text-xs text-slate-500">
            {g.viewer.employeeCode}
            {g.viewer.department ? ` · ${g.viewer.department}` : ""}
          </div>
        </div>
      ),
    },
    {
      title: "Xem theo phòng ban",
      key: "departments",
      render: (_, g) =>
        g.departments.length ? (
          <div className="flex flex-wrap gap-1">
            {g.departments.map((d) => (
              <Tag key={d.permissionId} color="orange" className="!m-0">
                {d.name}
              </Tag>
            ))}
          </div>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    {
      title: "Xem từng nhân viên",
      key: "employees",
      render: (_, g) =>
        g.employees.length ? (
          <div className="flex flex-wrap gap-1">
            {g.employees.map((e) => (
              <Tag key={e.permissionId} color="blue" className="!m-0">
                {e.name} ({e.employeeCode})
              </Tag>
            ))}
          </div>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    {
      title: "",
      key: "actions",
      width: 110,
      align: "right",
      render: (_, g) => (
        <div className="flex justify-end gap-1">
          <Button
            type="text"
            icon={<Pencil size={16} />}
            onClick={() => openEdit(g)}
            title="Sửa quyền"
          />
          <Popconfirm
            title={`Bỏ toàn bộ quyền xem của ${g.viewer.name}?`}
            okText="Bỏ quyền"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
            onConfirm={() => remove(g)}
          >
            <Button type="text" danger icon={<Trash2 size={16} />} title="Bỏ quyền" />
          </Popconfirm>
        </div>
      ),
    },
  ];

  return (
    <div className="p-3 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
            <Eye size={20} />
          </div>
          <div className="leading-tight">
            <h2 className="m-0 text-xl font-bold text-slate-900">
              Phân quyền xem phép &amp; chấm công
            </h2>
            <p className="m-0 text-xs text-slate-500">
              Cho phép một người xem phiếu yêu cầu (DS yêu cầu) và chấm công của
              cả phòng ban hoặc của từng nhân viên, thêm vào phần họ đang được
              xem sẵn.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Input
            allowClear
            prefix={<Search size={14} className="text-slate-400" />}
            placeholder="Tìm theo tên, MSNV"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="!w-56"
          />
          <Button type="primary" icon={<Plus size={16} />} onClick={openNew}>
            Thêm quyền
          </Button>
        </div>
      </div>

      <Spin spinning={loading}>
        <Table<ViewerGroup>
          rowKey={(g) => g.viewer.id}
          columns={columns}
          dataSource={filtered}
          pagination={{ pageSize: 20, hideOnSinglePage: true }}
          scroll={{ x: 800 }}
          locale={{
            emptyText: (
              <Empty description="Chưa cấp quyền xem cho ai" />
            ),
          }}
        />
      </Spin>

      <Modal
        open={open}
        title={editing ? "Sửa quyền xem" : "Thêm quyền xem"}
        onCancel={() => setOpen(false)}
        onOk={submit}
        okText="Lưu"
        cancelText="Hủy"
        confirmLoading={saving}
        width={560}
        destroyOnHidden
      >
        <div className="flex flex-col gap-4 pt-2">
          <div>
            <div className="mb-1 text-sm font-medium text-slate-700">
              Người được xem
            </div>
            <Select
              showSearch
              disabled={editing}
              className="w-full"
              placeholder="Chọn nhân viên"
              value={viewerId ?? undefined}
              onChange={pickViewer}
              optionFilterProp="label"
              options={employees.map((e) => ({
                value: e.id,
                label: empLabel(e),
              }))}
            />
          </div>
          <div>
            <div className="mb-1 text-sm font-medium text-slate-700">
              Xem phiếu yêu cầu &amp; chấm công của cả phòng ban
            </div>
            <Select
              mode="multiple"
              allowClear
              className="w-full"
              placeholder="Chọn phòng ban (có thể chọn nhiều)"
              value={deptIds}
              onChange={setDeptIds}
              optionFilterProp="label"
              options={departments
                .slice()
                .sort((a, b) => a.name.localeCompare(b.name, "vi"))
                .map((d) => ({ value: d.id, label: d.name }))}
            />
          </div>
          <div>
            <div className="mb-1 text-sm font-medium text-slate-700">
              Xem phiếu yêu cầu &amp; chấm công của từng nhân viên
            </div>
            <Select
              mode="multiple"
              allowClear
              showSearch
              className="w-full"
              placeholder="Tìm tên hoặc MSNV (có thể chọn nhiều)"
              value={targetIds}
              onChange={setTargetIds}
              optionFilterProp="label"
              options={empOptions}
              maxTagCount="responsive"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
