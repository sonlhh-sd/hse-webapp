import { parseDate } from "@/lib/kpi";

export const CONTRACTOR_TABLE = "NhaThau";

/** Cột khách được xem. Đầu mối liên hệ (lh_*) và người nhập chỉ dành cho người đã đăng nhập. */
export const PUBLIC_COLUMNS = "id,ten_nha_thau,khu_vuc,hang_muc,hd_bat_dau,hd_ket_thuc,ghi_chu";

export interface Contractor {
  id: string;
  ten_nha_thau: string | null;
  khu_vuc: string | null;
  hang_muc: string | null;
  hd_bat_dau: string | null;
  hd_ket_thuc: string | null;
  ghi_chu: string | null;
  lh_ho_ten?: string | null;
  lh_chuc_danh?: string | null;
  lh_sdt?: string | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

/** Cảnh báo khi hợp đồng còn từ chừng này ngày trở xuống. */
export const WARN_DAYS = 30;

export const STATUSES = {
  expired: { label: "Hết hạn", badge: "badge-red" },
  soon: { label: "Sắp hết hạn", badge: "badge-orange" },
  valid: { label: "Còn hiệu lực", badge: "badge-green" },
  none: { label: "Chưa có thời hạn", badge: "badge-gray" },
} as const;
export type StatusKey = keyof typeof STATUSES;

export interface ContractStatus {
  key: StatusKey;
  /** Số ngày tới ngày kết thúc; âm là đã quá hạn */
  days: number | null;
}

export function contractStatus(end: string | null, today: Date): ContractStatus {
  const date = parseDate(end);
  if (!date) return { key: "none", days: null };
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((date.getTime() - start.getTime()) / 86_400_000);
  return { key: days < 0 ? "expired" : days <= WARN_DAYS ? "soon" : "valid", days };
}

export function daysText(days: number | null): string {
  if (days === null) return "";
  if (days < 0) return `Quá hạn ${-days} ngày`;
  return days === 0 ? "Hết hạn hôm nay" : `Còn ${days.toLocaleString("vi-VN")} ngày`;
}

/** Gần hết hạn nhất lên đầu, chưa có thời hạn xuống cuối. */
export function byEndDate(a: Contractor, b: Contractor): number {
  const end = (c: Contractor) => parseDate(c.hd_ket_thuc)?.getTime() ?? Infinity;
  const x = end(a);
  const y = end(b);
  return x === y ? (a.ten_nha_thau ?? "").localeCompare(b.ten_nha_thau ?? "", "vi") : x - y;
}

/** Một ô có thể ghi nhiều số, cách nhau bằng "/", "," hoặc ";". */
export function phoneNumbers(s: string | null | undefined): Array<{ text: string; tel: string }> {
  return (s ?? "")
    .split(/[/,;]/)
    .map((p) => ({ text: p.trim(), tel: p.replace(/[^\d+]/g, "") }))
    .filter((p) => p.text);
}
