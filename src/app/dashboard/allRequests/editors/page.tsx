"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { App, Button, Select, Spin, Table } from "antd";
import { PencilLine, Save, Trash2 } from "lucide-react";

interface Emp {
  id: number;
  employeeCode: string;
  name: string;
  department: string | null;
  position: string | null;
}
interface Row {
  employeeId: number;
  brand: "TBD" | "TMP" | null;
  name: string;
  employeeCode: string;
  department: string | null;
  position: string | null;
  grantedBy?: string;
  createdAt?: string;
}

const SCOPE_OPTIONS = [
  { value: "ALL", label: "Tất cả chi nhánh" },
  { value: "TBD", label: "TBD — Bình Dương" },
  { value: "TMP", label: "TMP — Mỹ Phước" },
];

/** Admin chọn người được cập nhật đơn phép cho mọi người (theo chi nhánh / tất cả) */
export default function LeaveEditorsPage() {
  const { message } = App.useApp();
  const [saved, setSaved] = useState<Row[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [employees, setEmployees] = useState<Emp[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, eRes] = await Promise.all([
        fetch("/api/leave/editors", { cache: "no-store" }),
        fetch("/api/employees/allStaff"),
      ]);
      if (aRes.ok) {
        const list: Row[] = (await aRes.json()).editors ?? [];
        setSaved(list);
        setRows(list);
      } else message.error("Không tải được danh sách");
      if (eRes.ok) setEmployees((await eRes.json()).data ?? []);
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    setSaving(true);
    try {
      const r = await fetch("/api/leave/editors", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          editors: rows.map((r) => ({ employeeId: r.employeeId, brand: r.brand })),
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) message.error(j.error || "Lưu thất bại");
      else message.success(j.message || "Đã lưu");
      await load();
    } finally {
      setSaving(false);
    }
  };

  const options = useMemo(() => {
    const taken = new Set(rows.map((r) => r.employeeId));
    const groups = new Map<string, Emp[]>();
    for (const e of employees) {
      if (taken.has(e.id)) continue;
      const k = e.department || "Phòng ban khác";
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(e);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b, "vi"))
      .map(([label, list]) => ({
        label,
        options: list.map((e) => ({
          value: e.id,
          label: `${e.name} (${e.employeeCode})${e.department ? ` · ${e.department}` : ""}`,
        })),
      }));
  }, [employees, rows]);

  const add = (id: number) => {
    const e = employees.find((x) => x.id === id);
    if (!e) return;
    setRows((prev) => [
      ...prev,
      {
        employeeId: e.id,
        brand: null,
        name: e.name,
        employeeCode: e.employeeCode,
        department: e.department,
        position: e.position,
      },
    ]);
  };

  const dirty =
    JSON.stringify(rows.map((r) => [r.employeeId, r.brand])) !==
    JSON.stringify(saved.map((r) => [r.employeeId, r.brand]));

  return (
    <div className="mx-auto max-w-4xl p-3 sm:p-6">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
          <PencilLine size={20} />
        </div>
        <div className="leading-tight">
          <h2 className="m-0 text-xl font-bold text-slate-900">Người cập nhật phép</h2>
          <p className="m-0 text-xs text-slate-500">
            Những người này thấy đơn phép của mọi người trong phạm vi được giao và
            sửa được ngày / giờ / loại phép (kể cả đơn đã duyệt). Mỗi lần sửa phải
            ghi lý do, được lưu lịch sử và thông báo cho người xin phép + người duyệt.
          </p>
        </div>
      </div>

      <Spin spinning={loading}>
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="mb-1 text-sm font-medium text-slate-700">Thêm người</div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select
              showSearch
              size="large"
              className="w-full"
              placeholder="Tìm tên hoặc MSNV"
              value={null}
              onChange={(v) => v && add(v)}
              optionFilterProp="label"
              options={options}
            />
            <Button
              type="primary"
              size="large"
              icon={<Save size={16} />}
              loading={saving}
              disabled={!dirty}
              onClick={save}
            >
              Lưu
            </Button>
          </div>

          <Table<Row>
            className="mt-4"
            rowKey="employeeId"
            dataSource={rows}
            pagination={false}
            scroll={{ x: 560 }}
            locale={{ emptyText: "Chưa có ai được giao cập nhật phép" }}
            columns={[
              {
                title: "Nhân viên",
                render: (_, r) => (
                  <div className="leading-tight">
                    <div className="font-semibold">{r.name}</div>
                    <div className="text-xs text-slate-500">
                      {r.employeeCode}
                      {r.department ? ` · ${r.department}` : ""}
                    </div>
                  </div>
                ),
              },
              {
                title: "Phạm vi được sửa",
                width: 210,
                render: (_, r) => (
                  <Select
                    className="w-full"
                    value={r.brand ?? "ALL"}
                    options={SCOPE_OPTIONS}
                    onChange={(v) =>
                      setRows((prev) =>
                        prev.map((x) =>
                          x.employeeId === r.employeeId
                            ? { ...x, brand: v === "ALL" ? null : (v as "TBD" | "TMP") }
                            : x,
                        ),
                      )
                    }
                  />
                ),
              },
              {
                title: "Người cấp",
                width: 130,
                render: (_, r) =>
                  r.grantedBy ? (
                    <div className="text-xs text-slate-500">
                      {r.grantedBy}
                      <br />
                      {r.createdAt && new Date(r.createdAt).toLocaleDateString("vi-VN")}
                    </div>
                  ) : (
                    <span className="text-xs text-orange-500">Chưa lưu</span>
                  ),
              },
              {
                width: 56,
                render: (_, r) => (
                  <Button
                    type="text"
                    danger
                    icon={<Trash2 size={15} />}
                    onClick={() =>
                      setRows((prev) => prev.filter((x) => x.employeeId !== r.employeeId))
                    }
                  />
                ),
              },
            ]}
          />
        </div>
      </Spin>
    </div>
  );
}
