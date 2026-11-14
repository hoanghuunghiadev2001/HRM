/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState } from "react";
import { Drawer, Empty, Table, TableProps } from "antd";
import ModalApproveRequest from "./modalApproveRequest";
import ModalLoading from "./modalLoading";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { PendingApprovalItem } from "@/app/dashboard/allRequests/page";
import { useAppSelector } from "@/store/hook";

dayjs.extend(utc);
dayjs.extend(timezone);

const LEAVE_TYPE_LABELS: Record<string, string> = {
  PN: "Phép năm",
  NB: "Nghỉ bù",
  PC: "Phép cưới",
  Cgt: "Công tác",
  PB: "Phép bệnh",
  TS: "Thai sản",
  PR: "Phép riêng",
  PT: "Phép tang",
};

export interface ApproveRequestPayload {
  stepId: number;
  approverId: number;
  decision: "approved" | "rejected";
  comment?: string;
}

interface ModalNeedApprovedProps {
  open: boolean;
  onClose: () => void;
  allRequestsApproved: PendingApprovalItem[];
  putApprovedRequest: (payload: ApproveRequestPayload) => Promise<void>;
}

interface DataType {
  key: string;
  id: number;
  MSNV: string;
  name: string;
  department: string;
  startDate: string;
  endDate: string;
  totalHours: string;
  leaveType: string;
  status: string;
  leaveRequestId: number;
}

const ModalNeedApproved = ({
  onClose,
  open,
  allRequestsApproved,
  putApprovedRequest,
}: ModalNeedApprovedProps) => {
  const [approvedRequest, setApproveRequest] = useState(false);
  const [requestApprove, setRequestApprove] = useState<PendingApprovalItem>();
  const [loading, setLoading] = useState<boolean>(false);
  const { id } = useAppSelector((state) => state.user);

  const formatted: DataType[] =
    allRequestsApproved?.map((item, index) => ({
      key: (index + 1).toString(),
      id: item.leaveRequestId,
      MSNV: item.employeeCode ?? "",
      name: item.employeeName ?? "",
      department: item.department ?? "",
      startDate: dayjs
        .utc(item.startDate)
        .tz("Asia/Ho_Chi_Minh")
        .format("DD/MM/YYYY HH:mm"),
      endDate: dayjs
        .utc(item.endDate)
        .tz("Asia/Ho_Chi_Minh")
        .format("DD/MM/YYYY HH:mm"),
      totalHours: item.totalHours.toString(),
      leaveType: item.leaveType,
      status: item.status,
      leaveRequestId: item.leaveRequestId,
    })) || [];

  const handleOpenRequest = (id: number) => {
    const requests = allRequestsApproved.find(
      (emp) => emp.leaveRequestId === id,
    );
    setRequestApprove(requests);
    setApproveRequest(true);
  };

  const columns: TableProps<DataType>["columns"] = [
    {
      title: "Nhân viên",
      dataIndex: "name",
      key: "name",
      width: 230,
      render: (text, record) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0f2342] to-[#16325f] text-sm font-bold text-white">
            {text?.charAt(0) ?? "?"}
          </div>
          <div className="min-w-0 leading-tight">
            <p className="m-0 truncate font-semibold text-slate-900">{text}</p>
            <p className="m-0 truncate text-xs text-slate-400">{record.MSNV}</p>
          </div>
        </div>
      ),
    },
    {
      title: "Phòng ban",
      dataIndex: "department",
      key: "department",
      width: 140,
      render: (v) => <span className="text-slate-600">{v || "—"}</span>,
    },
    {
      title: "Ngày nghỉ",
      dataIndex: "startDate",
      key: "startDate",
      width: 150,
    },
    {
      title: "Loại phép",
      dataIndex: "leaveType",
      key: "leaveType",
      width: 130,
      render: (type: string) => (
        <span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-semibold text-[#ff511a]">
          {LEAVE_TYPE_LABELS[type] ?? type}
        </span>
      ),
    },
    {
      title: "",
      key: "action",
      width: 90,
      align: "center",
      render: (_, record) => (
        <a
          className="font-semibold !text-[#ff511a]"
          onClick={(e) => {
            e.stopPropagation();
            handleOpenRequest(record.leaveRequestId);
          }}
        >
          Chi tiết
        </a>
      ),
    },
  ];

  const handlePutApprovedRequest = async (
    decision: "approved" | "rejected",
    comment?: string,
  ) => {
    if (!requestApprove) return;

    setLoading(true);
    try {
      await putApprovedRequest({
        stepId: requestApprove.stepId,
        approverId: Number(id) ?? 0,
        decision: decision,
        comment: comment,
      });
      setApproveRequest(false);
    } catch (err) {
      console.error("Lỗi khi phê duyệt:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Drawer
      title={
        <div className="flex items-center gap-2.5">
          <span className="text-base font-bold text-slate-900 sm:text-lg">
            Phiếu chờ phê duyệt
          </span>
          <span className="rounded-full bg-[#ff511a] px-2.5 py-0.5 text-xs font-bold text-white">
            {allRequestsApproved.length}
          </span>
        </div>
      }
      placement="right"
      onClose={onClose}
      width="min(900px, 100vw)"
      styles={{ body: { background: "#f1f5f9", padding: 12 } }}
      open={open}
    >
      <ModalLoading isOpen={loading} />
      <ModalApproveRequest
        onClose={() => setApproveRequest(false)}
        open={approvedRequest}
        requestApprove={requestApprove}
        putApprovedRequest={handlePutApprovedRequest}
      />

      {formatted.length === 0 ? (
        <div className="rounded-2xl bg-white py-16 shadow-sm ring-1 ring-slate-200/70">
          <Empty description="Không có phiếu nào cần phê duyệt" />
        </div>
      ) : (
        <>
          {/* Desktop / tablet: bảng */}
          <div className="need-approve-table hidden overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70 md:block">
            <Table<DataType>
              columns={columns}
              dataSource={formatted}
              pagination={{ pageSize: 12, hideOnSinglePage: true }}
              scroll={{ x: 740 }}
              onRow={(record) => ({
                onClick: () => handleOpenRequest(record.leaveRequestId),
                className: "cursor-pointer",
              })}
            />
          </div>

          {/* Mobile: danh sách thẻ */}
          <div className="space-y-3 md:hidden">
            {formatted.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleOpenRequest(item.leaveRequestId)}
                className="block w-full rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200/70 transition active:scale-[0.99] active:bg-slate-50"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0f2342] to-[#16325f] text-sm font-bold text-white">
                      {item.name?.charAt(0) ?? "?"}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900">
                        {item.name}
                      </div>
                      <div className="truncate text-xs text-slate-400">
                        {item.MSNV}
                        {item.department ? ` · ${item.department}` : ""}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-orange-50 px-2.5 py-1 text-xs font-semibold text-[#ff511a]">
                    {LEAVE_TYPE_LABELS[item.leaveType] ?? item.leaveType}
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                  <span>
                    {item.startDate} → {item.endDate}
                  </span>
                  <span className="font-semibold text-slate-800">
                    {item.totalHours}h
                  </span>
                </div>

                <div className="mt-3 text-right text-xs font-semibold text-[#ff511a]">
                  Xem & phê duyệt →
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      <style jsx global>{`
        .need-approve-table .ant-table-thead > tr > th {
          background: #f8fafc;
          color: #475569;
          font-weight: 600;
          white-space: nowrap;
        }
        .need-approve-table .ant-table-thead > tr > th::before {
          display: none;
        }
        .need-approve-table .ant-table-tbody > tr:hover > td {
          background: #fff7ed !important;
        }
      `}</style>
    </Drawer>
  );
};

export default ModalNeedApproved;
