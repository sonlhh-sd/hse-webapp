import { formatDate, toIsoDate } from "@/lib/format";
import { managesUnit, monthIndex } from "@/lib/kt-nop";
import { toArray, type Profile } from "@/lib/profile";
import type { UnitNames } from "@/lib/units";

export const MONTHLY_TABLE = "KiemTraCacCap_12";
export const VISIT_TABLE = "KiemTraCacCap_34";

export type Level = "cap1" | "cap2" | "cap3" | "cap4" | "khac";
export const LEVEL_TEXT: Record<Level, string> = { cap1: "Cấp 1", cap2: "Cấp 2", cap3: "Cấp 3", cap4: "Cấp 4", khac: "Khác" };
export const VISIT_LEVELS = ["cap3", "cap4", "khac"] as const;

export const VIOLATION_TYPES = [
  "Phòng cháy chữa cháy", "Đồ uống có cồn", "Trật tự - ngăn nắp", "An toàn hoá chất", "An toàn điện", "Máy - thiết bị",
  "Bảo vệ môi trường", "Quản lý nhà thầu", "Đào tạo - huấn luyện", "Trang bị quần áo BHLĐ & PTBVCN", "An toàn giao thông", "Khác",
];

export const ROLES: Record<string, string> = { "truong-doan": "Trưởng đoàn", "thanh-vien": "Thành viên", "tham-gia": "Tham gia cùng đoàn" };
export const MIN_TEAM = 3;

export type FixState = "" | "doing" | "done";
export const FIX_TEXT: Record<FixState, string> = { "": "Chưa ghi", doing: "Đang thực hiện", done: "Hoàn thành" };

export interface Violation {
  content: string;
  place: string;
  /** Cơ sở viện dẫn, chỉ có ở cấp 3, 4, khác */
  basis: string;
  remedy: string;
  /** Khắc phục thường xuyên, không có thời hạn */
  regular: boolean;
  deadline: string;
  state: FixState;
  /** Báo cáo kết quả khắc phục, chỉ có ở cấp 3, 4, khác */
  report: string;
  types: string[];
}

export interface Member {
  name: string;
  title: string;
  role: string;
}

export interface Inspection {
  id: string;
  level: Level;
  /** Cấp 1, 2: tháng (năm × 12 + tháng) và đơn vị */
  month: number | null;
  unit: string;
  times: number;
  /** Cấp 3, 4, khác: ngày, nơi và đoàn kiểm tra */
  date: string;
  place: string;
  otherName: string;
  team: Member[];
  violations: Violation[];
  createdBy: string;
  createdAt: string;
}

export const isMonthly = (level: Level) => level === "cap1" || level === "cap2";
export const EMPTY_VIOLATION: Violation = { content: "", place: "", basis: "", remedy: "", regular: false, deadline: "", state: "", report: "", types: [] };

function list(v: unknown): Array<Record<string, unknown>> {
  try {
    const p: unknown = typeof v === "string" ? JSON.parse(v || "[]") : v;
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}
const str = (v: unknown) => String(v ?? "").trim();

export function toInspection(r: Record<string, unknown>): Inspection {
  const state = (v: string): FixState => (v === "dang" ? "doing" : v === "da" || v === "hoan-thanh" ? "done" : "");
  return {
    id: str(r.id),
    level: str(r.type) as Level,
    month: monthIndex(str(r.thang)),
    unit: str(r.donVi),
    times: Number(r.soLanKiemTra) || 0,
    date: toIsoDate(r.ngayKT),
    place: str(r.noiKT),
    otherName: str(r.tenKhac),
    team: list(r.doanKT).map((m) => ({ name: str(m.ten), title: str(m.chucDanh), role: str(m.vaiTro) })),
    violations: list(r.violations).map((v) => ({
      content: str(v.nd),
      place: str(v.viTri),
      basis: str(v.coSo),
      remedy: str(v.bienPhapKP ?? v.khacPhuc),
      regular: v.thuongXuyen === true || v.thoiHan === "Thường xuyên",
      deadline: toIsoDate(v.thoiHan === "Thường xuyên" ? "" : v.thoiHan),
      state: state(str(v.tinhTrangKP ?? v.trangThai)),
      report: str(v.baoCao),
      types: Array.isArray(v.loaiVP) ? toArray(v.loaiVP) : v.loaiVP ? [str(v.loaiVP)] : [],
    })),
    createdBy: str(r.createdBy),
    createdAt: str(r.createdAt),
  };
}

/** Vi phạm theo đúng tên trường đang lưu của từng nhóm cấp */
export function toStored(v: Violation, monthly: boolean): Record<string, unknown> {
  const common = { nd: v.content.trim(), viTri: v.place.trim(), loaiVP: v.types };
  return monthly
    ? { ...common, bienPhapKP: v.remedy.trim(), tinhTrangKP: v.state === "done" ? "hoan-thanh" : "dang" }
    : {
        ...common, coSo: v.basis.trim(), khacPhuc: v.remedy.trim(), thuongXuyen: v.regular,
        thoiHan: v.regular ? "Thường xuyên" : v.deadline,
        trangThai: v.state === "done" ? "da" : v.state === "doing" ? "dang" : "",
        baoCao: v.state === "done" ? v.report.trim() : "",
      };
}

export const monthKey = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
export const monthText = (i: number) => `Tháng ${(i % 12) + 1}/${Math.floor(i / 12)}`;

export const yearOf = (r: Inspection) => (r.month !== null ? Math.floor(r.month / 12) : Number(r.date.slice(0, 4)));
export const quarterOf = (r: Inspection) => Math.floor((r.month !== null ? r.month % 12 : Number(r.date.slice(5, 7)) - 1) / 3) + 1;
export const timeText = (r: Inspection) => (r.month !== null ? monthText(r.month) : formatDate(r.date));
export const placeText = (r: Inspection, names: UnitNames) => (isMonthly(r.level) ? names.label(r.unit) : r.place) || "—";
export const levelText = (r: Inspection) => (r.level === "khac" && r.otherName ? r.otherName : LEVEL_TEXT[r.level]);
export const countState = (list: Violation[], state: FixState) => list.filter((v) => v.state === state).length;

/** Admin sửa mọi phiếu; cấp 1, 2 theo đơn vị được giao; còn lại chỉ phiếu do mình lập. */
export function canModify(user: Profile | null, r: Inspection, names: UnitNames): boolean {
  if (!user?.active) return false;
  if (user.role === "admin") return true;
  return isMonthly(r.level) ? managesUnit(user, r.unit, names) : user.role === "user" && r.createdBy === user.username;
}
