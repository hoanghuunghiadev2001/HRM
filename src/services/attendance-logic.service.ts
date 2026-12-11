/* eslint-disable @typescript-eslint/no-explicit-any */
import { prisma } from "@/lib/prisma";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);

const VN_TZ = "Asia/Ho_Chi_Minh";
/** Giờ ra chỉ được tính khi cách giờ vào ít nhất 10 phút */
const MIN_OUT_GAP_MS = 10 * 60000;

export interface MachineDay {
  employeeCode: string;
  date: string; // YYYY-MM-DD — ngày công (quẹt trước 3h sáng tính cho hôm trước)
  times: Date[]; // đã sắp xếp
  machines: string[]; // IP máy có quẹt
}

export type ReconcileStatus =
  | "ok" // HRM khớp máy
  | "missing" // máy có quẹt, HRM chưa có / chưa có giờ vào
  | "diff" // HRM có nhưng giờ vào / ra khác máy
  | "unknown" // mã trên máy không có trong HRM
  | "hrm_only"; // HRM có dữ liệu ngày đó nhưng máy không có lần quẹt nào

export class AttendanceLogicService {
  /** Gom logs máy theo (mã nhân viên + ngày công đã xử lý ca đêm) */
  static groupMachineLogs(rawLogs: any[]): Map<string, MachineDay> {
    const map = new Map<string, MachineDay>();
    for (const log of rawLogs) {
      if (!log?.recordTime || !log?.deviceUserId) continue;

      const recordDate = dayjs(log.recordTime);
      if (!recordDate.isValid()) continue;
      const recordDateVN = recordDate.tz(VN_TZ);

      // Chuẩn hóa mã nhân viên
      const code = log.deviceUserId.toString().padStart(5, "0");

      // Chấm công trước 3:00 sáng VN → ngày công hôm trước (ca đêm)
      let workDate = recordDateVN.format("YYYY-MM-DD");
      if (recordDateVN.hour() < 3)
        workDate = recordDateVN.subtract(1, "day").format("YYYY-MM-DD");

      const key = `${code}_${workDate}`;
      if (!map.has(key))
        map.set(key, { employeeCode: code, date: workDate, times: [], machines: [] });
      const g = map.get(key)!;
      g.times.push(recordDate.toDate());
      if (log.machineIp && !g.machines.includes(log.machineIp)) g.machines.push(log.machineIp);
    }
    for (const g of map.values()) g.times.sort((a, b) => a.getTime() - b.getTime());
    return map;
  }

  /**
   * Xử lý mảng logs gửi từ máy chấm công (zk-poller)
   */
  static async processMachineLogs(rawLogs: any[]) {
    if (!Array.isArray(rawLogs) || rawLogs.length === 0) return;

    for (const [key, g] of this.groupMachineLogs(rawLogs).entries()) {
      try {
        const inTime = g.times[0];
        const outTime = g.times[g.times.length - 1];
        await this.persistAttendance(g.employeeCode, g.date, inTime, outTime);
      } catch (error: any) {
        console.error(`❌ Lỗi xử lý nhóm ${key}:`, error?.message);
      }
    }
  }

  /**
   * Đối soát (không ghi gì): so dữ liệu máy với bảng Attendance của HRM trong [from, to]
   */
  static async reconcile(rawLogs: any[], from: string, to: string) {
    const groups = [...this.groupMachineLogs(rawLogs).values()].filter(
      (g) => g.date >= from && g.date <= to,
    );

    const codes = [...new Set(groups.map((g) => g.employeeCode))];
    const employees = await prisma.employee.findMany({
      where: { employeeCode: { in: codes } },
      select: {
        id: true,
        employeeCode: true,
        name: true,
        isActive: true,
        brand: true,
        workInfo: { select: { department: { select: { name: true } } } },
      },
    });
    const byCode = new Map(employees.map((e) => [e.employeeCode, e]));

    const rows = await prisma.attendance.findMany({
      where: { date: { gte: new Date(from), lte: new Date(to) } },
      select: {
        employeeId: true,
        date: true,
        checkInTime: true,
        checkOutTime: true,
        workingHours: true,
        importId: true,
        employee: {
          select: {
            employeeCode: true,
            name: true,
            isActive: true,
            workInfo: { select: { department: { select: { name: true } } } },
          },
        },
      },
    });
    const dayKey = (d: Date) => dayjs.utc(d).format("YYYY-MM-DD");
    const hrmMap = new Map(rows.map((r) => [`${r.employee.employeeCode}_${dayKey(r.date)}`, r]));

    const minute = (d?: Date | null) => (d ? Math.floor(new Date(d).getTime() / 60000) : null);
    const out: any[] = [];

    for (const g of groups) {
      const key = `${g.employeeCode}_${g.date}`;
      const emp = byCode.get(g.employeeCode);
      const hrm = hrmMap.get(key);
      hrmMap.delete(key);

      const first = g.times[0];
      const last = g.times[g.times.length - 1];
      const expectedOut = last.getTime() - first.getTime() >= MIN_OUT_GAP_MS ? last : null;

      let status: ReconcileStatus;
      let note = "";
      if (!emp) {
        status = "unknown";
        note = "Mã trên máy chấm công không có trong HRM";
      } else if (!hrm || !hrm.checkInTime) {
        status = "missing";
        note = "HRM chưa có dữ liệu ngày này";
      } else {
        // HRM gộp với dữ liệu cũ (lấy sớm nhất / muộn nhất) → vào không được muộn hơn máy, ra không được sớm hơn máy
        const inOk = minute(hrm.checkInTime)! <= minute(first)!;
        const outOk =
          expectedOut === null ? true : hrm.checkOutTime !== null && minute(hrm.checkOutTime)! >= minute(expectedOut)!;
        if (inOk && outOk) status = "ok";
        else {
          status = "diff";
          note = [!inOk ? "giờ vào HRM muộn hơn máy" : "", !outOk ? (hrm.checkOutTime ? "giờ ra HRM sớm hơn máy" : "HRM thiếu giờ ra") : ""]
            .filter(Boolean)
            .join(", ");
        }
      }

      out.push({
        employeeCode: g.employeeCode,
        name: emp?.name ?? null,
        department: emp?.workInfo?.department?.name ?? null,
        isActive: emp?.isActive ?? null,
        date: g.date,
        machine: {
          in: first,
          out: expectedOut,
          scans: g.times.length,
          times: g.times,
          machines: g.machines,
        },
        hrm: hrm
          ? {
              in: hrm.checkInTime,
              out: hrm.checkOutTime,
              hours: hrm.workingHours,
              fromImport: hrm.importId !== null,
            }
          : null,
        status,
        note,
      });
    }

    // Ngày HRM có dữ liệu nhưng máy không có lần quẹt nào (vd nhập file Excel)
    for (const r of hrmMap.values()) {
      out.push({
        employeeCode: r.employee.employeeCode,
        name: r.employee.name,
        department: r.employee.workInfo?.department?.name ?? null,
        isActive: r.employee.isActive,
        date: dayKey(r.date),
        machine: null,
        hrm: { in: r.checkInTime, out: r.checkOutTime, hours: r.workingHours, fromImport: r.importId !== null },
        status: "hrm_only" as ReconcileStatus,
        note: r.importId !== null ? "Nhập từ file Excel" : "Không thấy trên máy chấm công",
      });
    }

    out.sort((a, b) => (a.date === b.date ? a.employeeCode.localeCompare(b.employeeCode) : a.date.localeCompare(b.date)));

    // Tổng hợp theo ngày
    const days: Record<string, Record<ReconcileStatus, number>> = {};
    for (const r of out) {
      days[r.date] ??= { ok: 0, missing: 0, diff: 0, unknown: 0, hrm_only: 0 };
      days[r.date][r.status as ReconcileStatus]++;
    }

    return { from, to, rows: out, days };
  }

  /**
   * Lưu hoặc Cập nhật vào MySQL
   */
  private static async persistAttendance(
    code: string,
    dateStr: string,
    inTime: Date,
    outTime: Date,
  ) {
    const emp = await prisma.employee.findUnique({
      where: { employeeCode: code },
      select: { id: true, name: true },
    });
    if (!emp) return;

    // Lấy dữ liệu hiện tại trong DB dựa trên (nhân viên + ngày công đã xử lý ca đêm)
    const existing = await prisma.attendance.findUnique({
      where: {
        employeeId_date: {
          employeeId: emp.id,
          date: new Date(dateStr),
        },
      },
    });

    // 4. TỔNG HỢP CÁC MỐC GIỜ (Dùng Set để loại bỏ trùng lặp timestamp)
    const timePool = new Set<number>();
    timePool.add(inTime.getTime());
    timePool.add(outTime.getTime());

    if (existing?.checkInTime)
      timePool.add(new Date(existing.checkInTime).getTime());
    if (existing?.checkOutTime)
      timePool.add(new Date(existing.checkOutTime).getTime());

    const sortedPool = Array.from(timePool).sort((a, b) => a - b);

    // 5. XÁC ĐỊNH VÀO/RA CUỐI CÙNG
    const minTimestamp = sortedPool[0];
    const maxTimestamp = sortedPool[sortedPool.length - 1];

    const finalIn = new Date(minTimestamp);
    let finalOut: Date | null = null;

    // Chỉ tính giờ ra nếu cách giờ vào ít nhất 10 phút
    if (maxTimestamp - minTimestamp >= MIN_OUT_GAP_MS) {
      finalOut = new Date(maxTimestamp);
    }

    // 6. TÍNH GIỜ CÔNG
    let workingHours = 0;
    if (finalIn && finalOut) {
      let hours = (maxTimestamp - minTimestamp) / 3600000;
      if (hours > 5) hours -= 1; // Trừ 1h nghỉ trưa nếu làm > 5h
      workingHours = Math.min(14, Math.max(0, parseFloat(hours.toFixed(2))));
    }

    // 7. THỰC THI SQL
    await prisma.$executeRaw`
      INSERT INTO Attendance (employeeId, date, checkInTime, checkOutTime, workingHours)
      VALUES (${emp.id}, ${dateStr}, ${finalIn}, ${finalOut}, ${workingHours})
      ON DUPLICATE KEY UPDATE
        checkInTime = VALUES(checkInTime),
        checkOutTime = VALUES(checkOutTime),
        workingHours = VALUES(workingHours);
    `;
  }
}
