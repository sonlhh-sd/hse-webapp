import { hoursAnchor, monthLabel, type HoursRow } from "@/lib/kpi";

export const INCIDENT_TABLE = "TaiNan-SuCo_SuKien";
export const HOURS_TABLE = "TaiNan-SuCo_GioCong";

export type IncidentType = "tai_nan_lao_dong" | "su_co_ky_thuat";
export const TYPES: Record<IncidentType, { label: string; badge: string }> = {
  tai_nan_lao_dong: { label: "Tai nạn lao động", badge: "badge-red" },
  su_co_ky_thuat: { label: "Sự cố kỹ thuật nghiêm trọng", badge: "badge-orange" },
};

export const SEVERITIES: Record<string, { label: string; badge: string }> = {
  nhe: { label: "Nhẹ", badge: "badge-gray" },
  nang: { label: "Nặng", badge: "badge-orange" },
  tu_vong: { label: "Chết người", badge: "badge-red" },
};

export interface Victim {
  hoTen: string;
  gioiTinh: string;
  ngaySinh: string;
  chucDanh: string;
  ngayVaoLam: string;
}

/** Biện pháp khắc phục (OTM) sau điều tra */
export interface Otm {
  noiDung: string;
  thoiHan: string;
  tinhTrang: "dang_thuc_hien" | "da_hoan_thanh";
}

export interface Incident {
  id: string;
  ten: string | null;
  loai: IncidentType;
  mucDo: string | null;
  /** "yyyy-mm-dd hh:mm", giờ địa phương */
  thoiGian: string | null;
  moTa: string | null;
  nanNhan: Victim[];
  otms: Otm[];
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface HoursRecord extends HoursRow {
  id: string;
  updatedAt: string | null;
  updatedBy: string | null;
}

/** Bản ghi cũ có thể lưu danh sách dưới dạng chuỗi JSON. */
export function parseList<T>(v: unknown): T[] {
  if (Array.isArray(v)) return v as T[];
  if (typeof v !== "string" || !v) return [];
  try {
    const p: unknown = JSON.parse(v);
    return Array.isArray(p) ? (p as T[]) : [];
  } catch {
    return [];
  }
}

export function toIncident(row: Record<string, unknown>): Incident {
  return { ...(row as unknown as Incident), nanNhan: parseList<Victim>(row.nanNhan), otms: parseList<Otm>(row.otms) };
}

export const byNewest = (a: Incident, b: Incident) => (b.thoiGian ?? "").localeCompare(a.thoiGian ?? "");
export const yearOf = (r: Incident) => (r.thoiGian ?? "").slice(0, 4);

/** "2025-11-04 17:33" → "17:33 – 04/11/2025" (không qua Date để khỏi lệch múi giờ) */
export function formatMoment(s: string | null): string {
  const m = (s ?? "").match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/);
  if (!m) return s || "—";
  return `${m[4] ? `${m[4]} – ` : ""}${m[3]}/${m[2]}/${m[1]}`;
}

export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const isLate = (o: Otm, today: string) => o.tinhTrang !== "da_hoan_thanh" && !!o.thoiHan && o.thoiHan < today;

/** Mô tả việc mốc giờ an toàn bị đổi, "" nếu không đổi. */
export function anchorChange(before: Incident[], after: Incident[]): string {
  const text = (list: Incident[]) => {
    const a = hoursAnchor(list);
    return a ? monthLabel(a.start) : "chưa xác định";
  };
  const from = text(before);
  const to = text(after);
  return from === to ? "" : `Mốc tính giờ công an toàn sẽ đổi từ ${from} sang ${to}, số giờ ở trang chủ cũng đổi theo.`;
}
