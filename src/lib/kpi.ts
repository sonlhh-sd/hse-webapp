/** Quy tắc tính số liệu dùng ở trang chủ, trang Tai nạn - Sự cố; kế hoạch giống ke-hoach.html. */

export interface IncidentRow {
  id: string;
  loai: string | null;
  thoiGian: string | null;
  [key: string]: unknown;
}

export interface HoursRow {
  nam: number | string;
  thang: number | string;
  gio_cong: number | string | null;
}

export interface PlanRow {
  id: string;
  loai: string;
  status: string | null;
  start: string | null;
  end: string | null;
  pages?: string[] | null;
  [key: string]: unknown;
}

export type Tone = "" | "green" | "amber" | "red";

export interface Kpi {
  value: string;
  unit?: string;
  sub: string;
  tone: Tone;
}

/** "2026-04-30", "30/04/2026" hoặc ISO có giờ → ngày theo giờ máy. */
export function parseDate(v: unknown): Date | null {
  if (!v) return null;
  const s = String(v);
  if (s.includes("T")) {
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  const p = s.split(/[-/]/).map(Number);
  if (p.length !== 3) return null;
  const d = p[0] > 999 ? new Date(p[0], p[1] - 1, p[2]) : new Date(p[2], p[1] - 1, p[0]);
  return isNaN(d.getTime()) ? null : d;
}

/** Số giờ người dùng gõ: "56842,5", "56842.5", "56.842,5" đều đọc được. Không phải số thì null. */
export function parseHours(v: unknown): number | null {
  let s = String(v ?? "").replace(/\s/g, "");
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replaceAll(".", "");
  s = s.replace(",", ".");
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

/** Tháng đánh số liên tục (năm × 12 + tháng, tháng 1 = 0) để cộng trừ và so sánh. */
export const monthIndexOf = (d: Date) => d.getFullYear() * 12 + d.getMonth();
export const monthLabel = (i: number) => `Tháng ${(i % 12) + 1}/${Math.floor(i / 12)}`;

type AccidentLike = Pick<IncidentRow, "loai" | "thoiGian">;

/** Mốc tính giờ an toàn = tháng SAU tháng có tai nạn lao động gần nhất. Sự cố kỹ thuật không đổi mốc. */
export function hoursAnchor<T extends AccidentLike>(incidents: T[]): { start: number; accident: T } | null {
  const accident = incidents
    .filter((r) => r.loai === "tai_nan_lao_dong" && /^\d{4}-\d{2}/.test(r.thoiGian ?? ""))
    .sort((a, b) => String(b.thoiGian).localeCompare(String(a.thoiGian)))[0];
  if (!accident) return null;
  const [year, month] = String(accident.thoiGian).split("-").map(Number);
  return { start: year * 12 + month, accident };
}

/** Bản ghi giờ công theo tháng; trùng tháng thì lấy bản đầu tiên. */
export function hoursByMonth<T extends HoursRow>(rows: T[]): Map<number, T> {
  const map = new Map<number, T>();
  for (const r of rows) {
    const i = Number(r.nam) * 12 + Number(r.thang) - 1;
    if (!map.has(i)) map.set(i, r);
  }
  return map;
}

export function totalHours(rows: HoursRow[], start: number, end: number): number {
  let total = 0;
  for (const [i, r] of hoursByMonth(rows)) if (i >= start && i <= end) total += parseHours(r.gio_cong) ?? 0;
  return total;
}

export function safeHours(incidents: AccidentLike[], hours: HoursRow[], today: Date): Kpi {
  const anchor = hoursAnchor(incidents);
  if (!anchor) {
    return {
      value: "0", unit: "giờ", tone: "amber",
      sub: "Chưa ghi nhận tai nạn lao động — chưa xác định mốc tính giờ công an toàn.",
    };
  }
  return {
    value: totalHours(hours, anchor.start, monthIndexOf(today)).toLocaleString("vi-VN"),
    unit: "giờ", tone: "green", sub: `Tính từ ${monthLabel(anchor.start)}`,
  };
}

export function incidentsInYear(incidents: IncidentRow[], today: Date): Kpi {
  const year = String(today.getFullYear());
  const rows = incidents.filter((r) => String(r.thoiGian ?? "").slice(0, 4) === year);
  const accidents = rows.filter((r) => r.loai === "tai_nan_lao_dong").length;
  const technical = rows.filter((r) => r.loai === "su_co_ky_thuat").length;
  return {
    value: String(accidents + technical),
    sub: `${accidents} tai nạn lao động · ${technical} sự cố kỹ thuật`,
    tone: accidents ? "red" : technical ? "amber" : "green",
  };
}

export function planStatus(r: PlanRow, today: Date): string {
  if (r.status === "Đã hoàn thành") return r.status;
  const end = parseDate(r.end);
  const start = parseDate(r.start);
  if (end && end < today) return "Trễ hạn";
  if (start) return start <= today ? "Đang thực hiện" : "Chưa bắt đầu";
  return r.status === "Đang thực hiện" ? r.status : "Chưa bắt đầu";
}

export function planSummary(once: PlanRow[], today: Date): Kpi {
  const status = once.map((r) => planStatus(r, today));
  const late = status.filter((s) => s === "Trễ hạn").length;
  return {
    value: String(status.filter((s) => s === "Đang thực hiện").length),
    sub: late ? `${late} công việc trễ hạn` : "Không có công việc trễ hạn",
    tone: late ? "red" : "amber",
  };
}
