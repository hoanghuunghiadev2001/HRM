"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { App, Button, Select, Spin, Table } from "antd";
import { Banknote, Save } from "lucide-react";

interface Emp {
  id: number;
  employeeCode: string;
  name: string;
  department: string | null;
  position: string | null;
}
interface Row {
  employeeId: number;
  name: string;
  employeeCode: string;
  department: string | null;
  position: string | null;
  grantedBy: string;
  createdAt: string;
}

/** Admin chọn người làm kế toán (được bấm "Đã thanh toán" trên trang xác thực) */
export default function AccountantsPage() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<Row[]>([]);
  const [employees, setEmployees] = useState<Emp[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, eRes] = await Promise.all([
        fetch("/api/accountants", { cache: "no-store" }),
        fetch("/api/employees/allStaff"),
      ]);
      if (aRes.ok) {
        const list: Row[] = (await aRes.json()).accountants ?? [];
        setRows(list);
        setSelected(list.map((r) => r.employeeId));
      } else message.error("Không tải được danh sách kế toán");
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
      const r = await fetch("/api/accountants", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeIds: selected }),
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
        options: list.map((e) => ({
          value: e.id,
          label: `${e.name} (${e.employeeCode})${e.department ? ` · ${e.department}` : ""}`,
        })),
      }));
  }, [employees]);

  const dirty =
    selected.length !== rows.length ||
    selected.some((id) => !rows.find((r) => r.employeeId === id));

  return (
    <div className="mx-auto max-w-4xl p-3 sm:p-6">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
          <Banknote size={20} />
        </div>
        <div className="leading-tight">
          <h2 className="m-0 text-xl font-bold text-slate-900">Kế toán thanh toán</h2>
          <p className="m-0 text-xs text-slate-500">
            Những người này được bấm “Đã thanh toán” khi quét QR trên bản in đề
            xuất. Người khác quét chỉ xem được trạng thái.
          </p>
        </div>
      </div>

      <Spin spinning={loading}>
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="mb-1 text-sm font-medium text-slate-700">Chọn người làm kế toán</div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select
              mode="multiple"
              allowClear
              showSearch
              size="large"
              className="w-full"
              placeholder="Tìm tên hoặc MSNV"
              value={selected}
              onChange={setSelected}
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
            locale={{ emptyText: "Chưa có ai được giao làm kế toán" }}
            columns={[
              {
                title: "Kế toán",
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
              { title: "Chức vụ", dataIndex: "position", render: (v) => v || "—" },
              {
                title: "Người cấp",
                render: (_, r) => (
                  <div className="text-xs text-slate-500">
                    {r.grantedBy}
                    <br />
                    {new Date(r.createdAt).toLocaleDateString("vi-VN")}
                  </div>
                ),
              },
            ]}
          />
        </div>
      </Spin>
    </div>
  );
}
