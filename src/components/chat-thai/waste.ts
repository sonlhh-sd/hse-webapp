import { storedNumber, vn } from "@/lib/number";

export const WASTE_TABLE = "XuLyChatThai";

export const FIELDS = [
  { key: "rac_nh_long", label: "Rác nguy hại lỏng", short: "NH lỏng", unit: "kg", group: "Rác thải" },
  { key: "rac_nh_ran", label: "Rác nguy hại rắn", short: "NH rắn", unit: "kg", group: "Rác thải" },
  { key: "rac_knh", label: "Rác không nguy hại", short: "Không NH", unit: "kg", group: "Rác thải" },
  { key: "thung_suc_rua", label: "Thùng chứa súc rửa", short: "Thùng súc rửa", unit: "kg", group: "Rác thải" },
  { key: "phuy_sat", label: "Phuy sắt", short: "Phuy sắt", unit: "cái", group: "Vỏ thùng các loại" },
  { key: "phuy_nhua", label: "Phuy nhựa", short: "Phuy nhựa", unit: "cái", group: "Vỏ thùng các loại" },
  { key: "can", label: "Can", short: "Can", unit: "cái", group: "Vỏ thùng các loại" },
  { key: "thung_nhua_1m3", label: "Thùng 1 m³", short: "Thùng 1 m³", unit: "cái", group: "Vỏ thùng các loại" },
  { key: "pin_ac_quy", label: "Pin – Ắc quy", short: "Pin, ắc quy", unit: "kg", group: "Loại khác" },
  { key: "amiang", label: "Amiăng", short: "Amiăng", unit: "kg", group: "Loại khác" },
  { key: "dau_nhot", label: "Dầu nhớt thải", short: "Dầu nhớt", unit: "m³", group: "Loại khác" },
  { key: "nuoc_thai", label: "Nước thải", short: "Nước thải", unit: "m³", group: "Loại khác" },
] as const;

export type Field = (typeof FIELDS)[number];
export type FieldKey = Field["key"];
export type Amounts = Record<FieldKey, number>;

export const GROUPS = [...new Set(FIELDS.map((f) => f.group))];

export interface WasteRow {
  id: string;
  year: number;
  month: number;
  values: Amounts;
  updatedAt: string | null;
  updatedBy: string | null;
}

export function amounts(of: (key: FieldKey) => number): Amounts {
  return Object.fromEntries(FIELDS.map((f) => [f.key, of(f.key)])) as Amounts;
}

export function toWasteRow(r: Record<string, unknown>): WasteRow {
  return {
    id: String(r.id),
    year: Number(r.nam),
    month: Number(r.thang),
    values: amounts((key) => storedNumber(r[key]) ?? 0),
    updatedAt: (r.updatedAt as string) ?? null,
    updatedBy: ((r.updatedBy || r.createdBy) as string) ?? null,
  };
}

/** Làm tròn để cộng số lẻ không ra 0.30000000000000004 */
const round = (n: number) => Math.round(n * 1000) / 1000;

export const sum = (rows: WasteRow[]): Amounts => amounts((key) => round(rows.reduce((t, r) => t + r.values[key], 0)));
export const hazardous = (v: Amounts) => round(v.rac_nh_long + v.rac_nh_ran);
export const garbage = (v: Amounts) => round(hazardous(v) + v.rac_knh);
export const containers = (v: Amounts) => v.phuy_sat + v.phuy_nhua + v.can + v.thung_nhua_1m3;

const ROMAN = ["", "I", "II", "III", "IV"];

/** quarter = 0 là cả năm */
export const monthsOf = (quarter: number) =>
  Array.from({ length: quarter ? 3 : 12 }, (_, i) => (quarter ? quarter * 3 - 2 : 1) + i);
export const periodLabel = (year: number, quarter: number) => (quarter ? `Quý ${ROMAN[quarter]}/${year}` : `Năm ${year}`);
export const rowsIn = (rows: WasteRow[], year: number, quarter: number) =>
  rows.filter((r) => r.year === year && monthsOf(quarter).includes(r.month)).sort((a, b) => a.month - b.month);

export type MonthState = "entered" | "future" | "missing" | "current";

export function monthState(year: number, month: number, entered: boolean, today: Date): MonthState {
  if (entered) return "entered";
  const diff = year * 12 + month - (today.getFullYear() * 12 + today.getMonth() + 1);
  return diff > 0 ? "future" : diff < 0 ? "missing" : "current";
}

/**
 * Kỳ liền trước để so sánh. Chỉ trả về khi kỳ này đã nhập đủ số tháng như kỳ trước,
 * tránh báo "giảm 100%" khi quý mới bắt đầu.
 */
export function previousPeriod(rows: WasteRow[], year: number, quarter: number): { label: string; total: Amounts } | null {
  const [y, q] = !quarter ? [year - 1, 0] : quarter > 1 ? [year, quarter - 1] : [year - 1, 4];
  const before = rowsIn(rows, y, q);
  if (!before.length || rowsIn(rows, year, quarter).length < before.length) return null;
  return { label: periodLabel(y, q), total: sum(before) };
}

export function changeText(now: number, before: number, label: string): string {
  if (!before) return "";
  const p = ((now - before) / before) * 100;
  if (Math.abs(p) < 0.5) return `≈ bằng ${label}`;
  return `${p > 0 ? "▲" : "▼"} ${vn(Math.abs(p), Math.abs(p) < 10 ? 1 : 0)}% so với ${label}`;
}

/** Lệch từ chừng này lần trở lên so với mức thường gặp thì hỏi lại */
const UNUSUAL_RATIO = 3;

/** So với trung vị các tháng khác; "" nếu bình thường hoặc chưa đủ số liệu để so. */
export function unusual(field: Field, value: number, others: WasteRow[]): string {
  const known = others.map((r) => r.values[field.key]).filter((n) => n > 0).sort((a, b) => a - b);
  if (known.length < 3) return "";
  const usual = known[Math.floor(known.length / 2)];
  if (value === 0) return known.length === others.length ? `Các tháng khác đều có, thường khoảng ${vn(usual)} ${field.unit}` : "";
  if (value >= usual * UNUSUAL_RATIO) return `Cao gấp ${vn(value / usual, 1)} lần mức thường gặp (${vn(usual)} ${field.unit})`;
  if (value <= usual / UNUSUAL_RATIO) return `Chỉ bằng 1/${vn(usual / value, 1)} mức thường gặp (${vn(usual)} ${field.unit})`;
  return "";
}
