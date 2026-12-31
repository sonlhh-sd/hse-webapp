import { toIsoDate } from "@/lib/format";
import type { Profile } from "@/lib/profile";

export const DEVICE_TABLE = "HTBCTD_ThietBi";
export const FAULT_TABLE = "HTBCTD_Loi";
export const LOCK_TABLE = "HTBCTD_ThangDaKhoa";
export const CONFIRM_TABLE = "HTBCTD_XacNhan";
export const FIRE_PAGE = "bao-chay-tu-dong";

/** Một hệ thống báo cháy (tủ trung tâm) */
export interface Device {
  id: string;
  name: string;
  location: string;
  createdAt: string;
}

export const OTHER = "Khác";
export const DEVICE_FAULT = "Lỗi thiết bị";

export interface Fault {
  id: string;
  deviceId: string;
  /** Tháng báo cáo; ngày phát hiện có thể ở tháng trước nếu lỗi kéo dài */
  month: number;
  year: number;
  /** Đầu báo, nút ấn... trong hệ thống */
  part: string;
  place: string;
  type: string;
  custom: string;
  date: string;
  measure: string;
  createdBy: string;
  createdAt: string;
}

/** Xác nhận một hệ thống không có lỗi trong tháng, để phân biệt với chưa ai nhập */
export interface Confirm {
  id: string;
  deviceId: string;
  month: number;
  year: number;
  createdBy: string;
  createdAt: string;
}

const str = (v: unknown) => String(v ?? "").trim();
type Row = Record<string, unknown>;

export const toDevice = (r: Row): Device => ({ id: str(r.id), name: str(r.name), location: str(r.location), createdAt: str(r.createdAt) });
export const toConfirm = (r: Row): Confirm => ({
  id: str(r.id), deviceId: str(r.deviceId), month: Number(r.month), year: Number(r.year), createdBy: str(r.createdBy), createdAt: str(r.createdAt),
});
export const toFault = (r: Row): Fault => ({
  id: str(r.id), deviceId: str(r.deviceId), month: Number(r.month), year: Number(r.year), part: str(r.childDevice), place: str(r.devLocation),
  type: str(r.errType), custom: str(r.errCustom), date: toIsoDate(r.detectDate), measure: str(r.measure),
  createdBy: str(r.createdBy), createdAt: str(r.createdAt),
});

export const lockId = (month: number, year: number) => `lock-${month}-${year}`;
export const confirmId = (device: string, month: number, year: number) => `ok-${device}-${month}-${year}`;

export const faultText = (f: Fault) =>
  f.type === OTHER ? f.custom || OTHER : ["Báo lỗi", f.part.replace(/^báo lỗi\s*/i, "")].filter(Boolean).join(" ") + (f.place ? ` - ${f.place}` : "");
export const byDate = (a: Fault, b: Fault) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);

/** Chỉ người nhập hoặc Admin được sửa, xoá */
export function isOwner(user: Profile | null, record: { createdBy: string }): boolean {
  if (!user) return false;
  return user.role === "admin" || record.createdBy === user.username || (!!user.fullname && record.createdBy === user.fullname);
}

/**
 * Các giá trị đã dùng, hay dùng nhất đứng đầu. Các cách viết chỉ khác hoa thường
 * hoặc khoảng trắng được gộp lại, lấy cách viết phổ biến nhất.
 */
export function ranked(values: string[]): string[] {
  const groups = new Map<string, Map<string, number>>();
  for (const v of values) {
    const text = v.replace(/\s+/g, " ").trim();
    if (!text) continue;
    const forms = groups.get(text.toLowerCase()) ?? new Map<string, number>();
    forms.set(text, (forms.get(text) ?? 0) + 1);
    groups.set(text.toLowerCase(), forms);
  }
  const total = (forms: Map<string, number>) => [...forms.values()].reduce((a, b) => a + b, 0);
  return [...groups.values()].sort((a, b) => total(b) - total(a)).map((forms) => [...forms].sort((a, b) => b[1] - a[1])[0][0]);
}
