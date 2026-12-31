import { toIsoDate } from "@/lib/format";
import { parseDate, planStatus } from "@/lib/kpi";
import { toArray } from "@/lib/profile";

export const PLAN_TABLE = "KeHoach";
export const DONE = "Đã hoàn thành";
/** "Sắp đến hạn" = còn từ chừng này ngày trở xuống */
export const SOON_DAYS = 7;

export type PlanKind = "mot_lan" | "lap_lai";

export interface Plan {
  id: string;
  loai: PlanKind;
  name: string;
  chuTri: string;
  phoiHop: string[];
  coSo: string;
  ghiChu: string;
  updatedAt: string | null;
  updatedBy: string | null;
  // Có kỳ hạn
  status: string | null;
  start: string;
  end: string;
  completionDate: string;
  completionReport: string;
  // Định kỳ
  allMonths: boolean;
  months: number[];
  execDay: number | null;
  lastDay: boolean;
}

/** Cột allMonths/lastDay là kiểu chữ: "true", "TRUE", "false", "FALSE". */
const bool = (v: unknown) => String(v).toLowerCase() === "true";

export function toPlan(r: Record<string, unknown>): Plan {
  const text = (v: unknown) => String(v ?? "");
  return {
    id: text(r.id),
    loai: r.loai === "lap_lai" ? "lap_lai" : "mot_lan",
    name: text(r.name),
    chuTri: text(r.chuTri),
    phoiHop: toArray(r.phoiHop),
    coSo: text(r.coSo),
    ghiChu: text(r.ghiChu),
    updatedAt: (r.updatedAt as string) ?? null,
    updatedBy: (r.updatedBy as string) ?? null,
    status: (r.status as string) ?? null,
    start: toIsoDate(r.start),
    end: toIsoDate(r.end),
    completionDate: toIsoDate(r.completionDate),
    completionReport: text(r.completionReport),
    allMonths: bool(r.allMonths),
    months: toArray(r.months).map(Number).filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b),
    execDay: Number(r.execDay) || null,
    lastDay: bool(r.lastDay),
  };
}

export function startOfToday(): Date {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86_400_000);

export type StateKey = "late" | "soon" | "doing" | "todo" | "done";

/** Tình trạng tính theo ngày; "soon" là việc chưa xong, còn ≤ SOON_DAYS ngày. */
export function stateOf(p: Plan, today: Date): StateKey {
  const status = planStatus(p, today);
  if (status === DONE) return "done";
  if (status === "Trễ hạn") return "late";
  const end = parseDate(p.end);
  if (end && daysBetween(today, end) <= SOON_DAYS) return "soon";
  return status === "Đang thực hiện" ? "doing" : "todo";
}

/** Lọc và đếm theo ô tổng quan: "sắp đến hạn" chồng lên "đang thực hiện" hoặc "chưa bắt đầu". */
export function hasState(p: Plan, key: StateKey, today: Date): boolean {
  if (key === "soon") return stateOf(p, today) === "soon";
  return planStatus(p, today) === { late: "Trễ hạn", doing: "Đang thực hiện", todo: "Chưa bắt đầu", done: DONE }[key];
}
const RANK: Record<StateKey, number> = { late: 0, soon: 1, doing: 2, todo: 3, done: 4 };

/** Trễ hạn → sắp đến hạn → đang làm → chưa bắt đầu → đã xong; cùng nhóm thì hạn gần trước. */
export const byUrgency = (today: Date) => (a: Plan, b: Plan) =>
  RANK[stateOf(a, today)] - RANK[stateOf(b, today)] || a.end.localeCompare(b.end) || a.name.localeCompare(b.name, "vi");

export interface Timing {
  tone: "todo" | "doing" | "soon" | "late" | "done";
  percent: number;
  label: string;
}

export function timingOf(p: Plan, today: Date): Timing {
  const start = parseDate(p.start);
  const end = parseDate(p.end);
  const state = stateOf(p, today);
  if (state === "done") {
    const done = parseDate(p.completionDate);
    const over = done && end ? daysBetween(end, done) : 0;
    return { tone: "done", percent: 100, label: over > 0 ? `Xong, trễ ${over} ngày` : "Đã xong" };
  }
  if (!end) return { tone: "todo", percent: 0, label: "" };
  if (state === "late") return { tone: "late", percent: 100, label: `Trễ ${daysBetween(end, today)} ngày` };
  if (start && start > today) return { tone: "todo", percent: 0, label: `Bắt đầu sau ${daysBetween(today, start)} ngày` };
  const left = daysBetween(today, end);
  const percent = start ? Math.round((daysBetween(start, today) / Math.max(1, daysBetween(start, end))) * 100) : 50;
  return {
    tone: state === "soon" ? "soon" : "doing",
    percent: Math.min(100, Math.max(3, percent)),
    label: left === 0 ? "Hạn hôm nay" : `Còn ${left} ngày`,
  };
}

/** Kỳ thực hiện gần nhất tính từ hôm nay; null nếu chưa cài lịch. */
export function nextOccurrence(p: Plan, today: Date): Date | null {
  for (let k = 0; k <= 12; k++) {
    const first = new Date(today.getFullYear(), today.getMonth() + k, 1);
    if (!p.allMonths && !p.months.includes(first.getMonth() + 1)) continue;
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const day = p.lastDay || !p.execDay ? last : Math.min(p.execDay, last);
    const date = new Date(first.getFullYear(), first.getMonth(), day);
    if (date >= today) return date;
  }
  return null;
}

export function scheduleText(p: Plan): string {
  if (!p.allMonths && !p.months.length) return "Chưa cài lịch";
  const months = p.allMonths ? "Hàng tháng" : `Tháng ${p.months.join(", ")}`;
  return `${months} · ${p.lastDay || !p.execDay ? "cuối tháng" : `ngày ${p.execDay}`}`;
}

export interface Quarter {
  label: string;
  months: number[];
  start: Date;
  end: Date;
}

export function quarterOf(today: Date, offset: number): Quarter {
  const start = new Date(today.getFullYear(), (Math.floor(today.getMonth() / 3) + offset) * 3, 1);
  const m = start.getMonth();
  return {
    label: `Quý ${m / 3 + 1}/${start.getFullYear()}`,
    months: [m + 1, m + 2, m + 3],
    start,
    end: new Date(start.getFullYear(), m + 3, 0),
  };
}

export function inQuarter(p: Plan, q: Quarter): boolean {
  if (p.loai === "lap_lai") return p.allMonths || !p.months.length || p.months.some((m) => q.months.includes(m));
  const start = parseDate(p.start);
  const end = parseDate(p.end);
  const done = p.status === DONE;
  const completed = parseDate(p.completionDate);
  if (!done && end && end < q.start) return true; // tồn từ quý trước
  if (done && completed && completed >= q.start && completed <= q.end) return true; // tồn nhưng xong trong quý này
  return !(start && start > q.end) && !(end && end < q.start);
}

/** Bỏ dấu để tìm kiếm: gõ "ke hoach" vẫn ra "Kế hoạch" */
export const fold = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
