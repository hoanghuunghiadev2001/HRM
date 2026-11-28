/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Input,
  InputNumber,
  Modal,
  Select,
  Table,
  Tooltip,
  message,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import { CalendarCheck, Save, Search, Users } from "lucide-react";
import {
  LEAVE_LABEL,
  LEAVE_TYPES,
  LeaveSummary,
} from "@/lib/leave-shared";

interface Row extends LeaveSummary {
  employeeId: number;
  employeeCode: string;
  name: string;
  departmentId: number | null;
  departmentName: string;
  positionName: string;
  note: string;
}

export default function LeaveBalancePage() {
  const [year, setYear] = useState<number>(dayjs().year());
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [department, setDepartment] = useState<string | undefined>();
  const [edits, setEdits] = useState<Record<number, number | null>>({});
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkDays, setBulkDays] = useState<number | null>(12);
  const [bulkOnlyEmpty, setBulkOnlyEmpty] = useState(true);
  const [messageApi, contextHolder] = message.useMessage();

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/leave/balance/all?year=${year}`);
      const json = await res.json();
      if (!res.ok) {
        messageApi.error(json.error || "Không tải được dữ liệu");
        return;
      }
      setRows(json.data);
      setEdits({});
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);

  const departments = useMemo(
    () =>
      Array.from(new Set(rows.map((r) => r.departmentName).filter(Boolean))),
    [rows],
  );

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!kw ||
          r.name.toLowerCase().includes(kw) ||
          r.employeeCode.toLowerCase().includes(kw)) &&
        (!department || r.departmentName === department),
    );
  }, [rows, keyword, department]);

  const save = async (
    items: { employeeId: number; annualDays: number }[],
  ) => {
    if (items.length === 0) return;
    setSaving(true);
    try {
      const res = await fetch("/api/leave/balance/all", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, items }),
      });
      const json = await res.json();
      if (!res.ok) {
        messageApi.error(json.error || "Lưu thất bại");
        return;
      }
      messageApi.success(json.message || "Đã lưu");
      await fetchData();
    } finally {
      setSaving(false);
    }
  };

  const pendingEdits = Object.entries(edits).filter(
    ([, v]) => v !== null && v !== undefined,
  ) as [string, number][];

  const saveEdits = () =>
    save(
      pendingEdits.map(([id, v]) => ({
        employeeId: Number(id),
        annualDays: v,
      })),
    );

  const applyBulk = () => {
    if (bulkDays === null) return;
    const targets = filtered.filter(
      (r) => !bulkOnlyEmpty || r.annualDays === null,
    );
    save(
      targets.map((r) => ({ employeeId: r.employeeId, annualDays: bulkDays })),
    ).then(() => setBulkOpen(false));
  };

  const thisYear = dayjs().year();
  const yearOptions = [thisYear + 1, thisYear, thisYear - 1, thisYear - 2].map(
    (y) => ({ value: y, label: `Năm ${y}` }),
  );

  const columns: ColumnsType<Row> = [
    {
      title: "MSNV",
      dataIndex: "employeeCode",
      width: 90,
      fixed: "left",
      sorter: (a, b) => a.employeeCode.localeCompare(b.employeeCode),
    },
    {
      title: "Họ tên",
      dataIndex: "name",
      width: 180,
      fixed: "left",
      render: (v, r) => (
        <div className="leading-tight">
          <div className="font-semibold text-slate-800">{v}</div>
          <div className="text-xs text-slate-400">{r.departmentName}</div>
        </div>
      ),
    },
    {
      title: "Phép năm được cấp",
      width: 130,
      align: "center",
      render: (_, r) => (
        <InputNumber
          min={0}
          max={365}
          step={0.5}
          value={
            edits[r.employeeId] !== undefined
              ? edits[r.employeeId]
              : r.annualDays
          }
          placeholder="Chưa cấp"
          onChange={(v) =>
            setEdits((prev) => ({ ...prev, [r.employeeId]: v as number }))
          }
          status={
            edits[r.employeeId] !== undefined &&
            edits[r.employeeId] !== r.annualDays
              ? "warning"
              : undefined
          }
          style={{ width: 100 }}
        />
      ),
    },
    {
      title: "Đã dùng",
      dataIndex: "usedAnnual",
      width: 80,
      align: "center",
      sorter: (a, b) => a.usedAnnual - b.usedAnnual,
    },
    {
      title: "Chờ duyệt",
      dataIndex: "pendingAnnual",
      width: 90,
      align: "center",
      render: (v) =>
        v > 0 ? <span className="text-orange-600">{v}</span> : v,
    },
    {
      title: "Còn lại",
      dataIndex: "remaining",
      width: 85,
      align: "center",
      sorter: (a, b) => (a.remaining ?? -999) - (b.remaining ?? -999),
      render: (v) =>
        v === null ? (
          <span className="text-slate-300">-</span>
        ) : (
          <b className={v < 0 ? "text-red-600" : "text-slate-900"}>{v}</b>
        ),
    },
    ...LEAVE_TYPES.filter((t) => t !== "PN").map((t) => ({
      title: (
        <Tooltip title={LEAVE_LABEL[t]}>
          <span>{t}</span>
        </Tooltip>
      ),
      width: 64,
      align: "center" as const,
      sorter: (a: Row, b: Row) =>
        (a.byType[t]?.approved ?? 0) - (b.byType[t]?.approved ?? 0),
      render: (_: any, r: Row) => {
        const s = r.byType[t];
        if (!s || (s.approved === 0 && s.pending === 0))
          return <span className="text-slate-300">0</span>;
        return (
          <Tooltip
            title={`Đã duyệt ${s.approved} ngày${s.pending ? `, chờ duyệt ${s.pending}` : ""}`}
          >
            <span className="font-semibold">
              {s.approved}
              {s.pending > 0 && (
                <sup className="ml-0.5 text-orange-500">+{s.pending}</sup>
              )}
            </span>
          </Tooltip>
        );
      },
    })),
  ];

  const noBalanceCount = rows.filter((r) => r.annualDays === null).length;

  return (
    <div className="mx-auto w-full max-w-[1400px]">
      {contextHolder}

      <div className="mb-4 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f2342] to-[#16325f] text-white shadow-lg shadow-slate-900/20">
            <CalendarCheck size={20} />
          </div>
          <div>
            <h2 className="m-0 text-xl font-bold text-slate-900 sm:text-2xl">
              Quản lý phép năm
            </h2>
            <p className="m-0 text-sm text-slate-500">
              Cấp số ngày phép năm (PN) và thống kê nghỉ theo loại phép · số
              ngày đã duyệt
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select
            value={year}
            onChange={setYear}
            options={yearOptions}
            style={{ width: 120 }}
            size="large"
          />
          <Button
            size="large"
            icon={<Users size={16} />}
            onClick={() => setBulkOpen(true)}
          >
            Cấp hàng loạt
          </Button>
          <Button
            size="large"
            type="primary"
            icon={<Save size={16} />}
            disabled={pendingEdits.length === 0}
            loading={saving}
            onClick={saveEdits}
          >
            Lưu {pendingEdits.length > 0 ? `(${pendingEdits.length})` : ""}
          </Button>
        </div>
      </div>

      {noBalanceCount > 0 && !loading && (
        <div className="mb-4 rounded-xl bg-orange-50 px-4 py-2.5 text-sm text-orange-700 ring-1 ring-orange-100">
          {noBalanceCount} nhân viên chưa được cấp phép năm {year} — vẫn xin
          phép được nhưng chưa tính được số phép còn lại.
        </div>
      )}

      <div className="mb-3 flex flex-wrap gap-2">
        <Input
          allowClear
          prefix={<Search size={15} className="text-slate-400" />}
          placeholder="Tìm theo tên / MSNV"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          style={{ width: 260 }}
        />
        <Select
          allowClear
          placeholder="Phòng ban"
          value={department}
          onChange={setDepartment}
          options={departments.map((d) => ({ value: d, label: d }))}
          style={{ width: 220 }}
        />
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
        <Table<Row>
          rowKey="employeeId"
          columns={columns}
          dataSource={filtered}
          loading={loading}
          size="middle"
          scroll={{ x: 1100 }}
          pagination={{ pageSize: 20, showSizeChanger: true }}
        />
      </div>

      <Modal
        title={`Cấp phép năm ${year} hàng loạt`}
        open={bulkOpen}
        onCancel={() => setBulkOpen(false)}
        onOk={applyBulk}
        okText="Áp dụng"
        confirmLoading={saving}
      >
        <div className="space-y-3 pt-2">
          <div>
            <div className="mb-1 text-sm font-semibold text-slate-700">
              Số ngày phép năm
            </div>
            <InputNumber
              min={0}
              max={365}
              step={0.5}
              value={bulkDays}
              onChange={(v) => setBulkDays(v as number | null)}
              style={{ width: 140 }}
            />
          </div>
          <Select
            value={bulkOnlyEmpty ? "empty" : "all"}
            onChange={(v) => setBulkOnlyEmpty(v === "empty")}
            style={{ width: "100%" }}
            options={[
              { value: "empty", label: "Chỉ nhân viên chưa được cấp" },
              { value: "all", label: "Ghi đè tất cả nhân viên đang lọc" },
            ]}
          />
          <p className="m-0 text-xs text-slate-500">
            Áp dụng cho{" "}
            <b>
              {
                filtered.filter(
                  (r) => !bulkOnlyEmpty || r.annualDays === null,
                ).length
              }
            </b>{" "}
            nhân viên theo bộ lọc hiện tại.
          </p>
        </div>
      </Modal>
    </div>
  );
}
