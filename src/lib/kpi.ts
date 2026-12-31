/** Quy tắc tính số liệu trang chủ — giống tai-nan-su-co.html và ke-hoach.html. */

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

/** Mốc = tháng sau tháng có tai nạn lao động gần nhất; cộng giờ công từ mốc đến tháng này. */
export function safeHours(incidents: IncidentRow[], hours: HoursRow[], today: Date): Kpi {
  const latest = incidents
    .filter((r) => r.loai === "tai_nan_lao_dong" && r.thoiGian)
    .map((r) => String(r.thoiGian))
    .sort()
    .at(-1);
  const year = Number(latest?.slice(0, 4));
  const month = Number(latest?.slice(5, 7));
  if (!year || !month) {
    return {
      value: "0", unit: "giờ", tone: "amber",
      sub: "Chưa ghi nhận tai nạn lao động — chưa xác định mốc tính giờ công an toàn.",
    };
  }
  const from = year * 12 + month; // tháng 1 = 0 → đã là tháng kế tiếp
  const to = today.getFullYear() * 12 + today.getMonth();
  const seen = new Set<number>();
  let total = 0;
  for (const h of hours) {
    const i = Number(h.nam) * 12 + Number(h.thang) - 1;
    if (i < from || i > to || seen.has(i)) continue;
    seen.add(i);
    total += parseFloat(String(h.gio_cong)) || 0;
  }
  return {
    value: total.toLocaleString("vi-VN"), unit: "giờ", tone: "green",
    sub: `Tính từ Tháng ${(from % 12) + 1}/${Math.floor(from / 12)}`,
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
